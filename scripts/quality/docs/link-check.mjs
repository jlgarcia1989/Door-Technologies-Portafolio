// The command of the link check (design D9 of ci-pipeline): it reads every Markdown document of the work tree,
// on every run, because the links that a moved file or a changed heading breaks are in documents that the change
// did not touch.
//
// Usage: node link-check.mjs [absolute path of the repository root]
// Without a path it checks its own repository. It exits with 0 when the check passes, 1 when it fails and 2 when
// it cannot use the root.

import { printResult, runCommand } from '../trace/command-line.mjs';
import { checkLinks } from './link-rules.mjs';

const NAME = 'link check';

process.exitCode = runCommand({
  name: NAME,
  args: process.argv.slice(2),
  run: (repository) => printResult(NAME, checkLinks(repository)),
});
