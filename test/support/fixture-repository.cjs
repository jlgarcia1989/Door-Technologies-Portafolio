'use strict';
// The small git repositories that tooling tests use as fixtures: each lives in a new temporary
// folder, which the test that made it removes when it ends.

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

/**
 * Git gives its hooks variables that name their repository, such as GIT_DIR. With them, the commands of
 * a fixture would change that repository.
 * @returns {Record<string, string | undefined>} the environment without git's variables
 */
function environmentWithoutGit() {
  return Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_')));
}

/**
 * Builds a git repository in a new temporary folder, with every given file in its index. The
 * folder is removed when the test ends.
 * @param {import('node:test').TestContext} t
 * @param {Record<string, string>} files repository path -> text
 * @param {string} prefix the start of the folder's name, such as `inventory-`
 * @returns {string} the repository root
 */
function makeRepository(t, files, prefix) {
  if (!/^[a-z][a-z-]*-$/.test(prefix)) {
    throw new Error(`the folder prefix must be lower-case words that end with a hyphen: ${prefix}`);
  }
  const root = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const env = environmentWithoutGit();
  /** @param {...string} args */
  const git = (...args) => execFileSync('git', ['-c', 'core.autocrlf=false', ...args], { cwd: root, env, stdio: 'pipe' });
  git('init', '--quiet');
  for (const [file, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), text);
  }
  git('add', '--all');
  return root;
}

module.exports = { makeRepository };
