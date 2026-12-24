// Reads what `npm audit --json` printed (design D8 of ci-pipeline). Its report has an entry for each affected
// package. The causes of an entry, `via`, are advisories on that package, or the names of the packages that
// bring theirs. The gate counts each advisory once, and trusts no report that it cannot follow to the end.

import { isFilledString, isPlainObject } from '../trace/registry-file.mjs';

const REPORT_VERSION = 2;
const SEVERITIES = ['info', 'low', 'moderate', 'high', 'critical'];
const ADVISORY_PAGES = 'https://github.com/advisories/';
const ADVISORY_ID = /^GHSA(-[23456789cfghjmpqrvwx]{4}){3}$/;

/**
 * @typedef {object} Advisory
 * @property {string} package whose versions it names
 * @property {string} advisory its GHSA id
 * @property {string} severity
 */

/**
 * @typedef {object} Entry of a report
 * @property {string} name the affected package
 * @property {string[]} packages the ones that bring their advisories
 * @property {(Advisory | null)[]} advisories on the package itself, with null for each one that is unreadable
 */

/**
 * @param {unknown} value
 * @returns {value is string}
 */
export function isAdvisoryId(value) {
  return typeof value === 'string' && ADVISORY_ID.test(value);
}

/**
 * @param {{ package: string, advisory: string }} item an advisory, or an entry that accepts one
 * @returns {string} what tells it from any other, because one advisory can name several packages
 */
export function labelOf({ package: name, advisory }) {
  return `${name} ${advisory}`;
}

/**
 * @param {unknown} cause one that is no name
 * @returns {Advisory | null}
 */
function readAdvisory(cause) {
  const { name, url, severity } = isPlainObject(cause) ? cause : {};
  const advisory = isFilledString(url) && url.startsWith(ADVISORY_PAGES) ? url.slice(ADVISORY_PAGES.length) : null;
  const known = SEVERITIES.find((one) => one === severity);
  return isFilledString(name) && isAdvisoryId(advisory) && known !== undefined ? { package: name, advisory, severity: known } : null;
}

/**
 * @param {string} name
 * @param {unknown} entry
 * @returns {Entry}
 */
function readEntry(name, entry) {
  /** @type {unknown[]} */
  const causes = isPlainObject(entry) && Array.isArray(entry.via) ? entry.via : [];
  return {
    name,
    packages: causes.filter((cause) => typeof cause === 'string'),
    advisories: causes.filter((cause) => typeof cause !== 'string').map(readAdvisory),
  };
}

/**
 * @param {Entry[]} entries
 * @returns {string[]} the packages whose entry leads to no advisory, neither on them nor through others
 */
function withoutAdvisory(entries) {
  const explained = new Set(entries.filter(({ advisories }) => advisories.length > 0).map(({ name }) => name));
  let left = entries.filter(({ name }) => !explained.has(name));
  let found = left;
  while (found.length > 0) {
    found = left.filter(({ packages }) => packages.some((name) => explained.has(name)));
    found.forEach(({ name }) => explained.add(name));
    left = left.filter(({ name }) => !explained.has(name));
  }
  return left.map(({ name }) => name);
}

/**
 * @param {string} text
 * @returns {{ advisories: Advisory[], problems: string[] }} no advisory when there is a problem
 */
export function readAuditReport(text) {
  /** @param {string} problem */
  const unreadable = (problem) => ({ advisories: [], problems: [problem] });
  let report;
  try {
    report = JSON.parse(text);
  } catch {
    return unreadable('its output is not JSON');
  }
  // When npm fails, it prints an object with its error instead.
  if (!isPlainObject(report) || report.auditReportVersion !== REPORT_VERSION || !isPlainObject(report.vulnerabilities)) {
    return unreadable(`its output is no audit report of version ${REPORT_VERSION}`);
  }
  const entries = Object.entries(report.vulnerabilities).map(([name, entry]) => readEntry(name, entry));
  const problems = [
    ...entries.filter(({ advisories }) => advisories.includes(null))
      .map(({ name }) => `its entry of ${name} holds an advisory without its package, GHSA id or severity`),
    ...withoutAdvisory(entries).map((name) => `its entry of ${name} leads to no advisory`),
  ];
  const advisories = /** @type {Advisory[]} */ (problems.length > 0 ? [] : entries.flatMap((entry) => entry.advisories));
  // Npm repeats an advisory for each range of versions that it names.
  return { advisories: [...new Map(advisories.map((advisory) => [labelOf(advisory), advisory])).values()], problems };
}
