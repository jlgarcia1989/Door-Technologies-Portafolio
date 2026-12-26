// Tooling tests of the command of the registry check (design D7 of ci-pipeline). Each test runs it on a lockfile of
// its own, with a double that answers in the place of npm's registry. The reader and the comparison have their own
// tests. These tests prove a gate, so they carry no trace tag.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { LOCKFILE } from './lockfile.mjs';

const require = createRequire(import.meta.url);
const { makeRepository } = require('../../../test/support/fixture-repository.cjs');
const { makeLockfile } = require('../../../test/support/fixture-lockfile.cjs');
const { publishedAnswers } = require('../../../test/support/registry-answers.cjs');
const { environmentOfCommand } = require('../../../test/support/with-environment.cjs');

const SCRIPT = fileURLToPath(new URL('./registry-check.mjs', import.meta.url));
const DOUBLE = fileURLToPath(new URL('../../../test/support/registry-double.cjs', import.meta.url));

const PROJECT = { dependencies: { cart: '^1.0.0', web: '^1.0.0' } };
const PACKAGES = {
  cart: { version: '1.0.0', dependencies: { log: '^1.0.0' } },
  log: { version: '1.0.0' },
  web: { version: '1.0.0', dependencies: { log: '^2.0.0' } },
  'web > log': { version: '2.0.0' },
};
const PUBLISHED = publishedAnswers(makeLockfile(PROJECT, PACKAGES));

/**
 * @param {import('node:test').TestContext} t
 * @param {{ lockfile?: string, answers?: Record<string, unknown>, args?: string[] }} [changes] to a shop whose
 *   lockfile says what the registry publishes
 * @returns {{ status: number | null, printed: string[], errors: string[], requests: string[] }} the exit code, the
 *   lines of both outputs, and the addresses that the command asked for
 */
function check(t, { lockfile = JSON.stringify(makeLockfile(PROJECT, PACKAGES)), answers = PUBLISHED, args = [] } = {}) {
  const root = makeRepository(t, { [LOCKFILE]: lockfile, 'answers.json': JSON.stringify(answers), 'requests.txt': '' }, 'registry-check-');
  const requests = path.join(root, 'requests.txt');
  const env = environmentOfCommand({ REGISTRY_ANSWERS: path.join(root, 'answers.json'), REGISTRY_REQUESTS: requests });
  const { status, stdout, stderr } = spawnSync(process.execPath, ['--require', DOUBLE, SCRIPT, root, ...args], { encoding: 'utf8', env, windowsHide: true });
  const [printed, errors, asked] = [stdout, stderr, fs.readFileSync(requests, 'utf8')]
    .map((text) => text.split(/\r?\n/).filter((line) => line !== ''));
  return { status, printed, errors, requests: asked };
}

test('it passes on a lockfile that says what the registry publishes, and asks once for each version', (t) => {
  const project = { dependencies: { ...PROJECT.dependencies, shop: '^1.0.0' } };
  const packages = { ...PACKAGES, shop: { ...PACKAGES.web }, 'shop > log': { version: '2.0.0' } };
  const lockfile = makeLockfile(project, packages);
  const answers = publishedAnswers(lockfile);
  const { status, printed, errors, requests } = check(t, { lockfile: JSON.stringify(lockfile), answers });
  assert.deepEqual([status, printed, errors], [
    0, ["registry check: pass, compared with npm's registry.", 'entries: 6, versions that the registry answered: 5 of 5'], [],
  ]);
  assert.deepEqual(requests.toSorted(), Object.keys(answers).toSorted());
});

test('it finds a package that only the lockfile names', (t) => {
  const packages = { ...PACKAGES, log: { version: '1.0.0', dependencies: { evil: '^1.0.0' } }, evil: { version: '1.0.0' } };
  const answers = { ...PUBLISHED, ...publishedAnswers(makeLockfile({}, { evil: { version: '1.0.0' } })) };
  const { status, printed, errors } = check(t, { lockfile: JSON.stringify(makeLockfile(PROJECT, packages)), answers });
  assert.deepEqual([status, printed[0]], [1, "registry check: fail, compared with npm's registry."]);
  assert.deepEqual(errors, ["- node_modules/log: dependencies of log@1.0.0 is not what npm's registry publishes"]);
});

test('it finds a version that the registry does not have', (t) => {
  const { 'https://registry.npmjs.org/log/2.0.0': removed, ...answers } = PUBLISHED;
  assert.ok(removed);
  const { status, printed, errors } = check(t, { answers });
  assert.equal(status, 1);
  // The failure cuts the other requests short, so it is not known how many of them got their answer.
  assert.match(printed[1], /^entries: 4, versions that the registry answered: [0-3] of 4$/);
  assert.deepEqual(errors, ["- log@2.0.0: npm's registry gives no answer that this check can use (status 404)"]);
});

/** @type {[name: string, lockfile: string, failure: string][]} */
const UNASKED = [
  ['no lockfile that it can read', '{}', '- package-lock.json: lockfileVersion must be 3'],
  [
    'an entry that breaks a rule that needs no base',
    JSON.stringify(makeLockfile(PROJECT, { ...PACKAGES, cart: { ...PACKAGES.cart, resolved: 'https://example.invalid/a-secret.tgz' } })),
    '- node_modules/cart: cart@1.0.0 does not come from https://registry.npmjs.org/cart/-/cart-1.0.0.tgz',
  ],
];

for (const [name, lockfile, failure] of UNASKED) {
  test(`with ${name}, it fails before it asks for anything`, (t) => {
    assert.deepEqual(check(t, { lockfile }), { status: 1, printed: ['registry check: fail.'], errors: [failure], requests: [] });
  });
}

test('it exits with 2 for what it cannot use, and asks for nothing', (t) => {
  const { status, requests } = check(t, { args: ['another root'] });
  assert.deepEqual([status, requests], [2, []]);
});
