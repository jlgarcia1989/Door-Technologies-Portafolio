// Tooling tests of the diff coverage and of the files that it holds whole (design D4 of ci-pipeline), with
// the negative controls of the two minimums. They prove a gate, so they carry no trace tag.

import test from 'node:test';
import assert from 'node:assert/strict';
import { judgeDiffCoverage, judgeEachFile } from './diff-coverage.mjs';

/**
 * @param {number} first the number of the first line
 * @param {number[]} lineHits
 * @param {[line: number, hits: number][]} [branches]
 * @returns {import('./lcov.mjs').FileCoverage}
 */
function coverage(first, lineHits, branches = []) {
  return {
    lines: new Map(lineHits.map((hits, index) => [first + index, hits])),
    branches: branches.map(([line, hits]) => ({ line, hits })),
  };
}

test('changed lines at 90 % pass, with their branches at 80 %', () => {
  const changed = new Map([
    ['server.js', coverage(5, [1, 1, 1, 1, 1, 0], [[5, 1], [6, 2], [7, 1], [8, 1]])],
    ['lib/cart.js', coverage(1, [3, 1, 1, 1], [[2, 0]])],
  ]);
  assert.deepEqual(judgeDiffCoverage('shop', changed), {
    notes: ['shop: 90 % of its changed lines ran (9 of 10), minimum 90 %', 'shop: 80 % of its changed branches ran (4 of 5), minimum 80 %'],
    failures: [],
  });
});

test('changed lines under 90 % fail, and the failure names those that did not run', () => {
  const changed = new Map([['server.js', coverage(5, [1, 0, 0, 1, 1, 0])], ['lib/cart.js', coverage(1, [1, 1, 1, 0])]]);
  assert.deepEqual(judgeDiffCoverage('shop', changed), {
    notes: ['shop: 60 % of its changed lines ran (6 of 10), minimum 90 %', 'shop: 100 % of its changed branches ran (0 of 0), minimum 80 %'],
    failures: ['shop: 60 % of its changed lines ran (6 of 10), under the minimum of 90 %. Not run: server.js:6-7, server.js:10, lib/cart.js:4'],
  });
  const almost = new Map([['server.js', coverage(1, [...Array(899).fill(1), ...Array(101).fill(0)])]]);
  assert.deepEqual(judgeDiffCoverage('shop', almost).failures, [
    'shop: 89.9 % of its changed lines ran (899 of 1000), under the minimum of 90 %. Not run: server.js:900-1000',
  ]);
});

test('changed branches under 80 % fail, and the failure names the lines where they start', () => {
  const changed = new Map([['server.js', coverage(5, [1, 1], [[5, 1], [6, 0], [6, 0], [6, 3]])]]);
  assert.deepEqual(judgeDiffCoverage('shop', changed).failures, [
    'shop: 50 % of its changed branches ran (2 of 4), under the minimum of 80 %. Not run: server.js:6',
  ]);
});

test('without a changed line it does not run, and says so', () => {
  const expected = { notes: ['diff coverage of shop: not run: no measured changed line'], failures: [] };
  assert.deepEqual(judgeDiffCoverage('shop', new Map()), expected);
  assert.deepEqual(judgeDiffCoverage('shop', new Map([['server.js', coverage(1, [])]])), expected);
});

test('each file reaches the minimums by itself, so one that no suite runs does not hide behind the others', () => {
  const files = new Map([
    ['scripts/check.mjs', coverage(1, [1, 1, 1, 1, 1, 1, 1, 1, 1, 0], [[1, 1], [2, 1], [3, 1], [4, 1], [5, 0]])],
    ['scripts/no-branch.mjs', coverage(1, [1])],
    ['scripts/no-code.mjs', coverage(1, [])],
  ]);
  assert.deepEqual(judgeEachFile('tooling', files), { notes: ['minimums of each file of tooling: 3 of 3 reach them'], failures: [] });
  files.set('scripts/untested.mjs', coverage(3, [0, 0]));
  files.set('scripts/half.mjs', coverage(1, [1, 1], [[1, 1], [2, 0]]));
  assert.deepEqual(judgeEachFile('tooling', files), {
    notes: ['minimums of each file of tooling: 3 of 5 reach them'],
    failures: [
      'scripts/untested.mjs: 0 % of its lines ran (0 of 2), under the minimum of 90 %. Not run: scripts/untested.mjs:3-4',
      'scripts/half.mjs: 50 % of its branches ran (1 of 2), under the minimum of 80 %. Not run: scripts/half.mjs:2',
    ],
  });
});
