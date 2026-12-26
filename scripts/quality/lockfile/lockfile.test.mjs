// Tooling tests of the reader of package-lock.json (design D7 of ci-pipeline). They prove a gate, so they
// carry no trace tag.

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { idsOf, readLockfile, versionsOf } from './lockfile.mjs';

const require = createRequire(import.meta.url);
const { makeLockfile } = require('../../../test/support/fixture-lockfile.cjs');

/**
 * @param {Record<string, unknown>} packages the entries that replace those of the fixture, by their folder
 * @returns {string} the text of a lockfile with them
 */
function lockfileWith(packages) {
  return JSON.stringify({ ...makeLockfile({}, {}), packages: { '': { name: 'shop' }, ...packages } });
}

test('each entry is a copy of a package in a folder, and the first one is the project', () => {
  const project = { dependencies: { '@shop/cart': '^2.0.0' }, devDependencies: { ms: '^2.1.0' } };
  const lockfile = makeLockfile(project, {
    '@shop/cart': { version: '2.0.0', dependencies: { ms: '^2.0.0' } },
    '@shop/cart > ms': { version: '2.0.0', license: 'MIT', deprecated: 'Use the next one.', optional: true, dev: true, peer: true },
    ms: { version: '2.1.3', peer: true, devOptional: true, extraneous: true },
  });
  const { header, entries, problems } = readLockfile(JSON.stringify(lockfile));
  assert.deepEqual(problems, []);
  assert.deepEqual(header, { name: 'shop', version: '1.0.0', lockfileVersion: 3, requires: true });
  assert.deepEqual(entries.map(({ path, name, id, flags }) => ({ path, name, id, flags })), [
    { path: '', name: '', id: 'the project', flags: [] },
    { path: 'node_modules/@shop/cart', name: '@shop/cart', id: '@shop/cart@2.0.0', flags: [] },
    { path: 'node_modules/@shop/cart/node_modules/ms', name: 'ms', id: 'ms@2.0.0', flags: ['peer', 'dev', 'optional'] },
    { path: 'node_modules/ms', name: 'ms', id: 'ms@2.1.3', flags: ['extraneous', 'peer', 'devOptional'] },
  ]);
  const { resolved, integrity } = lockfile.packages['node_modules/@shop/cart/node_modules/ms'];
  assert.deepEqual(entries.map(({ content }) => content).slice(0, 3), [
    { name: 'shop', version: '1.0.0', ...project },
    lockfile.packages['node_modules/@shop/cart'],
    { version: '2.0.0', resolved, integrity, license: 'MIT' },
  ]);
});

test('a flag counts when npm would take it as set', () => {
  const { entries } = readLockfile(lockfileWith({
    'node_modules/a': { version: '1.0.0', dev: false }, 'node_modules/b': { version: '1.0.0', dev: 'yes' },
  }));
  assert.deepEqual(entries.map(({ flags }) => flags), [[], [], ['dev']]);
});

test('the entries of a lockfile are copies of versions', () => {
  const { entries } = readLockfile(JSON.stringify(makeLockfile({}, {
    ms: { version: '10.0.0' }, 'web > ms': { version: '9.0.1' }, 'web > send > ms': { version: '10.0.0' }, web: { version: '1.0.0-rc.1+b' },
  })));
  assert.deepEqual([...idsOf(entries)], ['the project', 'ms@10.0.0', 'ms@9.0.1', 'web@1.0.0-rc.1+b']);
  assert.deepEqual([...versionsOf(entries.slice(1))], [['ms', ['9.0.1', '10.0.0']], ['web', ['1.0.0-rc.1+b']]]);
});

test('a scope may end like the folder that holds the packages', () => {
  const { entries } = readLockfile(JSON.stringify(makeLockfile({}, { '@my-node_modules/cart': { version: '1.0.0' } })));
  assert.deepEqual(entries.map(({ name }) => name), ['', '@my-node_modules/cart']);
});

const UNREADABLE = [
  ['a missing file', null, 'package-lock.json is missing'],
  ['text that is not JSON', '{', 'package-lock.json is not valid JSON'],
  ['a list', '[]', 'package-lock.json: lockfileVersion must be 3'],
  ['null', 'null', 'package-lock.json: lockfileVersion must be 3'],
  ['the form of an older npm', '{"lockfileVersion":2,"packages":{"":{}}}', 'package-lock.json: lockfileVersion must be 3'],
  ['a file without packages', '{"lockfileVersion":3}', 'package-lock.json: packages must be an object with an entry for the project'],
  ['a list of packages', '{"lockfileVersion":3,"packages":[]}', 'package-lock.json: packages must be an object with an entry for the project'],
  ['packages without the project', '{"lockfileVersion":3,"packages":{}}', 'package-lock.json: packages must be an object with an entry for the project'],
  ['a file with an odd field', '{"lockfileVersion":3,"packages":{"":{}},"a\\nb":1}', 'package-lock.json: "a\\nb" is not the name of a field'],
];

for (const [name, text, problem] of UNREADABLE) {
  test(`${name} is no lockfile`, () => {
    assert.deepEqual(readLockfile(/** @type {string | null} */ (text)), { header: {}, entries: [], problems: [problem] });
  });
}

const ODD_FOLDERS = [
  'shop', 'packages/cart', 'node_modules/', 'node_modules/@shop', 'node_modules/a/b', 'node_modules/a/', '../node_modules/a',
  'node_modules/a/node_modules', 'node_modules/a/node_modules/', '/node_modules/a', 'node_modules//a',
  'node_modules/..', 'node_modules/.bin', 'node_modules/@../a', 'node_modules/a b', 'node_modules/a\nb', 'node_modules/a\\b',
];

test('an entry in any other place than the folder of a package is a problem', () => {
  const packages = Object.fromEntries(ODD_FOLDERS.map((folder) => [folder, { version: '1.0.0' }]));
  assert.deepEqual(readLockfile(lockfileWith(packages)), {
    header: {},
    entries: [],
    problems: ODD_FOLDERS.map((folder) => `package-lock.json: ${JSON.stringify(folder)} is not the folder of a package`),
  });
});

const ODD_ENTRIES = [
  ['a list', [], ['must be an object']],
  ['null', null, ['must be an object']],
  ['an entry without a version, such as a link', { resolved: 'packages/a', link: true }, ['must have a version']],
  ['a version with more text after it', { version: '1.0.0\nlatest' }, ['must have a version']],
  ['a version with more text before it', { version: 'v1.0.0' }, ['must have a version']],
  ['a version that is no text', { version: ['1.0.0'] }, ['must have a version']],
  ['a field with an odd name', { version: '1.0.0', 'bin\nx': {} }, ['"bin\\nx" is not the name of a field']],
  ['a list of names', { version: '1.0.0', dependencies: ['ms'] }, ['dependencies must give a range for each package']],
  ['a name that is none', { version: '1.0.0', dependencies: { 'ms\nx': '1' } }, ['dependencies must give a range for each package']],
  ['a range that is no text', { version: '1.0.0', optionalDependencies: { ms: 2 } }, ['optionalDependencies must give a range for each package']],
  ['odd peers', { version: '1.0.0', peerDependencies: 'ms', peerDependenciesMeta: [] }, [
    'peerDependencies must give a range for each package', 'peerDependenciesMeta must be an object',
  ]],
];

for (const [name, entry, problems] of ODD_ENTRIES) {
  test(`${name} is an entry that the check cannot read`, () => {
    assert.deepEqual(readLockfile(lockfileWith({ 'node_modules/a': entry })), {
      header: {}, entries: [], problems: /** @type {string[]} */ (problems).map((problem) => `package-lock.json: "node_modules/a": ${problem}`),
    });
  });
}

test('the project needs no version, and its lists have the same form', () => {
  assert.deepEqual(readLockfile(JSON.stringify({ lockfileVersion: 3, packages: { '': { devDependencies: 1 } } })).problems, [
    'package-lock.json: the project: devDependencies must give a range for each package',
  ]);
  assert.deepEqual(readLockfile('{"lockfileVersion":3,"packages":{"":{}}}').problems, []);
  assert.deepEqual(readLockfile('{"lockfileVersion":3,"packages":{"":null}}').problems, ['package-lock.json: the project: must be an object']);
});
