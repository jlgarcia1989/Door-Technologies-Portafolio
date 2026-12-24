// How the gates run git (design D4 and D5 of ci-pipeline): in the given folder, whatever the environment
// says. Git gives its hooks variables that name their repository, such as GIT_DIR. Without this rule, a
// gate that a hook starts would read that repository in the place of the given one.

import { execFileSync } from 'node:child_process';

const BUFFER_BYTES = 64 * 1024 * 1024;

/**
 * @param {string} folder
 * @param {string[]} args
 * @returns {string} what git printed
 * @throws {Error} when git ends with an error code, or cannot start
 */
export function runGit(folder, args) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_')));
  return execFileSync('git', args, { cwd: folder, env, encoding: 'utf8', stdio: 'pipe', maxBuffer: BUFFER_BYTES });
}

/**
 * Asks git something that it may answer with an error code, such as whether it knows a commit.
 * @param {string} folder
 * @param {string[]} args
 * @returns {string | null} what git printed, or null when it ended with an error code
 * @throws {Error} when git cannot start
 */
export function askGit(folder, args) {
  try {
    return runGit(folder, args);
  } catch (error) {
    if (typeof /** @type {{ status?: unknown }} */ (error).status !== 'number') {
      throw error;
    }
    return null;
  }
}
