// Tooling tests of the command line of the trace check (design D5). Each test runs it on a small git
// repository in a temporary folder. The rules have their own tests in trace-rules.test.mjs. These tests
// prove a gate, so they carry no trace tag.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { makeRepository } = require('../../../test/support/fixture-repository.cjs');
const { FILES, taggedTests, tracedShop } = require('../../../test/support/spec-fixtures.cjs');

const SCRIPT = fileURLToPath(new URL('./trace-check.mjs', import.meta.url));
const FOLDER = path.dirname(SCRIPT);

/**
 * @param {string} script
 * @param {string[]} args
 * @param {string} [summaryPath]
 * @returns {import('node:child_process').SpawnSyncReturns<string>}
 */
function runScript(script, args, summaryPath) {
  /** @type {NodeJS.ProcessEnv} */
  const env = { ...process.env };
  delete env.GITHUB_STEP_SUMMARY;
  if (summaryPath !== undefined) {
    env.GITHUB_STEP_SUMMARY = summaryPath;
  }
  return spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', env, windowsHide: true });
}

test('without a root it checks its own repository, and it exits with 0 on a pass', (t) => {
  const modules = fs.readdirSync(FOLDER).filter((file) => file.endsWith('.mjs') && !file.endsWith('.test.mjs'));
  const tool = modules.map((file) => [`scripts/quality/trace/${file}`, fs.readFileSync(path.join(FOLDER, file), 'utf8')]);
  const root = makeRepository(t, tracedShop(Object.fromEntries(tool)), 'trace-check-');
  const run = runScript(path.join(root, 'scripts', 'quality', 'trace', 'trace-check.mjs'), []);
  assert.equal(run.stderr, '');
  assert.equal(run.status, 0);
  const lines = run.stdout.trimEnd().split('\n');
  assert.equal(lines[0], 'trace check: pass. Requirements 2 of 2 (100 %), scenarios 3 of 3 (100 %).');
  const day = /^Reports: artifacts\/trace\/(\d{4}-\d{2}-\d{2})\.md and artifacts\/trace\/\1\.json$/.exec(lines[1])?.[1];
  assert.deepEqual(fs.readdirSync(path.join(root, 'artifacts', 'trace')).sort(), [`${day}.json`, `${day}.md`]);
});

test('it exits with 1 on a failure, lists it, and adds the report to the job summary', (t) => {
  const root = makeRepository(t, tracedShop({ 'test/extra.test.cjs': taggedTests('shop/gone') }), 'trace-check-');
  const summaryPath = path.join(root, 'job-summary.md');
  const run = runScript(SCRIPT, [root], summaryPath);
  assert.equal(run.status, 1);
  assert.match(run.stdout, /^trace check: fail\. Requirements 2 of 2 \(100 %\), scenarios 3 of 3 \(100 %\)\.$/m);
  assert.equal(run.stderr.trimEnd(), '- stale tag at test/extra.test.cjs:4: no spec defines shop/gone');
  assert.match(fs.readFileSync(summaryPath, 'utf8'), /^# Trace check: fail$/m);
  fs.rmSync(path.join(root, FILES.scope));
  const stopped = runScript(SCRIPT, [root]);
  assert.equal(stopped.status, 1);
  assert.match(stopped.stdout, /^trace check: fail\. The release scope is invalid, so no coverage is measured\.$/m);
  assert.equal(stopped.stderr.trimEnd(), '- release-scope.json is missing');
});

test('it exits with 2 on a root it cannot use, or on more than one', () => {
  const relative = runScript(SCRIPT, ['relative/folder']);
  assert.equal(relative.status, 2);
  assert.equal(relative.stderr.trimEnd(), 'trace check: relative/folder is not an absolute path');
  const several = runScript(SCRIPT, [FOLDER, FOLDER]);
  assert.equal(several.status, 2);
  assert.equal(several.stderr.trimEnd(), 'trace check: give at most one argument, the absolute path of the repository root');
});
