// Tooling tests of the tag reader (design D5). They prove a gate, so they carry no trace tag, and every
// tag below sits inside a quoted string, so that no line of this file is a tag itself.

import test from 'node:test';
import assert from 'node:assert/strict';
import { findTags, isTestFile } from './spec-tags.mjs';

/**
 * @param {...string} lines
 * @returns {string} the lines as the text of a file
 */
function text(...lines) {
  return `${lines.join('\n')}\n`;
}

/**
 * @param {...string} lines the lines of a test file
 * @returns {[number, string | null, boolean][]} the line, the key and the attachment of each tag
 */
function tagsOf(...lines) {
  return findTags(text(...lines)).map(({ line, key, attached }) => [line, key, attached]);
}

test('a test file ends with .test.js, .test.cjs or .test.mjs', () => {
  assert.deepEqual(['a.test.js', 'lib/a.test.cjs', 'a.b.test.mjs'].map(isTestFile), [true, true, true]);
  const others = ['a.js', 'test.js', 'a-test.js', 'atest.js', 'a.test.ts', 'a.test.js.md', 'a.test.xjs', 'test/support/double.cjs'];
  assert.deepEqual(others.filter(isTestFile), []);
});

test('a tag attaches to the test, it, describe or suite call on the next line, with its modifiers', () => {
  const calls = [
    "test('a', () => {});",
    "  it('a', () => {});",
    "describe ('a', () => {});",
    "suite('a', () => {});",
    "await test('a', () => {});",
    "test.only('a', () => {});",
    "it.skip('a', () => {});",
    "describe.todo('a');",
    'test(',
  ];
  for (const call of calls) {
    assert.deepEqual(tagsOf('const a = 1;', '// spec: shop/checkout', call), [[2, 'shop/checkout', true]], call);
  }
});

test('a tag before anything else is detached', () => {
  const others = [
    '',
    'const card = 1;',
    '// a note',
    "t.test('a', () => {});",
    'test.before(() => {});',
    'testing();',
    "const result = test('a', () => {});",
    'test;',
    "// test('a', () => {});",
    "'// spec: shop/refunds',",
  ];
  for (const other of others) {
    assert.deepEqual(tagsOf('const a = 1;', '  // spec: shop/checkout', other, "test('b', () => {});"), [[2, 'shop/checkout', false]], other);
  }
  assert.deepEqual(findTags('const a = 1;\n// spec: shop/checkout'), [
    { line: 2, written: '// spec: shop/checkout', key: 'shop/checkout', attached: false },
  ], 'a tag at the end of the file');
});

test('tags may stack above one call, malformed ones included', () => {
  assert.deepEqual(tagsOf(
    'const a = 1;',
    '// spec: shop/refunds',
    '//spec: shop/checkout',
    '// spec: shop/refunds/refunding-an-order',
    "test('a', () => {});",
    '// spec: shop/checkout',
    '// spec: shop/refunds',
    'const b = 1;',
  ), [
    [2, 'shop/refunds', true],
    [3, null, true],
    [4, 'shop/refunds/refunding-an-order', true],
    [6, 'shop/checkout', false],
    [7, 'shop/refunds', false],
  ]);
});

test('a tag above all code belongs to the file', () => {
  assert.deepEqual(tagsOf(
    '#!/usr/bin/env node',
    "'use strict';",
    '',
    '// The refund tests.',
    '// spec: shop/refunds',
    '"use strict"',
    '// spec: shop/checkout',
    "const test = require('node:test');",
    '// spec: shop/checkout/paying-twice',
  ), [
    [5, 'shop/refunds', true],
    [7, 'shop/checkout', true],
    [9, 'shop/checkout/paying-twice', false],
  ]);
  assert.deepEqual(tagsOf('// spec: shop/refunds'), [[1, 'shop/refunds', true]]);
  assert.deepEqual(tagsOf('', '#!/usr/bin/env node', '// spec: shop/refunds'), [[3, 'shop/refunds', false]], 'only the first line is a shebang');
});

test('a tag inside a block comment is no tag, and a block comment may come before the code', () => {
  assert.deepEqual(tagsOf(
    '/*',
    ' * The shop tests.',
    ' */ /* They need no',
    'network. */',
    '// spec: shop/refunds',
    "const files = 'openspec/*';",
    '  /* off for now',
    '// spec: shop/checkout/paying-by-card',
    "test('a', () => {});",
    '  */',
    '// spec: shop/checkout/paying-twice',
    "/* slow */ test('b', () => {});",
    '/*/ still open',
    '// spec: shop/checkout',
    '*/',
  ), [
    [5, 'shop/refunds', true],
    [11, 'shop/checkout/paying-twice', true],
  ]);
});

test('a line that looks like a tag and is not written as one is malformed', () => {
  const malformed = [
    '// spec: Shop/Checkout/Paying-By-Card',
    '//spec: shop/checkout/paying-twice',
    '// spec: shop',
    '// spec: shop/refunds/refunding-an-order/again',
    '// SPEC: shop/refunds',
    '// spec : shop/checkout',
    '// spec:  shop/checkout',
    '// spec:shop/checkout',
    '// spec: shop/checkout and more',
    '// spec:',
  ];
  for (const written of malformed) {
    assert.deepEqual(findTags(text('const a = 1;', `  ${written}  `, "test('a', () => {});")), [{ line: 2, written, key: null, attached: true }]);
  }
  for (const comment of ['// specification: shop/checkout', '// The spec: shop/checkout', "'// spec: shop/checkout',", '// spec shop/checkout']) {
    assert.deepEqual(tagsOf('const a = 1;', comment, "test('a', () => {});"), [], comment);
  }
});
