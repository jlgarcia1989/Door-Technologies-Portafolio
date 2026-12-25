// Tooling tests of the coverage run (design D4 of ci-pipeline). Each test runs the suites of a small git
// repository in a temporary folder. They prove a gate, so they carry no trace tag.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { SCOPE_FILE } from './coverage-scope.mjs';
import { REPORT_FILE, parseLcov } from './lcov.mjs';

const require = createRequire(import.meta.url);
const { makeRepository } = require('../../../test/support/fixture-repository.cjs');

const SCRIPT = fileURLToPath(new URL('./run-coverage.mjs', import.meta.url));
const QUALITY = path.resolve(path.dirname(SCRIPT), '..');
const PROJECTS = {
  shop: { include: ['server.js'], tests: ['test/**/*.test.cjs'], fixtures: [], exclusions: 'shop-exclusions.json' },
  tooling: { include: ['test/support/**/*.cjs'], tests: [], fixtures: ['test/support/data.cjs'], exclusions: 'tooling-exclusions.json' },
};
const SHOP_TEST = `'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { priceOf } = require('../server.js');
require('./support/data.cjs');

test('the guard is loaded, and the price is right', () => {
  assert.equal(globalThis.isGuardLoaded, true);
  assert.equal(priceOf('book'), 10);
});
`;

/**
 * @param {Record<string, string>} [changes] files to add or replace
 * @returns {Record<string, string>} the files of a small shop with one test
 */
function shop(changes = {}) {
  return {
    [SCOPE_FILE]: JSON.stringify({ version: 1, rule: 'What the gates measure.', projects: PROJECTS, evidence: [] }),
    'project-structure.json': '{"version":1,"apps":[{"name":"shop"}]}',
    'server.js': "'use strict';\nconst priceOf = (item) => (item === 'book' ? 10 : 20);\nmodule.exports = { priceOf };\n",
    'test/shop.test.cjs': SHOP_TEST,
    'test/support/loads-guard.cjs': "'use strict';\nglobalThis.isGuardLoaded = true;\n",
    'test/support/data.cjs': "'use strict';\nmodule.exports = {};\n",
    'test/support/never.cjs': "'use strict';\nthrow new Error('nothing loads this file');\n",
    ...changes,
  };
}

/**
 * @param {string} script
 * @param {string[]} args
 * @returns {import('node:child_process').SpawnSyncReturns<string>}
 */
function run(script, args) {
  const env = { ...process.env };
  // A test runner that finds it would take itself for a test file of this run, and run nothing.
  delete env.NODE_TEST_CONTEXT;
  return spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', env, windowsHide: true });
}

test('without a root it runs the suites of its own repository, and reports what the scope measures', (t) => {
  const modules = ['coverage', 'trace'].flatMap((folder) => fs.readdirSync(path.join(QUALITY, folder))
    .filter((file) => file.endsWith('.mjs') && !file.endsWith('.test.mjs'))
    .map((file) => [`scripts/quality/${folder}/${file}`, fs.readFileSync(path.join(QUALITY, folder, file), 'utf8')]));
  const root = makeRepository(t, shop(Object.fromEntries(modules)), 'run-coverage-');
  const { status, stdout, stderr } = run(path.join(root, 'scripts/quality/coverage/run-coverage.mjs'), []);
  assert.equal(stderr, '');
  assert.equal(status, 0);
  assert.match(stdout, /^. pass 1$/m);
  const report = parseLcov(fs.readFileSync(path.join(root, REPORT_FILE), 'utf8'));
  assert.deepEqual([...report.keys()].sort(), ['server.js', 'test/support/loads-guard.cjs', 'test/support/never.cjs']);
  assert.deepEqual(report.get('server.js')?.branches.map(({ line, hits }) => [line, hits > 0]), [[1, true], [2, true], [2, false]]);
  assert.deepEqual([...(report.get('test/support/never.cjs')?.lines ?? [])], [[1, 0], [2, 0]]);
});

test('a failing suite gives its exit code, and its report', (t) => {
  const root = makeRepository(t, shop({ 'test/shop.test.cjs': SHOP_TEST.replace('10', '11') }), 'run-coverage-');
  const { status, stdout } = run(SCRIPT, [root]);
  assert.equal(status, 1);
  assert.match(stdout, /^. fail 1$/m);
  assert.ok(parseLcov(fs.readFileSync(path.join(root, REPORT_FILE), 'utf8')).has('server.js'));
});

test('a run that something else ends never passes', (t) => {
  // The run loads the guard before anything else, so this one ends the run as soon as it starts.
  const root = makeRepository(t, shop({ 'test/support/loads-guard.cjs': "'use strict';\nprocess.kill(process.pid);\n" }), 'run-coverage-');
  const { status, stderr } = run(SCRIPT, [root]);
  assert.equal(status, 1);
  // Windows gives a killed process an exit code, and the other systems give the signal.
  assert.equal(stderr.trimEnd(), process.platform === 'win32' ? '' : 'coverage run: the suites did not end by themselves: SIGTERM');
});

test('a run that cannot start never passes', (t) => {
  const projects = structuredClone(PROJECTS);
  // Every glob is an argument of the run, and this one is longer than Windows and Linux allow.
  projects.shop.tests = [`test/**/{shop,${'€'.repeat(60000)}}.test.cjs`];
  const scope = JSON.stringify({ version: 1, rule: 'What the gates measure.', projects, evidence: [] });
  const root = makeRepository(t, shop({ [SCOPE_FILE]: scope }), 'run-coverage-');
  const { status, stdout, stderr } = run(SCRIPT, [root]);
  assert.equal(status, 1);
  assert.equal(stdout, '');
  assert.match(stderr.trimEnd(), /^coverage run: the suites did not end by themselves: spawnSync \S.* (?:ENAMETOOLONG|E2BIG)$/);
});

test('a problem of the scope stops the run, and no earlier report stays', (t) => {
  const stale = { [REPORT_FILE]: 'SF:server.js\nDA:1,1\nend_of_record\n' };
  const unmatched = structuredClone(PROJECTS);
  unmatched.tooling.tests.push('scripts/**/*.test.mjs');
  const cases = [
    [JSON.stringify({ version: 1, rule: 'What the gates measure.', projects: unmatched, evidence: [] }), 'the glob scripts/**/*.test.mjs of tooling matches no file'],
    ['{}', 'version must be 1'],
  ];
  for (const [scope, problem] of cases) {
    const root = makeRepository(t, shop({ ...stale, [SCOPE_FILE]: scope }), 'run-coverage-');
    const { status, stdout, stderr } = run(SCRIPT, [root]);
    assert.equal(status, 1);
    assert.equal(stdout, '');
    assert.equal(stderr.trimEnd(), `coverage run: coverage-scope.json: ${problem}`);
    assert.equal(fs.existsSync(path.join(root, REPORT_FILE)), false);
  }
});

test('it exits with 2 on a root it cannot use, or on more than one', () => {
  const relative = run(SCRIPT, ['relative/folder']);
  assert.equal(relative.status, 2);
  assert.equal(relative.stderr.trimEnd(), 'coverage run: relative/folder is not an absolute path');
  const several = run(SCRIPT, [QUALITY, QUALITY]);
  assert.equal(several.status, 2);
  assert.equal(several.stderr.trimEnd(), 'coverage run: give at most one argument, the absolute path of the repository root');
});
