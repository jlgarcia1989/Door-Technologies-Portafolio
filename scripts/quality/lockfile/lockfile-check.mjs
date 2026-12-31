// The command of the lockfile check (design D7 and D14 of ci-pipeline): it compares the lockfile of the work
// tree with the one of the base, and judges whether the upgrade of the named packages explains the difference.
// It runs by hand, in the session that upgrades them.
//
// Usage: node lockfile-check.mjs [absolute path of the repository root] --packages <name,name> [--base <commit>]
// Without a path it checks its own repository. The base is the one of the coverage check: locally it is
// origin/main unless --base names another, such as the parent of a stacked branch. It exits with 0 when the
// check passes, 1 when it fails and 2 when it cannot use the root, the names or the base.

import { findBase } from '../../ci/base-commit.mjs';
import { printResult, runCommand } from '../trace/command-line.mjs';
import { InputError } from '../trace/input-error.mjs';
import { readFileAt } from '../trace/trace-repository.mjs';
import { LOCKFILE } from './lockfile.mjs';
import { checkUpgrade } from './upgrade-rules.mjs';

const NAME = 'lockfile check';

/**
 * @param {string} [list] of names, with commas between them
 * @returns {string[]}
 * @throws {InputError} without a list, and for an empty name
 */
function readNames(list = '') {
  const names = list.split(',').map((name) => name.trim());
  if (names.includes('')) {
    throw new InputError('name the upgraded packages, as in --packages axios,qs');
  }
  return names;
}

process.exitCode = runCommand({
  name: NAME,
  args: process.argv.slice(2),
  options: ['packages', 'base'],
  run: (repository, repoRoot, { packages, base: localBase }) => {
    const named = readNames(packages);
    const { event, commit } = findBase(repoRoot, process.env, localBase);
    const result = checkUpgrade({ base: readFileAt(repoRoot, commit, LOCKFILE), current: repository.read(LOCKFILE), named });
    return printResult(NAME, result, `, compared with ${commit} (${event})`);
  },
});
