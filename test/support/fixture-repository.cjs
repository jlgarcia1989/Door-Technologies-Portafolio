'use strict';
// The folders and the small git repositories that tooling tests use as fixtures: each lives in a
// new temporary folder, which the test that made it removes when it ends.

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

/** Who commits, and when: the same on every machine, so that a fixture has the same commits on each run. */
const COMMITTER = Object.freeze({ NAME: 'Fixture', EMAIL: 'fixture@example.invalid', DATE: '2026-01-01T00:00:00Z' });

/**
 * No settings of the machine, and the formats that the tests expect: an object named by its SHA-1, and a
 * file for each ref. The defaults of a later version of git may be others.
 */
const SETTINGS = Object.freeze({
  GIT_CONFIG_NOSYSTEM: '1', GIT_ATTR_NOSYSTEM: '1', GIT_DEFAULT_HASH: 'sha1', GIT_DEFAULT_REF_FORMAT: 'files',
});

/**
 * Runs git in a fixture, with a home folder that does not exist, because git reads settings there.
 *
 * Git gives its hooks variables that name their repository, such as GIT_DIR. With them, the commands of a
 * fixture would change that repository, so they leave out git's variables.
 * @param {string} root
 * @param {...string} args
 * @returns {string} what git printed, without the spaces around it
 */
function git(root, ...args) {
  const inherited = Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_') && name !== 'XDG_CONFIG_HOME');
  const identity = Object.entries(COMMITTER).flatMap(([name, value]) => [[`GIT_AUTHOR_${name}`, value], [`GIT_COMMITTER_${name}`, value]]);
  const env = { ...Object.fromEntries([...inherited, ...identity]), ...SETTINGS, HOME: path.join(root, '.git', 'no-home') };
  return execFileSync('git', args, { cwd: root, env, encoding: 'utf8', stdio: 'pipe' }).trim();
}

/**
 * Writes the given files in a new temporary folder, which is removed when the test ends.
 * @param {Pick<import('node:test').TestContext, 'after'>} t a test, or node:test itself for a whole file
 * @param {Record<string, string>} files path in the folder -> text
 * @param {string} prefix the start of the folder's name, such as `inventory-`
 * @returns {string} the folder
 */
function makeFolder(t, files, prefix) {
  if (!/^[a-z][a-z-]*-$/.test(prefix)) {
    throw new Error(`the folder prefix must be lower-case words that end with a hyphen: ${prefix}`);
  }
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  for (const [file, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(folder, file)), { recursive: true });
    fs.writeFileSync(path.join(folder, file), text);
  }
  return folder;
}

/**
 * Builds a git repository in a new temporary folder, with every given file in its index.
 * @param {Pick<import('node:test').TestContext, 'after'>} t see makeFolder, like the other parameters
 * @param {Record<string, string>} files
 * @param {string} prefix
 * @returns {string} the repository root
 */
function makeRepository(t, files, prefix) {
  const root = makeFolder(t, files, prefix);
  // Without a template, no hook of the machine reaches the fixture.
  git(root, 'init', '--quiet', '--template=');
  git(root, 'add', '--all');
  return root;
}

/**
 * Records the work tree of a fixture as a commit. No branch moves: setRef points one at it.
 * @param {string} root
 * @param {string} message another one for each commit, because equal commits are one commit
 * @param {string[]} [parents]
 * @returns {string} its full SHA
 */
function commitWorkTree(root, message, parents = []) {
  git(root, 'add', '--all');
  const tree = git(root, 'write-tree');
  return git(root, 'commit-tree', tree, '-m', message, ...parents.flatMap((parent) => ['-p', parent]));
}

/**
 * @param {string} root
 * @param {string} ref such as HEAD, which is then detached, or refs/remotes/origin/main
 * @param {string} commit
 * @returns {void}
 */
function setRef(root, ref, commit) {
  git(root, 'update-ref', '--no-deref', ref, commit);
}

module.exports = {
  makeFolder, makeRepository, commitWorkTree, setRef,
};
