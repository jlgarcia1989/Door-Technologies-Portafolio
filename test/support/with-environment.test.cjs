'use strict';
// Tooling tests of the helpers that change the environment of the test process, or of a command that a test
// starts (design D3 of ci-pipeline).

const test = require('node:test');
const assert = require('node:assert/strict');
const { environmentOfCommand, withEnvironment } = require('./with-environment.cjs');

const NAMES = ['HARNESS_TEST_SET', 'HARNESS_TEST_UNSET'];
const values = () => NAMES.map((name) => process.env[name]);

test('the variables hold their new values until the body ends, and then the earlier ones', async () => {
  await withEnvironment({ HARNESS_TEST_SET: undefined, HARNESS_TEST_UNSET: 'earlier' }, async () => {
    const result = await withEnvironment({ HARNESS_TEST_SET: 'new', HARNESS_TEST_UNSET: undefined }, async () => {
      await new Promise((resolve) => setImmediate(resolve));
      assert.equal('HARNESS_TEST_UNSET' in process.env, false);
      return values();
    });
    assert.deepEqual(result, ['new', undefined]);
    assert.deepEqual(values(), [undefined, 'earlier']);
    assert.equal('HARNESS_TEST_SET' in process.env, false);
  });
  assert.deepEqual(values(), [undefined, undefined]);
});

test('a command gets the environment of the test process without what its run sets, and the given variables', async () => {
  const ofTheRun = {
    GITHUB_ACTIONS: 'true', GITHUB_SHA: 'x', GITHUB_OUTPUT: 'x', GITHUB_STEP_SUMMARY: 'x', GITHUB_API_URL: 'x', GITHUB_REPOSITORY: 'x',
    GH_TOKEN: 'x', EVENT_NAME: 'push', PR_BASE_SHA: 'x', PUSH_BEFORE_SHA: 'x', NODE_USE_ENV_PROXY: '1',
    NODE_TEST_CONTEXT: 'child-v8', FORCE_COLOR: '1',
  };
  await withEnvironment({ ...ofTheRun, HARNESS_TEST_SET: 'inherited', HARNESS_TEST_UNSET: 'inherited' }, () => {
    const given = { HARNESS_TEST_SET: 'given', EVENT_NAME: 'pull_request' };
    const environment = environmentOfCommand(given);
    const names = [...Object.keys(ofTheRun), ...NAMES].filter((name) => name in environment);
    assert.deepEqual(Object.fromEntries(names.map((name) => [name, environment[name]])), { ...given, HARNESS_TEST_UNSET: 'inherited' });
    assert.equal(process.env.EVENT_NAME, 'push');
    assert.equal('EVENT_NAME' in environmentOfCommand(), false);
  });
});

test('a body that fails also gives the variables their earlier values, and its error is the result', async () => {
  const failure = new Error('the body failed');
  const fail = () => {
    throw failure;
  };
  await assert.rejects(withEnvironment({ HARNESS_TEST_SET: 'new' }, fail), failure);
  await assert.rejects(withEnvironment({ HARNESS_TEST_SET: 'new' }, () => Promise.reject(failure)), failure);
  assert.deepEqual(values(), [undefined, undefined]);
});
