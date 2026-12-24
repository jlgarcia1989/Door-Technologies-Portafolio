'use strict';
// Tooling tests of the git repositories that other tooling tests use as fixtures. They prove the
// harness, so they carry no trace tag.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { makeRepository } = require('./fixture-repository.cjs');

/**
 * @param {string} root
 * @returns {Buffer[]} what a command of git meant for another repository could change
 */
const gitStateOf = (root) => ['config', 'HEAD', 'index'].map((file) => fs.readFileSync(path.join(root, '.git', file)));

/**
 * Stands in for the context of a test, whose end the test decides.
 * @returns {{ context: import('node:test').TestContext, end: () => void }}
 */
function fakeTest() {
  /** @type {(() => void)[]} */
  const cleanups = [];
  const context = { after: (/** @type {() => void} */ cleanup) => cleanups.push(cleanup) };
  return {
    context: /** @type {import('node:test').TestContext} */ (/** @type {unknown} */ (context)),
    end: () => cleanups.splice(0).forEach((cleanup) => cleanup()),
  };
}

test('a fixture holds every given file in its index, byte for byte', (t) => {
  const root = makeRepository(t, { 'windows.txt': 'one\r\ntwo\r\n', 'a/deep/file.txt': 'x' }, 'fixture-');
  /** @param {...string} args */
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: 'pipe' });
  assert.equal(git('ls-files'), 'a/deep/file.txt\nwindows.txt\n');
  assert.equal(git('show', ':windows.txt'), 'one\r\ntwo\r\n');
  assert.equal(fs.readFileSync(path.join(root, 'windows.txt'), 'utf8'), 'one\r\ntwo\r\n');
});

test('the repository that the environment names, as in a git hook, stays as it was', (t) => {
  const named = makeRepository(t, { 'kept.txt': 'kept' }, 'fixture-named-');
  const before = gitStateOf(named);
  const { GIT_DIR, GIT_INDEX_FILE } = process.env;
  const gitFolder = path.join(named, '.git').replaceAll(path.sep, '/');
  let root;
  Object.assign(process.env, { GIT_DIR: gitFolder, GIT_INDEX_FILE: `${gitFolder}/index` });
  try {
    root = makeRepository(t, { 'other.txt': 'other' }, 'fixture-other-');
  } finally {
    for (const [name, value] of Object.entries({ GIT_DIR, GIT_INDEX_FILE })) {
      if (value === undefined) {
        delete process.env[name];
      } else {
        process.env[name] = value;
      }
    }
  }
  assert.deepEqual(gitStateOf(named), before);
  assert.notDeepEqual(gitStateOf(root), before);
});

test('the folder is removed when its test ends, even when the fixture cannot be built', (t) => {
  const { context, end } = fakeTest();
  t.after(end);
  const leftovers = () => fs.readdirSync(os.tmpdir()).filter((name) => name.startsWith('fixture-ended-'));
  makeRepository(context, { 'a.txt': 'x' }, 'fixture-ended-');
  assert.throws(() => makeRepository(context, { 'a.txt': 'x', 'a.txt/b.txt': 'x' }, 'fixture-ended-'));
  assert.equal(leftovers().length, 2);
  end();
  assert.deepEqual(leftovers(), []);
});

test('the start of the folder name must be lower-case words that end with a hyphen', (t) => {
  for (const prefix of ['', 'fixture', 'Fixture-', '-', '../fixture-', 'a/fixture-', undefined, 7]) {
    assert.throws(() => makeRepository(t, {}, /** @type {string} */ (prefix)), /the folder prefix must be lower-case words/, String(prefix));
  }
});
