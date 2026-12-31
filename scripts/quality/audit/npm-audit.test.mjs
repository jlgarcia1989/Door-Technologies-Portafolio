// Tooling tests of how the audit gate runs npm (design D8 of ci-pipeline). A script of each test stands for
// npm, so nothing reaches the network. They prove a gate, so they carry no trace tag.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { runNpmAudit } from './npm-audit.mjs';

const require = createRequire(import.meta.url);
const { makeFolder } = require('../../../test/support/fixture-repository.cjs');

/**
 * Runs the audit in the folder of a small shop.
 * @param {import('node:test').TestContext} t
 * @param {string} npm the code of the script that stands for npm
 * @param {'all' | 'runtime'} scope
 * @returns {{ shop: string, output: string }} the shop's folder, and what the audit gave
 */
function auditShop(t, npm, scope) {
  const folder = makeFolder(t, { 'npm-cli.cjs': npm, 'shop/package.json': '{}' }, 'npm-audit-');
  const shop = path.join(folder, 'shop');
  return { shop, output: runNpmAudit(path.join(folder, 'npm-cli.cjs'), shop, scope) };
}

const TELL_CALL = 'process.stdout.write(JSON.stringify({ folder: process.cwd(), args: process.argv.slice(2) }));';
const FIXED = [
  'audit', '--json', '--package-lock', '--no-offline', '--registry=https://registry.npmjs.org/', '--include=optional', '--include=peer',
];
const SCOPES = /** @type {const} */ ([['all', '--include=dev'], ['runtime', '--omit=dev']]);

for (const [scope, option] of SCOPES) {
  test(`the audit of ${scope} runs in the repository, and names every setting that could hide an advisory`, (t) => {
    const { shop, output } = auditShop(t, TELL_CALL, scope);
    const { folder, args } = JSON.parse(output);
    assert.deepEqual(args, [...FIXED, option]);
    assert.equal(fs.realpathSync(folder), fs.realpathSync(shop));
  });
}

test('it gives the whole output, however long, and whatever the exit code', (t) => {
  const { output } = auditShop(t, "process.stdout.write('x'.repeat(3 * 1024 * 1024));\nprocess.exitCode = 1;", 'all');
  assert.equal(output.length, 3 * 1024 * 1024);
});

test('an npm that prints nothing gives an empty text', (t) => {
  assert.equal(auditShop(t, 'process.exitCode = 1;', 'all').output, '');
});
