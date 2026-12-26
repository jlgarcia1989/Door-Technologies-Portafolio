'use strict';
// Negative control of task 11.7 of ci-pipeline: this test fails on purpose, so that a run proves that a failing
// test turns ci-required red. The next commit removes it.

const test = require('node:test');
const assert = require('node:assert/strict');

test('negative control of task 11.7: a failing test must turn ci-required red', () => {
  assert.equal('planted', 'removed by the next commit');
});
