// The rules of the coverage check (design D4 of ci-pipeline): which gate runs, and on what. Each app is held
// to its floors, and its critical modules to 100 %. What the change touched reaches the minimums of the diff
// coverage, and so does each file of a project that is no app. The checks of the registries, and the rule for
// the code that nothing measures, need no report, so they always run.

import { readFloors } from '../trace/floors.mjs';
import { readCodeCoverage } from './code-coverage.mjs';
import { FLOORS_NAME, judgeRatchet } from './coverage-ratchet.mjs';
import { SCOPE_FILE, findMeasured } from './coverage-scope.mjs';
import { judgeCriticalModules } from './critical-modules.mjs';
import { judgeDiffCoverage, judgeEachFile } from './diff-coverage.mjs';
import { findReachedLines } from './exclusion-rules.mjs';
import { loadProjects } from './judged-projects.mjs';
import { MEASURES, measure, onlyLines } from './measurement.mjs';
import { judgeUnmeasuredCode } from './unmeasured-code.mjs';

const FLOORS_FILE = `scripts/quality/coverage/${FLOORS_NAME}`;

/** @typedef {import('../trace/trace-repository.mjs').Repository} Repository */
/** @typedef {import('./changed-lines.mjs').FileChange} FileChange */
/** @typedef {import('./coverage-ratchet.mjs').CoverageFloors} CoverageFloors */
/** @typedef {import('./coverage-ratchet.mjs').GateResult} GateResult */
/** @typedef {import('./judged-projects.mjs').JudgedProject} JudgedProject */
/** @typedef {import('./lcov.mjs').FileCoverage} FileCoverage */
/** @typedef {Map<string, FileCoverage>} Coverage the path of each measured file -> the coverage of its code */

/**
 * @typedef {object} CoverageInput
 * @property {string | null} report the LCOV report, or null when there is none
 * @property {string} [noReport] why the suites did not run. Then the check does not look at the report
 * @property {import('../../ci/base-commit.mjs').Base['event']} event what started the run
 * @property {Map<string, FileChange>} changes what the files that can hold code changed since the base
 * @property {(file: string) => string | null} readBase gives the text that a file has in the base, or null when
 *   the base does not hold it
 */

/**
 * @param {GateResult[]} results
 * @returns {GateResult}
 */
function joinResults(results) {
  return { notes: results.flatMap(({ notes }) => notes), failures: results.flatMap(({ failures }) => failures) };
}

/**
 * @param {JudgedProject} project
 * @param {Coverage} coverage
 * @returns {Coverage} of its files, without the lines that its registry lists as defensive. They cannot run, so
 *   no minimum asks for them (constitution 3.6)
 */
function withoutDefensiveLines({ files, defensive }, coverage) {
  return new Map(files.map((file) => {
    const own = /** @type {FileCoverage} */ (coverage.get(file));
    return [file, onlyLines(own, new Set(own.lines.keys()).difference(defensive.get(file) ?? new Set()))];
  }));
}

/**
 * @param {JudgedProject} project
 * @param {Coverage} coverage
 * @param {Map<string, CoverageFloors>} floors of the apps, none when their registry has a problem
 * @returns {GateResult}
 */
function holdToFloors({ name, files }, coverage, floors) {
  const measurement = measure(files.map((file) => /** @type {FileCoverage} */ (coverage.get(file))));
  return judgeRatchet(name, measurement, floors.get(name) ?? null);
}

/**
 * @param {JudgedProject} project
 * @param {Coverage} coverage
 * @param {CoverageInput['changes']} changes
 * @param {Set<string>} measuredBefore the old paths, of the files that moved, that the base measured
 * @returns {GateResult}
 */
function holdChangesToMinimums({ name, files }, coverage, changes, measuredBefore) {
  const changed = files.filter((file) => changes.has(file)).map((file) => {
    const own = /** @type {FileCoverage} */ (coverage.get(file));
    const { added, movedFrom } = /** @type {FileChange} */ (changes.get(file));
    // Nothing asked for tests of a file where nothing measured it, so one that comes from there counts whole.
    const isMeasuredAnew = movedFrom !== undefined && !measuredBefore.has(movedFrom);
    return /** @type {const} */ ([file, isMeasuredAnew ? own : onlyLines(own, added)]);
  });
  return judgeDiffCoverage(name, new Map(changed));
}

/**
 * @param {Repository} repository
 * @param {JudgedProject[]} projects
 * @param {Map<string, CoverageFloors>} floors
 * @param {CoverageInput} input
 * @returns {GateResult}
 */
function judgeReport(repository, projects, floors, { report, event, changes, readBase }) {
  const texts = projects.flatMap(({ files }) => files)
    .map((file) => /** @type {const} */ ([file, /** @type {string} */ (repository.read(file))]));
  const { coverage, problems } = readCodeCoverage(new Map(texts), report);
  if (problems.length > 0) {
    return { notes: [], failures: problems };
  }
  /** @param {JudgedProject} project */
  const reachable = (project) => withoutDefensiveLines(project, coverage);
  const oldPaths = [...changes.values()].flatMap(({ movedFrom }) => movedFrom ?? []);
  const measuredBefore = findMeasured(readBase(SCOPE_FILE), oldPaths);
  return joinResults([
    ...projects.map(({ exclusions, defensive }) => ({ notes: [], failures: findReachedLines({ name: exclusions, defensive, coverage }) })),
    ...projects.map((project) => holdToFloors(project, coverage, floors)),
    ...projects.filter(({ isApp }) => !isApp).map((project) => judgeEachFile(project.name, reachable(project))),
    ...projects.filter(({ isApp }) => isApp).map((project) => judgeCriticalModules(project.name, project.critical, reachable(project))),
    ...(event === 'push'
      ? [{ notes: ['diff coverage: not run: the standard asks for it on a pull request'], failures: [] }]
      : projects.map((project) => holdChangesToMinimums(project, reachable(project), changes, measuredBefore))),
  ]);
}

/**
 * Takes the reason why the suites did not run, unless what changed says that they had to. A push to main
 * runs none when its pull request ran them on the same files.
 * @param {JudgedProject[]} projects
 * @param {string} reason
 * @param {CoverageInput} input
 * @returns {GateResult}
 */
function judgeReason(projects, reason, { event, changes }) {
  const changed = projects.flatMap(({ files }) => files).filter((file) => changes.has(file));
  return {
    notes: ['ratchet', 'critical modules', 'diff coverage'].map((gate) => `${gate}: not run: ${reason}`),
    failures: event === 'push' || changed.length === 0
      ? []
      : [`the suites had to run, because these measured files changed: ${changed.join(', ')}`],
  };
}

/**
 * @param {JudgedProject} project
 * @returns {string[]} what its registry leaves out of the figures, and the code in its fixtures
 */
function describeScope({ name, exclusionCount, exclusions, fixtureCode }) {
  return [
    `exclusions of ${name}: ${exclusionCount} listed in ${exclusions}`,
    ...(fixtureCode.length === 0 ? [] : [`code in the fixtures of ${name}, which nothing measures: ${fixtureCode.join(', ')}`]),
  ];
}

/**
 * Judges the coverage of a repository.
 * @param {Repository} repository
 * @param {CoverageInput} input
 * @returns {GateResult} what each gate measured, or why it did not run, and why the check fails
 */
export function checkCoverage(repository, input) {
  const { projects, unmeasured, problems } = loadProjects(repository);
  if (problems.length > 0) {
    return { notes: [], failures: problems };
  }
  const { noReport, changes, readBase } = input;
  const { floors, problems: floorProblems } = readFloors({
    name: FLOORS_NAME,
    text: repository.read(FLOORS_FILE),
    baseText: readBase(FLOORS_FILE),
    projects: projects.filter(({ isApp }) => isApp).map(({ name }) => name),
    measures: MEASURES,
  });
  return joinResults([
    { notes: projects.flatMap(describeScope), failures: floorProblems },
    noReport === undefined ? judgeReport(repository, projects, floors, input) : judgeReason(projects, noReport, input),
    judgeUnmeasuredCode({
      files: unmeasured,
      changes,
      read: (file) => /** @type {string} */ (repository.read(file)),
      // It reads there only the files that the base holds.
      readBase: (file) => /** @type {string} */ (readBase(file)),
    }),
  ]);
}
