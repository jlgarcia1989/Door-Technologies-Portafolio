// The rules of the coverage check (design D4 of ci-pipeline). First the report must fit the source files
// that the scope measures; then each app is held to its floors.

import { readProjectFloors } from '../trace/floors.mjs';
import { FLOORS_NAME, MEASURES, measure, ratchetProblems } from './coverage-ratchet.mjs';
import { loadScope } from './coverage-scope.mjs';
import { LcovError, REPORT_FILE, parseLcov } from './lcov.mjs';

const FLOORS_FILE = `scripts/quality/coverage/${FLOORS_NAME}`;

/** @typedef {import('../trace/trace-repository.mjs').Repository} Repository */
/** @typedef {import('./coverage-ratchet.mjs').CoverageFloors} CoverageFloors */
/** @typedef {import('./coverage-ratchet.mjs').Measurement} Measurement */
/** @typedef {import('./lcov.mjs').FileCoverage} FileCoverage */

/**
 * @typedef {object} ProjectResult
 * @property {string} name
 * @property {Measurement} measurement
 * @property {CoverageFloors | null} floors null for a project that is no app, and for an app without
 *   valid floors
 */

/**
 * @param {string | null} text null when there is no report
 * @returns {{ report: Map<string, FileCoverage>, problems: string[] }}
 */
function readReport(text) {
  /** @param {string} problem */
  const unusable = (problem) => ({ report: new Map(), problems: [problem] });
  if (text === null) {
    return unusable(`${REPORT_FILE} is missing: npm run test:coverage writes it`);
  }
  try {
    return { report: parseLcov(text), problems: [] };
  } catch (error) {
    if (!(error instanceof LcovError)) {
      throw error;
    }
    return unusable(error.message);
  }
}

/**
 * @param {string} text
 * @returns {number} its lines as Node.js reports them: a last line end starts no other line, and an empty
 *   file has one
 */
function countLines(text) {
  return text.replace(/\n$/, '').split('\n').length;
}

/**
 * Node.js reports every line of a file, blank ones and comments included, except those that an ignore
 * comment hides.
 * @param {string} file
 * @param {string} text
 * @param {FileCoverage | undefined} coverage
 * @returns {string[]} why the report says nothing reliable about the file
 */
function fitProblems(file, text, coverage) {
  if (coverage === undefined) {
    return [`the coverage report leaves out ${file}`];
  }
  const [reported, count] = [coverage.lines.size, countLines(text)];
  const reason = 'the file changed since npm run test:coverage, or an ignore comment hides lines';
  return reported === count ? [] : [`the coverage report holds ${reported} lines of ${file}, which has ${count}: ${reason}`];
}

/**
 * Judges the coverage report of a repository.
 * @param {Repository} repository
 * @param {string | null} reportText the LCOV report, or null when there is none
 * @returns {{ failures: string[], projects: ProjectResult[] }} no project when the scope or the report
 *   cannot be trusted
 */
export function checkCoverage(repository, reportText) {
  const scope = loadScope(repository);
  if (scope.problems.length > 0) {
    return { failures: scope.problems, projects: [] };
  }
  const { report, problems } = readReport(reportText);
  if (problems.length > 0) {
    return { failures: problems, projects: [] };
  }
  const misfits = scope.projects.flatMap(({ files }) => files)
    .flatMap((file) => fitProblems(file, /** @type {string} */ (repository.read(file)), report.get(file)));
  if (misfits.length > 0) {
    return { failures: misfits, projects: [] };
  }
  /** @type {string[]} */
  const failures = [];
  const projects = scope.projects.map(({ name, isApp, files }) => {
    const measurement = measure(files.map((file) => /** @type {FileCoverage} */ (report.get(file))));
    if (!isApp) {
      return { name, measurement, floors: null };
    }
    const { floors, problems: floorProblems } = readProjectFloors({
      name: FLOORS_NAME, text: repository.read(FLOORS_FILE), project: name, measures: MEASURES,
    });
    failures.push(...floorProblems, ...(floors === null ? [] : ratchetProblems(name, measurement, floors)));
    return { name, measurement, floors };
  });
  return { failures, projects };
}
