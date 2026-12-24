// Tooling tests of the command line that the gates share (design D4 and D5 of ci-pipeline). They prove a
// gate, so they carry no trace tag.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { runCommand } from './command-line.mjs';

const require = createRequire(import.meta.url);
const { makeRepository } = require('../../../test/support/fixture-repository.cjs');

/**
 * Runs a command that must not reach its body, and gives its exit code and what it printed.
 * @param {import('node:test').TestContext} t
 * @param {string[]} args
 * @returns {{ code: number, printed: unknown[][] }}
 */
function refuse(t, args) {
  const error = t.mock.method(console, 'error', () => {});
  const code = runCommand({ name: 'shop check', args, run: () => assert.fail('the body ran') });
  error.mock.restore();
  return { code, printed: error.mock.calls.map((call) => call.arguments) };
}

test('a command gets the given root with its files, and its exit code is the one of its body', (t) => {
  const root = makeRepository(t, { 'a.txt': 'a' }, 'command-line-');
  /** @type {unknown[]} */
  const seen = [];
  const code = runCommand({
    name: 'shop check',
    args: [root],
    run: (repository, repoRoot) => {
      seen.push(repoRoot, repository.files, repository.read('a.txt'));
      return 7;
    },
  });
  assert.equal(code, 7);
  assert.deepEqual(seen, [root, ['a.txt'], 'a']);
});

test('without a root it takes the repository that holds the script', () => {
  const own = fileURLToPath(new URL('../../..', import.meta.url));
  const code = runCommand({
    name: 'shop check',
    args: [],
    run: (repository, repoRoot) => {
      assert.equal(fs.realpathSync(repoRoot), fs.realpathSync(own));
      assert.ok(repository.files.includes('scripts/quality/trace/command-line.mjs'));
      return 0;
    },
  });
  assert.equal(code, 0);
});

test('a root it cannot use, or more than one, gives 2 with the reason, and the body does not run', (t) => {
  assert.deepEqual(refuse(t, ['relative']), { code: 2, printed: [['shop check: relative is not an absolute path']] });
  const folder = path.resolve('scripts');
  assert.deepEqual(refuse(t, [folder, folder]), {
    code: 2,
    printed: [['shop check: give at most one argument, the absolute path of the repository root']],
  });
});

test('any other error of the body stays an error', (t) => {
  const root = makeRepository(t, {}, 'command-line-');
  assert.throws(() => runCommand({ name: 'shop check', args: [root], run: () => { throw new TypeError('a bug'); } }), TypeError);
});
