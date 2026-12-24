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
import { runCommand } from '../trace/command-line.mjs';
import { changedFiles, readFileAt } from './changed-lines.mjs';
import { checkCoverage } from './coverage-rules.mjs';
import { CODE_EXTENSIONS } from './coverage-scope.mjs';
import { REPORT_FILE } from './lcov.mjs';

process.exitCode = runCommand({
  name: 'coverage check',
  args: process.argv.slice(2),
  options: ['base', 'no-report'],
  run: (repository, repoRoot, { base: localBase, 'no-report': noReport }) => {
    const { event, commit } = findBase(repoRoot, process.env, localBase);
    // Git ignores the report, so it is no file of the repository.
    const reportPath = path.join(repoRoot, REPORT_FILE);
    const { notes, failures } = checkCoverage(repository, {
      report: fs.existsSync(reportPath) ? fs.readFileSync(reportPath, 'utf8') : null,
      noReport,
      event,
      changes: changedFiles(repoRoot, commit, CODE_EXTENSIONS),
      readBase: (file) => readFileAt(repoRoot, commit, file),
    });
    console.log(`coverage check: ${failures.length === 0 ? 'pass' : 'fail'}, compared with ${commit} (${event}).`);
    notes.forEach((note) => console.log(note));
    failures.forEach((failure) => console.error(`- ${failure}`));
    return failures.length === 0 ? 0 : 1;
  },
});
