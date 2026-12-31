// Writes the report of the trace check: JSON for tools and Markdown for people, in the ignored
// artifacts/trace/ folder, and the Markdown also in the summary of the CI job.

import fs from 'node:fs';
import path from 'node:path';

const REPORTS_FOLDER = 'artifacts/trace';
export const NOTHING_MEASURED = 'The release scope is invalid, so no coverage is measured.';

/**
 * @typedef {{ covered: number, total: number, percent: number, floor: number | null }} Total the
 *   percentage is cut, not rounded, to two decimals; the floor is null when none could be read
 */

/**
 * @typedef {object} TracedScenario
 * @property {string} key
 * @property {string} title
 * @property {boolean} covered
 * @property {string[]} tests the `file:line` of each tag that names it
 * @property {string[]} manual the manual cases whose valid mark names it
 */

/**
 * @typedef {TracedScenario & { source: string, scenarios: TracedScenario[] }} TracedRequirement
 */

/**
 * @typedef {object} OutOfScopeChange
 * @property {string} change
 * @property {string} reason
 * @property {{ key: string, title: string, scenarios: { key: string, title: string }[] }[]} requirements
 */

/**
 * @typedef {object} TraceReport
 * @property {'ratchet'} mode
 * @property {string} generatedAt an ISO date and time
 * @property {boolean} passed
 * @property {string[]} failures
 * @property {{ requirements: Total, scenarios: Total } | null} totals null when nothing was measured
 * @property {TracedRequirement[]} requirements those in scope, in key order
 * @property {OutOfScopeChange[]} outOfScope listed, and never counted
 */

/**
 * @param {string} text
 * @returns {string} the text on one line
 */
function onOneLine(text) {
  return text.replace(/\s+/g, ' ').trim();
}

/**
 * @param {string} name
 * @param {Total} total
 * @returns {string}
 */
function totalRow(name, { covered, total, percent, floor }) {
  return `| ${name} | ${covered} | ${total} | ${percent} % | ${floor === null ? 'none' : `${floor} %`} |`;
}

/**
 * @param {TracedScenario} entry
 * @returns {string}
 */
function entryRow({ key, covered, tests, manual }) {
  const sources = [...tests.map((test) => `\`${test}\``), ...manual.map((id) => `manual case ${id}`)];
  const withoutSource = covered ? 'all of its scenarios' : 'nothing yet';
  const coveredBy = sources.length > 0 ? sources.join(', ') : withoutSource;
  return `| \`${key}\` | ${covered ? 'covered' : 'not covered'} | ${onOneLine(coveredBy).replaceAll('|', '\\|')} |`;
}

/**
 * @param {OutOfScopeChange} entry
 * @returns {string}
 */
function outOfScopeItem({ change, reason, requirements }) {
  const keys = requirements.flatMap(({ key, scenarios }) => [key, ...scenarios.map((scenario) => scenario.key)]);
  return `- \`${change}\` (${onOneLine(reason)}): ${keys.map((key) => `\`${key}\``).join(', ') || 'no requirement'}`;
}

/**
 * @param {string} title
 * @param {string[]} lines
 * @returns {string[]} the section, or nothing when it has no line
 */
function section(title, lines) {
  return lines.length > 0 ? [`## ${title}`, '', ...lines, ''] : [];
}

/**
 * @param {TraceReport} report
 * @returns {string} the report as Markdown
 */
function renderMarkdown({ mode, generatedAt, passed, failures, totals, requirements, outOfScope }) {
  const measured = totals === null ? [NOTHING_MEASURED] : [
    '| | Covered | In scope | Percentage | Floor |',
    '|---|---|---|---|---|',
    totalRow('Requirements', totals.requirements),
    totalRow('Scenarios', totals.scenarios),
  ];
  const rows = requirements.flatMap((requirement) => [requirement, ...requirement.scenarios]).map(entryRow);
  const lines = [
    `# Trace check: ${passed ? 'pass' : 'fail'}`,
    '',
    `Mode: ${mode}. Written on ${generatedAt}.`,
    '',
    ...section('Failures', failures.map((failure) => `- ${onOneLine(failure)}`)),
    ...section('Coverage', measured),
    ...section('In scope', rows.length > 0 ? ['| Key | Status | Covered by |', '|---|---|---|', ...rows] : []),
    ...section('Out of scope, never counted', outOfScope.map(outOfScopeItem)),
  ];
  return `${lines.join('\n').trimEnd()}\n`;
}

/**
 * Writes the report as artifacts/trace/<date>.md and .json, where the date is the report's own in UTC.
 * @param {{ repoRoot: string, report: TraceReport, summaryPath?: string }} options the summary file of
 *   the CI job gets the Markdown too, after what it already holds
 * @returns {{ markdownPath: string, jsonPath: string }} the paths from the root of the repository
 */
export function writeReports({ repoRoot, report, summaryPath }) {
  const name = `${REPORTS_FOLDER}/${report.generatedAt.slice(0, 'YYYY-MM-DD'.length)}`;
  const written = { markdownPath: `${name}.md`, jsonPath: `${name}.json` };
  const markdown = renderMarkdown(report);
  fs.mkdirSync(path.join(repoRoot, REPORTS_FOLDER), { recursive: true });
  fs.writeFileSync(path.join(repoRoot, written.markdownPath), markdown);
  fs.writeFileSync(path.join(repoRoot, written.jsonPath), `${JSON.stringify(report, null, 2)}\n`);
  if (summaryPath) {
    fs.appendFileSync(summaryPath, markdown);
  }
  return written;
}
