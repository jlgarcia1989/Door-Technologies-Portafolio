// Tooling tests of the coverage ratchet (design D4 of ci-pipeline), with the negative controls of its two
// sides: under a floor, and a whole point over it. They prove a gate, so they carry no trace tag.

import test from 'node:test';
import assert from 'node:assert/strict';
import { measure, ratchetProblems } from './coverage-ratchet.mjs';

/**
 * @param {number[]} lineHits
 * @param {number[]} branchHits
 * @returns {import('./lcov.mjs').FileCoverage}
 */
function coverage(lineHits, branchHits) {
  return {
    lines: new Map(lineHits.map((hits, index) => [index + 1, hits])),
    branches: branchHits.map((hits) => ({ line: 1, hits })),
  };
}

/**
 * @param {number} covered of 10000 lines and branches alike
 * @returns {ReturnType<typeof measure>}
 */
function measured(covered) {
  const count = { covered, total: 10000, percent: covered / 100 };
  return { line: count, branch: count };
}

test('a measurement counts the lines and the branches that ran in all the files', () => {
  assert.deepEqual(measure([coverage([1, 5, 0], [1, 0, 3]), coverage([0], [])]), {
    line: { covered: 2, total: 4, percent: 50 },
    branch: { covered: 2, total: 3, percent: 66.66 },
  });
  assert.deepEqual(measure([coverage([0, 0], [])]).branch, { covered: 0, total: 0, percent: 100 });
});

test('a measurement at its floor passes, and so does one that beats it by less than a point', () => {
  assert.deepEqual(ratchetProblems('shop', measured(9700), { line: 97, branch: 97 }), []);
  assert.deepEqual(ratchetProblems('shop', measured(9799), { line: 97, branch: 97 }), []);
  assert.deepEqual(ratchetProblems('shop', measured(10000), { line: 100, branch: 100 }), []);
  assert.deepEqual(ratchetProblems('shop', measured(0), { line: 0, branch: 0 }), []);
});

test('a measurement under its floor fails, for its lines and for its branches', () => {
  assert.deepEqual(ratchetProblems('shop', measured(9699), { line: 97, branch: 96 }), [
    'shop: 96.99 % of its lines ran (9699 of 10000), under the floor of 97 %',
  ]);
  assert.deepEqual(ratchetProblems('shop', measured(9699), { line: 96, branch: 98 }), [
    'shop: 96.99 % of its branches ran (9699 of 10000), under the floor of 98 %',
  ]);
});

test('a measurement that beats its floor by a whole point fails, and names the floor to raise', () => {
  assert.deepEqual(ratchetProblems('shop', measured(9800), { line: 97, branch: 98 }), [
    'shop: 98 % of its lines ran (9800 of 10000), a whole point over the floor of 97 %: raise projects.shop.line of coverage-floors.json to 98',
  ]);
  assert.deepEqual(ratchetProblems('shop', measured(9999), { line: 99, branch: 12 }), [
    'shop: 99.99 % of its branches ran (9999 of 10000), a whole point over the floor of 12 %: raise projects.shop.branch of coverage-floors.json to 99',
  ]);
});
