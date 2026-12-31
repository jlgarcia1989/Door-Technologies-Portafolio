// Tooling tests of the way the gates run git (design D4 and D5 of ci-pipeline). They prove a gate, so
// they carry no trace tag.

import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { askGit, runGit } from './git-command.mjs';

const require = createRequire(import.meta.url);
const { makeRepository } = require('../../../test/support/fixture-repository.cjs');
const { withEnvironment } = require('../../../test/support/with-environment.cjs');

test('git runs in the given folder, also when the environment names another repository, as in a hook', async (t) => {
  const root = makeRepository(t, { 'año.txt': 'x' }, 'git-command-');
  const named = makeRepository(t, { 'named.txt': 'x' }, 'git-command-named-');
  const gitFolder = path.join(named, '.git');
  await withEnvironment({ GIT_DIR: gitFolder, GIT_INDEX_FILE: path.join(gitFolder, 'index') }, () => {
    assert.equal(runGit(root, ['ls-files', '-z']), 'año.txt\0');
  });
});

test('a long answer comes whole', (t) => {
  // Node.js cuts an answer of more than one MiB unless it is told otherwise.
  const text = 'x'.repeat(2 * 1024 * 1024);
  const root = makeRepository(t, { 'long.txt': text }, 'git-command-');
  assert.ok(runGit(root, ['cat-file', 'blob', ':long.txt']) === text);
});

test('a question that git answers with an error code gives null, and a command that fails throws', (t) => {
  const root = makeRepository(t, { 'a.txt': 'x' }, 'git-command-');
  const [known, unknown] = [['rev-parse', '--verify', ':a.txt'], ['rev-parse', '--verify', ':b.txt']];
  assert.match(String(askGit(root, known)), /^[0-9a-f]{40}\n$/);
  assert.equal(askGit(root, unknown), null);
  assert.throws(() => runGit(root, unknown), /Needed a single revision/);
});

test('a git that cannot start is an error, and no answer', () => {
  assert.throws(() => askGit(path.resolve('no-such-folder'), ['rev-parse']), { code: 'ENOENT' });
});
