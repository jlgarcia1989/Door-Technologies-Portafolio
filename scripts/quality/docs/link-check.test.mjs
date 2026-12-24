// Tooling tests of the command of the link check (design D9 of ci-pipeline). Each test runs it on a small git
// repository in a temporary folder. The rules have their own tests in link-rules.test.mjs. These tests prove a
// gate, so they carry no trace tag.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { makeFolder, makeRepository } = require('../../../test/support/fixture-repository.cjs');

const SCRIPT = fileURLToPath(new URL('./link-check.mjs', import.meta.url));
const QUALITY = path.resolve(path.dirname(SCRIPT), '..');

/**
 * @param {string[]} args
 * @param {string} [script]
 * @returns {{ status: number | null, printed: string[], errors: string[] }} the exit code, and the lines of
 *   both outputs
 */
function run(args, script = SCRIPT) {
  const { status, stdout, stderr } = spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', windowsHide: true });
  const [printed, errors] = [stdout, stderr].map((text) => text.split(/\r?\n/).filter((line) => line !== ''));
  return { status, printed, errors };
}

test('it passes when each link of each document names something, and prints what it read', (t) => {
  const root = makeRepository(t, {
    'README.md': '# The shop\r\n\r\n[a](docs/guide.md#first-step) [b](https://example.com)\r\n',
    'docs/guide.md': '\uFEFF# First step\n\n[a](../README.md)\n',
  }, 'link-check-');
  assert.deepEqual(run([root]), {
    status: 0,
    printed: [
      'link check: pass.',
      'documents: 2, links to the repository: 2, of them to a heading or an id: 1',
      'addresses outside the repository, which the check does not request: 1',
    ],
    errors: [],
  });
});

test('it exits with 1 on a failure, and lists each one', (t) => {
  const root = makeRepository(t, { 'README.md': '[a](gone.md)\n\n[b](#gone)\n' }, 'link-check-');
  const { status, printed, errors } = run([root]);
  assert.deepEqual([status, printed[0]], [1, 'link check: fail.']);
  assert.deepEqual(errors, [
    '- README.md:1: "gone.md": git tracks no gone.md',
    '- README.md:3: "#gone": README.md has no heading or id gone',
  ]);
});

test('it reads the work tree: a new document counts, and a deleted file and an ignored one are no targets', (t) => {
  const root = makeRepository(t, { '.gitignore': '.env\n', 'README.md': '[a](old.md) [b](.env)\n', 'old.md': '' }, 'link-check-');
  fs.rmSync(path.join(root, 'old.md'));
  fs.writeFileSync(path.join(root, '.env'), '');
  fs.writeFileSync(path.join(root, 'new.md'), '[a](README.md) [b](gone.md)\n');
  assert.deepEqual(run([root]).errors, [
    '- README.md:1: "old.md": git tracks no old.md',
    '- README.md:1: ".env": git tracks no .env',
    '- new.md:1: "gone.md": git tracks no gone.md',
  ]);
});

test('without a root it checks its own repository', (t) => {
  const modules = ['coverage', 'docs', 'trace'].flatMap((folder) => fs.readdirSync(path.join(QUALITY, folder))
    .filter((file) => file.endsWith('.mjs') && !file.endsWith('.test.mjs'))
    .map((file) => [`scripts/quality/${folder}/${file}`, fs.readFileSync(path.join(QUALITY, folder, file), 'utf8')]));
  const root = makeRepository(t, { 'README.md': '[a](gone.md)\n', ...Object.fromEntries(modules) }, 'link-check-');
  const { status, errors } = run([], path.join(root, 'scripts/quality/docs/link-check.mjs'));
  assert.deepEqual([status, errors], [1, ['- README.md:1: "gone.md": git tracks no gone.md']]);
});

test('it exits with 2 on a root that it cannot use, and on an option', (t) => {
  const folder = makeFolder(t, { 'README.md': '' }, 'link-check-');
  assert.deepEqual(run([folder]), { status: 2, printed: [], errors: [`link check: ${folder} is not a git work tree`] });
  const { status, printed, errors } = run([folder, '--base', 'main']);
  assert.deepEqual([status, printed], [2, []]);
  assert.match(errors[0], /^link check: Unknown option '--base'/);
});
