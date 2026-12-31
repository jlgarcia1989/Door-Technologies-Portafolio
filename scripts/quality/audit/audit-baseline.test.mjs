// Tooling tests of the audit registry (design D8 of ci-pipeline), with a negative control for each of its
// fields. They prove a gate, so they carry no trace tag.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readBaseline } from './audit-baseline.mjs';

const APPROVAL = { by: 'owner', on: '2026-12-24', reference: 'Pull request #1.' };
const PENDING = { by: '', on: '', reference: '' };
const ENTRY = {
  package: 'minimist', advisory: 'GHSA-vh95-rmgr-6w4m', change: 'fix-shop', expires: '2027-01-31', approval: APPROVAL,
};
const WAIVER = { ...ENTRY, advisory: 'GHSA-xvch-5gv4-984h', risk: 'Only the owner passes arguments.' };

/**
 * @param {object} [fields] of the registry, to add or replace
 * @returns {string}
 */
function registry(fields = {}) {
  return JSON.stringify({ version: 1, rule: 'The fixture says so.', development: [ENTRY], waivers: [WAIVER], ...fields });
}

test('the registry gives the entries of both lists, and says which ones the owner approved', () => {
  const text = registry({ development: [ENTRY, { ...ENTRY, package: '@shop/cart', approval: PENDING }] });
  assert.deepEqual(readBaseline(text), {
    development: [
      { package: 'minimist', advisory: 'GHSA-vh95-rmgr-6w4m', change: 'fix-shop', expires: '2027-01-31', isApproved: true },
      { package: '@shop/cart', advisory: 'GHSA-vh95-rmgr-6w4m', change: 'fix-shop', expires: '2027-01-31', isApproved: false },
    ],
    waivers: [{ package: 'minimist', advisory: 'GHSA-xvch-5gv4-984h', change: 'fix-shop', expires: '2027-01-31', isApproved: true }],
    problems: [],
  });
});

test('both lists may be empty', () => {
  assert.deepEqual(readBaseline(registry({ development: [], waivers: [] })), { development: [], waivers: [], problems: [] });
});

/**
 * @param {object} fields of the only development entry, to replace
 * @returns {string}
 */
const withEntry = (fields) => registry({ development: [{ ...ENTRY, ...fields }] });

const INVALID = [
  ['no file', null, 'audit-baseline.json is missing'],
  ['another version', registry({ version: 2 }), 'audit-baseline.json: version must be 1'],
  ['no rule', registry({ rule: ' ' }), 'audit-baseline.json: rule must be a non-empty string'],
  ['no list of development advisories', registry({ development: undefined }), 'audit-baseline.json: development must be a list'],
  ['waivers that are no list', registry({ waivers: {} }), 'audit-baseline.json: waivers must be a list'],
  ['an entry that is no object', registry({ development: ['minimist'] }), 'audit-baseline.json: development[0] must be an object'],
  ['an entry without its package', withEntry({ package: '' }), 'audit-baseline.json: development[0]: package must be a non-empty string'],
  ['an entry without its advisory', withEntry({ advisory: undefined }), 'audit-baseline.json: development[0]: advisory must be a GHSA id'],
  ['an entry with an address as its advisory', withEntry({ advisory: 'https://github.com/advisories/GHSA-vh95-rmgr-6w4m' }), 'audit-baseline.json: development[0]: advisory must be a GHSA id'],
  ['an entry without its change', withEntry({ change: ' ' }), 'audit-baseline.json: development[0]: change must be a non-empty string'],
  ['an entry that never expires', withEntry({ expires: '' }), 'audit-baseline.json: development[0]: expires must be a date written YYYY-MM-DD'],
  ['an entry that expires on no day', withEntry({ expires: '2027-02-30' }), 'audit-baseline.json: development[0]: expires must be a date written YYYY-MM-DD'],
  ['an entry without its approval', withEntry({ approval: undefined }), 'audit-baseline.json: development[0]: approval must be an object'],
  ['an approval of nobody', withEntry({ approval: { ...APPROVAL, by: '' } }), 'audit-baseline.json: development[0]: approval.by must be a non-empty string'],
  ['an approval without its day', withEntry({ approval: { ...APPROVAL, on: '' } }), 'audit-baseline.json: development[0]: approval.on must be a date written YYYY-MM-DD'],
  ['an approval without its reference', withEntry({ approval: { by: 'owner', on: '2026-12-24' } }), 'audit-baseline.json: development[0]: approval.reference must be a non-empty string'],
  ['a waiver without its risk', registry({ waivers: [{ ...WAIVER, risk: undefined }] }), 'audit-baseline.json: waivers[0]: risk must be a non-empty string'],
  ['an entry twice', registry({ development: [ENTRY, { ...ENTRY, package: 'mkdirp' }, { ...ENTRY, change: 'other' }] }), 'audit-baseline.json: development[2] repeats minimist GHSA-vh95-rmgr-6w4m'],
  ['a waiver twice', registry({ waivers: [WAIVER, WAIVER] }), 'audit-baseline.json: waivers[1] repeats minimist GHSA-xvch-5gv4-984h'],
];

for (const [name, text, problem] of INVALID) {
  test(`a registry with ${name} has a problem, and gives no entry`, () => {
    assert.deepEqual(readBaseline(/** @type {string | null} */ (text)), { development: [], waivers: [], problems: [problem] });
  });
}

test('every problem of a registry is listed', () => {
  const text = registry({ rule: undefined, development: [{ ...ENTRY, change: undefined, expires: undefined, approval: { by: '', on: '' } }], waivers: [null, null] });
  assert.deepEqual(readBaseline(text).problems, [
    'audit-baseline.json: rule must be a non-empty string',
    'audit-baseline.json: development[0]: change must be a non-empty string',
    'audit-baseline.json: development[0]: expires must be a date written YYYY-MM-DD',
    'audit-baseline.json: development[0]: approval.by must be a non-empty string',
    'audit-baseline.json: development[0]: approval.reference must be a non-empty string',
    'audit-baseline.json: development[0]: approval.on must be a date written YYYY-MM-DD',
    'audit-baseline.json: waivers[0] must be an object',
    'audit-baseline.json: waivers[1] must be an object',
  ]);
});
