// Tooling tests of which new versions an upgrade explains (design D7 of ci-pipeline). They prove a gate, so
// they carry no trace tag.

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { openGraph } from './dependency-graph.mjs';
import { readLockfile } from './lockfile.mjs';
import { explainNewVersions } from './new-versions.mjs';

const require = createRequire(import.meta.url);
const { makeLockfile } = require('../../../test/support/fixture-lockfile.cjs');

/** @typedef {Record<string, Record<string, unknown> & { version: string }>} Packages */

const PROJECT = { dependencies: { cart: '^1.0.0', parser: '^1.0.0', web: '^1.0.0' } };
/** The packages of a shop before the upgrade of parser, which shares types with web. */
const BEFORE = {
  cart: { version: '1.0.0' },
  parser: { version: '1.0.0', dependencies: { decoder: '^1.0.0', types: '^1.0.0' } },
  decoder: { version: '1.0.0' },
  types: { version: '1.0.0' },
  web: { version: '1.0.0', dependencies: { types: '^1.0.0' } },
};
const NAMED = 'named';
const PRIVATE = 'only new versions lead to it';

/**
 * @param {Packages} after the packages after the upgrade
 * @param {{ before?: Packages, named?: string[] }} [upgrade]
 * @returns {Record<string, string>} each new version that the upgrade explains, and why it is there
 */
function explain(after, { before = BEFORE, named = ['parser'] } = {}) {
  const [base, current] = [before, after].map((packages) =>
    openGraph(readLockfile(JSON.stringify(makeLockfile(PROJECT, packages))).entries));
  return Object.fromEntries(explainNewVersions({ base, current, named: new Set(named) }));
}

/**
 * @param {Record<string, string>} ranges
 * @returns {Record<string, unknown> & { version: string }} the new version of parser, which asks for them
 */
function newParser(ranges) {
  return { version: '1.1.0', dependencies: ranges };
}

test('an upgrade explains the new versions of the named packages, and no version that the base has', () => {
  const after = { ...BEFORE, parser: { ...BEFORE.parser, version: '1.1.0' }, 'web > parser': { version: '2.0.0' } };
  assert.deepEqual(explain(after), { 'parser@1.1.0': NAMED, 'parser@2.0.0': NAMED });
  assert.deepEqual(explain(BEFORE), {});
  assert.deepEqual(explain(after, { named: [] }), {});
});

test('it explains a shared package when a new version asks for it with a new range', () => {
  const after = { ...BEFORE, parser: newParser({ decoder: '^1.0.0', types: '^1.1.0' }), types: { version: '1.1.0' } };
  assert.deepEqual(explain(after), { 'parser@1.1.0': NAMED, 'types@1.1.0': 'parser@1.1.0 asks for "^1.1.0"' });
});

test('it does not explain a shared package when the new version asks for what its package asked for before', () => {
  const after = { ...BEFORE, parser: newParser({ decoder: '^1.0.0', types: '^1.0.0' }), types: { version: '1.1.0' } };
  assert.deepEqual(explain(after), { 'parser@1.1.0': NAMED });
  const before = { ...BEFORE, 'web > parser': { version: '0.9.0', dependencies: { types: '^1.1.0' } } };
  const asBefore = { ...before, parser: newParser({ types: '^1.1.0' }), types: { version: '1.1.0' } };
  assert.deepEqual(explain(asBefore, { before }), { 'parser@1.1.0': NAMED });
});

test('a range is new when the package did not ask for it, although others did, or it did for another package', () => {
  const after = { ...BEFORE, parser: newParser({ decoder: '^1.0.0', types: '^1.0.0', cart: '^1.0.0' }), cart: { version: '1.1.0' } };
  assert.deepEqual(explain(after), { 'parser@1.1.0': NAMED, 'cart@1.1.0': 'parser@1.1.0 asks for "^1.0.0"' });
});

test('it explains the version that the new range gets, and not another one of the same package', () => {
  const after = {
    ...BEFORE, parser: newParser({ types: '^1.1.0' }), 'parser > types': { version: '1.1.0' }, types: { version: '1.0.9' },
  };
  assert.deepEqual(explain(after), { 'parser@1.1.0': NAMED, 'types@1.1.0': 'parser@1.1.0 asks for "^1.1.0"' });
});

test('it explains a package that only new versions lead to, even in a circle', () => {
  const after = {
    ...BEFORE,
    parser: { ...BEFORE.parser, version: '1.1.0' },
    decoder: { version: '1.2.0', dependencies: { table: '^1.0.0' } },
    table: { version: '1.0.0', dependencies: { decoder: '^1.0.0' } },
  };
  // Each of the two leads to the other, so neither of them can wait until the other one is explained.
  assert.deepEqual(explain(after), { 'parser@1.1.0': NAMED, 'decoder@1.2.0': PRIVATE, 'table@1.0.0': PRIVATE });
});

test('it explains the needs of what it already explains, however deep', () => {
  const after = {
    ...BEFORE,
    parser: newParser({ decoder: '^2.0.0', types: '^1.0.0' }),
    decoder: { version: '2.0.0', dependencies: { types: '^1.2.0', table: '^1.0.0' } },
    types: { version: '1.2.0', dependencies: { cart: '^1.1.0' } },
    table: { version: '1.0.0' },
    cart: { version: '1.1.0' },
  };
  assert.deepEqual(explain(after), {
    'parser@1.1.0': NAMED,
    'decoder@2.0.0': 'parser@1.1.0 asks for "^2.0.0"',
    'types@1.2.0': 'decoder@2.0.0 asks for "^1.2.0"',
    'table@1.0.0': 'decoder@2.0.0 asks for "^1.0.0"',
    'cart@1.1.0': 'types@1.2.0 asks for "^1.1.0"',
  });
});

test('it explains the needs of a package that only new versions lead to', () => {
  const after = {
    ...BEFORE,
    parser: { ...BEFORE.parser, version: '1.1.0' },
    decoder: { version: '1.2.0', dependencies: { cart: '^1.1.0' } },
    cart: { version: '1.1.0' },
  };
  assert.deepEqual(explain(after), {
    'parser@1.1.0': NAMED, 'decoder@1.2.0': PRIVATE, 'cart@1.1.0': 'decoder@1.2.0 asks for "^1.1.0"',
  });
});

test('a new version that nothing explains explains no other', () => {
  const after = {
    ...BEFORE,
    parser: { ...BEFORE.parser, version: '1.1.0' },
    cart: { version: '1.0.1', dependencies: { helper: '^1.0.0' } },
    helper: { version: '1.0.0' },
  };
  assert.deepEqual(explain(after), { 'parser@1.1.0': NAMED });
});

test('a named package that keeps its version explains nothing', () => {
  const after = { ...BEFORE, types: { version: '1.1.0' }, decoder: { version: '1.2.0' } };
  assert.deepEqual(explain(after), {});
});

test('a package that another one also gets is not private, not even through an optional peer dependency', () => {
  const web = { version: '1.0.0', peerDependencies: { decoder: '*' }, peerDependenciesMeta: { decoder: { optional: true } } };
  const after = { ...BEFORE, web, parser: { ...BEFORE.parser, version: '1.1.0' }, decoder: { version: '1.2.0' } };
  assert.deepEqual(explain(after, { before: { ...BEFORE, web } }), { 'parser@1.1.0': NAMED });
  assert.deepEqual(explain({ ...after, 'web > decoder': { version: '1.2.0' } }, { before: { ...BEFORE, web } }), { 'parser@1.1.0': NAMED });
});

test('an entry that nobody needs has no explanation', () => {
  const after = { ...BEFORE, parser: { ...BEFORE.parser, version: '1.1.0' }, alone: { version: '1.0.0' } };
  assert.deepEqual(explain(after), { 'parser@1.1.0': NAMED });
});

test('a new version that asks for a package that is missing explains nothing more', () => {
  const after = { ...BEFORE, parser: newParser({ gone: '^1.0.0' }) };
  assert.deepEqual(explain(after), { 'parser@1.1.0': NAMED });
});
