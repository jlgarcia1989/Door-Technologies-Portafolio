// Tooling tests of the reader of GitHub's API (design D6 of ci-pipeline). A server on this machine answers in
// the place of GitHub. They prove a gate, so they carry no trace tag.

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createApiReader } from './github-api.mjs';

const require = createRequire(import.meta.url);
const { fakeTest } = require('../../test/support/fake-test.cjs');
const { startGithubDouble } = require('../../test/support/github-double.cjs');

test('it asks for a path of the repository with the token, in the version of the API that this project read', async (t) => {
  const { environment, requests } = await startGithubDouble(t, { 'commits/a/pulls?per_page=2': [{ id: 1 }], 'commits/b': { id: 2 } });
  const readApi = createApiReader(environment);
  assert.deepEqual(await readApi('commits/a/pulls?per_page=2'), [{ id: 1 }]);
  assert.deepEqual(await readApi('commits/b'), { id: 2 });
  assert.deepEqual(requests.map(({ path }) => path), ['commits/a/pulls?per_page=2', 'commits/b']);
  for (const { headers } of requests) {
    const { accept, authorization, 'x-github-api-version': version } = headers;
    assert.deepEqual({ accept, authorization, version }, {
      accept: 'application/vnd.github+json',
      authorization: `Bearer ${environment.GH_TOKEN}`,
      version: '2026-03-10',
    });
  }
});

/** @type {[string, Record<string, unknown>, Record<string, string>, string][]} */
const FAILURES = [
  ['an error status', { 'commits/a': (/** @type {any} */ response) => response.writeHead(500).end('{"id":1}') }, {}, 'status 500'],
  ['a path that the API does not know', {}, {}, 'status 404'],
  ['an answer that is no JSON', { 'commits/a': (/** @type {any} */ response) => response.end('<p>a secret</p>') }, {}, 'SyntaxError'],
  ['an answer that breaks off', { 'commits/a': (/** @type {any} */ response) => response.write('{', () => response.socket.end()) }, {}, 'UND_ERR_SOCKET'],
  ['a token that no header can hold', { 'commits/a': {} }, { GH_TOKEN: 'a secret\nin two lines' }, 'TypeError'],
];

for (const [name, answers, changes, reason] of FAILURES) {
  test(`${name} is an error, whose message quotes neither the token nor the answer`, async (t) => {
    const { environment } = await startGithubDouble(t, answers);
    await assert.rejects(createApiReader({ ...environment, ...changes })('commits/a'), new Error(`GET commits/a failed: ${reason}`));
  });
}

test('a server that is not there is an error', async () => {
  const { context, end } = fakeTest();
  const { environment } = await startGithubDouble(context, { 'commits/a': {} });
  await end();
  await assert.rejects(createApiReader(environment)('commits/a'), new Error('GET commits/a failed: ECONNREFUSED'));
});

/** @type {[string, (response: import('node:http').ServerResponse) => void][]} */
const SLOW = [
  ['a server that never answers', () => {}],
  ['an answer that never ends', (response) => response.write('{')],
];

for (const [name, respond] of SLOW) {
  test(`${name} is an error after ten seconds`, async (t) => {
    const { environment } = await startGithubDouble(t, { 'commits/a': respond });
    const { timeout } = AbortSignal;
    // The clock of the test runs a hundred times faster.
    const limits = t.mock.method(AbortSignal, 'timeout', (/** @type {number} */ ms) => timeout.call(AbortSignal, ms / 100));
    await assert.rejects(createApiReader(environment)('commits/a'), new Error('GET commits/a failed: TimeoutError'));
    assert.deepEqual(limits.mock.calls.map(({ arguments: [ms] }) => ms), [10_000]);
  });
}
