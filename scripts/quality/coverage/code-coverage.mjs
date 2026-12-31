// The coverage of the code of each file (design D4 of ci-pipeline). It comes from a report that fits the
// files: one that leaves out a file or a line says nothing reliable, so no gate compares anything then.

import { codeLines } from './code-lines.mjs';
import { reportedLines } from './ignore-comments.mjs';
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
 * @param {string} file
 * @param {string} text
 * @param {FileCoverage | undefined} coverage
 * @returns {string[]} why the report says nothing reliable about the file
 */
function fitProblems(file, text, coverage) {
  if (coverage === undefined) {
    return [`the coverage report leaves out ${file}`];
  }
  return reportedLines(text).symmetricDifference(coverage.lines).size === 0
    ? []
    : [`the coverage report does not hold the lines that ${file} has now: run npm run test:coverage again`];
}

/**
 * @param {Map<string, string>} texts the path of each measured file -> its text
 * @param {string | null} reportText the LCOV report, or null when there is none
 * @returns {{ coverage: Map<string, FileCoverage>, problems: string[] }} the path of each of those files ->
 *   the coverage of its lines that hold code, without those that an ignore comment hides. There is none when
 *   there is a problem
 */
export function readCodeCoverage(texts, reportText) {
  const { report, problems } = readReport(reportText);
  const files = [...texts];
  const found = problems.length > 0 ? problems : files.flatMap(([file, text]) => fitProblems(file, text, report.get(file)));
  if (found.length > 0) {
    return { coverage: new Map(), problems: found };
  }
  const coverage = files.map(([file, text]) => (/** @type {const} */ ([
    // A branch that starts on a hidden line is in the report all the same.
    file, onlyLines(/** @type {FileCoverage} */ (report.get(file)), codeLines(text).intersection(reportedLines(text))),
  ])));
  return { coverage: new Map(coverage), problems };
}
