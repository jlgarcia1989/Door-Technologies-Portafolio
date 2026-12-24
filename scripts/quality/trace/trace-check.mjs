// The command line of the trace check (design D5 of ci-pipeline): it traces a repository, writes the
// reports and prints the outcome.
//
// Usage: node trace-check.mjs [absolute path of the repository root]
// Without a path it checks its own repository. It exits with 0 when the check passes, 1 when it
// fails and 2 when it cannot use the root.

import { runCommand } from './command-line.mjs';
import { NOTHING_MEASURED, writeReports } from './trace-report.mjs';
import { checkTrace } from './trace-rules.mjs';

/** @typedef {import('./trace-report.mjs').Total} Total */
/** @typedef {import('./trace-report.mjs').TraceReport} TraceReport */

/**
 * @param {TraceReport} report
 * @returns {string} the outcome in one line
 */
function outcome({ passed, totals }) {
  /** @param {Total} total */
  const count = ({ covered, total, percent }) => `${covered} of ${total} (${percent} %)`;
  const measured = totals === null
    ? NOTHING_MEASURED
    : `Requirements ${count(totals.requirements)}, scenarios ${count(totals.scenarios)}.`;
  return `trace check: ${passed ? 'pass' : 'fail'}. ${measured}`;
}

process.exitCode = runCommand({
  name: 'trace check',
  args: process.argv.slice(2),
  run: (repository, repoRoot) => {
    const report = checkTrace(repository, new Date());
    const { markdownPath, jsonPath } = writeReports({ repoRoot, report, summaryPath: process.env.GITHUB_STEP_SUMMARY });
    console.log(outcome(report));
    console.log(`Reports: ${markdownPath} and ${jsonPath}`);
    report.failures.forEach((failure) => console.error(`- ${failure}`));
    return report.passed ? 0 : 1;
  },
});
