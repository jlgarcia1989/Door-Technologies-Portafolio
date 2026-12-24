// The command line of the coverage check (design D4 of ci-pipeline): it judges the report that the
// coverage run left, and prints what each project measures.
//
// Usage: node coverage-check.mjs [absolute path of the repository root]
// Without a path it checks its own repository. It exits with 0 when the check passes, 1 when it fails
// and 2 when it cannot use the root.

import fs from 'node:fs';
import path from 'node:path';
import { runCommand } from '../trace/command-line.mjs';
import { MEASURES, describeCount } from './coverage-ratchet.mjs';
import { checkCoverage } from './coverage-rules.mjs';
import { REPORT_FILE } from './lcov.mjs';

/**
 * @param {import('./coverage-rules.mjs').ProjectResult} project
 * @returns {string[]} one line for what it measures of its lines, and one for its branches
 */
function describeProject({ name, measurement, floors }) {
  return MEASURES.map((measure) => (
    `${describeCount(name, measure, measurement[measure])}, ${floors === null ? 'no floor' : `floor ${floors[measure]} %`}`));
}

process.exitCode = runCommand({
  name: 'coverage check',
  args: process.argv.slice(2),
  run: (repository, repoRoot) => {
    // Git ignores the report, so it is no file of the repository.
    const reportPath = path.join(repoRoot, REPORT_FILE);
    const report = fs.existsSync(reportPath) ? fs.readFileSync(reportPath, 'utf8') : null;
    const { failures, projects } = checkCoverage(repository, report);
    console.log(`coverage check: ${failures.length === 0 ? 'pass' : 'fail'}.`);
    projects.flatMap(describeProject).forEach((line) => console.log(line));
    failures.forEach((failure) => console.error(`- ${failure}`));
    return failures.length === 0 ? 0 : 1;
  },
});
