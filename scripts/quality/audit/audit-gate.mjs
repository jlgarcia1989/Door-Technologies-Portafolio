// The command of the audit gate (design D8 of ci-pipeline): it asks npm for the advisories of the locked
// packages, and compares them with those that the owner accepted. It is the npm script `audit:gate`.
//
// Usage: npm run audit:gate [-- <absolute path of the repository root>]
// Without a path it audits its own repository. It asks npm nothing, and fails, when the repository has a file that
// changes what npm does. It exits with 0 when the gate passes, 1 when it fails and 2 when it cannot use the root or
// does not know where npm is.

import { InputError } from '../trace/input-error.mjs';
import { printResult, runCommand } from '../trace/command-line.mjs';
import { dayOf } from '../trace/registry-file.mjs';
import { BASELINE_FILE } from './audit-baseline.mjs';
import { checkAudit } from './audit-rules.mjs';
import { runNpmAudit } from './npm-audit.mjs';
import { npmFileFailures } from './npm-files.mjs';

const NAME = 'audit gate';

process.exitCode = runCommand({
  name: NAME,
  args: process.argv.slice(2),
  run: (repository, repoRoot) => {
    const npmCli = process.env.npm_execpath;
    if (npmCli === undefined) {
      throw new InputError('run it with npm run audit:gate, because npm tells its scripts where npm is');
    }
    const misleading = npmFileFailures(repository.files);
    if (misleading.length > 0) {
      return printResult(NAME, { notes: [], failures: misleading });
    }
    return printResult(NAME, checkAudit({
      all: runNpmAudit(npmCli, repoRoot, 'all'),
      runtime: runNpmAudit(npmCli, repoRoot, 'runtime'),
      baseline: repository.read(BASELINE_FILE),
      today: dayOf(new Date()),
    }));
  },
});
