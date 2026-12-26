// Negative control of task 11.7 of ci-pipeline: this test passes, so that the step fails because of its check, and not
// because of a missing or a failing test. The next commit removes it.

import assert from 'node:assert/strict';
import test from 'node:test';

test('negative control of task 11.7: the test of the planted check passes', () => {
  assert.equal(1 + 1, 2);
});
