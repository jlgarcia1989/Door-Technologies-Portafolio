// Tooling tests of the gate of the critical modules (design D4 of ci-pipeline), with a negative control for each
// of its rules. They prove a gate, so they carry no trace tag.

import test from 'node:test';
import assert from 'node:assert/strict';
import { judgeCriticalModules, readCriticalModules } from './critical-modules.mjs';

const APPS = [{ name: 'shop', files: ['lib/tax.js', 'server.js'] }, { name: 'admin', files: ['admin/index.js'] }];

/**
 * @param {unknown} projects
 * @param {object} [fields] of the registry, to add or replace
 * @returns {string}
 */
function registry(projects, fields = {}) {
  return JSON.stringify({ version: 1, basis: 'The fixture says so.', projects, ...fields });
}

test('each app has its list, and a list may be empty', () => {
  assert.deepEqual(readCriticalModules(registry({ shop: ['server.js', 'lib/tax.js'], admin: [] }), APPS), {
    modules: new Map([['shop', ['server.js', 'lib/tax.js']], ['admin', []]]),
    problems: [],
  });
});

const INVALID = [
  ['no file', null, 'critical-modules.json is missing'],
  ['another version', registry({}, { version: 2 }), 'critical-modules.json: version must be 1'],
  ['no basis', registry({ shop: [], admin: [] }, { basis: ' ' }), 'critical-modules.json: basis must be a non-empty string'],
  ['an app without its list', registry({ shop: [] }), 'critical-modules.json: projects.admin must be a list of files'],
  ['a list that is none', registry({ shop: 'server.js', admin: [] }), 'critical-modules.json: projects.shop must be a list of files'],
  ['a blank path', registry({ shop: [' '], admin: [] }), 'critical-modules.json: projects.shop must be a list of files'],
  ['a list of what is no app', registry({ shop: [], admin: [], tooling: [] }), 'critical-modules.json: projects.tooling is no app of project-structure.json'],
  ['a file that the app does not measure', registry({ shop: ['server.js', 'lib/old.js'], admin: [] }), 'critical-modules.json: projects.shop names lib/old.js, and shop measures no such file'],
  ['a file of another app', registry({ shop: [], admin: ['server.js'] }), 'critical-modules.json: projects.admin names server.js, and admin measures no such file'],
];

for (const [name, text, problem] of INVALID) {
  test(`a registry with ${name} has a problem, and gives no module`, () => {
    assert.deepEqual(readCriticalModules(/** @type {string | null} */ (text), APPS), { modules: new Map(), problems: [problem] });
  });
}

test('every problem of a registry is listed', () => {
  assert.deepEqual(readCriticalModules(registry(null, { basis: undefined }), APPS).problems, [
    'critical-modules.json: basis must be a non-empty string',
    'critical-modules.json: projects.shop must be a list of files',
    'critical-modules.json: projects.admin must be a list of files',
  ]);
});

const COVERAGE = new Map([
  ['server.js', { lines: new Map([[1, 1], [2, 0], [3, 0], [5, 0]]), branches: [{ line: 1, hits: 1 }, { line: 2, hits: 0 }, { line: 3, hits: 1 }] }],
  ['lib/tax.js', { lines: new Map([[1, 4]]), branches: [{ line: 1, hits: 4 }] }],
]);

test('a critical module passes when all of its lines and branches ran', () => {
  assert.deepEqual(judgeCriticalModules('shop', ['lib/tax.js'], COVERAGE), {
    notes: ['critical module lib/tax.js: 100 % of its lines ran (1 of 1)', 'critical module lib/tax.js: 100 % of its branches ran (1 of 1)'],
    failures: [],
  });
});

test('a critical module fails under 100 %, by itself, and the failure names what did not run', () => {
  const [lines, branches] = ['critical module server.js: 25 % of its lines ran (1 of 4)', 'critical module server.js: 66.66 % of its branches ran (2 of 3)'];
  const { notes, failures } = judgeCriticalModules('shop', ['lib/tax.js', 'server.js'], COVERAGE);
  assert.deepEqual(notes.slice(2), [lines, branches]);
  assert.deepEqual(failures, [
    `${lines}, and it needs 100 %. Not run: server.js:2-3, server.js:5`,
    `${branches}, and it needs 100 %. Not run: server.js:2`,
  ]);
});

test('an app without critical modules says so', () => {
  assert.deepEqual(judgeCriticalModules('shop', [], COVERAGE), { notes: ['critical modules of shop: none'], failures: [] });
});
