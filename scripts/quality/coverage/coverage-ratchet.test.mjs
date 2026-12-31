// Tooling tests of the coverage ratchet (design D4 of ci-pipeline), with the negative controls of its two
// sides: under a floor, and a whole point over it. They prove a gate, so they carry no trace tag.

import test from 'node:test';
import assert from 'node:assert/strict';
import { judgeRatchet } from './coverage-ratchet.mjs';

/**
 * @param {number} covered of 10000 lines and branches alike
 * @returns {import('./measurement.mjs').Measurement}
 */
function measured(covered) {
  const count = { covered, total: 10000, percent: covered / 100 };
  return { line: count, branch: count };
}

test('a measurement at its floor passes, and so does one that beats it by less than a point', () => {
  assert.deepEqual(judgeRatchet('shop', measured(9799), { line: 97, branch: 97 }), {
    notes: ['shop: 97.99 % of its lines ran (9799 of 10000), floor 97 %', 'shop: 97.99 % of its branches ran (9799 of 10000), floor 97 %'],
    failures: [],
  });
  assert.deepEqual(judgeRatchet('shop', measured(9700), { line: 97, branch: 97 }).failures, []);
  assert.deepEqual(judgeRatchet('shop', measured(10000), { line: 100, branch: 100 }).failures, []);
  assert.deepEqual(judgeRatchet('shop', measured(0), { line: 0, branch: 0 }).failures, []);
});

test('a measurement under its floor fails, for its lines and for its branches', () => {
  assert.deepEqual(judgeRatchet('shop', measured(9699), { line: 97, branch: 96 }).failures, [
    'shop: 96.99 % of its lines ran (9699 of 10000), under the floor of 97 %',
  ]);
  assert.deepEqual(judgeRatchet('shop', measured(9699), { line: 96, branch: 98 }).failures, [
    'shop: 96.99 % of its branches ran (9699 of 10000), under the floor of 98 %',
  ]);
});

test('a measurement that beats its floor by a whole point fails, and names the floor to raise', () => {
  assert.deepEqual(judgeRatchet('shop', measured(9800), { line: 97, branch: 98 }).failures, [
    'shop: 98 % of its lines ran (9800 of 10000), a whole point over the floor of 97 %: raise projects.shop.line of coverage-floors.json to 98',
  ]);
  assert.deepEqual(judgeRatchet('shop', measured(9999), { line: 99, branch: 12 }).failures, [
    'shop: 99.99 % of its branches ran (9999 of 10000), a whole point over the floor of 12 %: raise projects.shop.branch of coverage-floors.json to 99',
  ]);
});

test('a project without floors is measured, and never fails', () => {
  assert.deepEqual(judgeRatchet('tooling', measured(1), null), {
    notes: ['tooling: 0.01 % of its lines ran (1 of 10000), no floor', 'tooling: 0.01 % of its branches ran (1 of 10000), no floor'],
    failures: [],
  });
});
