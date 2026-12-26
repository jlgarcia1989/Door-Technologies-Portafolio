// Tooling tests of what every registry of the gates shares (design D4 and D5 of ci-pipeline). They prove
// a gate, so they carry no trace tag.

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  approvalProblems, dayOf, isDay, isFilledString, isPlainObject, openJson, openRegistry,
} from './registry-file.mjs';

test('a JSON file gives its value, or the reason why it has none', () => {
  assert.deepEqual(openJson('shop.json', '[null]'), { value: [null], problems: [] });
  assert.deepEqual(openJson('shop.json', null), { value: undefined, problems: ['shop.json is missing'] });
  assert.deepEqual(openJson('shop.json', '{'), { value: undefined, problems: ['shop.json is not valid JSON'] });
});

test('a registry is a JSON object with version 1', () => {
  assert.deepEqual(openRegistry('shop.json', '{"version":1,"rule":"r"}'), { value: { version: 1, rule: 'r' }, problems: [] });
});

const UNUSABLE = [
  ['a missing file', null, 'shop.json is missing'],
  ['an empty file', '', 'shop.json is not valid JSON'],
  ['text that is not JSON', '{', 'shop.json is not valid JSON'],
  ['a list', '[1]', 'shop.json: version must be 1'],
  ['nothing but null', 'null', 'shop.json: version must be 1'],
  ['another version', '{"version":2}', 'shop.json: version must be 1'],
  ['a version written as text', '{"version":"1"}', 'shop.json: version must be 1'],
];

for (const [name, text, problem] of UNUSABLE) {
  test(`${name} is an unusable registry, and gives an empty value`, () => {
    assert.deepEqual(openRegistry('shop.json', /** @type {string | null} */ (text)), { value: {}, problems: [problem] });
  });
}

test('an object is neither a list nor null, and a filled string is not blank', () => {
  assert.deepEqual([{}, { a: 1 }, [], null, undefined, 'text', 1].map(isPlainObject), [true, true, false, false, false, false, false]);
  assert.deepEqual(['text', ' a ', '', ' \n', 1, null, ['a']].map(isFilledString), [true, true, false, false, false, false, false]);
});

test('a day is one of the calendar, written YYYY-MM-DD', () => {
  assert.deepEqual(['2026-12-24', '2028-02-29'].map(isDay), [true, true]);
  const others = ['2026-02-29', '2026-13-01', '2026-00-10', '2026-12', '24-12-2026', '2026-12-24T10:00', ' 2026-12-24', '', null, 20261224];
  assert.deepEqual(others.map(isDay), others.map(() => false));
});

test('the day of a moment is that of UTC, without its time', () => {
  assert.deepEqual(['2026-12-24T00:00:00Z', '2026-12-24T23:59:59.999Z', '2026-12-24T23:00:00-05:00'].map((text) => dayOf(new Date(text))), ['2026-12-24', '2026-12-24', '2026-12-25']);
});

test('an approval says who gave it, on which day, and where it is recorded', () => {
  assert.deepEqual(approvalProblems({ by: 'owner', on: '2026-12-24', reference: 'Pull request #1.' }), []);
  assert.deepEqual(approvalProblems({ by: ' ', on: 'today' }), [
    'approval.by must be a non-empty string',
    'approval.reference must be a non-empty string',
    'approval.on must be a date written YYYY-MM-DD',
  ]);
  assert.deepEqual([undefined, null, 'owner', []].map(approvalProblems), Array(4).fill(['approval must be an object']));
});
