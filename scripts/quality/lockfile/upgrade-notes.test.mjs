// Tooling tests of what the lockfile check prints for the review of an upgrade (design D7 of ci-pipeline).
// They prove a gate, so they carry no trace tag.

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { openGraph } from './dependency-graph.mjs';
import { readLockfile } from './lockfile.mjs';
import { describeChanges } from './upgrade-notes.mjs';

const require = createRequire(import.meta.url);
const { makeLockfile } = require('../../../test/support/fixture-lockfile.cjs');

const PROJECT = { dependencies: { cart: '^1.0.0' }, devDependencies: { tool: '^1.0.0' }, optionalDependencies: { bell: '^1.0.0' } };
const BEFORE = {
  bell: { version: '1.0.0' },
  cart: { version: '1.0.0' },
  tool: { version: '1.0.0', dependencies: { ms: '*', probe: '*' } },
  ms: { version: '2.1.3' },
  probe: { version: '1.0.0' },
};

/**
 * @param {Record<string, Record<string, unknown> & { version: string }>} after the packages after an upgrade
 * @param {Record<string, string>} [reasons] of its new versions
 * @param {Record<string, Record<string, unknown> & { version: string }>} [before] the packages before it
 * @returns {string[]} what the check prints for it
 */
function describe(after, reasons = {}, before = BEFORE) {
  const [base, current] = [before, after].map((packages) =>
    openGraph(readLockfile(JSON.stringify(makeLockfile(PROJECT, packages))).entries));
  return describeChanges({ base, current, reasons: new Map(Object.entries(reasons)) });
}

test('without a change it prints only the size of the lockfile', () => {
  assert.deepEqual(describe(BEFORE), ['entries: 5 -> 5, versions of packages: 5 -> 5']);
});

test('it prints every version of each changed package, in order, with the reason of each new one', () => {
  const after = {
    ...BEFORE,
    cart: { version: '1.1.0' },
    'cart > ms': { version: '3.0.0' },
    'cart > probe': { version: '2.0.0' },
    'tool > ms': { version: '1.0.0' },
    'tool > probe': { version: '1.5.0' },
  };
  assert.deepEqual(describe(after, {
    'cart@1.1.0': 'named', 'ms@3.0.0': 'cart@1.1.0 asks for "3"', 'ms@1.0.0': 'named', 'probe@1.5.0': 'named', 'probe@2.0.0': 'named',
  }), [
    'entries: 5 -> 9, versions of packages: 5 -> 9',
    'cart: 1.0.0 -> 1.1.0 (named)',
    'ms: 2.1.3 -> 1.0.0, 2.1.3, 3.0.0 (named; cart@1.1.0 asks for "3")',
    'probe: 1.0.0 -> 1.0.0, 1.5.0, 2.0.0 (named)',
  ]);
});

test('it prints a package that is new, one that is gone, and a new version without a reason', () => {
  const { probe, ...rest } = BEFORE;
  assert.ok(probe);
  assert.deepEqual(describe({ ...rest, cart: { version: '1.0.1' }, extra: { version: '1.0.0' } }, { 'extra@1.0.0': 'named' }), [
    'entries: 5 -> 5, versions of packages: 5 -> 5',
    'cart: 1.0.0 -> 1.0.1',
    'extra: none -> 1.0.0 (named)',
    'probe: 1.0.0 -> none',
  ]);
});

test('a copy that only moves is no change of its package', () => {
  assert.deepEqual(describe({ ...BEFORE, 'tool > ms': { version: '2.1.3' } }), ['entries: 5 -> 6, versions of packages: 5 -> 5']);
});

test('it tells which new versions have a script that an install runs', () => {
  const probe = { version: '1.0.0', hasInstallScript: true };
  const after = {
    ...BEFORE,
    bell: { version: '1.1.0' },
    tool: { ...BEFORE.tool, version: '1.1.0', hasInstallScript: true },
    ms: { version: '2.2.0', hasInstallScript: true },
    probe,
  };
  assert.deepEqual(describe(after, {}, { ...BEFORE, probe }), [
    'entries: 5 -> 5, versions of packages: 5 -> 5',
    'bell: 1.0.0 -> 1.1.0',
    'ms: 2.1.3 -> 2.2.0',
    'tool: 1.0.0 -> 1.1.0',
    'new versions with an install script: ms@2.2.0, tool@1.1.0',
  ]);
});

test('it tells which development packages production gets now, even through an optional package', () => {
  const after = {
    ...BEFORE,
    cart: { version: '1.0.0', dependencies: { probe: '*' } },
    bell: { version: '1.0.0', dependencies: { ms: '*', fresh: '*' } },
    fresh: { version: '1.0.0' },
  };
  assert.deepEqual(describe(after), [
    'entries: 5 -> 6, versions of packages: 5 -> 6',
    'fresh: none -> 1.0.0',
    'development packages that now reach the runtime: ms@2.1.3, probe@1.0.0',
  ]);
});
