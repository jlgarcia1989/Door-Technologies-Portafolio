// Tooling tests of the reading of an exclusion registry (design D4 of ci-pipeline), with a negative control for
// each rule about its form. They prove a gate, so they carry no trace tag.

import test from 'node:test';
import assert from 'node:assert/strict';
import { locationOf, readExclusions } from './exclusion-registry.mjs';

const NAME = 'coverage-exclusions.json';
const FILE = { kind: 'file', pattern: 'lib/prices.js', category: 'data', reason: 'It holds the prices only.' };
const ATTRIBUTE = { kind: 'attribute', pattern: 'Generated', category: 'generated', reason: 'A generator owns it.' };
const INLINE = { kind: 'inline', pattern: 'server.js:4', category: 'platform-glue', reason: 'Only Windows runs it.' };
const BRANCH = {
  kind: 'branch', pattern: 'server.js:9', category: 'defensive-unreachable', reason: 'priceOf keeps its default.',
  code: 'default:', evidence: 'Every caller of priceOf passes a known item.',
};

/**
 * @param {unknown} entries
 * @param {object} [fields] of the registry, to add or replace
 * @returns {ReturnType<typeof readExclusions>} what the reader gives for a registry of the project shop
 */
function read(entries, fields = {}) {
  return readExclusions({ name: NAME, text: JSON.stringify({ version: 1, project: 'shop', entries, ...fields }), project: 'shop' });
}

test('a registry gives its entries, of every kind, and may have none', () => {
  const entries = [FILE, ATTRIBUTE, INLINE, BRANCH];
  assert.deepEqual(read(entries), { entries, problems: [] });
  assert.deepEqual(read([]), { entries: [], problems: [] });
});

test('a registry that is missing, or whose form is another one, has a problem', () => {
  assert.deepEqual(readExclusions({ name: NAME, text: null, project: 'shop' }), { entries: [], problems: [`${NAME} is missing`] });
  assert.deepEqual(read([FILE], { version: 2 }), { entries: [], problems: [`${NAME}: version must be 1`] });
  assert.deepEqual(read([FILE], { project: 'tooling' }), { entries: [], problems: [`${NAME}: project must be shop`] });
  assert.deepEqual(read({ 0: FILE }), { entries: [], problems: [`${NAME}: entries must be a list`] });
});

const DEFENSIVE = 'defensive-unreachable';
const INVALID = [
  ['no object', 'lib/prices.js', 'must be an object'],
  ['an unknown kind', { ...FILE, kind: 'folder' }, 'has the unknown kind folder'],
  ['an unknown category', { ...FILE, category: 'slow' }, 'has the unknown category slow'],
  ['no category', { ...FILE, category: undefined }, 'has the unknown category undefined'],
  ['a blank pattern', { ...FILE, pattern: ' ' }, 'has no pattern'],
  ['a blank reason', { ...FILE, reason: '' }, 'has no reason'],
  ['a branch of another category', { ...BRANCH, category: 'data' }, `must have the category ${DEFENSIVE}, as every branch entry has`],
  ['the category of the branches on another kind', { ...INLINE, category: DEFENSIVE }, `has the category ${DEFENSIVE}, which only a branch entry has`],
  ['a comment without its line', { ...INLINE, pattern: 'server.js' }, 'needs a pattern written path:line'],
  ['a branch without its line', { ...BRANCH, pattern: 'server.js:0' }, 'needs a pattern written path:line'],
  ['a branch without its code', { ...BRANCH, code: '' }, 'has no code'],
  ['a branch without evidence', { ...BRANCH, evidence: undefined }, 'has no evidence'],
];

for (const [name, entry, problem] of INVALID) {
  test(`an entry with ${name} is a problem, and the registry gives no entry`, () => {
    assert.deepEqual(read([ATTRIBUTE, entry]), { entries: [], problems: [`${NAME}: entries[1] ${problem}`] });
  });
}

test('each pattern appears once, whatever the kind of its entries', () => {
  assert.deepEqual(read([BRANCH, FILE, { ...INLINE, pattern: BRANCH.pattern }, FILE]).problems, [
    `${NAME}: entries[2] repeats the pattern server.js:9`,
    `${NAME}: entries[3] repeats the pattern lib/prices.js`,
  ]);
});

test('every problem of a registry is listed', () => {
  assert.deepEqual(read([{ kind: 'branch' }], { project: 'admin' }).problems, [
    'project must be shop',
    'entries[0] has the unknown category undefined',
    'entries[0] has no pattern',
    'entries[0] has no reason',
    `entries[0] must have the category ${DEFENSIVE}, as every branch entry has`,
    'entries[0] needs a pattern written path:line',
    'entries[0] has no code',
    'entries[0] has no evidence',
  ].map((problem) => `${NAME}: ${problem}`));
});

test('a pattern written path:line gives both parts', () => {
  assert.deepEqual(locationOf('lib/a:b.js:12'), { file: 'lib/a:b.js', line: 12 });
});
