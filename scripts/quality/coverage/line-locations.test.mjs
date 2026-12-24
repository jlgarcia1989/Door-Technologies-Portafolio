// Tooling tests of how the coverage gates number the lines of a file and name them in their messages (design
// D4 of ci-pipeline). They prove a gate, so they carry no trace tag.

import test from 'node:test';
import assert from 'node:assert/strict';
import { lineAt, locationsOf } from './line-locations.mjs';

test('lines that follow each other share a location, whatever their order', () => {
  assert.deepEqual(locationsOf('server.js', new Set([12, 100, 3, 5, 4, 13])), ['server.js:3-5', 'server.js:12-13', 'server.js:100']);
  assert.deepEqual(locationsOf('server.js', [7, 7, 9]), ['server.js:7', 'server.js:9']);
  assert.deepEqual(locationsOf('server.js', []), []);
});

test('a position of a text is on the line that holds it, and a line end belongs to the line that it ends', () => {
  const text = 'one\n\nthree\u2028\n';
  assert.deepEqual([0, 3, 4, 5, 10, 11, 12].map((position) => lineAt(text, position)), [1, 1, 2, 3, 3, 3, 4]);
});
