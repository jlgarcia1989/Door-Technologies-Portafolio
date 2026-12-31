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
const { commitWorkTree, makeRepository, setRef } = require('../../../test/support/fixture-repository.cjs');
const { FILES, taggedTests, traceFloors, tracedShop } = require('../../../test/support/spec-fixtures.cjs');
const { environmentOfCommand } = require('../../../test/support/with-environment.cjs');

const SCRIPT = fileURLToPath(new URL('./trace-check.mjs', import.meta.url));
const FOLDER = path.dirname(SCRIPT);
const SCRIPTS = path.resolve(FOLDER, '../..');

/**
 * @param {import('node:test').TestContext} t
 * @param {Record<string, string>} [changes] what differs from the files of a shop that passes
 * @returns {{ root: string, base: string }} a repository whose only commit, where HEAD and origin/main are,
 *   holds them
 */
function shop(t, changes) {
  const root = makeRepository(t, tracedShop(changes), 'trace-check-');
  const base = commitWorkTree(root, 'base');
  ['HEAD', 'refs/remotes/origin/main'].forEach((ref) => setRef(root, ref, base));
  return { root, base };
}

/**
 * @param {string} script
 * @param {string[]} args
 * @param {Record<string, string>} [environment] the variables of the run
 * @returns {import('node:child_process').SpawnSyncReturns<string>}
 */
function runScript(script, args, environment) {
  return spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', env: environmentOfCommand(environment), windowsHide: true });
}

test('it checks its own repository, or the one of the given root, and it exits with 0 on a pass', (t) => {
  const modules = ['ci', 'quality/trace'].flatMap((folder) => fs.readdirSync(path.join(SCRIPTS, folder))
    .filter((file) => file.endsWith('.mjs') && !file.endsWith('.test.mjs'))
    .map((file) => [`scripts/${folder}/${file}`, fs.readFileSync(path.join(SCRIPTS, folder, file), 'utf8')]));
  const { root } = shop(t, Object.fromEntries(modules));
  const run = runScript(path.join(root, 'scripts', 'quality', 'trace', 'trace-check.mjs'), []);
  assert.equal(run.stderr, '');
  assert.equal(run.status, 0);
  const lines = run.stdout.trimEnd().split('\n');
  assert.equal(lines[0], 'trace check: pass. Requirements 2 of 2 (100 %), scenarios 3 of 3 (100 %).');
  const day = /^Reports: artifacts\/trace\/(\d{4}-\d{2}-\d{2})\.md and artifacts\/trace\/\1\.json$/.exec(lines[1])?.[1];
  assert.deepEqual(fs.readdirSync(path.join(root, 'artifacts', 'trace')).sort(), [`${day}.json`, `${day}.md`]);
  const given = runScript(SCRIPT, [root]);
  // Only the first line, because the next one names the day, which may have changed.
  assert.deepEqual([given.status, given.stderr, given.stdout.split('\n')[0]], [0, '', lines[0]]);
});

test('it exits with 1 on a failure, lists it, and adds the report to the job summary', (t) => {
  const { root } = shop(t, { 'test/extra.test.cjs': taggedTests('shop/gone') });
  const summaryPath = path.join(root, 'job-summary.md');
  const run = runScript(SCRIPT, [root], { GITHUB_STEP_SUMMARY: summaryPath });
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

test('it compares the floors with those of the base, which the event names in CI and --base in a local run', (t) => {
  const { root, base } = shop(t, { [FILES.floors]: traceFloors(80, 80) });
  /** @param {number} floor @param {string} parent */
  const commitFloors = (floor, parent) => {
    fs.writeFileSync(path.join(root, FILES.floors), traceFloors(floor, 80));
    return commitWorkTree(root, `floors at ${floor}`, [parent]);
  };
  const raised = commitFloors(90, base);
  const head = commitFloors(85, raised);
  setRef(root, 'HEAD', head);
  assert.equal(runScript(SCRIPT, [root]).stderr, '');
  const lowered = runScript(SCRIPT, [root, '--base', raised]);
  assert.equal(lowered.status, 1);
  assert.equal(
    lowered.stderr.trimEnd(),
    '- trace-floors.json: projects.traceability.requirements went down from 90 to 85. A floor never goes down: only the owner waives one',
  );
  const pushed = { GITHUB_ACTIONS: 'true', EVENT_NAME: 'push', GITHUB_SHA: head };
  assert.equal(runScript(SCRIPT, [root], { ...pushed, PUSH_BEFORE_SHA: base }).stderr, '');
  assert.equal(runScript(SCRIPT, [root], { ...pushed, PUSH_BEFORE_SHA: raised }).stderr, lowered.stderr);
});

test('it exits with 2 on a root or a base that it cannot use, or on more than one root', (t) => {
  const unknown = runScript(SCRIPT, [shop(t).root, '--base', 'ghost']);
  assert.equal(unknown.status, 2);
  assert.equal(unknown.stderr.trimEnd(), 'trace check: local: the base "ghost" names no commit of this clone');
  const relative = runScript(SCRIPT, ['relative/folder']);
  assert.equal(relative.status, 2);
  assert.equal(relative.stderr.trimEnd(), 'trace check: relative/folder is not an absolute path');
  const several = runScript(SCRIPT, [FOLDER, FOLDER]);
  assert.equal(several.status, 2);
  assert.equal(several.stderr.trimEnd(), 'trace check: give at most one argument, the absolute path of the repository root');
});
