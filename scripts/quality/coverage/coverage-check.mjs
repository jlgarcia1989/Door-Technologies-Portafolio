// The command line of the coverage check (design D4 of ci-pipeline): it judges the report that the
// coverage run left and what changed since the base, and prints what each gate measured.
//
// Usage: node coverage-check.mjs [absolute path of the repository root] [--base <commit>]
//   [--no-report <reason>]
// Without a path it checks its own repository. In CI the event names the base (design D14). Locally it is
// origin/main unless --base names another, such as the parent of a stacked branch. --no-report says why the
// suites did not run. It exits with 0 when the check passes, 1 when it fails and 2 when it cannot use the
// root, an option or the base.

import fs from 'node:fs';
import path from 'node:path';
import { findBase } from '../../ci/base-commit.mjs';
import { printResult, runCommand } from '../trace/command-line.mjs';
import { readFileAt } from '../trace/trace-repository.mjs';
import { changedFiles } from './changed-lines.mjs';
import { checkCoverage } from './coverage-rules.mjs';
import { CODE_EXTENSIONS } from './coverage-scope.mjs';
import { REPORT_FILE } from './lcov.mjs';

const NAME = 'coverage check';

process.exitCode = runCommand({
  name: NAME,
  args: process.argv.slice(2),
  options: ['base', 'no-report'],
  run: (repository, repoRoot, { base: localBase, 'no-report': noReport }) => {
    const { event, commit } = findBase(repoRoot, process.env, localBase);
    // Git ignores the report, so it is no file of the repository.
    const reportPath = path.join(repoRoot, REPORT_FILE);
    const result = checkCoverage(repository, {
      report: fs.existsSync(reportPath) ? fs.readFileSync(reportPath, 'utf8') : null,
      noReport,
      event,
      changes: changedFiles(repoRoot, commit, CODE_EXTENSIONS),
      readBase: (file) => /** @type {string} */ (readFileAt(repoRoot, commit, file)),
    });
    return printResult(NAME, result, `, compared with ${commit} (${event})`);
  },
});
