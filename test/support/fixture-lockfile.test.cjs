'use strict';
// Tooling tests of the lockfiles that the tests of the lockfile check read. They prove the harness, so they
// carry no trace tag.

const test = require('node:test');
const assert = require('node:assert/strict');
const { makeLockfile } = require('./fixture-lockfile.cjs');

test('a lockfile holds the project and each copy of a package, in the form that npm writes', () => {
  const { name, version, lockfileVersion, requires, packages } = makeLockfile({ dependencies: { '@shop/cart': '^2.0.0' } }, {
    '@shop/cart': { version: '2.0.0', dependencies: { ms: '^2.1.0' } },
    '@shop/cart > ms': { version: '2.1.3', dev: true },
  });
  assert.deepEqual({ name, version, lockfileVersion, requires }, { name: 'shop', version: '1.0.0', lockfileVersion: 3, requires: true });
  assert.deepEqual(Object.keys(packages), ['', 'node_modules/@shop/cart', 'node_modules/@shop/cart/node_modules/ms']);
  assert.deepEqual(packages[''], { name: 'shop', version: '1.0.0', dependencies: { '@shop/cart': '^2.0.0' } });
  const { integrity, ...cart } = packages['node_modules/@shop/cart'];
  assert.deepEqual(cart, {
    version: '2.0.0',
    resolved: 'https://registry.npmjs.org/@shop/cart/-/cart-2.0.0.tgz',
    dependencies: { ms: '^2.1.0' },
  });
  assert.match(integrity, /^sha512-[A-Za-z0-9+/]{86}==$/);
  assert.equal(packages['node_modules/@shop/cart/node_modules/ms'].dev, true);
});

test('the copies of a version have one integrity, another version has another, and a field can be replaced', () => {
  const { packages } = makeLockfile({}, {
    ms: { version: '2.1.3' },
    'send > ms': { version: '2.1.3' },
    'web > ms': { version: '2.1.4' },
    tool: { version: '1.0.0', integrity: undefined, resolved: 'file:tool.tgz' },
  });
  const [ms, copy, newer, tool] = Object.values(packages).slice(1);
  assert.equal(copy.integrity, ms.integrity);
  assert.notEqual(newer.integrity, ms.integrity);
  assert.deepEqual(JSON.parse(JSON.stringify(tool)), { version: '1.0.0', resolved: 'file:tool.tgz' });
});
