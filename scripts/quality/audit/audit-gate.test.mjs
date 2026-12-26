// Tooling tests of the command of the audit gate (design D8 of ci-pipeline). A script stands for npm: it
// prints the recorded reports that audit-report.test.mjs describes, so nothing reaches the network. They
// prove a gate, so they carry no trace tag.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dayOf } from '../trace/registry-file.mjs';
import { BASELINE_FILE } from './audit-baseline.mjs';

const require = createRequire(import.meta.url);
const { makeFolder, makeRepository } = require('../../../test/support/fixture-repository.cjs');

const SCRIPT = fileURLToPath(new URL('./audit-gate.mjs', import.meta.url));
const QUALITY = path.resolve(path.dirname(SCRIPT), '..');
const FAKE_NPM = `'use strict';
const fs = require('node:fs');
const path = require('node:path');
const report = process.argv.includes('--omit=dev') ? 'runtime.json' : 'all.json';
console.error('npm printed ' + report);
process.stdout.write(fs.readFileSync(path.join(__dirname, report), 'utf8'));
process.exitCode = 1;
`;
const ENTRY = {
  package: 'minimist',
  advisory: 'GHSA-vh95-rmgr-6w4m',
  change: 'fix-shop',
  expires: '9999-12-31',
  approval: { by: 'owner', on: '2026-12-24', reference: 'Pull request #1.' },
};
const WAIVER = { ...ENTRY, advisory: 'GHSA-xvch-5gv4-984h', risk: 'Only the owner passes arguments.' };

/**
 * @param {object[]} development
 * @param {object[]} waivers
 * @returns {Record<string, string>} the registry of a small shop
 */
function shop(development, waivers) {
  return { [BASELINE_FILE]: JSON.stringify({ version: 1, rule: 'The fixture says so.', development, waivers }) };
}

/**
 * @param {string} name of a file of recorded/
 * @returns {string} what npm printed
 */
function recorded(name) {
  return fs.readFileSync(new URL(`./recorded/${name}`, import.meta.url), 'utf8');
}

/**
 * @param {import('node:test').TestContext} t
 * @param {object} call
 * @param {string} [call.script]
 * @param {string[]} call.args
 * @param {Record<string, string>} [call.reports] what npm prints, by the file that the script of npm reads
 * @returns {{ status: number | null, output: string[], errors: string[] }} the exit code and the printed lines
 */
function run(t, { script = SCRIPT, args, reports = { 'all.json': recorded('all.json'), 'runtime.json': recorded('runtime.json') } }) {
  const npm = path.join(makeFolder(t, { 'npm-cli.cjs': FAKE_NPM, ...reports }, 'audit-gate-npm-'), 'npm-cli.cjs');
  const { status, stdout, stderr } = spawnSync(process.execPath, [script, ...args], {
    encoding: 'utf8',
    env: { ...process.env, npm_execpath: npm },
    windowsHide: true,
  });
  const [output, errors] = [stdout, stderr].map((text) => text.split(/\r?\n/).filter((line) => line !== ''));
  return { status, output, errors };
}

const DAY_MS = 24 * 60 * 60 * 1000;
const NPM_MESSAGES = ['npm printed all.json', 'npm printed runtime.json'];

test('it passes when the owner accepted every advisory, and shows what npm says', (t) => {
  const root = makeRepository(t, shop([ENTRY], [WAIVER]), 'audit-gate-');
  assert.deepEqual(run(t, { args: [root] }), {
    status: 0,
    output: [
      'audit gate: pass.',
      'runtime advisories: 1, packages: 1, waivers: 1',
      'development advisories: 1, packages: 1, baseline entries: 1',
    ],
    errors: NPM_MESSAGES,
  });
});

test('it fails with one line for each reason, and judges the entries on the day it runs', (t) => {
  const yesterday = dayOf(new Date(Date.now() - DAY_MS));
  const root = makeRepository(t, shop([{ ...ENTRY, expires: yesterday }], []), 'audit-gate-');
  assert.deepEqual(run(t, { args: [root] }), {
    status: 1,
    output: [
      'audit gate: fail.',
      'runtime advisories: 1, packages: 1, waivers: 0',
      'development advisories: 1, packages: 1, baseline entries: 1',
    ],
    errors: [
      ...NPM_MESSAGES,
      '- the runtime advisory minimist GHSA-xvch-5gv4-984h (critical) has no waiver',
      `- the baseline entry of minimist GHSA-vh95-rmgr-6w4m (fix-shop) expired after ${yesterday}`,
    ],
  });
});

test('it fails when npm fails, and when the registry is missing', (t) => {
  const root = makeRepository(t, {}, 'audit-gate-');
  const refused = recorded('registry-refused.json');
  assert.deepEqual(run(t, { args: [root], reports: { 'all.json': refused, 'runtime.json': refused } }), {
    status: 1,
    output: ['audit gate: fail.'],
    errors: [
      ...NPM_MESSAGES,
      '- npm audit failed for all packages: its output is no audit report of version 2',
      '- npm audit failed for the runtime packages: its output is no audit report of version 2',
      '- audit-baseline.json is missing',
    ],
  });
});

test('it asks npm nothing when the repository has a file that npm obeys first', (t) => {
  const root = makeRepository(t, { ...shop([ENTRY], [WAIVER]), '.npmrc': 'strict-ssl=false\n' }, 'audit-gate-');
  assert.deepEqual(run(t, { args: [root] }), {
    status: 1,
    output: ['audit gate: fail.'],
    errors: ['- .npmrc changes what npm does before any check can run, so this project keeps none'],
  });
});

test('without a root it audits its own repository', (t) => {
  const modules = ['audit', 'trace'].flatMap((folder) => fs.readdirSync(path.join(QUALITY, folder))
    .filter((file) => file.endsWith('.mjs') && !file.endsWith('.test.mjs'))
    .map((file) => [`scripts/quality/${folder}/${file}`, fs.readFileSync(path.join(QUALITY, folder, file), 'utf8')]));
  const root = makeRepository(t, { ...shop([ENTRY], [WAIVER]), ...Object.fromEntries(modules) }, 'audit-gate-');
  const { status, output } = run(t, { script: path.join(root, 'scripts/quality/audit/audit-gate.mjs'), args: [] });
  assert.deepEqual([status, output[0]], [0, 'audit gate: pass.']);
});

test('it exits with 2 when it is not run by npm, or on a root it cannot use', (t) => {
  const root = makeRepository(t, shop([ENTRY], [WAIVER]), 'audit-gate-');
  const env = { ...process.env };
  delete env.npm_execpath;
  const { status, stdout, stderr } = spawnSync(process.execPath, [SCRIPT, root], { encoding: 'utf8', env, windowsHide: true });
  assert.deepEqual([status, stdout, stderr.trimEnd()], [2, '', 'audit gate: run it with npm run audit:gate, because npm tells its scripts where npm is']);
  assert.deepEqual(run(t, { args: ['relative/folder'] }), {
    status: 2, output: [], errors: ['audit gate: relative/folder is not an absolute path'],
  });
});

test('npm run audit:gate runs it', () => {
  const { scripts } = JSON.parse(fs.readFileSync(new URL('../../../package.json', import.meta.url), 'utf8'));
  assert.equal(scripts['audit:gate'], 'node scripts/quality/audit/audit-gate.mjs');
});
