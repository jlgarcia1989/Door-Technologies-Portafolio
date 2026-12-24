// The commit that a change is compared with (design D14 of ci-pipeline). The job selection, the diff gates,
// the link check of the changed documents and the analyzer licence check share this rule. It reads no
// environment itself: its callers pass what they read from theirs. It never guesses: without a base that
// it can prove, it throws, because a comparison with the wrong commit could pass a gate in silence.

import { askGit, runGit } from '../quality/trace/git-command.mjs';
import { InputError } from '../quality/trace/input-error.mjs';

// The full name, because a tag called origin/main would come before the branch.
const ORIGIN_MAIN = 'refs/remotes/origin/main';
const FULL_SHA = /^(?!0{40}$)[0-9a-f]{40}$/;

/**
 * @typedef {object} RunEnvironment the variables of a run that tell its base
 * @property {string} [GITHUB_ACTIONS] `true` in CI
 * @property {string} [GITHUB_SHA] on a pull request, the test merge commit: the pull request's head, merged
 *   into the tip of its base branch
 * @property {string} [EVENT_NAME] what started the run
 * @property {string} [PR_BASE_SHA] on a pull request, a tip of its base branch, which can be an old one
 * @property {string} [PUSH_BEFORE_SHA] on a push, the tip of the branch before it
 */

/** @typedef {{ event: 'pull_request' | 'push' | 'workflow_dispatch' | 'local', commit: string }} Base */

/** The base of a run cannot be told. */
export class BaseError extends InputError {}

/**
 * @param {string} folder
 * @param {string} revision
 * @param {string} subject how the message names the revision
 * @returns {string} the full SHA of its commit
 */
function commitOf(folder, revision, subject) {
  const commit = askGit(folder, ['rev-parse', '--verify', '--quiet', '--end-of-options', `${revision}^{commit}`]);
  if (commit === null) {
    throw new BaseError(`${subject} names no commit of this clone`);
  }
  return commit.trim();
}

/**
 * @param {string} folder
 * @param {string} revision
 * @param {string} subject
 * @returns {string} the merge base of the revision and HEAD, so the commits that HEAD has not merged are no
 *   change of it
 */
function mergeBaseWithHead(folder, revision, subject) {
  const mergeBase = askGit(folder, ['merge-base', commitOf(folder, revision, subject), 'HEAD']);
  if (mergeBase === null) {
    throw new BaseError(`${subject} has no merge base with HEAD`);
  }
  return mergeBase.trim();
}

/**
 * @param {string} subject the event and the variable, with its value
 * @param {string} sha
 * @returns {string} the SHA
 */
function fullSha(subject, sha) {
  if (!FULL_SHA.test(sha)) {
    throw new BaseError(`${subject} is not the full SHA of a commit`);
  }
  return sha;
}

/**
 * On a pull request, the default checkout takes the test merge commit, whose first parent is the tip of
 * the base branch that GitHub merged. The event can name an older tip, and from that one the commits in
 * between would count as changes of the pull request.
 * @param {string} folder
 * @param {RunEnvironment} environment
 * @returns {string}
 */
function baseOfPullRequest(folder, { GITHUB_SHA = '', PR_BASE_SHA = '' }) {
  const named = `pull_request: PR_BASE_SHA "${PR_BASE_SHA}"`;
  const eventBase = commitOf(folder, fullSha(named, PR_BASE_SHA), named);
  const [head, ...parents] = runGit(folder, ['rev-list', '--parents', '--max-count=1', 'HEAD']).trim().split(' ');
  const merge = `pull_request: GITHUB_SHA "${GITHUB_SHA}"`;
  if (head !== GITHUB_SHA) {
    throw new BaseError(`${merge} is not HEAD, and every job must check out the test merge commit`);
  }
  if (parents.length !== 2) {
    throw new BaseError(`${merge} has ${parents.length} parent${parents.length === 1 ? '' : 's'}, and a test merge commit has 2`);
  }
  const [tip] = parents;
  if (askGit(folder, ['merge-base', '--is-ancestor', eventBase, tip]) === null) {
    throw new BaseError(`${named} is not in the history of ${tip}, the base that GitHub merged`);
  }
  return tip;
}

/**
 * @param {string} folder the root of the repository
 * @param {RunEnvironment} environment
 * @param {string} [localBase] the commit that a local run compares with, in the place of origin/main. A
 *   stacked branch names its parent's branch
 * @returns {Base} what started the run, and the full SHA of its base
 * @throws {BaseError} when the base cannot be told
 */
export function findBase(folder, environment, localBase) {
  if (environment.GITHUB_ACTIONS !== 'true') {
    const revision = localBase ?? ORIGIN_MAIN;
    return { event: 'local', commit: mergeBaseWithHead(folder, revision, `local: the base "${revision}"`) };
  }
  const { EVENT_NAME: event = '', PUSH_BEFORE_SHA: before = '' } = environment;
  if (localBase !== undefined) {
    throw new BaseError(`${event}: the event names the base in CI, so "${localBase}" cannot`);
  }
  const pushed = `push: PUSH_BEFORE_SHA "${before}"`;
  switch (event) {
    case 'pull_request':
      return { event, commit: baseOfPullRequest(folder, environment) };
    case 'push':
      return { event, commit: mergeBaseWithHead(folder, fullSha(pushed, before), pushed) };
    case 'workflow_dispatch':
      return { event, commit: mergeBaseWithHead(folder, ORIGIN_MAIN, `${event}: the base "${ORIGIN_MAIN}"`) };
    default:
      throw new BaseError(`the event "${event}" has no known base: pull_request, push and workflow_dispatch have one`);
  }
}
