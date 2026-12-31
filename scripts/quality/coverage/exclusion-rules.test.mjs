// Tooling tests of the rules that compare an exclusion registry with the files of its project (design D4 of
// ci-pipeline), with a negative control for each one. They prove a gate, so they carry no trace tag.

import test from 'node:test';
import assert from 'node:assert/strict';
import { applyExclusions, findReachedLines } from './exclusion-rules.mjs';

/** @typedef {import('./exclusion-registry.mjs').Exclusion} Exclusion */

const NAME = 'coverage-exclusions.json';
const HIDE = '/* node:coverage ignore next */';
/** The measured files of a shop, and one that nothing measures. */
const TEXTS = Object.freeze({
  'lib/codes.js': 'module.exports = { eur: 1 };\n',
  'lib/prices.js': 'module.exports = { book: 10 };\n',
  'lib/tax.js': 'const taxOf = (price) => price * 0.19;\nmodule.exports = { taxOf };\n',
  'server.js': `start();\n${HIDE}\nstop();\n  default:\nlast();\n`,
  'js/form.js': `send();\n${HIDE}\n`,
});
const MEASURED = ['lib/codes.js', 'lib/prices.js', 'lib/tax.js', 'server.js'];
const INLINE = entry('inline', 'server.js:2', 'platform-glue');
const BRANCH = { ...entry('branch', 'server.js:4', 'defensive-unreachable'), code: 'default:', evidence: 'No caller reaches it.' };

/**
 * @param {Exclusion['kind']} kind
 * @param {string} pattern
 * @param {string} category
 * @returns {Exclusion}
 */
function entry(kind, pattern, category) {
  return { kind, pattern, category, reason: 'The fixture says so.' };
}

/**
 * @param {Exclusion[]} entries
 * @param {Record<string, string>} [texts] to add or replace
 * @returns {ReturnType<typeof applyExclusions>}
 */
function apply(entries, texts = {}) {
  /** @type {Record<string, string>} */
  const all = { ...TEXTS, ...texts };
  return applyExclusions({ name: NAME, entries, files: MEASURED, read: (file) => all[file] });
}

test('a file entry leaves out the measured files that its glob matches', () => {
  assert.deepEqual(apply([INLINE, entry('file', 'lib/*.js', 'composition-root')]), {
    files: ['server.js'], defensive: new Map(), problems: [],
  });
});

test('a file entry that matches no measured file is a problem', () => {
  assert.deepEqual(apply([INLINE, entry('file', 'lib/old.js', 'data'), entry('file', 'js/*.js', 'third-party-shim')]).problems, [
    `${NAME}: the entry lib/old.js matches no measured file`,
    `${NAME}: the entry js/*.js matches no measured file`,
  ]);
});

for (const category of ['dto', 'data', 'generated']) {
  test(`a file left out as ${category} holds no logic`, () => {
    assert.deepEqual(apply([INLINE, entry('file', 'lib/{codes,prices}.js', category)]), {
      files: ['lib/tax.js', 'server.js'], defensive: new Map(), problems: [],
    });
    assert.deepEqual(apply([INLINE, entry('file', 'lib/*.js', category)]).problems, [
      `${NAME}: the entry lib/*.js leaves out lib/tax.js as ${category}, and that file holds logic`,
    ]);
  });
}

test('an attribute entry is a problem', () => {
  assert.deepEqual(apply([INLINE, entry('attribute', 'Generated', 'generated')]).problems, [
    `${NAME}: the entry Generated names an attribute, and JavaScript has none`,
  ]);
});

test('every ignore comment of a measured file needs its entry', () => {
  assert.deepEqual(apply([]).problems, [`${NAME}: server.js:2 holds an ignore comment, and no inline entry names it`]);
  assert.deepEqual(apply([entry('file', 'server.js', 'composition-root')]).problems, []);
});

test('an inline entry names an ignore comment of a measured file', () => {
  const entries = ['server.js:1', 'server.js:9', 'js/form.js:2', 'lib/old.js:1'].map((pattern) => entry('inline', pattern, 'platform-glue'));
  assert.deepEqual(apply([INLINE, ...entries]).problems, entries.map(({ pattern }) => `${NAME}: the entry ${pattern} names no ignore comment of a measured file`));
  assert.deepEqual(apply([INLINE, entry('file', 'server.js', 'composition-root')]).problems, [
    `${NAME}: the entry server.js:2 names no ignore comment of a measured file`,
  ]);
});

test('a branch entry gives its line as defensive while the line holds its code', () => {
  const last = { ...BRANCH, pattern: 'server.js:5', code: ' last(); ' };
  const tax = { ...BRANCH, pattern: 'lib/tax.js:2', code: 'module.exports = { taxOf };' };
  assert.deepEqual(apply([INLINE, BRANCH, tax, last]), {
    files: MEASURED, defensive: new Map([['server.js', new Set([4, 5])], ['lib/tax.js', new Set([2])]]), problems: [],
  });
});

test('a branch entry whose line does not hold its code is a problem', () => {
  const moved = ['server.js:5', 'server.js:99', 'js/form.js:4', 'lib/old.js:4'].map((pattern) => ({ ...BRANCH, pattern }));
  assert.deepEqual(apply([INLINE, ...moved]).problems, moved.map(({ pattern }) => `${NAME}: the entry ${pattern} names no line of a measured file that is: default:`));
  assert.deepEqual(apply([INLINE, BRANCH], { 'server.js': `start();\n${HIDE}\nstop();\n  default: // for later\n` }).problems, [
    `${NAME}: the entry server.js:4 names no line of a measured file that is: default:`,
  ]);
});

test('a defensive line that ran with all of its branches is a problem, and any other one is not', () => {
  const defensive = new Map([['server.js', new Set([1, 2, 3, 4])], ['lib/tax.js', new Set([1])]]);
  const coverage = new Map([
    ['server.js', { lines: new Map([[1, 1], [2, 1], [3, 1], [4, 0]]), branches: [{ line: 2, hits: 3 }, { line: 3, hits: 1 }, { line: 3, hits: 0 }] }],
    ['lib/tax.js', { lines: new Map([[1, 2]]), branches: [{ line: 1, hits: 2 }] }],
  ]);
  assert.deepEqual(findReachedLines({ name: NAME, defensive, coverage }), ['server.js:1', 'server.js:2', 'lib/tax.js:1'].map((pattern) => (
    `${NAME}: the entry ${pattern} must go, because its line ran with all of its branches`)));
});
