// Tooling tests of the verified push (design D6 and D14 of ci-pipeline). Each test takes the answers of a push
// that is verified, and changes the part that it is about. They prove a gate, so they carry no trace tag.

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { verifyPush } from './verified-push.mjs';

const require = createRequire(import.meta.url);
const { makeVerifiedPush } = require('../../test/support/github-double.cjs');

/** @typedef {import('../../test/support/github-double.cjs').VerifiedPush} VerifiedPush */

const VERIFIED = { isVerified: true, reason: 'the merged pull request passed ci-required with the same files' };
const NO_PULL_REQUEST = 'no pull request brought the commit into main';
const OTHER_FILES = 'the files differ from those of the head of the pull request';
const NO_RUN = 'no run of the pull request completed on its head';
const NOT_PASSED = 'the latest run of the pull request did not pass ci-required';
const NO_ANSWER = 'the API gave no usable answer';

/**
 * @param {(push: VerifiedPush) => void} [change] of the answers
 * @returns {ReturnType<typeof verifyPush>}
 */
function verify(change = () => {}) {
  const push = makeVerifiedPush();
  change(push);
  return verifyPush(push.pushed, async (path) => {
    if (!Object.hasOwn(push.answers, path)) {
      throw new Error(`no answer to ${path}`);
    }
    return push.answers[path];
  });
}

/**
 * Adds a run that did not pass, which started at the given time.
 * @param {VerifiedPush} push
 * @param {string} start
 */
function addFailedRun({ runs, answers }, start) {
  runs.push({ ...runs[0], id: 9, run_started_at: start });
  answers['actions/runs/9/jobs?filter=latest&per_page=100'] = { jobs: [{ name: 'ci-required', conclusion: 'failure' }] };
}

test('a push is verified when its pull request passed ci-required with the same files', async () => {
  assert.deepEqual(await verify(), VERIFIED);
});

test('a pull request that did not bring the commit into main does not hide the one that did', async () => {
  assert.deepEqual(await verify(({ pushed, pull, answers }) => {
    const others = [{ ...pull, merged_at: null }, { ...pull, base: { ref: 'feat/parent' } }].map((other) => ({ ...other, head: { sha: 'e'.repeat(40) } }));
    answers[`commits/${pushed}/pulls`] = [...others, pull];
  }), VERIFIED);
});

/** @type {[string, (push: VerifiedPush) => void, string][]} */
const REFUSED = [
  ['no pull request holds the commit', ({ pushed, answers }) => { answers[`commits/${pushed}/pulls`] = []; }, NO_PULL_REQUEST],
  ['its pull request is open', ({ pull }) => { pull.merged_at = null; }, NO_PULL_REQUEST],
  ['its pull request was merged into another branch', ({ pull }) => { pull.base.ref = 'feat/parent'; }, NO_PULL_REQUEST],
  ['the pushed tree differs from the one of the head', ({ pushedCommit }) => { pushedCommit.tree.sha = 'd'.repeat(40); }, OTHER_FILES],
  ['no run completed', ({ runs }) => { runs.length = 0; }, NO_RUN],
  ['only the run of a manual dispatch passed', ({ runs }) => { runs[0].event = 'workflow_dispatch'; }, NO_RUN],
  ['the run was on another commit', ({ runs }) => { runs[0].head_sha = 'd'.repeat(40); }, NO_RUN],
  ['the run goes on', ({ runs }) => { runs[0].status = 'in_progress'; }, NO_RUN],
  ['ci-required failed', ({ jobs }) => { jobs[2].conclusion = 'failure'; }, NOT_PASSED],
  ['ci-required was cancelled', ({ jobs }) => { jobs[2].conclusion = 'cancelled'; }, NOT_PASSED],
  ['the run has no job called ci-required', ({ jobs }) => { jobs.pop(); }, NOT_PASSED],
  ['the run judged the change against another branch', ({ jobs }) => { jobs[2].name = 'ci-required (informational)'; }, NOT_PASSED],
  ['the run ended without a job', ({ jobs }) => { jobs.length = 0; }, NOT_PASSED],
  ['a later run did not pass', (push) => addFailedRun(push, '2026-12-24T14:00:01Z'), NOT_PASSED],
  [
    'a later run did not pass, and the API gives it first',
    (push) => { addFailedRun(push, '2026-12-24T14:00:01Z'); push.runs.reverse(); },
    NOT_PASSED,
  ],
];

for (const [name, change, reason] of REFUSED) {
  test(`a push is not verified when ${name}`, async () => {
    assert.deepEqual(await verify(change), { isVerified: false, reason });
  });
}

test('an earlier run that did not pass changes nothing, in any order, even if its number is higher', async () => {
  for (const order of [(/** @type {object[]} */ runs) => runs, (/** @type {object[]} */ runs) => runs.reverse()]) {
    assert.deepEqual(await verify((push) => {
      addFailedRun(push, '2026-12-24T13:59:59Z');
      order(push.runs);
    }), VERIFIED);
  }
});

test('a push is not verified when a read fails, and the detail says which', async () => {
  const paths = Object.keys(makeVerifiedPush().answers);
  assert.equal(paths.length, 5);
  for (const path of paths) {
    assert.deepEqual(await verify(({ answers }) => { delete answers[path]; }), {
      isVerified: false, reason: NO_ANSWER, detail: `no answer to ${path}`,
    });
  }
});

test('a push is not verified when an answer lacks what the check reads', async () => {
  for (const path of Object.keys(makeVerifiedPush().answers)) {
    const { isVerified, reason } = await verify(({ answers }) => { answers[path] = {}; });
    assert.deepEqual([isVerified, reason], [false, NO_ANSWER], path);
  }
});

test('two commits whose trees the API does not name are not equal', async () => {
  assert.deepEqual(await verify(({ pushedCommit, mergedCommit }) => {
    [pushedCommit, mergedCommit].forEach(({ tree }) => { delete (/** @type {{ sha?: string }} */ (tree).sha); });
  }), { isVerified: false, reason: NO_ANSWER, detail: `the commit ${'a'.repeat(40)} names no tree` });
});
