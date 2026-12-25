// Tooling tests of the rule for the files that npm obeys (design D8 of ci-pipeline). The last one applies it to
// this repository. The workflow runs them with node, and not with npm, so none of those files can stop them.
// They prove a gate, so they carry no trace tag.

import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { openRepository } from '../trace/trace-repository.mjs';
import { npmFileFailures } from './npm-files.mjs';

const REPO_ROOT = fileURLToPath(new URL('../../..', import.meta.url));

test('it finds each file that npm obeys, in any folder and letter case', () => {
  const files = ['.npmrc', 'npm-shrinkwrap.json', 'packages/shop/.npmrc', 'packages/shop/npm-shrinkwrap.json', '.NPMRC'];
  assert.deepEqual(
    npmFileFailures(['index.html', ...files]),
    files.map((file) => `${file} changes what npm does before any check can run, so this project keeps none`),
  );
});

test('no other file is one of them', () => {
  const files = ['package.json', 'package-lock.json', 'npmrc', 'xnpmrc', '.npmrc.md', 'docs/a.npmrc', '.npmrc/notes.md', 'xnpm-shrinkwrap.json', 'npm-shrinkwrap_json'];
  assert.deepEqual(npmFileFailures(files), []);
});

test('this repository has none', () => {
  const { files } = openRepository(REPO_ROOT);
  assert.ok([...files].includes('package-lock.json'));
  assert.deepEqual(npmFileFailures(files), []);
});
