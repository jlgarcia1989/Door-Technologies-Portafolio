// Tooling tests of the command line that the gates share (design D4 and D5 of ci-pipeline). They prove a
// gate, so they carry no trace tag.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { printResult, runCommand } from './command-line.mjs';
import { InputError } from './input-error.mjs';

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
  const code = runCommand({ name: 'shop check', args, options: ['base', 'no-report'], run: () => assert.fail('the body ran') });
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

test('the options reach the body with their values, on either side of the root', (t) => {
  const root = makeRepository(t, {}, 'command-line-');
  /** @type {object[]} */
  const seen = [];
  for (const args of [['--base', 'main', root, '--no-report=not selected'], [root, '--base', 'main'], [root]]) {
    runCommand({
      name: 'shop check',
      args,
      options: ['base', 'no-report'],
      run: (_repository, repoRoot, values) => {
        assert.equal(repoRoot, root);
        return seen.push({ ...values });
      },
    });
  }
  assert.deepEqual(seen, [{ base: 'main', 'no-report': 'not selected' }, { base: 'main' }, {}]);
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

test('an option that it does not know, or one without a value, gives 2 with the reason', (t) => {
  /** @type {[string[], RegExp][]} */
  const cases = [
    [['--bse', 'main'], /^shop check: .*--bse/],
    [['--base'], /^shop check: .*--base/],
    [['--base='], /^shop check: --base needs a value$/],
    [['--no-report', ''], /^shop check: --no-report needs a value$/],
  ];
  for (const [args, reason] of cases) {
    const { code, printed } = refuse(t, args);
    assert.equal(code, 2);
    assert.equal(printed.length, 1);
    assert.match(String(printed[0][0]), reason);
  }
  const error = t.mock.method(console, 'error', () => {});
  assert.equal(runCommand({ name: 'shop check', args: ['--base', 'main'], run: () => assert.fail('the body ran') }), 2);
  assert.match(String(error.mock.calls[0].arguments[0]), /^shop check: .*--base/);
});

test('an input that the body cannot use gives 2 with the reason', (t) => {
  const root = makeRepository(t, {}, 'command-line-');
  const error = t.mock.method(console, 'error', () => {});
  assert.equal(runCommand({ name: 'shop check', args: [root], run: () => { throw new InputError('no base'); } }), 2);
  assert.deepEqual(error.mock.calls.map((call) => call.arguments), [['shop check: no base']]);
});

test('a gate prints its outcome and what it measured, and each failure on the error output', (t) => {
  const log = t.mock.method(console, 'log', () => {});
  const error = t.mock.method(console, 'error', () => {});
  const printed = () => [log, error].map(({ mock }) => {
    const lines = mock.calls.map((call) => call.arguments);
    mock.resetCalls();
    return lines;
  });
  assert.equal(printResult('shop check', { notes: ['2 shops'], failures: [] }), 0);
  assert.deepEqual(printed(), [[['shop check: pass.'], ['2 shops']], []]);
  assert.equal(printResult('shop check', { notes: ['2 shops'], failures: ['no door', 'no sign'] }, ', compared with main'), 1);
  assert.deepEqual(printed(), [[['shop check: fail, compared with main.'], ['2 shops']], [['- no door'], ['- no sign']]]);
});

test('any other error of the body stays an error', (t) => {
  const root = makeRepository(t, {}, 'command-line-');
  assert.throws(() => runCommand({ name: 'shop check', args: [root], run: () => { throw new TypeError('a bug'); } }), TypeError);
});
