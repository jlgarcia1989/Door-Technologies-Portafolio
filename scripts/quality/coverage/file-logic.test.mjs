// Tooling tests of the rule that tells data from logic (design D4 of ci-pipeline). They prove a gate, so they
// carry no trace tag.

import test from 'node:test';
import assert from 'node:assert/strict';
import { holdsLogic } from './file-logic.mjs';

const DATA = [
  ['nothing', ''],
  ['an object of CommonJS', "'use strict';\n\nmodule.exports = { name: 'shop', prices: [10, -2.5, 1e3], tax: null };\n"],
  ['frozen constants', 'export const RATES = Object.freeze({ eur: 1, usd: Object.freeze([1, 2]) });\nexport default RATES;\n'],
  ['code inside its texts and comments', "/* one() */\nconst text = 'it\\'s f(x) ? 1 : 2' + \"a \\\"b\\\" => /* c */\"; // f(x)\nexport { text };"],
  ['data that other modules hold', "import { base } from './base.mjs';\nexport const all = [...base, base.first, base['last']];"],
  ['names and numbers of every kind', 'const año$ = { _b: 0xff, c: 1n, news: 1_000, classes: undefined };'],
  ['signed numbers', 'export default [-1, +.5, 1e-3, 2E+4, { a: -1 }, Object.freeze(-7)];\nconst b =\n  -1;'],
  ['texts joined over several lines', "const text = 'one, '\n  + 'two, ' +\n  \"three\";"],
];

for (const [name, text] of DATA) {
  test(`a file with ${name} holds no logic`, () => {
    assert.equal(holdsLogic(text), false);
  });
}

const LOGIC = [
  ['a function', 'function f() {}'],
  ['an arrow function', 'const f = x => x;'],
  ['a method', 'const a = { f() {} };'],
  ['a call', "const a = require('./b.cjs');"],
  ['a call inside Object.freeze', 'const a = Object.freeze(load());'],
  ['a call of another freeze', 'const a = Reflect.freeze(b);'],
  ['a class', 'class A { x = 1 }'],
  ['a new object', 'const a = new Map;'],
  ['a choice', 'const a = b ? 1 : 2;'],
  ['a condition', 'if (a) b = 1;'],
  ['two sides of an operator', 'const a = b || 1;'],
  ['a product', 'const a = b * 2;'],
  ['a comparison', 'const a = b < 2;'],
  ['an equality', "const isLive = mode === 'live';"],
  ['a loose equality', 'const a = b == 1;'],
  ['a sum of names', 'const a = b + c;'],
  ['a text joined to a name', "const a = 'b' + c;"],
  ['a name joined to a text', "const a = b + 'c';"],
  ['a difference without spaces', 'const a = b-1;'],
  ['a difference of an element', 'const a = b[0] -1;'],
  ['a counter', 'a++;'],
  ['a sum in place', 'a += 1;'],
  ['a difference in place', 'a -= 1;'],
  ['a default value in an object', 'const { a = 1 } = b;'],
  ['a default value in a list', 'const [a, c = 1] = b;'],
  ['a denial', 'const a = !b;'],
  ['a template', 'const a = `${b}`;'],
  ['a regular expression that hides code between two quotes', "const a = /'/; run(); const b = /'/;"],
  ['a regular expression that looks like a comment', 'const a = /[//]/; run();'],
  ['code after a comment that a line separator ends', '// a note\u2028run();'],
  ...['typeof a', 'void 0', 'delete a.b', 'await a', "'a' in b", 'a instanceof b', 'throw a', 'return'].map((text) => [`the operator or the statement ${text}`, text]),
  ['a part that may fail', 'try { a.b.c } catch { d = 1 }'],
];

for (const [name, text] of LOGIC) {
  test(`a file with ${name} holds logic`, () => {
    assert.equal(holdsLogic(text), true);
  });
}
