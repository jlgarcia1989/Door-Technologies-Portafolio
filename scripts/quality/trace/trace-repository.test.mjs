// Tooling tests of the repository that the trace check reads (design D5). They prove a gate, so they
// carry no trace tag.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { runGit } from './git-command.mjs';
import { InputError } from './input-error.mjs';
import { RootError, openRepository, readFileAt } from './trace-repository.mjs';

const require = createRequire(import.meta.url);
const { commitWorkTree, makeRepository } = require('../../../test/support/fixture-repository.cjs');
const { withEnvironment } = require('../../../test/support/with-environment.cjs');

test('the files are those that git tracks, or would track, in code-unit order', (t) => {
  const root = makeRepository(t, {
    '.gitignore': 'ignored/\n',
    'ignored/tracked-by-nobody.md': 'x',
    'b/tracked.md': 'x',
    'B.md': 'x',
    'deleted.md': 'x',
    'ñandú y más.md': 'x',
  }, 'trace-repository-');
  fs.writeFileSync(path.join(root, 'a new file.md'), 'x');
  fs.rmSync(path.join(root, 'deleted.md'));
  assert.deepEqual(openRepository(root).files, ['.gitignore', 'B.md', 'a new file.md', 'b/tracked.md', 'ñandú y más.md']);
});

test('the files are those of the given root, also when the environment names another repository, as in a hook', async (t) => {
  const root = makeRepository(t, { '.gitignore': 'tracked.md\n', 'tracked.md': 'x' }, 'trace-repository-');
  runGit(root, ['add', '--force', 'tracked.md']);
  const named = makeRepository(t, {}, 'trace-repository-named-');
  await withEnvironment({ GIT_DIR: path.join(named, '.git') }, () => {
    assert.deepEqual(openRepository(root).files, ['.gitignore', 'tracked.md']);
  });
});

test('a file is read with line feeds only and without its byte-order mark, and no other path is read', (t) => {
  const root = makeRepository(t, {
    '.gitignore': 'ignored.md\n',
    'ignored.md': 'x',
    'windows.md': '\uFEFFone\r\ntwo\rthree\n\uFEFFfour',
  }, 'trace-repository-');
  const { read } = openRepository(root);
  assert.equal(read('windows.md'), 'one\ntwo\nthree\n\uFEFFfour');
  assert.equal(read('ignored.md'), null);
  assert.equal(read('ghost.md'), null);
});

test('a file is read in the same way in a commit, whatever the work tree holds now', (t) => {
  const root = makeRepository(t, { 'año y más.md': '\uFEFFone\r\ntwo\n' }, 'trace-repository-');
  const commit = commitWorkTree(root, 'a commit');
  fs.writeFileSync(path.join(root, 'año y más.md'), 'three\n');
  fs.writeFileSync(path.join(root, 'new.md'), 'x');
  assert.equal(readFileAt(root, commit, 'año y más.md'), 'one\ntwo\n');
  assert.equal(readFileAt(root, commit, 'new.md'), null);
});

test('a root that is not the top level of a git work tree is refused', (t) => {
  const refusal = (/** @type {string} */ message) => (/** @type {unknown} */ error) => error instanceof RootError && error.message === message;
  const root = makeRepository(t, { 'inner/a.md': 'x' }, 'trace-repository-');
  const inner = path.join(root, 'inner');
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'trace-repository-outside-'));
  t.after(() => fs.rmSync(outside, { recursive: true, force: true }));
  assert.ok(new RootError() instanceof InputError);
  assert.throws(() => openRepository('relative/folder'), refusal('relative/folder is not an absolute path'));
  assert.throws(() => openRepository(inner), refusal(`${inner} is not the top level of a git work tree`));
  for (const other of [outside, path.join(outside, 'missing'), path.join(inner, 'a.md')]) {
    assert.throws(() => openRepository(other), refusal(`${other} is not a git work tree`));
  }
});
