'use strict';
// Tooling tests of the double of GitHub's API (design D6 of ci-pipeline). They prove the harness, so they
// carry no trace tag.

const test = require('node:test');
const assert = require('node:assert/strict');
const { fakeTest } = require('./fake-test.cjs');
const { makeVerifiedPush, startGithubDouble } = require('./github-double.cjs');

/**
 * @param {{ GITHUB_API_URL: string, GITHUB_REPOSITORY: string, GH_TOKEN: string }} environment
 * @param {string} path below the repository
 * @returns {Promise<Response>}
 */
function get({ GITHUB_API_URL, GITHUB_REPOSITORY, GH_TOKEN }, path) {
  return fetch(`${GITHUB_API_URL}/repos/${GITHUB_REPOSITORY}/${path}`, { headers: { authorization: `Bearer ${GH_TOKEN}` } });
}

test('it gives each path its answer as JSON, and remembers what it was asked', async (t) => {
  const { environment, requests } = await startGithubDouble(t, { 'commits/a/pulls?per_page=2': [{ id: 1 }], 'commits/b': { id: 2 } });
  const response = await get(environment, 'commits/a/pulls?per_page=2');
  assert.deepEqual([response.status, response.headers.get('content-type')], [200, 'application/json; charset=utf-8']);
  assert.deepEqual(await response.json(), [{ id: 1 }]);
  assert.deepEqual(await (await get(environment, 'commits/b')).json(), { id: 2 });
  assert.deepEqual(requests.map(({ path, headers }) => [path, headers.authorization]), [
    ['commits/a/pulls?per_page=2', `Bearer ${environment.GH_TOKEN}`],
    ['commits/b', `Bearer ${environment.GH_TOKEN}`],
  ]);
});

test('a path without an answer is not found, and neither is one of another repository', async (t) => {
  const { environment, requests } = await startGithubDouble(t, { 'commits/a': {} });
  for (const [repository, path] of [[environment.GITHUB_REPOSITORY, 'commits/b'], ['another/shop', 'commits/a']]) {
    const response = await get({ ...environment, GITHUB_REPOSITORY: repository }, path);
    assert.deepEqual([response.status, await response.json()], [404, { message: 'Not Found' }]);
  }
  assert.deepEqual(requests.map(({ path }) => path), ['commits/b', '/repos/another/shop/commits/a']);
});

test('an answer that is a function writes the response itself', async (t) => {
  const { environment } = await startGithubDouble(t, { 'commits/a': (response) => response.writeHead(503).end('busy') });
  const response = await get(environment, 'commits/a');
  assert.deepEqual([response.status, await response.text()], [503, 'busy']);
});

test('it stops when the test ends, with a request that nobody answered', async () => {
  const { context, end } = fakeTest();
  /** @type {() => void} */
  let arrive = () => {};
  const arrived = new Promise((resolve) => { arrive = () => resolve(undefined); });
  const { environment } = await startGithubDouble(context, { slow: () => arrive() });
  const unanswered = assert.rejects(get(environment, 'slow'), TypeError);
  await arrived;
  await end();
  await unanswered;
  await assert.rejects(get(environment, 'slow'), ({ cause }) => cause.code === 'ECONNREFUSED');
});

test('the answers of a verified push hold each part once, and a change of a part changes its answer', () => {
  const { pushed, pull, pushedCommit, mergedCommit, runs, jobs, answers } = makeVerifiedPush();
  const head = pull.head.sha;
  assert.notEqual(pushed, head);
  assert.deepEqual(answers, {
    [`commits/${pushed}/pulls`]: [pull],
    [`git/commits/${pushed}`]: pushedCommit,
    [`git/commits/${head}`]: mergedCommit,
    [`actions/workflows/ci.yml/runs?event=pull_request&status=completed&head_sha=${head}&per_page=100`]: { workflow_runs: runs },
    [`actions/runs/${runs[0].id}/jobs?filter=latest&per_page=100`]: { jobs },
  });
  assert.deepEqual(pushedCommit, mergedCommit);
  runs.push({ ...runs[0], id: 9 });
  pull.merged_at = null;
  assert.deepEqual(answers[`commits/${pushed}/pulls`], [pull]);
  assert.equal(JSON.stringify(answers).includes('"id":9'), true);
  assert.notDeepEqual(makeVerifiedPush().answers, answers);
});

test('the answers of a verified push are for the commit that the test names', () => {
  const pushed = 'f'.repeat(40);
  const named = makeVerifiedPush(pushed);
  assert.equal(named.pushed, pushed);
  assert.deepEqual(Object.keys(named.answers).filter((path) => path.includes(pushed)), [`commits/${pushed}/pulls`, `git/commits/${pushed}`]);
});
