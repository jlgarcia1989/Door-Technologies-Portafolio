// Tooling tests of what the coverage gates measure (design D4 of ci-pipeline). They prove a gate, so they
// carry no trace tag.

import test from 'node:test';
import assert from 'node:assert/strict';
import { MEASURES, describeCount, measure, missedLines, onlyLines } from './measurement.mjs';

/** Five lines, of which the second and the third did not run, with a branch that did not run on the third. */
const COVERAGE = Object.freeze({
  lines: new Map([[1, 2], [2, 0], [3, 0], [4, 1], [5, 1]]),
  branches: [{ line: 1, hits: 2 }, { line: 3, hits: 0 }, { line: 4, hits: 1 }],
});

test('a measurement counts the lines and the branches that ran in all the files', () => {
  assert.deepEqual(MEASURES, ['line', 'branch']);
  const other = { lines: new Map([[1, 0]]), branches: [] };
  assert.deepEqual(measure([COVERAGE, other]), {
    line: { covered: 3, total: 6, percent: 50 },
    branch: { covered: 2, total: 3, percent: 66.66 },
  });
  assert.deepEqual(measure([other]).branch, { covered: 0, total: 0, percent: 100 });
});

test('some lines keep their hits, with the branches that start on them', () => {
  const { lines, branches } = onlyLines(COVERAGE, new Set([3, 4, 9]));
  assert.deepEqual([...lines], [[3, 0], [4, 1]]);
  assert.deepEqual(branches, [{ line: 3, hits: 0 }, { line: 4, hits: 1 }]);
});

test('the missed lines are those that did not run, or where a branch that did not run starts', () => {
  assert.deepEqual(missedLines(COVERAGE, 'line'), [2, 3]);
  assert.deepEqual(missedLines(COVERAGE, 'branch'), [3]);
});

test('a count is told with its project, its percentage and its numbers', () => {
  const count = { covered: 2, total: 3, percent: 66.66 };
  assert.equal(describeCount('shop', 'line', count), 'shop: 66.66 % of its lines ran (2 of 3)');
  assert.equal(describeCount('shop', 'branch', count), 'shop: 66.66 % of its branches ran (2 of 3)');
  assert.equal(describeCount('shop', 'line', count, 'changed'), 'shop: 66.66 % of its changed lines ran (2 of 3)');
});
