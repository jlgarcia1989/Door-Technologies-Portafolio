// Tooling tests of the form that npm gives to what its registry publishes (design D7 of ci-pipeline). The recorded
// answers are those of npm's registry on 2026-12-25, without the fields that name people, next to the entries that
// npm 11.21.3 wrote for them. They prove a gate, so they carry no trace tag.

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { COMPARED_FIELDS, publishedForm } from './published-form.mjs';

/** @type {{ answer: Record<string, any>, entry: Record<string, any> }[]} */
const RECORDED = createRequire(import.meta.url)('./recorded/versions.json');

for (const { answer, entry } of RECORDED) {
  test(`it gives ${answer.name}@${answer.version} the form of the entry that npm wrote`, () => {
    const compared = Object.fromEntries(Object.entries(entry).filter(([field]) => COMPARED_FIELDS.includes(field)));
    assert.deepEqual(publishedForm(answer), compared);
  });
}

/** @type {[name: string, answer: Record<string, unknown>, form: Record<string, unknown>][]} */
const FORMS = [
  ['a bin that is a text, under the name of the package', { name: 'cart', bin: './cart.js' }, { bin: { cart: 'cart.js' } }],
  ['a bin that is a text, without the scope of the package', { name: '@shop/cart', bin: 'bin/cart.js' }, { bin: { cart: 'bin/cart.js' } }],
  ['a bin with several commands', { bin: { a: './a.js', b: 'b.js' } }, { bin: { a: 'a.js', b: 'b.js' } }],
  ['a path that only starts with a dot', { bin: { a: '.bin/a.js' } }, { bin: { a: '.bin/a.js' } }],
  [
    'dependencies without the optional ones',
    { dependencies: { a: '1', b: '2' }, optionalDependencies: { b: '2' } },
    { dependencies: { a: '1' }, optionalDependencies: { b: '2' } },
  ],
  ['bundledDependencies', { bundledDependencies: ['a'] }, { bundleDependencies: ['a'] }],
  ['bundleDependencies', { bundleDependencies: ['a'] }, { bundleDependencies: ['a'] }],
  ['no bundled package', { bundleDependencies: false }, {}],
  ['a license that is an object', { license: { type: 'MIT', url: 'https://example.invalid' } }, { license: 'MIT' }],
  ['a license without a type', { license: { url: 'https://example.invalid' } }, { license: { url: 'https://example.invalid' } }],
  ['a script before the installation', { scripts: { preinstall: 'node a.js' } }, { hasInstallScript: true }],
  ['a script of the installation', { scripts: { install: 'node a.js' } }, { hasInstallScript: true }],
  ['a script after the installation', { scripts: { postinstall: 'node a.js' } }, { hasInstallScript: true }],
  ['scripts that no installation runs', { scripts: { test: 'node a.js', prepare: 'node b.js', install: '' } }, {}],
  ['the word of the package about its scripts', { hasInstallScript: true }, {}],
  ['empty lists and objects', { dependencies: {}, optionalDependencies: {}, peerDependencies: {}, engines: {}, bin: {}, os: [], license: '' }, {}],
  ['a notice and an address for funds', { deprecated: 'Use the next one.', funding: { url: 'https://example.invalid' } }, {}],
  ['nothing', {}, {}],
];

for (const [name, answer, form] of FORMS) {
  test(`it gives the form of npm to ${name}`, () => {
    assert.deepEqual(publishedForm({ name: 'cart', ...answer }), form);
  });
}
