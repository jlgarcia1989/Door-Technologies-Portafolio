// Tooling tests of the command of the lockfile check (design D7 and D14 of ci-pipeline). Each test runs it on a
// small git repository in a temporary folder. The rules have their own tests in upgrade-rules.test.mjs. These
// tests prove a gate, so they carry no trace tag.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { LOCKFILE } from './lockfile.mjs';

const require = createRequire(import.meta.url);
const { commitWorkTree, makeRepository, setRef } = require('../../../test/support/fixture-repository.cjs');
const { makeLockfile } = require('../../../test/support/fixture-lockfile.cjs');

const SCRIPT = fileURLToPath(new URL('./lockfile-check.mjs', import.meta.url));
const SCRIPTS = path.resolve(path.dirname(SCRIPT), '../..');
/** What a runner sets, which must not reach the check from the run of these tests. */
const OF_THE_RUN = ['GITHUB_ACTIONS', 'GITHUB_SHA', 'EVENT_NAME', 'PR_BASE_SHA', 'PUSH_BEFORE_SHA'];

/**
 * @param {string} cart the version of cart
 * @param {string} [web] the version of web
 * @returns {string} the lockfile of a shop with them
 */
function lockfileWith(cart, web = '1.0.0') {
  return JSON.stringify(makeLockfile({ dependencies: { cart: '^1.0.0', web: '^1.0.0' } }, { cart: { version: cart }, web: { version: web } }));
}

/**
 * @param {import('node:test').TestContext} t
 * @param {Record<string, string>} files
 * @returns {{ root: string, base: string }} a repository whose only commit, where HEAD and origin/main are,
 *   holds them
 */
function shop(t, files) {
  const root = makeRepository(t, files, 'lockfile-check-');
  const base = commitWorkTree(root, 'base');
  ['HEAD', 'refs/remotes/origin/main'].forEach((ref) => setRef(root, ref, base));
  return { root, base };
}

/**
 * @param {string[]} args
 * @param {string} [script]
 * @returns {{ status: number | null, printed: string[], errors: string[] }} the exit code, and the lines of
 *   both outputs
 */
function run(args, script = SCRIPT) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !OF_THE_RUN.includes(name)));
  const { status, stdout, stderr } = spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', env, windowsHide: true });
  const [printed, errors] = [stdout, stderr].map((text) => text.split(/\r?\n/).filter((line) => line !== ''));
  return { status, printed, errors };
}

test('it judges the lockfile of the work tree against the one of the base, and prints what changed', (t) => {
  const { root, base } = shop(t, { [LOCKFILE]: lockfileWith('1.0.0') });
  fs.writeFileSync(path.join(root, LOCKFILE), lockfileWith('1.1.0'));
  assert.deepEqual(run([root, '--packages', 'cart']), {
    status: 0,
    printed: [
      `lockfile check: pass, compared with ${base} (local).`,
      'entries: 2 -> 2, versions of packages: 2 -> 2',
      'cart: 1.0.0 -> 1.1.0 (named)',
    ],
    errors: [],
  });
});

test('it exits with 1 on a failure, and lists it', (t) => {
  const { root, base } = shop(t, { [LOCKFILE]: lockfileWith('1.0.0') });
  fs.writeFileSync(path.join(root, LOCKFILE), lockfileWith('1.1.0', '1.0.1'));
  const { status, printed, errors } = run([root, '--packages', 'cart']);
  assert.deepEqual([status, printed[0]], [1, `lockfile check: fail, compared with ${base} (local).`]);
  assert.deepEqual(errors, ['- nothing in the upgrade requires web@1.0.1, which the project gets']);
});

test('it takes several names, and the base that --base names', (t) => {
  const { root, base } = shop(t, { [LOCKFILE]: lockfileWith('1.0.0') });
  fs.writeFileSync(path.join(root, LOCKFILE), lockfileWith('1.1.0', '1.0.1'));
  const head = commitWorkTree(root, 'the upgrade', [base]);
  setRef(root, 'HEAD', head);
  assert.equal(run([root, '--packages', 'cart, web,cart']).status, 0);
  const { status, printed, errors } = run([root, '--packages', 'cart', '--base', head]);
  assert.deepEqual([status, printed[0], errors], [
    1, `lockfile check: fail, compared with ${head} (local).`, ['- cart is named, and none of its versions changed'],
  ]);
});

test('it fails when either lockfile is missing', (t) => {
  const { root } = shop(t, { 'README.md': 'A shop.\n' });
  assert.deepEqual(run([root, '--packages', 'cart']).errors, [
    '- in the base, package-lock.json is missing', '- package-lock.json is missing',
  ]);
});

test('without a root it checks its own repository', (t) => {
  const modules = ['ci', 'quality/lockfile', 'quality/trace'].flatMap((folder) => fs.readdirSync(path.join(SCRIPTS, folder))
    .filter((file) => file.endsWith('.mjs') && !file.endsWith('.test.mjs'))
    .map((file) => [`scripts/${folder}/${file}`, fs.readFileSync(path.join(SCRIPTS, folder, file), 'utf8')]));
  const { root } = shop(t, { [LOCKFILE]: lockfileWith('1.0.0'), ...Object.fromEntries(modules) });
  fs.writeFileSync(path.join(root, LOCKFILE), lockfileWith('1.1.0'));
  const { status, printed } = run(['--packages', 'cart'], path.join(root, 'scripts/quality/lockfile/lockfile-check.mjs'));
  assert.deepEqual([status, printed[2]], [0, 'cart: 1.0.0 -> 1.1.0 (named)']);
});

test('it exits with 2 without the names of the packages, with an empty one, and on a base it cannot use', (t) => {
  const { root } = shop(t, { [LOCKFILE]: lockfileWith('1.0.0') });
  const names = 'lockfile check: name the upgraded packages, as in --packages axios,qs';
  assert.deepEqual(run([root]), { status: 2, printed: [], errors: [names] });
  assert.deepEqual(run([root, '--packages', 'cart,,web']), { status: 2, printed: [], errors: [names] });
  assert.deepEqual(run([root, '--packages', ' ']), { status: 2, printed: [], errors: [names] });
  assert.deepEqual(run([root, '--packages', 'cart', '--base', 'gone']), {
    status: 2, printed: [], errors: ['lockfile check: local: the base "gone" names no commit of this clone'],
  });
});
