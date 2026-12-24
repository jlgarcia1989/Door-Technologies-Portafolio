// The command line of the trace check (design D5 of ci-pipeline): it traces a repository, writes the
// reports and prints the outcome.
//
// Usage: node trace-check.mjs [absolute path of the repository root]
// Without a path it checks its own repository. It exits with 0 when the check passes, 1 when it
// fails and 2 when it cannot use the root.

import { fileURLToPath } from 'node:url';
import { NOTHING_MEASURED, writeReports } from './trace-report.mjs';
import { RootError, openRepository } from './trace-repository.mjs';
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

/**
 * @param {string[]} args
 * @param {string | undefined} summaryPath the summary file of the CI job
 * @returns {number} the exit code
 */
function main(args, summaryPath) {
  try {
    if (args.length > 1) {
      throw new RootError('give at most one argument, the absolute path of the repository root');
    }
    const repoRoot = args[0] ?? fileURLToPath(new URL('../../..', import.meta.url));
    const report = checkTrace(openRepository(repoRoot), new Date());
    const { markdownPath, jsonPath } = writeReports({ repoRoot, report, summaryPath });
    console.log(outcome(report));
    console.log(`Reports: ${markdownPath} and ${jsonPath}`);
    report.failures.forEach((failure) => console.error(`- ${failure}`));
    return report.passed ? 0 : 1;
  } catch (error) {
    if (!(error instanceof RootError)) {
      throw error;
    }
    console.error(`trace check: ${error.message}`);
    return 2;
  }
}

process.exitCode = main(process.argv.slice(2), process.env.GITHUB_STEP_SUMMARY);
