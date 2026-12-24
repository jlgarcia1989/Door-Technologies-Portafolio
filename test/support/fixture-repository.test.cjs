'use strict';
// Tooling tests of the git repositories that other tooling tests use as fixtures. They prove the
// harness, so they carry no trace tag.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { fakeTest } = require('./fake-test.cjs');
const { makeFolder, makeRepository } = require('./fixture-repository.cjs');
const { withEnvironment } = require('./with-environment.cjs');

/**
 * @param {string} root
 * @returns {Buffer[]} what a command of git meant for another repository could change
 */
const gitStateOf = (root) => ['config', 'HEAD', 'index'].map((file) => fs.readFileSync(path.join(root, '.git', file)));

test('a fixture holds every given file in its index, byte for byte', (t) => {
  const root = makeRepository(t, { 'windows.txt': 'one\r\ntwo\r\n', 'a/deep/file.txt': 'x' }, 'fixture-');
  /** @param {...string} args */
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: 'pipe' });
  assert.equal(git('ls-files'), 'a/deep/file.txt\nwindows.txt\n');
  assert.equal(git('show', ':windows.txt'), 'one\r\ntwo\r\n');
  assert.equal(fs.readFileSync(path.join(root, 'windows.txt'), 'utf8'), 'one\r\ntwo\r\n');
});

test('the repository that the environment names, as in a git hook, stays as it was', async (t) => {
  const named = makeRepository(t, { 'kept.txt': 'kept' }, 'fixture-named-');
  const before = gitStateOf(named);
  const gitFolder = path.join(named, '.git').replaceAll(path.sep, '/');
  const root = await withEnvironment({ GIT_DIR: gitFolder, GIT_INDEX_FILE: `${gitFolder}/index` }, () =>
    makeRepository(t, { 'other.txt': 'other' }, 'fixture-other-'));
  assert.deepEqual(gitStateOf(named), before);
  assert.notDeepEqual(gitStateOf(root), before);
});

test('the folder is removed when its test ends, even when the fixture cannot be built', async (t) => {
  const { context, end } = fakeTest();
  t.after(end);
  // A temporary folder of its own, because other runs could leave folders in the shared one.
  const temporary = makeFolder(t, {}, 'fixture-temporary-');
  await withEnvironment({ TEMP: temporary, TMP: temporary, TMPDIR: temporary }, () => {
    makeRepository(context, { 'a.txt': 'x' }, 'fixture-ended-');
    assert.throws(() => makeRepository(context, { 'a.txt': 'x', 'a.txt/b.txt': 'x' }, 'fixture-ended-'));
  });
  assert.equal(fs.readdirSync(temporary).length, 2);
  await end();
  assert.deepEqual(fs.readdirSync(temporary), []);
});

test('the start of the folder name must be lower-case words that end with a hyphen', (t) => {
  for (const prefix of ['', 'fixture', 'Fixture-', '-', '../fixture-', 'a/fixture-', undefined, 7]) {
    assert.throws(() => makeRepository(t, {}, /** @type {string} */ (prefix)), /the folder prefix must be lower-case words/, String(prefix));
  }
});
