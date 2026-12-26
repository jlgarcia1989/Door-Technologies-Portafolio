'use strict';
// Proves that the npm test script gives every test process the loads guard (design D3 of
// ci-pipeline). This file never loads the guard itself, so it passes only when --require did.
// If the guard were missing, the require below would load dotenv's module, which reads no
// file until config() runs.

const test = require('node:test');
const assert = require('node:assert/strict');

test('every test process gets the loads guard, for require', () => {
  assert.throws(() => require('dotenv'), /a test process must not load dotenv/);
});

test('every test process gets the loads guard, for import', async () => {
  await assert.rejects(import('dotenv'), /a test process must not load dotenv/);
});
