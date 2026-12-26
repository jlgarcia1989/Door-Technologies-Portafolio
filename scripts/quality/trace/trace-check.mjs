// The command line of the trace check (design D5 of ci-pipeline): it traces a repository, writes the
// reports and prints the outcome.
//
// Usage: node trace-check.mjs [absolute path of the repository root] [--base <commit>]
// Without a path it checks its own repository. No floor may be under the one of the base, which the event
// names in CI (design D14). Locally it is origin/main unless --base names another, such as the parent of a
// stacked branch. It exits with 0 when the check passes, 1 when it fails and 2 when it cannot use the root, an
// option or the base.

import { findBase } from '../../ci/base-commit.mjs';
import { runCommand } from './command-line.mjs';
import { NOTHING_MEASURED, writeReports } from './trace-report.mjs';
import { readFileAt } from './trace-repository.mjs';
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
  options: ['base'],
  run: (repository, repoRoot, { base: localBase }) => {
    const { commit } = findBase(repoRoot, process.env, localBase);
    const report = checkTrace(repository, { now: new Date(), readBase: (file) => readFileAt(repoRoot, commit, file) });
    const { markdownPath, jsonPath } = writeReports({ repoRoot, report, summaryPath: process.env.GITHUB_STEP_SUMMARY });
    console.log(outcome(report));
    console.log(`Reports: ${markdownPath} and ${jsonPath}`);
    report.failures.forEach((failure) => console.error(`- ${failure}`));
    return report.passed ? 0 : 1;
  },
});
