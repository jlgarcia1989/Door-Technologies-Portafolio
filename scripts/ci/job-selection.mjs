// Whether a change runs the job of the app (design D6 of ci-pipeline). The rule lists what does not run it,
// so a path that nobody thought of does. A list of what runs it would fail in silence: a change of a file
// that it lacks would run no suite.

import { runGit } from '../quality/trace/git-command.mjs';

/** @typedef {import('./base-commit.mjs').Base} Base */

/** What no suite reads and no page shows. The gates that read these files run in every run of the workflow. */
const OUTSIDE_THE_APP = [
  /^(?:docs|openspec|ai-specs|\.agents|\.claude)\//,
  /^[^/]+\.md$/,
  /^LICENSE$/,
  /^\.github\/(?:dependabot\.yml|pull_request_template\.md)$/,
];

/**
 * @param {string} repoRoot
 * @param {string} base the commit to compare with
 * @returns {string[]} the paths that differ between the base and HEAD, with both paths of a file that moved
 */
export function changedPaths(repoRoot, base) {
  // A plumbing command, because the settings of the user change what `git diff` writes.
  const printed = runGit(repoRoot, ['diff-tree', '-r', '-z', '--name-only', base, 'HEAD']);
  return printed.split('\0').filter((file) => file !== '');
}

/**
 * @param {string} file its path
 * @returns {boolean} whether a change of it can change what a suite finds or what a page shows
 */
export function isOfTheApp(file) {
  return !OUTSIDE_THE_APP.some((pattern) => pattern.test(file));
}

/**
 * @param {object} run
 * @param {Base['event']} run.event what started it
 * @param {boolean} run.isVerified whether it is a push of what a pull request already proved
 * @param {string[]} run.paths the paths that changed
 * @returns {boolean} whether the job of the app runs
 */
export function selectsLanding({ event, isVerified, paths }) {
  switch (event) {
    case 'workflow_dispatch':
      return true;
    case 'push':
      return !isVerified;
    default:
      return paths.some(isOfTheApp);
  }
}
