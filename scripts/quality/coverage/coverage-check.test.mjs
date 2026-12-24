// Tooling tests of the command line of the coverage check (design D4 of ci-pipeline). Each test runs it on
// a small git repository in a temporary folder. The rules have their own tests in coverage-rules.test.mjs.
// These tests prove a gate, so they carry no trace tag.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { SCOPE_FILE } from './coverage-scope.mjs';
import { REPORT_FILE } from './lcov.mjs';

const require = createRequire(import.meta.url);
const { makeRepository } = require('../../../test/support/fixture-repository.cjs');

const SCRIPT = fileURLToPath(new URL('./coverage-check.mjs', import.meta.url));
const PROJECTS = {
  shop: { include: ['server.js'], tests: [], fixtures: [] },
  tooling: { include: ['check.mjs'], tests: [], fixtures: [] },
};
const REPORT = [
  'TN:', 'SF:check.mjs', 'BRDA:1,0,0,1', 'DA:1,1', 'end_of_record',
  'SF:server.js', 'BRDA:1,0,0,1', 'BRDA:1,1,0,0', 'DA:1,3', 'DA:2,0', 'DA:3,1', 'end_of_record', '',
].join('\n');

/**
 * @param {import('node:test').TestContext} t
 * @param {number} lineFloor
 * @returns {string} the root of a shop with that floor
 */
function shop(t, lineFloor) {
  return makeRepository(t, {
    [SCOPE_FILE]: JSON.stringify({ version: 1, rule: 'What the gates measure.', projects: PROJECTS }),
    'project-structure.json': '{"version":1,"apps":[{"name":"shop"}]}',
    'scripts/quality/coverage/coverage-floors.json': JSON.stringify({
      version: 1, projects: { shop: { line: lineFloor, branch: 50, basis: 'Measured in the fixture.' } },
    }),
    'server.js': 'one\ntwo\nthree\n',
    'check.mjs': 'one\n',
    [REPORT_FILE]: REPORT,
  }, 'coverage-check-');
}

/**
 * @param {string[]} args
 * @returns {import('node:child_process').SpawnSyncReturns<string>}
 */
function run(args) {
  return spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8', windowsHide: true });
}

const MEASURED = [
  'shop: 66.66 % of its lines ran (2 of 3), floor 66 %',
  'shop: 50 % of its branches ran (1 of 2), floor 50 %',
  'tooling: 100 % of its lines ran (1 of 1), no floor',
  'tooling: 100 % of its branches ran (1 of 1), no floor',
];

test('it prints what each project measures, and exits with 0 on a pass', (t) => {
  const { status, stdout, stderr } = run([shop(t, 66)]);
  assert.equal(stderr, '');
  assert.equal(status, 0);
  assert.deepEqual(stdout.trimEnd().split('\n'), ['coverage check: pass.', ...MEASURED]);
});

test('it exits with 1 on a failure, and lists it', (t) => {
  const { status, stdout, stderr } = run([shop(t, 67)]);
  assert.equal(status, 1);
  assert.deepEqual(stdout.trimEnd().split('\n'), ['coverage check: fail.', 'shop: 66.66 % of its lines ran (2 of 3), floor 67 %', ...MEASURED.slice(1)]);
  assert.equal(stderr.trimEnd(), '- shop: 66.66 % of its lines ran (2 of 3), under the floor of 67 %');
});

test('without a report it exits with 1, and says how to write one', (t) => {
  const root = shop(t, 66);
  fs.rmSync(path.join(root, REPORT_FILE));
  const { status, stdout, stderr } = run([root]);
  assert.equal(status, 1);
  assert.equal(stdout.trimEnd(), 'coverage check: fail.');
  assert.equal(stderr.trimEnd(), '- artifacts/coverage/lcov.info is missing: npm run test:coverage writes it');
});

test('it exits with 2 on a root it cannot use', () => {
  const { status, stderr } = run(['relative/folder']);
  assert.equal(status, 2);
  assert.equal(stderr.trimEnd(), 'coverage check: relative/folder is not an absolute path');
});
