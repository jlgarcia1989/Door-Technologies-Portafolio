// Tooling tests of what every registry of the gates shares (design D4 and D5 of ci-pipeline). They prove
// a gate, so they carry no trace tag.

import test from 'node:test';
import assert from 'node:assert/strict';
import { isFilledString, isPlainObject, openRegistry } from './registry-file.mjs';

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
