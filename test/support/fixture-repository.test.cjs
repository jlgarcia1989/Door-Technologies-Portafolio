'use strict';
// Tooling tests of the git repositories that other tooling tests use as fixtures. They prove the
// harness, so they carry no trace tag.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { fakeTest } = require('./fake-test.cjs');
const { commitWorkTree, makeFolder, makeRepository, setRef } = require('./fixture-repository.cjs');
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

test('a commit holds the work tree and its parents, and nothing of the machine', (t) => {
  const root = makeRepository(t, { 'a.txt': 'one\r\n' }, 'fixture-');
  /** @param {...string} args */
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: 'pipe' });
  const first = commitWorkTree(root, 'first');
  const second = commitWorkTree(root, 'second', [first]);
  fs.writeFileSync(path.join(root, 'b.txt'), 'two');
  const merge = commitWorkTree(root, 'merge', [second, first]);
  assert.equal(git('log', '-1', '--format=%P|%an|%ae|%cn|%ce|%ad|%cd|%s', '--date=raw', merge), `${second} ${first}|Fixture|fixture@example.invalid|Fixture|fixture@example.invalid|1767225600 +0000|1767225600 +0000|merge\n`);
  assert.equal(git('ls-tree', '--name-only', first), 'a.txt\n');
  assert.equal(git('ls-tree', '--name-only', merge), 'a.txt\nb.txt\n');
  assert.equal(git('show', `${first}:a.txt`), 'one\r\n');
});

test('the same work tree, message and parents give the same commit on every run', (t) => {
  const [one, other] = [1, 2].map(() => makeRepository(t, { 'a.txt': 'x' }, 'fixture-'));
  assert.equal(commitWorkTree(one, 'first'), commitWorkTree(other, 'first'));
  assert.notEqual(commitWorkTree(one, 'first'), commitWorkTree(one, 'second'));
});

test('a ref of a fixture names the given commit, and HEAD stays detached there', (t) => {
  const root = makeRepository(t, { 'a.txt': 'x' }, 'fixture-');
  const commit = commitWorkTree(root, 'first');
  setRef(root, 'refs/remotes/origin/main', commit);
  setRef(root, 'HEAD', commit);
  assert.equal(fs.readFileSync(path.join(root, '.git', 'refs', 'remotes', 'origin', 'main'), 'utf8'), `${commit}\n`);
  assert.equal(fs.readFileSync(path.join(root, '.git', 'HEAD'), 'utf8'), `${commit}\n`);
});

test('a fixture takes no setting of git from the machine', async (t) => {
  const files = { 'a.txt': 'one\r\n', 'coverage/lcov.info': 'x' };
  const expected = commitWorkTree(makeRepository(t, files, 'fixture-'), 'first');
  const settings = '[core]\n\tautocrlf = true\n[init]\n\tdefaultObjectFormat = sha256\n\tdefaultRefFormat = reftable\n';
  const home = makeFolder(t, {
    '.gitconfig': settings, '.config/git/config': settings, '.config/git/ignore': 'coverage/\n', '.config/git/attributes': '*.txt text\n',
  }, 'hostile-home-');
  for (const variables of [
    { HOME: home, XDG_CONFIG_HOME: undefined },
    { HOME: undefined, HOMEDRIVE: undefined, HOMEPATH: undefined, USERPROFILE: home, XDG_CONFIG_HOME: path.join(home, '.config') },
  ]) {
    const root = await withEnvironment(variables, () => makeRepository(t, files, 'fixture-'));
    const commit = await withEnvironment(variables, () => commitWorkTree(root, 'first'));
    assert.equal(commit, expected);
    await withEnvironment(variables, () => setRef(root, 'refs/remotes/origin/main', commit));
    assert.equal(fs.readFileSync(path.join(root, '.git', 'refs', 'remotes', 'origin', 'main'), 'utf8'), `${commit}\n`);
  }
});

test('a fixture takes no hook from the machine', (t) => {
  const root = makeRepository(t, { 'a.txt': 'x' }, 'fixture-');
  assert.equal(fs.existsSync(path.join(root, '.git', 'hooks')), false);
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
