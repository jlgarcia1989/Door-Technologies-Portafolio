// Runs the suites as npm test does, measures what the coverage scope lists, and leaves the LCOV report
// for the gates (design D4 of ci-pipeline). It is the npm script `test:coverage`.
//
// Usage: node run-coverage.mjs [absolute path of the repository root]
// Without a path it runs the suites of its own repository. It exits with the exit code of the suites,
// with 1 when the scope has a problem, and with 2 when it cannot use the root.

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { runCommand } from '../trace/command-line.mjs';
import { loadScope } from './coverage-scope.mjs';
import { REPORT_FILE } from './lcov.mjs';
import { coverageArguments } from './test-command.mjs';

const NAME = 'coverage run';

process.exitCode = runCommand({
  name: NAME,
  args: process.argv.slice(2),
  run: (repository, repoRoot) => {
    const reportPath = path.join(repoRoot, REPORT_FILE);
    // A run that stops early must not leave the gates an earlier report.
    fs.rmSync(reportPath, { force: true });
    const { projects, problems } = loadScope(repository);
    if (problems.length > 0) {
      problems.forEach((problem) => console.error(`${NAME}: ${problem}`));
      return 1;
    }
    fs.mkdirSync(path.dirname(reportPath), { recursive: true });
    const { status, signal, error } = spawnSync(process.execPath, coverageArguments(projects, REPORT_FILE), {
      cwd: repoRoot,
      stdio: 'inherit',
    });
    if (status === null) {
      console.error(`${NAME}: the suites did not end by themselves: ${error?.message ?? signal}`);
    }
    return status ?? 1;
  },
});
