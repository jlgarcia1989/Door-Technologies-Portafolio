// Tooling tests of the command that runs the suites (design D4 of ci-pipeline), and the guard that holds
// the npm scripts of this repository to it. They prove a gate, so they carry no trace tag.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { SCOPE_FILE, readScope } from './coverage-scope.mjs';
import { coverageArguments, testCommand, whyUnfinished } from './test-command.mjs';

const ROOT = new URL('../../../', import.meta.url);
const PROJECTS = [
  { name: 'shop', include: ['server.js'], tests: ['test/**/*.test.cjs'], fixtures: [] },
  { name: 'tooling', include: ['scripts/**/*.mjs'], tests: ['scripts/**/*.test.mjs', 'e2e/a.test.js'], fixtures: ['test/data.cjs'] },
];

test('the test command runs the tests globs of every project, with the loads guard', () => {
  assert.equal(
    testCommand(PROJECTS),
    'node --test --test-force-exit --require ./test/support/loads-guard.cjs "test/**/*.test.cjs" "scripts/**/*.test.mjs" "e2e/a.test.js"',
  );
});

test('the coverage run adds what to measure and where the report goes, and keeps the flags and the globs', () => {
  assert.deepEqual(coverageArguments(PROJECTS, 'artifacts/coverage/lcov.info'), [
    '--test', '--test-force-exit', '--require', './test/support/loads-guard.cjs',
    '--experimental-test-coverage', '--test-coverage-include-all',
    '--test-coverage-include=server.js', '--test-coverage-include=scripts/**/*.mjs',
    '--test-coverage-exclude=test/**/*.test.cjs', '--test-coverage-exclude=scripts/**/*.test.mjs',
    '--test-coverage-exclude=e2e/a.test.js', '--test-coverage-exclude=test/data.cjs',
    '--test-reporter=spec', '--test-reporter-destination=stdout',
    '--test-reporter=lcov', '--test-reporter-destination=artifacts/coverage/lcov.info',
    'test/**/*.test.cjs', 'scripts/**/*.test.mjs', 'e2e/a.test.js',
  ]);
});

test('a run without an exit code could not start, or a signal ended it', () => {
  assert.equal(whyUnfinished({ error: new Error('spawnSync node ENOENT'), signal: null }), 'spawnSync node ENOENT');
  assert.equal(whyUnfinished({ signal: 'SIGTERM' }), 'SIGTERM');
});

test('npm test runs exactly the tests globs of the scope, and npm run test:coverage takes them from it', () => {
  const read = (/** @type {string} */ file) => fs.readFileSync(new URL(file, ROOT), 'utf8');
  const { scripts } = JSON.parse(read('package.json'));
  assert.equal(scripts.test, testCommand(readScope(read(SCOPE_FILE)).projects));
  assert.equal(scripts['test:coverage'], 'node scripts/quality/coverage/run-coverage.mjs');
});
