// The command line that the gates share (design D4 and D5 of ci-pipeline): at most one argument, the
// absolute path of the repository to read, and the exit code 2 for a root that cannot be used.

import { fileURLToPath } from 'node:url';
import { RootError, openRepository } from './trace-repository.mjs';

/** @typedef {import('./trace-repository.mjs').Repository} Repository */

/**
 * @param {object} command
 * @param {string} command.name what its error messages start with
 * @param {string[]} command.args without a path, it reads the repository that holds this file
 * @param {(repository: Repository, repoRoot: string) => number} command.run its body, which gives the
 *   exit code
 * @returns {number} the exit code: the one of the body, or 2 when it cannot use the root
 */
export function runCommand({ name, args, run }) {
  try {
    if (args.length > 1) {
      throw new RootError('give at most one argument, the absolute path of the repository root');
    }
    const repoRoot = args[0] ?? fileURLToPath(new URL('../../..', import.meta.url));
    return run(openRepository(repoRoot), repoRoot);
  } catch (error) {
    if (!(error instanceof RootError)) {
      throw error;
    }
    console.error(`${name}: ${error.message}`);
    return 2;
  }
}
