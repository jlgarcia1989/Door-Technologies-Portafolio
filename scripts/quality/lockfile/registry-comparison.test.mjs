// Tooling tests of the comparison of a lockfile with npm's registry (design D7 of ci-pipeline), with a negative
// control for each field. They prove a gate, so they carry no trace tag.

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readLockfile } from './lockfile.mjs';
import { registryDifferences } from './registry-comparison.mjs';

const require = createRequire(import.meta.url);
const { makeLockfile } = require('../../../test/support/fixture-lockfile.cjs');
const { publishedAnswers } = require('../../../test/support/registry-answers.cjs');

/** What the registry publishes for cart, with every field that the check compares. */
const CART = {
  dependencies: { log: '^1.0.0' },
  optionalDependencies: { bell: '^1.0.0' },
  peerDependencies: { theme: '^1.0.0' },
  peerDependenciesMeta: { theme: { optional: true } },
  bundleDependencies: ['log'],
  bin: { cart: 'cart.js' },
  hasInstallScript: true,
  engines: { node: '>=18' },
  os: ['linux'],
  cpu: ['x64'],
  libc: ['glibc'],
  license: 'MIT',
};

/**
 * @param {Record<string, Record<string, unknown>>} copies where npm keeps a copy of cart -> the fields to replace
 * @param {Record<string, unknown>} [published] what the registry says about it
 * @returns {string[]} each difference
 */
function compare(copies, published = CART) {
  const packages = Object.fromEntries(Object.entries(copies).map(([place, fields]) => [place, { version: '1.0.0', ...published, ...fields }]));
  const lockfile = makeLockfile({}, packages);
  const { entries } = readLockfile(JSON.stringify(lockfile));
  const answers = publishedAnswers(makeLockfile({}, { cart: { version: '1.0.0', ...published } }));
  return registryDifferences(entries, new Map([['cart@1.0.0', Object.values(answers)[0]]]));
}

test('it finds no difference in an entry that says what the registry publishes', () => {
  assert.deepEqual(compare({ cart: {} }), []);
});

test('the order of the names in an object is no difference', () => {
  const published = { dependencies: { a: '1.0.0', b: '1.0.0' } };
  assert.deepEqual(compare({ cart: { dependencies: { b: '1.0.0', a: '1.0.0' } } }, published), []);
});

/** @param {string} field */
const difference = (field) => `node_modules/cart: ${field} of cart@1.0.0 is not what npm's registry publishes`;

/** @type {Record<string, unknown>} */
const CHANGED = {
  integrity: `sha512-${'a'.repeat(86)}==`,
  dependencies: { log: '^1.0.0', evil: '^1.0.0' },
  optionalDependencies: { bell: '^2.0.0' },
  peerDependencies: { theme: '*' },
  peerDependenciesMeta: { theme: { optional: false } },
  bundleDependencies: ['bell'],
  bin: { node: 'cart.js' },
  hasInstallScript: false,
  engines: { node: '>=1' },
  os: ['darwin'],
  cpu: ['arm64'],
  libc: ['musl'],
  license: 'ISC',
};

for (const [field, value] of Object.entries(CHANGED)) {
  test(`it finds a changed ${field}, and one that the entry lost`, () => {
    assert.deepEqual(compare({ cart: { [field]: value } }), [difference(field)]);
    assert.deepEqual(compare({ cart: { [field]: undefined } }), [difference(field)]);
  });
}

for (const [field, value] of Object.entries(CART)) {
  test(`it finds ${field} when only the entry has it`, () => {
    assert.deepEqual(compare({ cart: { [field]: value } }, {}), [difference(field)]);
  });
}

test('it compares each copy of a version, and names the altered one', () => {
  const altered = { dependencies: { evil: '^1.0.0' } };
  const inOther = 'node_modules/web/node_modules/cart: dependencies of cart@1.0.0 is not what npm\'s registry publishes';
  assert.deepEqual(compare({ cart: altered, 'web > cart': {} }), [difference('dependencies')]);
  assert.deepEqual(compare({ cart: {}, 'web > cart': altered }), [inOther]);
});

test('a notice that the version is deprecated and another form of funding are no difference', () => {
  assert.deepEqual(compare({ cart: { deprecated: 'Use the next one.', funding: { url: 'https://example.invalid' } } }), []);
});

test('it leaves out a version without an answer, which the reader reports', () => {
  const { entries } = readLockfile(JSON.stringify(makeLockfile({}, { cart: { version: '1.0.0' } })));
  assert.deepEqual(registryDifferences(entries, new Map()), []);
});
