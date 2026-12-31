// Tooling tests of the rules of the audit gate (design D8 of ci-pipeline), with a negative control for each
// one. The reports are the recorded ones that audit-report.test.mjs describes. They prove a gate, so they
// carry no trace tag.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { checkAudit } from './audit-rules.mjs';

const TODAY = '2027-01-15';
const APPROVAL = { by: 'owner', on: '2026-12-24', reference: 'Pull request #1.' };
const PENDING = { by: '', on: '', reference: '' };
const DEVELOPMENT = 'GHSA-vh95-rmgr-6w4m';
const RUNTIME = 'GHSA-xvch-5gv4-984h';
const ENTRY = { package: 'minimist', advisory: DEVELOPMENT, change: 'fix-shop', expires: '2027-01-31', approval: APPROVAL };
const WAIVER = { ...ENTRY, advisory: RUNTIME, risk: 'Only the owner passes arguments.' };

/**
 * @param {string} name of a file of recorded/
 * @returns {string} what npm printed
 */
function recorded(name) {
  return fs.readFileSync(new URL(`./recorded/${name}`, import.meta.url), 'utf8');
}

/**
 * Judges the recorded reports of the sample project.
 * @param {object} [changes]
 * @param {object[]} [changes.development] the baseline entries
 * @param {object[]} [changes.waivers]
 * @param {string} [changes.all] what npm printed for every package
 * @param {string} [changes.runtime] what npm printed without the development packages
 * @returns {{ notes: string[], failures: string[] }}
 */
function check({ development = [ENTRY], waivers = [WAIVER], all = recorded('all.json'), runtime = recorded('runtime.json') } = {}) {
  const baseline = JSON.stringify({ version: 1, rule: 'The fixture says so.', development, waivers });
  return checkAudit({ all, runtime, baseline, today: TODAY });
}

test('it passes when each advisory is accepted in the list of its kind', () => {
  assert.deepEqual(check(), {
    notes: ['runtime advisories: 1, packages: 1, waivers: 1', 'development advisories: 1, packages: 1, baseline entries: 1'],
    failures: [],
  });
});

test('it passes with two empty lists when npm reports nothing', () => {
  assert.deepEqual(check({ development: [], waivers: [], all: recorded('clean.json'), runtime: recorded('clean.json') }), {
    notes: ['runtime advisories: 0, packages: 0, waivers: 0', 'development advisories: 0, packages: 0, baseline entries: 0'],
    failures: [],
  });
});

const NEGATIVE = [
  ['a runtime advisory without a waiver', { waivers: [] }, [`the runtime advisory minimist ${RUNTIME} (critical) has no waiver`]],
  ['a development advisory outside the baseline', { development: [] }, [`the development advisory minimist ${DEVELOPMENT} (moderate) is not in the baseline`]],
  ['a runtime advisory that only the baseline lists', { development: [ENTRY, { ...ENTRY, advisory: RUNTIME }], waivers: [] }, [
    `the runtime advisory minimist ${RUNTIME} (critical) has no waiver`,
    `the baseline entry of minimist ${RUNTIME} matches no development advisory any more: remove it`,
  ]],
  ['a development advisory that only a waiver lists', { development: [], waivers: [WAIVER, { ...WAIVER, advisory: DEVELOPMENT }] }, [
    `the waiver of minimist ${DEVELOPMENT} matches no runtime advisory any more: remove it`,
    `the development advisory minimist ${DEVELOPMENT} (moderate) is not in the baseline`,
  ]],
  ['an advisory listed for another package', { development: [{ ...ENTRY, package: 'mkdirp' }] }, [
    `the development advisory minimist ${DEVELOPMENT} (moderate) is not in the baseline`,
    `the baseline entry of mkdirp ${DEVELOPMENT} matches no development advisory any more: remove it`,
  ]],
  ['stale lists', { all: recorded('clean.json'), runtime: recorded('clean.json') }, [
    `the waiver of minimist ${RUNTIME} matches no runtime advisory any more: remove it`,
    `the baseline entry of minimist ${DEVELOPMENT} matches no development advisory any more: remove it`,
  ]],
  ['an entry that expired yesterday', { development: [{ ...ENTRY, expires: '2027-01-14' }] }, [
    `the baseline entry of minimist ${DEVELOPMENT} (fix-shop) expired after 2027-01-14`,
  ]],
  ['a waiver that expired yesterday', { waivers: [{ ...WAIVER, expires: '2027-01-14' }] }, [
    `the waiver of minimist ${RUNTIME} (fix-shop) expired after 2027-01-14`,
  ]],
  ['an entry that the owner has not approved', { development: [{ ...ENTRY, approval: PENDING }] }, [
    `the baseline entry of minimist ${DEVELOPMENT} waits for the owner's approval`,
  ]],
  ['a waiver that the owner has not approved', { waivers: [{ ...WAIVER, approval: PENDING }] }, [
    `the waiver of minimist ${RUNTIME} waits for the owner's approval`,
  ]],
];

for (const [name, changes, failures] of NEGATIVE) {
  test(`it fails on ${name}`, () => {
    assert.deepEqual(check(/** @type {object} */ (changes)).failures, failures);
  });
}

test('an entry and a waiver still hold on their last day', () => {
  assert.deepEqual(check({ development: [{ ...ENTRY, expires: TODAY }], waivers: [{ ...WAIVER, expires: TODAY }] }).failures, []);
});

test('an advisory that only the runtime report holds is a runtime advisory', () => {
  // A new advisory can appear between the two audits.
  assert.deepEqual(check({ development: [], waivers: [], all: recorded('clean.json') }), {
    notes: ['runtime advisories: 1, packages: 1, waivers: 0', 'development advisories: 0, packages: 0, baseline entries: 0'],
    failures: [`the runtime advisory minimist ${RUNTIME} (critical) has no waiver`],
  });
});

test('it judges nothing without both reports and the registry, and says what is wrong with each', () => {
  assert.deepEqual(checkAudit({ all: recorded('registry-refused.json'), runtime: '', baseline: null, today: TODAY }), {
    notes: [],
    failures: [
      'npm audit failed for all packages: its output is no audit report of version 2',
      'npm audit failed for the runtime packages: its output is not JSON',
      'audit-baseline.json is missing',
    ],
  });
  assert.deepEqual(check({ runtime: recorded('registry-refused.json') }), {
    notes: [],
    failures: ['npm audit failed for the runtime packages: its output is no audit report of version 2'],
  });
});
