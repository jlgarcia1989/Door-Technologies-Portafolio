// Reads the coverage report that Node.js writes in the LCOV format (design D4 of ci-pipeline): how often
// each line and each branch ran. It leaves out the totals of the report (LF, LH, BRF and BRH), because
// Node.js counts there as covered whatever an ignore comment hides.

/** Where the coverage run leaves its report and the gates find it, from the root of the repository. */
export const REPORT_FILE = 'artifacts/coverage/lcov.info';
const FILE = /^SF:(.+)$/;
const LINE_HITS = /^DA:(\d+),(\d+)$/;
const BRANCH_HITS = /^BRDA:(\d+),\d+,\d+,(\d+)$/;
const NOT_USED = /^(?:TN|FN|FNDA|FNF|FNH|BRF|BRH|LF|LH):/;
const END_OF_FILE = 'end_of_record';

/**
 * @typedef {object} FileCoverage
 * @property {Map<number, number>} lines line number -> how often it ran
 * @property {{ line: number, hits: number }[]} branches the line where each branch starts, and how often
 *   it ran. V8 lists the branches of the code that ran only, so a file that never loaded has none
 */

/** A coverage report that cannot be read. */
export class LcovError extends Error {}

/**
 * Adds one record to a file.
 * @param {string} record
 * @param {FileCoverage} coverage
 * @returns {boolean} whether it is the hits of a branch, or the first ones of a line
 */
function addHits(record, { lines, branches }) {
  const ofLine = LINE_HITS.exec(record);
  if (ofLine !== null) {
    const [line, hits] = ofLine.slice(1).map(Number);
    const isFirst = !lines.has(line);
    lines.set(line, hits);
    return isFirst;
  }
  const ofBranch = BRANCH_HITS.exec(record);
  if (ofBranch !== null) {
    const [line, hits] = ofBranch.slice(1).map(Number);
    branches.push({ line, hits });
  }
  return ofBranch !== null;
}

/**
 * @param {string} text
 * @returns {Map<string, FileCoverage>} the path of each file, with forward slashes -> its coverage
 * @throws {LcovError} when a record cannot be read, a file is listed twice or cut, or there is no file
 */
export function parseLcov(text) {
  /** @type {Map<string, FileCoverage>} */
  const report = new Map();
  /** @type {string | null} the file whose records follow */
  let current = null;
  for (const [index, record] of text.split(/\r?\n/).entries()) {
    const file = FILE.exec(record)?.[1].replaceAll('\\', '/');
    if (current === null && file !== undefined && !report.has(file)) {
      current = file;
      report.set(file, { lines: new Map(), branches: [] });
    } else if (current !== null && record === END_OF_FILE) {
      current = null;
    } else if (record !== '' && !NOT_USED.test(record)
      && (current === null || !addHits(record, /** @type {FileCoverage} */ (report.get(current))))) {
      throw new LcovError(`line ${index + 1} of the coverage report cannot be read: ${record}`);
    }
  }
  if (current !== null) {
    throw new LcovError(`the coverage report ends inside ${current}`);
  }
  if (report.size === 0) {
    throw new LcovError('the coverage report holds no file');
  }
  return report;
}
