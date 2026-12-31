// Tooling tests of the rules of the lockfile check (design D7 of ci-pipeline), with a negative control for each
// one. The rules for each entry alone, the reasons of the new versions and the notes have their own tests, in
// the files named after their modules. They prove a gate, so they carry no trace tag.

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { checkUpgrade } from './upgrade-rules.mjs';

const require = createRequire(import.meta.url);
const { makeLockfile } = require('../../../test/support/fixture-lockfile.cjs');

/** @typedef {Record<string, Record<string, unknown> & { version: string }>} Packages */
/** @typedef {{ project?: Record<string, unknown>, packages?: Packages, header?: Record<string, unknown> }} Shop */

const PROJECT = { dependencies: { cart: '^1.0.0', web: '^1.0.0' }, devDependencies: { tool: '^1.0.0' }, engines: { node: '>=20' } };
/** The packages of a shop before the upgrade of parser. npm keeps a copy of ms in each folder that needs it. */
const BEFORE = {
  cart: { version: '1.0.0' },
  decoder: { version: '1.0.0' },
  parser: { version: '1.0.0', dependencies: { decoder: '^1.0.0', ms: '^2.0.0', types: '^1.0.0' } },
  'parser > ms': { version: '2.1.3' },
  tool: { version: '1.0.0', dev: true, dependencies: { ms: '^2.0.0', probe: '^1.0.0' }, optionalDependencies: { color: '^1.0.0' } },
  'tool > ms': { version: '2.1.3', dev: true },
  color: { version: '1.0.0', dev: true, optional: true },
  probe: { version: '1.0.0', dev: true },
  types: { version: '1.0.0' },
  web: { version: '1.0.0', dependencies: { ms: '^2.0.0', parser: '^1.0.0', types: '^1.0.0' }, optionalDependencies: { gone: '*' } },
  'web > ms': { version: '2.1.3' },
};
/**
 * The packages after it. The new parser asks for a newer types, which web gets too, and for probe, which only
 * development needed. npm took the newest decoder, which only parser needs, and one copy of ms is enough now.
 */
const AFTER = {
  cart: BEFORE.cart,
  decoder: { version: '1.2.0' },
  ms: { version: '2.1.3' },
  parser: { version: '1.1.0', dependencies: { decoder: '^1.0.0', ms: '^2.0.0', probe: '^1.0.0', types: '^1.1.0' } },
  tool: BEFORE.tool,
  color: BEFORE.color,
  probe: { version: '1.0.0' },
  types: { version: '1.1.0' },
  web: BEFORE.web,
};
const NOTES = [
  'entries: 11 -> 9, versions of packages: 9 -> 9',
  'decoder: 1.0.0 -> 1.2.0 (only new versions lead to it)',
  'parser: 1.0.0 -> 1.1.0 (named)',
  'types: 1.0.0 -> 1.1.0 (parser@1.1.0 asks for "^1.1.0")',
  'development packages that now reach the runtime: probe@1.0.0',
];

/**
 * @param {Shop} shop
 * @returns {string} its lockfile
 */
function lockfileOf({ project = PROJECT, packages = {}, header = {} }) {
  return JSON.stringify({ ...makeLockfile(project, packages), ...header });
}

/**
 * Judges the upgrade of a shop.
 * @param {{ before?: Shop, after?: Shop, named?: string[] }} [upgrade] what differs from the upgrade of parser
 * @returns {{ notes: string[], failures: string[] }}
 */
function check({ before = {}, after = {}, named = ['parser'] } = {}) {
  return checkUpgrade({
    base: lockfileOf({ packages: BEFORE, ...before }),
    current: lockfileOf({ packages: AFTER, ...after }),
    named,
  });
}

test('it accepts an upgrade with what the new version requires, and prints each change with its reason', () => {
  assert.deepEqual(check(), { notes: NOTES, failures: [] });
});

test('it accepts the new range of a named package in the project', () => {
  const before = { ...PROJECT, dependencies: { ...PROJECT.dependencies, parser: '^1.0.0' } };
  const after = { ...PROJECT, dependencies: { ...PROJECT.dependencies, parser: '^1.1.0' } };
  assert.deepEqual(check({ before: { project: before }, after: { project: after } }).failures, []);
});

test('it accepts a package that only the old version needed and is gone, and a second version of another one', () => {
  const { decoder, ...rest } = AFTER;
  const packages = {
    ...rest,
    parser: { version: '1.1.0', dependencies: { ms: '^2.0.0', types: '^2.0.0' } },
    'parser > types': { version: '2.0.0' },
    probe: BEFORE.probe,
    types: BEFORE.types,
  };
  assert.ok(decoder);
  assert.deepEqual(check({ after: { packages } }).failures, []);
});

test('it accepts a copy that is equal to any of those that the base has of its version', () => {
  const before = { packages: { ...BEFORE, 'web > ms': { version: '2.1.3', license: 'MIT' } } };
  assert.deepEqual(check({ before }).failures, []);
  assert.deepEqual(check({ before, after: { packages: { ...AFTER, ms: { version: '2.1.3', license: 'MIT' } } } }).failures, []);
});

test('a package that keeps its version may get another one of a named package, and only of such a package', () => {
  const tool = { ...BEFORE.tool, dependencies: { ...BEFORE.tool.dependencies, web: '*' } };
  const before = { packages: { ...BEFORE, tool, 'tool > web': { version: '0.9.0', dev: true } } };
  const after = { packages: { ...AFTER, tool } };
  assert.deepEqual(check({ before, after, named: ['parser', 'web'] }).failures, []);
  assert.deepEqual(check({ before, after }).failures, ['tool@1.0.0 gets web@1.0.0, and in the base it got web@0.9.0']);
});

/** @type {[name: string, upgrade: Parameters<typeof check>[0], failures: string[]][]} */
const NEGATIVE = [
  [
    'a new version of a package that is not named',
    { after: { packages: { ...AFTER, cart: { version: '1.0.1' } } } },
    ['nothing in the upgrade requires cart@1.0.1, which the project gets'],
  ],
  [
    'a new version that an unnamed package gets too, and that nothing asks for',
    { after: { packages: { ...AFTER, ms: { version: '2.2.0' } } } },
    ['nothing in the upgrade requires ms@2.2.0, which parser@1.1.0, tool@1.0.0 and web@1.0.0 get'],
  ],
  [
    'an unnamed package that changes without a new version',
    { after: { packages: { ...AFTER, cart: { version: '1.0.0', license: 'MIT', bin: 'cart.js', integrity: `sha512-${'a'.repeat(86)}==` } } } },
    ['cart@1.0.0 has no new version, and its bin, integrity and license changed'],
  ],
  [
    'a named package that changes without a new version',
    { after: { packages: { ...AFTER, cart: { version: '1.0.0', bin: { cart: 'cart.js' } } } }, named: ['parser', 'cart'] },
    ['cart is named, and none of its versions changed', 'cart@1.0.0 has no new version, and its bin changed'],
  ],
  [
    'an unnamed package that gets another version of a package',
    { before: { packages: { ...BEFORE, 'tool > ms': { version: '2.0.0', dev: true } } } },
    ['tool@1.0.0 gets ms@2.1.3, and in the base it got ms@2.0.0'],
  ],
  [
    'an unnamed package that asks for a newer version of another one, and gets it',
    {
      before: { packages: { ...BEFORE, 'tool > ms': { version: '2.0.0', dev: true } } },
      after: { packages: { ...AFTER, tool: { ...BEFORE.tool, dependencies: { ms: '^2.1.0', probe: '^1.0.0' } } } },
    },
    ['tool@1.0.0 has no new version, and its dependencies changed', 'tool@1.0.0 gets ms@2.1.3, and in the base it got ms@2.0.0'],
  ],
  [
    'an unnamed package that asks for one more',
    { after: { packages: { ...AFTER, cart: { version: '1.0.0', dependencies: { ms: '^2.0.0' } } } } },
    ['cart@1.0.0 has no new version, and its dependencies changed'],
  ],
  [
    'a new entry that nobody needs',
    { after: { packages: { ...AFTER, alone: { version: '1.0.0' } } } },
    ['node_modules/alone: nobody needs alone@1.0.0'],
  ],
  [
    'an unnamed package that loses an optional package',
    { after: { packages: Object.fromEntries(Object.entries(AFTER).filter(([name]) => name !== 'color')) } },
    ['tool@1.0.0 gets no copy of color, and in the base it got color@1.0.0'],
  ],
  [
    'an unnamed package that gets an optional peer that it did without',
    {
      before: { packages: { ...BEFORE, cart: { version: '1.0.0', peerDependencies: { ms: '*' }, peerDependenciesMeta: { ms: { optional: true } } } } },
      after: { packages: { ...AFTER, cart: { version: '1.0.0', peerDependencies: { ms: '*' }, peerDependenciesMeta: { ms: { optional: true } } } } },
    },
    ['cart@1.0.0 gets ms@2.1.3, and in the base it got no copy of ms'],
  ],
  [
    'an upgrade that did not happen',
    { after: { packages: BEFORE } },
    ['parser is named, and none of its versions changed'],
  ],
  [
    'a name that the base does not know',
    { named: ['parser', 'praser'] },
    ['praser is named, and the base has no such package'],
  ],
  [
    'a new range of an unnamed package in the project',
    { after: { project: { ...PROJECT, dependencies: { cart: '^1.0.1', web: '^1.0.0' } } } },
    ['the project\'s dependencies: cart changed from "^1.0.0" to "^1.0.1"'],
  ],
  [
    'a package that the project did not ask for',
    { after: { project: { ...PROJECT, dependencies: { ...PROJECT.dependencies, parser: '^1.0.0' } } } },
    ['the project\'s dependencies: parser changed from none to "^1.0.0"'],
  ],
  [
    'a package that the project does not ask for any more',
    { before: { project: { ...PROJECT, dependencies: { ...PROJECT.dependencies, parser: '^1.0.0' } } } },
    ['the project\'s dependencies: parser changed from "^1.0.0" to none'],
  ],
  [
    'a list that the project did not have',
    { after: { project: { ...PROJECT, peerDependencies: { ms: '*' } } } },
    ['the project\'s peerDependencies: ms changed from none to "*"'],
  ],
  [
    'another field of the project',
    { after: { project: { ...PROJECT, engines: { node: '>=1' } } } },
    ["the project's engines changed"],
  ],
  [
    'another field of the lockfile',
    { after: { header: { requires: false } } },
    ["package-lock.json's requires changed"],
  ],
  [
    'an entry that breaks a rule of its own',
    { after: { packages: { ...AFTER, cart: { version: '1.0.0', dev: true } } } },
    ['node_modules/cart: the flags of cart@1.0.0 are [dev], and should be []'],
  ],
];

for (const [name, upgrade, failures] of NEGATIVE) {
  test(`it fails on ${name}`, () => {
    assert.deepEqual(check(upgrade).failures, failures);
  });
}

test('a package that its owner deprecates later did not change', () => {
  const packages = { ...AFTER, cart: { version: '1.0.0', deprecated: 'Use another one.' } };
  assert.deepEqual(check({ after: { packages } }), { notes: NOTES, failures: [] });
});

test('it says once what happens to several copies of a version', () => {
  const nested = { 'cart > ms': { version: '2.1.3', license: 'MIT' }, 'web > ms': { version: '2.1.3', license: 'MIT' } };
  const cart = { version: '1.0.0', dependencies: { ms: '^2.0.0' } };
  assert.deepEqual(check({
    before: { packages: { ...BEFORE, cart, 'cart > ms': { version: '2.1.3' } } },
    after: { packages: { ...AFTER, cart, ...nested } },
  }).failures, ['ms@2.1.3 has no new version, and its license changed']);
});

test('without two lockfiles that it can read, it only says why', () => {
  assert.deepEqual(checkUpgrade({ base: null, current: '{', named: ['parser'] }), {
    notes: [],
    failures: ['in the base, package-lock.json is missing', 'package-lock.json is not valid JSON'],
  });
  assert.deepEqual(checkUpgrade({ base: '{}', current: lockfileOf({}), named: ['parser'] }), {
    notes: [],
    failures: ['in the base, package-lock.json: lockfileVersion must be 3'],
  });
});
