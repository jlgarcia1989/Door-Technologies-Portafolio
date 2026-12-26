// Tooling tests of what the entries of a lockfile need (design D7 of ci-pipeline). They prove a gate, so they
// carry no trace tag.

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { openGraph, reach } from './dependency-graph.mjs';
import { readLockfile } from './lockfile.mjs';

const require = createRequire(import.meta.url);
const { makeLockfile } = require('../../../test/support/fixture-lockfile.cjs');

/** @typedef {import('./dependency-graph.mjs').Dependency} Dependency */
/** @typedef {import('./dependency-graph.mjs').Graph} Graph */

/**
 * @param {Record<string, unknown>} project
 * @param {Record<string, object>} packages
 * @returns {Graph} what the lockfile of a small shop says
 */
function graphOf(project, packages) {
  return openGraph(readLockfile(JSON.stringify(makeLockfile(project, packages))).entries);
}

/**
 * @param {Graph} graph
 * @param {string} path of an entry
 * @returns {string[]} what the entry needs, and the folder of the copy that it gets
 */
function needsOf({ project, packages, dependencies }, path) {
  const entry = [project, ...packages].find((candidate) => candidate.path === path);
  return dependencies.get(entry).map(({ name, range, target }) => `${name} ${range} -> ${target?.path ?? 'nothing'}`);
}

test('a package gets the nearest copy, as Node.js looks for it', () => {
  const graph = graphOf({ dependencies: { web: '^1.0.0', ms: '^3.0.0' } }, {
    ms: { version: '3.0.0' },
    web: { version: '1.0.0', dependencies: { ms: '^2.0.0', send: '^1.0.0' } },
    'web > ms': { version: '2.0.0' },
    'web > send': { version: '1.0.0', dependencies: { ms: '^2.0.0', '@shop/log': '^1.0.0', gone: '*' } },
    'web > send > mime': { version: '1.0.0', dependencies: { types: '^2.0.0', ms: '^2.0.0' } },
    'web > send > types': { version: '2.0.0' },
    types: { version: '1.0.0' },
    '@shop/log': { version: '1.0.0', dependencies: { ms: '^3.0.0' } },
    '@shop/log > web': { version: '9.0.0' },
  });
  assert.deepEqual(needsOf(graph, ''), ['web ^1.0.0 -> node_modules/web', 'ms ^3.0.0 -> node_modules/ms']);
  assert.deepEqual(needsOf(graph, 'node_modules/web'), [
    'ms ^2.0.0 -> node_modules/web/node_modules/ms', 'send ^1.0.0 -> node_modules/web/node_modules/send',
  ]);
  assert.deepEqual(needsOf(graph, 'node_modules/web/node_modules/send'), [
    'ms ^2.0.0 -> node_modules/web/node_modules/ms', '@shop/log ^1.0.0 -> node_modules/@shop/log', 'gone * -> nothing',
  ]);
  assert.deepEqual(needsOf(graph, 'node_modules/web/node_modules/send/node_modules/mime'), [
    'types ^2.0.0 -> node_modules/web/node_modules/send/node_modules/types', 'ms ^2.0.0 -> node_modules/web/node_modules/ms',
  ]);
  assert.deepEqual(needsOf(graph, 'node_modules/@shop/log'), ['ms ^3.0.0 -> node_modules/ms']);
});

test('the graph has the project apart from the packages, wherever the lockfile has it', () => {
  const { entries } = readLockfile(JSON.stringify(makeLockfile({}, { a: { version: '1.0.0' }, 'a > b': { version: '2.0.0' } })));
  for (const order of [entries, entries.toReversed()]) {
    const { project, packages } = openGraph(order);
    assert.equal(project.id, 'the project');
    assert.deepEqual(packages.map(({ id }) => id).sort(), ['a@1.0.0', 'b@2.0.0']);
  }
});

/** @type {[name: string, project: Record<string, unknown>, kind: Partial<Dependency>][]} */
const KINDS = [
  ['a dependency', { dependencies: { a: '1' } }, { isDev: false, isOptional: false, isPeer: false }],
  ['a development dependency', { devDependencies: { a: '1' } }, { isDev: true, isOptional: false, isPeer: false }],
  ['an optional dependency', { optionalDependencies: { a: '1' } }, { isDev: false, isOptional: true, isPeer: false }],
  ['a peer dependency', { peerDependencies: { a: '1' }, peerDependenciesMeta: { a: null } }, { isDev: false, isOptional: false, isPeer: true }],
  ['an optional peer dependency', { peerDependencies: { a: '1' }, peerDependenciesMeta: { a: { optional: true } } }, {
    isDev: false, isOptional: true, isPeer: true,
  }],
];

for (const [name, lists, kind] of KINDS) {
  test(`the graph tells ${name} from the others`, () => {
    const { project, dependencies } = graphOf(lists, { a: { version: '1.0.0' } });
    assert.deepEqual(dependencies.get(project).map(({ isDev, isOptional, isPeer }) => ({ isDev, isOptional, isPeer })), [kind]);
  });
}

test('only the project has development dependencies', () => {
  const graph = graphOf({ dependencies: { a: '1' } }, { a: { version: '1.0.0', devDependencies: { b: '1' } }, b: { version: '1.0.0' } });
  assert.deepEqual(needsOf(graph, 'node_modules/a'), []);
});

test('for a package in several lists, the one that npm reads last counts', () => {
  const lists = ['peerDependencies', 'dependencies', 'optionalDependencies', 'devDependencies'];
  for (const [index, last] of lists.entries()) {
    // The order of the lists in the file must not matter.
    const project = Object.fromEntries(lists.slice(0, index + 1).reverse().map((list) => [list, { a: list }]));
    const { dependencies, project: entry } = graphOf(project, { a: { version: '1.0.0' } });
    assert.deepEqual(dependencies.get(entry).map(({ range }) => range), [last]);
  }
});

test('reach finds what the project leads to, through the dependencies that it is told to follow', () => {
  const graph = graphOf({ dependencies: { a: '1' }, devDependencies: { tool: '1' } }, {
    a: { version: '1.0.0', dependencies: { b: '1', gone: '1' } },
    b: { version: '1.0.0', dependencies: { a: '1', c: '1' } },
    c: { version: '1.0.0' },
    tool: { version: '1.0.0', dependencies: { c: '1', d: '1' } },
    d: { version: '1.0.0' },
    alone: { version: '1.0.0', dependencies: { alone: '1' } },
  });
  /** @param {(dependency: Dependency) => boolean} isFollowed */
  const reached = (isFollowed) => [...reach(graph, isFollowed)].map(({ id }) => id).sort();
  assert.deepEqual(reached(() => true), ['a@1.0.0', 'b@1.0.0', 'c@1.0.0', 'd@1.0.0', 'the project', 'tool@1.0.0']);
  assert.deepEqual(reached(({ isDev }) => !isDev), ['a@1.0.0', 'b@1.0.0', 'c@1.0.0', 'the project']);
  assert.deepEqual(reached(({ target }) => target.name !== 'b'), ['a@1.0.0', 'c@1.0.0', 'd@1.0.0', 'the project', 'tool@1.0.0']);
  assert.deepEqual(reached(() => false), ['the project']);
});
