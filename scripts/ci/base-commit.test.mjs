// Tooling tests of the commit that a change is compared with (design D14 of ci-pipeline). The callers pass
// their environment, so no test reads the one of the machine or the runner. They prove a gate, so they
// carry no trace tag.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { InputError } from '../quality/trace/input-error.mjs';
import { BaseError, findBase } from './base-commit.mjs';

const require = createRequire(import.meta.url);
const { commitWorkTree, makeFolder, makeRepository, setRef } = require('../../test/support/fixture-repository.cjs');

const ORIGIN_MAIN = 'refs/remotes/origin/main';
const HISTORY = makeRepository(test, { 'a.txt': 'x' }, 'base-commit-');
const old = commitWorkTree(HISTORY, 'main, before the branches');
const feature = commitWorkTree(HISTORY, 'a branch', [old]);
const parent = commitWorkTree(HISTORY, 'a branch that another one is stacked on', [old]);
const stacked = commitWorkTree(HISTORY, 'the stacked branch', [parent]);
const tip = commitWorkTree(HISTORY, 'main, which moved on', [old]);
const merged = commitWorkTree(HISTORY, 'the test merge commit of the branch', [tip, feature]);
const stackedMerged = commitWorkTree(HISTORY, 'the test merge commit of the stacked branch', [parent, stacked]);
const octopus = commitWorkTree(HISTORY, 'a merge of three', [tip, feature, stacked]);
const unrelated = commitWorkTree(HISTORY, 'a history of its own');
setRef(HISTORY, ORIGIN_MAIN, tip);
setRef(HISTORY, 'refs/remotes/origin/parent', parent);

/**
 * @param {import('node:test').TestContext} t
 * @param {string} head the commit that is checked out
 * @returns {string} a clone of its own for the test
 */
function cloneAt(t, head) {
  const folder = makeFolder(t, {}, 'base-commit-clone-');
  fs.cpSync(path.join(HISTORY, '.git'), path.join(folder, '.git'), { recursive: true });
  fs.writeFileSync(path.join(folder, '.git', 'HEAD'), `${head}\n`);
  return folder;
}

/** @param {Record<string, string>} changes @returns {Record<string, string>} what a run in CI passes */
const inCi = (changes) => ({ GITHUB_ACTIONS: 'true', ...changes });
/** @param {Record<string, string>} [changes] @returns {Record<string, string>} what a pull request passes */
const ofPullRequest = (changes = {}) => inCi({ EVENT_NAME: 'pull_request', GITHUB_SHA: merged, PR_BASE_SHA: tip, ...changes });
/** @param {string} before @returns {Record<string, string>} */
const ofPush = (before) => inCi({ EVENT_NAME: 'push', PUSH_BEFORE_SHA: before });
const DISPATCH = inCi({ EVENT_NAME: 'workflow_dispatch' });

/** @type {[string, { head: string, environment: object, base?: string }, { event: string, commit: string }][]} */
const KNOWN = [
  ['on a pull request it is the tip of the base branch', { head: merged, environment: ofPullRequest() }, { event: 'pull_request', commit: tip }],
  [
    'on a pull request whose event names an older tip, the commits since then are no change',
    { head: merged, environment: ofPullRequest({ PR_BASE_SHA: old }) },
    { event: 'pull_request', commit: tip },
  ],
  [
    'on a stacked pull request it is the tip of the parent branch',
    { head: stackedMerged, environment: ofPullRequest({ GITHUB_SHA: stackedMerged, PR_BASE_SHA: parent }) },
    { event: 'pull_request', commit: parent },
  ],
  ['on a push it is the tip before the push', { head: tip, environment: ofPush(old) }, { event: 'push', commit: old }],
  [
    'on a manual dispatch the commits of main that the branch has not merged are no change',
    { head: feature, environment: DISPATCH },
    { event: 'workflow_dispatch', commit: old },
  ],
  ['on a manual dispatch of main nothing changed', { head: tip, environment: DISPATCH }, { event: 'workflow_dispatch', commit: tip }],
  ['a local run compares with origin/main', { head: feature, environment: {} }, { event: 'local', commit: old }],
  ['a local run compares with the base that it names', { head: stacked, environment: {}, base: 'origin/parent' }, { event: 'local', commit: parent }],
  [
    'a local run does not read the values of an event',
    { head: feature, environment: { EVENT_NAME: 'push', PUSH_BEFORE_SHA: 'nothing' } },
    { event: 'local', commit: old },
  ],
];

for (const [name, { head, environment, base }, expected] of KNOWN) {
  test(name, (t) => {
    assert.deepEqual(findBase(cloneAt(t, head), environment, base), expected);
  });
}

const ZEROS = '0'.repeat(40);
const ABSENT = '1'.repeat(40);

/** @type {[string, { head?: string, environment: object, base?: string }, string][]} */
const UNKNOWN = [
  ['an empty event', { environment: inCi({ EVENT_NAME: '' }) }, 'the event "" has no known base: pull_request, push and workflow_dispatch have one'],
  ['no event', { environment: inCi({}) }, 'the event "" has no known base: pull_request, push and workflow_dispatch have one'],
  ['another event', { environment: inCi({ EVENT_NAME: 'schedule' }) }, 'the event "schedule" has no known base: pull_request, push and workflow_dispatch have one'],
  ['an event called local', { environment: inCi({ EVENT_NAME: 'local' }) }, 'the event "local" has no known base: pull_request, push and workflow_dispatch have one'],
  ['a base named in CI', { environment: ofPullRequest(), base: 'origin/parent' }, 'pull_request: the event names the base in CI, so "origin/parent" cannot'],
  ['an empty base', { environment: ofPullRequest({ PR_BASE_SHA: '' }) }, 'pull_request: PR_BASE_SHA "" is not the full SHA of a commit'],
  ['no base', { environment: inCi({ EVENT_NAME: 'push' }) }, 'push: PUSH_BEFORE_SHA "" is not the full SHA of a commit'],
  ['a base of zeros only', { environment: ofPush(ZEROS) }, `push: PUSH_BEFORE_SHA "${ZEROS}" is not the full SHA of a commit`],
  ['a short SHA', { environment: ofPush(old.slice(0, 12)) }, `push: PUSH_BEFORE_SHA "${old.slice(0, 12)}" is not the full SHA of a commit`],
  ['the name of a branch', { environment: ofPullRequest({ PR_BASE_SHA: 'main' }) }, 'pull_request: PR_BASE_SHA "main" is not the full SHA of a commit'],
  ['a commit that the clone does not hold', { environment: ofPush(ABSENT) }, `push: PUSH_BEFORE_SHA "${ABSENT}" names no commit of this clone`],
  ['a push from another history', { environment: ofPush(unrelated) }, `push: PUSH_BEFORE_SHA "${unrelated}" has no merge base with HEAD`],
  [
    'a pull request from another history',
    { environment: ofPullRequest({ PR_BASE_SHA: unrelated }) },
    `pull_request: PR_BASE_SHA "${unrelated}" is not in the history of ${tip}, the base that GitHub merged`,
  ],
  [
    "the pull request's head in the place of the test merge commit",
    { head: feature, environment: ofPullRequest() },
    `pull_request: GITHUB_SHA "${merged}" is not HEAD, and every job must check out the test merge commit`,
  ],
  [
    'a pull request without GITHUB_SHA',
    { environment: inCi({ EVENT_NAME: 'pull_request', PR_BASE_SHA: tip }) },
    'pull_request: GITHUB_SHA "" is not HEAD, and every job must check out the test merge commit',
  ],
  [
    'a pull request on a commit that merges nothing',
    { head: feature, environment: ofPullRequest({ GITHUB_SHA: feature, PR_BASE_SHA: old }) },
    `pull_request: GITHUB_SHA "${feature}" has 1 parent, and a test merge commit has 2`,
  ],
  [
    'a pull request on a merge of three',
    { head: octopus, environment: ofPullRequest({ GITHUB_SHA: octopus }) },
    `pull_request: GITHUB_SHA "${octopus}" has 3 parents, and a test merge commit has 2`,
  ],
  ['a local base that no commit has', { environment: {}, base: 'origin/ghost' }, 'local: the base "origin/ghost" names no commit of this clone'],
  ['a local base that looks like an option', { environment: {}, base: '--all' }, 'local: the base "--all" names no commit of this clone'],
];

for (const [name, { head = merged, environment, base }, message] of UNKNOWN) {
  test(`${name} fails, and the message names it`, (t) => {
    assert.throws(() => findBase(cloneAt(t, head), environment, base), (error) => {
      assert.ok(error instanceof BaseError && error instanceof InputError);
      assert.equal(error.message, message);
      return true;
    });
  });
}

test('without origin/main, a dispatch and a local run have no base', (t) => {
  const clone = cloneAt(t, feature);
  fs.rmSync(path.join(clone, '.git', ...ORIGIN_MAIN.split('/')));
  for (const [event, environment] of Object.entries({ workflow_dispatch: DISPATCH, local: {} })) {
    assert.throws(() => findBase(clone, environment), new BaseError(`${event}: the base "${ORIGIN_MAIN}" names no commit of this clone`));
  }
});

test('a tag called origin/main does not take the place of the branch', (t) => {
  const clone = cloneAt(t, feature);
  setRef(clone, 'refs/tags/origin/main', feature);
  assert.equal(findBase(clone, DISPATCH).commit, old);
});
