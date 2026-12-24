// The rules of the coverage check (design D4 of ci-pipeline): which gate runs, and on what. Each app is held
// to its floors, and what the change touched to the minimums of the diff coverage. The rule for the code
// that nothing measures needs no report, so it always runs.

import { readProjectFloors } from '../trace/floors.mjs';
import { readCodeCoverage } from './code-coverage.mjs';
import { FLOORS_NAME, judgeRatchet } from './coverage-ratchet.mjs';
import { loadScope } from './coverage-scope.mjs';
import { judgeDiffCoverage } from './diff-coverage.mjs';
import { MEASURES, measure, onlyLines } from './measurement.mjs';
import { judgeUnmeasuredCode } from './unmeasured-code.mjs';

const FLOORS_FILE = `scripts/quality/coverage/${FLOORS_NAME}`;

/** @typedef {import('../trace/trace-repository.mjs').Repository} Repository */
/** @typedef {import('./changed-lines.mjs').FileChange} FileChange */
/** @typedef {import('./coverage-ratchet.mjs').GateResult} GateResult */
/** @typedef {import('./coverage-scope.mjs').MeasuredProject} MeasuredProject */
/** @typedef {import('./lcov.mjs').FileCoverage} FileCoverage */

/**
 * @typedef {object} CoverageInput
 * @property {string | null} report the LCOV report, or null when there is none
 * @property {string} [noReport] why the suites did not run. Then the check does not look at the report
 * @property {import('../../ci/base-commit.mjs').Base['event']} event what started the run
 * @property {Map<string, FileChange>} changes what the files that can hold code changed since the base
 * @property {(file: string) => string} readBase gives the text that a file has in the base
 */

/**
 * @param {GateResult[]} results
 * @returns {GateResult}
 */
function joinResults(results) {
  return { notes: results.flatMap(({ notes }) => notes), failures: results.flatMap(({ failures }) => failures) };
}

/**
 * @param {Repository} repository
 * @param {MeasuredProject} project
 * @param {Map<string, FileCoverage>} coverage of the code of every measured file
 * @returns {GateResult}
 */
function holdToFloors(repository, { name, isApp, files }, coverage) {
  const measurement = measure(files.map((file) => /** @type {FileCoverage} */ (coverage.get(file))));
  const { floors, problems } = isApp
    ? readProjectFloors({ name: FLOORS_NAME, text: repository.read(FLOORS_FILE), project: name, measures: MEASURES })
    : { floors: null, problems: [] };
  return joinResults([{ notes: [], failures: problems }, judgeRatchet(name, measurement, floors)]);
}

/**
 * @param {MeasuredProject} project
 * @param {Map<string, FileCoverage>} coverage of the code of every measured file
 * @param {CoverageInput['changes']} changes
 * @returns {GateResult}
 */
function holdChangesToMinimums({ name, files }, coverage, changes) {
  const changed = files.filter((file) => changes.has(file)).map((file) => {
    const { added } = /** @type {FileChange} */ (changes.get(file));
    return /** @type {const} */ ([file, onlyLines(/** @type {FileCoverage} */ (coverage.get(file)), added)]);
  });
  return judgeDiffCoverage(name, new Map(changed));
}

/**
 * @param {Repository} repository
 * @param {MeasuredProject[]} projects
 * @param {CoverageInput} input
 * @returns {GateResult}
 */
function judgeReport(repository, projects, { report, event, changes }) {
  const texts = projects.flatMap(({ files }) => files)
    .map((file) => /** @type {const} */ ([file, /** @type {string} */ (repository.read(file))]));
  const { coverage, problems } = readCodeCoverage(new Map(texts), report);
  if (problems.length > 0) {
    return { notes: [], failures: problems };
  }
  return joinResults([
    ...projects.map((project) => holdToFloors(repository, project, coverage)),
    ...(event === 'push'
      ? [{ notes: ['diff coverage: not run: the standard asks for it on a pull request'], failures: [] }]
      : projects.map((project) => holdChangesToMinimums(project, coverage, changes))),
  ]);
}

/**
 * Takes the reason why the suites did not run, unless what changed says that they had to. A push to main
 * runs none when its pull request ran them on the same files.
 * @param {MeasuredProject[]} projects
 * @param {string} reason
 * @param {CoverageInput} input
 * @returns {GateResult}
 */
function judgeReason(projects, reason, { event, changes }) {
  const changed = projects.flatMap(({ files }) => files).filter((file) => changes.has(file));
  return {
    notes: ['ratchet', 'diff coverage'].map((gate) => `${gate}: not run: ${reason}`),
    failures: event === 'push' || changed.length === 0
      ? []
      : [`the suites had to run, because these measured files changed: ${changed.join(', ')}`],
  };
}

/**
 * Judges the coverage of a repository.
 * @param {Repository} repository
 * @param {CoverageInput} input
 * @returns {GateResult} what each gate measured, or why it did not run, and why the check fails
 */
export function checkCoverage(repository, input) {
  const { projects, unmeasured, problems } = loadScope(repository);
  if (problems.length > 0) {
    return { notes: [], failures: problems };
  }
  const { noReport, changes, readBase } = input;
  return joinResults([
    noReport === undefined ? judgeReport(repository, projects, input) : judgeReason(projects, noReport, input),
    judgeUnmeasuredCode({
      files: unmeasured, changes, read: (file) => /** @type {string} */ (repository.read(file)), readBase,
    }),
  ]);
}
