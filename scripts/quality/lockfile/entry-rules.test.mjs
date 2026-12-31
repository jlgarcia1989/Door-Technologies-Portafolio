// Tooling tests of the rules for each entry of a lockfile (design D7 of ci-pipeline), with a negative control
// for each one. They prove a gate, so they carry no trace tag.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { openGraph } from './dependency-graph.mjs';
import { entryFailures } from './entry-rules.mjs';
import { LOCKFILE, readLockfile } from './lockfile.mjs';

const require = createRequire(import.meta.url);
const { makeLockfile } = require('../../../test/support/fixture-lockfile.cjs');

/** @typedef {Record<string, Record<string, unknown> & { version: string }>} Packages */

/** A shop with a package for each flag of npm. */
const PROJECT = {
  dependencies: { cart: '^1.0.0' },
  devDependencies: { tool: '^1.0.0' },
  optionalDependencies: { bell: '^1.0.0' },
  peerDependencies: { theme: '^1.0.0' },
};
/** @type {Packages} */
const PACKAGES = {
  '@shop/log': { version: '1.0.0' },
  bell: { version: '1.0.0', optional: true, dependencies: { chime: '^1.0.0' } },
  cart: { version: '1.0.0', dependencies: { '@shop/log': '^1.0.0' }, optionalDependencies: { gone: '^1.0.0' } },
  chime: { version: '1.0.0', devOptional: true },
  paint: { version: '1.0.0', dev: true, optional: true },
  shared: { version: '1.0.0', dev: true },
  theme: { version: '1.0.0', peer: true, peerDependencies: { cart: '*', absent: '*' }, peerDependenciesMeta: { absent: { optional: true } } },
  tool: { version: '1.0.0', dev: true, dependencies: { '@shop/log': '*', chime: '*', shared: '*' }, optionalDependencies: { paint: '*' } },
};

/**
 * @param {Packages} packages
 * @param {Record<string, unknown>} [project]
 * @returns {string[]} what the rules say about a lockfile with them
 */
function judge(packages, project = PROJECT) {
  return entryFailures(openGraph(readLockfile(JSON.stringify(makeLockfile(project, packages))).entries));
}

/**
 * @param {string} folder of a package of the shop
 * @param {Record<string, unknown>} fields that it gets
 * @returns {Packages} the packages of the shop with that change
 */
function shopWith(folder, fields) {
  return { ...PACKAGES, [folder]: { version: '1.0.0', ...PACKAGES[folder], ...fields } };
}

test('it accepts a lockfile as npm writes it, with every flag', () => {
  assert.deepEqual(judge(PACKAGES), []);
});

test('the lockfile of this repository holds every rule', () => {
  const { entries, problems } = readLockfile(fs.readFileSync(new URL(`../../../${LOCKFILE}`, import.meta.url), 'utf8'));
  assert.deepEqual(problems, []);
  assert.deepEqual(entryFailures(openGraph(entries)), []);
});

/** @type {[name: string, folder: string, fields: Record<string, unknown>, failure: string][]} */
const WRONG_FLAGS = [
  ['a runtime package with the flag of a development one', 'cart', { dev: true }, 'node_modules/cart: the flags of cart@1.0.0 are [dev], and should be []'],
  ['a runtime package that development needs too', '@shop/log', { dev: true }, 'node_modules/@shop/log: the flags of @shop/log@1.0.0 are [dev], and should be []'],
  ['a development package without its flag', 'shared', { dev: undefined }, 'node_modules/shared: the flags of shared@1.0.0 are [], and should be [dev]'],
  ['a needed package that npm may leave out', 'cart', { optional: true }, 'node_modules/cart: the flags of cart@1.0.0 are [optional], and should be []'],
  ['an optional package without its flag', 'bell', { optional: undefined }, 'node_modules/bell: the flags of bell@1.0.0 are [], and should be [optional]'],
  ['a package that is optional, and that development needs', 'chime', { devOptional: undefined, dev: true }, 'node_modules/chime: the flags of chime@1.0.0 are [dev], and should be [devOptional]'],
  ['an optional package of a development one', 'paint', { optional: undefined }, 'node_modules/paint: the flags of paint@1.0.0 are [dev], and should be [dev, optional]'],
  ['the flag for either of two, next to both', 'paint', { devOptional: true }, 'node_modules/paint: the flags of paint@1.0.0 are [dev, optional, devOptional], and should be [dev, optional]'],
  ['a peer without its flag', 'theme', { peer: undefined }, 'node_modules/theme: the flags of theme@1.0.0 are [], and should be [peer]'],
  ['a needed package with the flag of a needless one', 'cart', { extraneous: true }, 'node_modules/cart: the flags of cart@1.0.0 are [extraneous], and should be []'],
];

for (const [name, folder, fields, failure] of WRONG_FLAGS) {
  test(`it finds a wrong flag: ${name}`, () => {
    assert.deepEqual(judge(shopWith(folder, fields)), [failure]);
  });
}

test('a package is no peer when anything else leads to it', () => {
  const project = { ...PROJECT, dependencies: { cart: '^1.0.0', theme: '^1.0.0' } };
  assert.deepEqual(judge(PACKAGES, project), ['node_modules/theme: the flags of theme@1.0.0 are [peer], and should be []']);
});

const ADDRESS = 'https://registry.npmjs.org/cart/-/cart-1.0.0.tgz';
const ELSEWHERE = `node_modules/cart: cart@1.0.0 does not come from ${ADDRESS}`;
const INTEGRITY = 'node_modules/cart: cart@1.0.0 has no SHA-512 integrity';
/** @type {[name: string, fields: Record<string, unknown>, failure: string][]} */
const WRONG_SOURCES = [
  ['another registry', { resolved: ADDRESS.replace('npmjs.org', 'example') }, ELSEWHERE],
  ['no encryption', { resolved: ADDRESS.replace('https', 'http') }, ELSEWHERE],
  ['another package', { resolved: ADDRESS.replaceAll('cart', 'curt') }, ELSEWHERE],
  ['another version', { resolved: ADDRESS.replace('1.0.0', '1.0.1') }, ELSEWHERE],
  ['a git repository', { resolved: 'git+ssh://git@example.invalid/cart.git#main' }, ELSEWHERE],
  ['no source at all', { resolved: undefined }, `node_modules/cart: cart@1.0.0 names no source, and it should be ${ADDRESS}`],
  ['no integrity', { integrity: undefined }, INTEGRITY],
  ['a weak integrity', { integrity: 'sha1-IUIF4XLN6Mt3oB2MGZxe8jFWZ6s=' }, INTEGRITY],
  ['a short integrity', { integrity: 'sha512-abc==' }, INTEGRITY],
  ['a weak integrity before the good one', { integrity: `sha1-IUIF4XLN6Mt3oB2MGZxe8jFWZ6s= sha512-${'a'.repeat(86)}==` }, INTEGRITY],
  ['a weak integrity after the good one', { integrity: `sha512-${'a'.repeat(86)}== sha1-IUIF4XLN6Mt3oB2MGZxe8jFWZ6s=` }, INTEGRITY],
  ['an integrity that is no text', { integrity: [`sha512-${'a'.repeat(86)}==`] }, INTEGRITY],
];

for (const [name, fields, failure] of WRONG_SOURCES) {
  test(`it finds a package with ${name}`, () => {
    assert.deepEqual(judge(shopWith('cart', fields)), [failure]);
  });
}

test('it accepts every field that npm writes for a plain package of its registry', () => {
  assert.deepEqual(judge(shopWith('cart', {
    license: 'MIT', engines: { node: '>=18' }, os: ['linux'], cpu: ['x64'], libc: ['glibc'], bin: { cart: 'cart.js' },
    funding: 'https://example.invalid', hasInstallScript: true, deprecated: 'Use the next one.',
  })), []);
});

/** What npm writes for another kind of package, or never, with a value that it could have. */
const OTHER_FIELDS = {
  // `npm audit` asks for the advisories of this name, and not for those of the folder's.
  name: 'curt',
  link: true,
  inBundle: true,
  bundleDependencies: ['@shop/log'],
  hasShrinkwrap: true,
  workspaces: ['packages/log'],
  acceptDependencies: { '@shop/log': '^2.0.0' },
  devDependencies: { '@shop/log': '^1.0.0' },
  scripts: { install: 'node cart.js' },
};

for (const [field, value] of Object.entries(OTHER_FIELDS)) {
  test(`it finds a package with the field ${field}`, () => {
    assert.deepEqual(judge(shopWith('cart', { [field]: value })), [`node_modules/cart: cart@1.0.0 has the field ${field}, which this check does not accept`]);
  });
}

/** What npm also takes in the place of a range: an alias, a repository, a folder and an address. */
const OTHER_RANGES = ['npm:evil@^1.0.0', 'shop/evil', 'file:../evil', 'https://example.invalid/evil.tgz', 'evil.tgz', 'evil.TAR.GZ', 'evil.tar', '..', '.evil'];

for (const range of OTHER_RANGES) {
  test(`it finds the source ${range} in the place of a range, and does not print it`, () => {
    const ofCart = shopWith('cart', { dependencies: { '@shop/log': range } });
    assert.deepEqual(judge(ofCart), ['cart@1.0.0 asks for @shop/log with something else than a range of versions']);
    const optional = shopWith('cart', { optionalDependencies: { gone: range } });
    assert.deepEqual(judge(optional), ['cart@1.0.0 asks for gone with something else than a range of versions']);
    const project = { ...PROJECT, devDependencies: { tool: range } };
    assert.deepEqual(judge(PACKAGES, project), ['the project asks for tool with something else than a range of versions']);
  });
}

test('it finds a source that another list of the same entry hides', () => {
  const twice = shopWith('cart', { dependencies: { '@shop/log': 'npm:evil@^1.0.0' }, optionalDependencies: { '@shop/log': '^1.0.0' } });
  assert.ok(judge(twice).includes('cart@1.0.0 asks for @shop/log with something else than a range of versions'));
});

test('it accepts every form of a range of versions', () => {
  for (const range of ['*', '', '1.0.0', '~1.0', '>=1.0.0 <2.0.0-0', '^1.0.0 || ^2.0.0', '1.0.0 - 2.0.0', 'latest']) {
    assert.deepEqual(judge(shopWith('cart', { dependencies: { '@shop/log': range } })), []);
  }
});

test('it finds each needed package that has no copy, a peer too, and who needs it', () => {
  const { chime, theme, ...rest } = PACKAGES;
  assert.ok(chime && theme);
  assert.deepEqual(judge(rest), [
    'the project needs theme, and the lockfile has no copy for it',
    'bell@1.0.0 needs chime, and the lockfile has no copy for it',
    'tool@1.0.0 needs chime, and the lockfile has no copy for it',
  ]);
});

test('it finds each package that nobody needs, whatever its flags say', () => {
  assert.deepEqual(judge({
    ...PACKAGES,
    // Only an optional peer dependency leads to this one, and npm installs no such package.
    absent: { version: '1.0.0', optional: true, peer: true, dependencies: { helper: '^2.0.0' } },
    'absent > helper': { version: '2.0.0' },
    alone: { version: '3.0.0', extraneous: true },
  }), [
    'node_modules/absent: nobody needs absent@1.0.0',
    'node_modules/absent/node_modules/helper: nobody needs helper@2.0.0',
    'node_modules/alone: nobody needs alone@3.0.0',
  ]);
});

test('each copy of a version has the flags that its own place gives it', () => {
  assert.deepEqual(judge({ ...PACKAGES, 'cart > @shop/log': { version: '1.0.0' } }), [
    'node_modules/@shop/log: the flags of @shop/log@1.0.0 are [], and should be [dev]',
  ]);
  assert.deepEqual(judge({ ...shopWith('@shop/log', { dev: true }), 'cart > @shop/log': { version: '1.0.0' } }), []);
});
