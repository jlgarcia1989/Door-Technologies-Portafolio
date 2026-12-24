// The coverage of the code of each file (design D4 of ci-pipeline). It comes from a report that fits the
// files: one that leaves out a file or a line says nothing reliable, so no gate compares anything then.

import { codeLines } from './code-lines.mjs';
import { LcovError, REPORT_FILE, parseLcov } from './lcov.mjs';
import { onlyLines } from './measurement.mjs';

/** @typedef {import('./lcov.mjs').FileCoverage} FileCoverage */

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
 * @param {Map<string, string>} texts the path of each measured file -> its text
 * @param {string | null} reportText the LCOV report, or null when there is none
 * @returns {{ coverage: Map<string, FileCoverage>, problems: string[] }} the path of each of those files ->
 *   the coverage of its lines that hold code. There is none when there is a problem
 */
export function readCodeCoverage(texts, reportText) {
  const { report, problems } = readReport(reportText);
  const files = [...texts];
  const found = problems.length > 0 ? problems : files.flatMap(([file, text]) => fitProblems(file, text, report.get(file)));
  if (found.length > 0) {
    return { coverage: new Map(), problems: found };
  }
  const coverage = files.map(([file, text]) => (
    /** @type {const} */ ([file, onlyLines(/** @type {FileCoverage} */ (report.get(file)), codeLines(text))])));
  return { coverage: new Map(coverage), problems };
}
