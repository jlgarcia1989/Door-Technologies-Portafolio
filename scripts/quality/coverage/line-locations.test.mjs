// Tooling tests of how the coverage gates name lines in their messages (design D4 of ci-pipeline). They
// prove a gate, so they carry no trace tag.

import test from 'node:test';
import assert from 'node:assert/strict';
import { locationsOf } from './line-locations.mjs';

test('lines that follow each other share a location, whatever their order', () => {
  assert.deepEqual(locationsOf('server.js', new Set([12, 100, 3, 5, 4, 13])), ['server.js:3-5', 'server.js:12-13', 'server.js:100']);
  assert.deepEqual(locationsOf('server.js', [7, 7, 9]), ['server.js:7', 'server.js:9']);
  assert.deepEqual(locationsOf('server.js', []), []);
});
