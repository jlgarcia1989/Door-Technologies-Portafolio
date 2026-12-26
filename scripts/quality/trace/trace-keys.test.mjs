// Tooling tests of the keys of the trace (design D5). They prove a gate, so they carry no trace tag.

import test from 'node:test';
import assert from 'node:assert/strict';
import { isTraceKey, slugify } from './trace-keys.mjs';

test('a key part is the slug of its title', () => {
  assert.equal(slugify('Every path answers without the configured values'), 'every-path-answers-without-the-configured-values');
  assert.equal(slugify('Configuración del proveedor'), 'configuracion-del-proveedor');
  assert.equal(slugify('ÁRBOL Ñandú'), 'arbol-nandu');
  assert.equal(slugify('  C# & .NET -- 2.0!  '), 'c-net-2-0');
  assert.equal(slugify('¿?'), '');
});

test('a key has a capability and a requirement, and may have a scenario', () => {
  for (const key of ['shop/checkout', 'shop/checkout/paying-by-card', '2fa/step-1/3-tries']) {
    assert.equal(isTraceKey(key), true, key);
  }
  const malformed = [
    'shop',
    'shop/',
    '/checkout',
    'shop//checkout',
    'shop/checkout/paying/twice',
    'Shop/checkout',
    'shop/check out',
    'shop/-checkout',
    'shop/checkout-',
    'shop/check--out',
    'shop/configuración',
    'shop/checkout\n',
    '',
    undefined,
    null,
    7,
    ['shop/checkout'],
  ];
  for (const value of malformed) {
    assert.equal(isTraceKey(value), false, String(value));
  }
});
