'use strict';
// Tooling tests of the helper that changes the environment of the test process (design D3 of
// ci-pipeline).

const test = require('node:test');
const assert = require('node:assert/strict');
const { withEnvironment } = require('./with-environment.cjs');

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

test('a body that fails also gives the variables their earlier values, and its error is the result', async () => {
  const failure = new Error('the body failed');
  const fail = () => {
    throw failure;
  };
  await assert.rejects(withEnvironment({ HARNESS_TEST_SET: 'new' }, fail), failure);
  await assert.rejects(withEnvironment({ HARNESS_TEST_SET: 'new' }, () => Promise.reject(failure)), failure);
  assert.deepEqual(values(), [undefined, undefined]);
});
