'use strict';
// Tooling tests of the canary values (design D3, "Environment of the server").

const test = require('node:test');
const assert = require('node:assert/strict');
const { PROVIDER_VARIABLES, makeCanaries, assertProviderVariables } = require('./canaries.cjs');

const CANARY_VALUE = /^canary_[a-z0-9_]+$/;

test('the provider variables are exactly the seven that server.js reads', () => {
  assert.deepEqual([...PROVIDER_VARIABLES].sort(), [
    'AIRTABLE_API_KEY',
    'AIRTABLE_BASE_ID',
    'EMAILJS_AUTOREPLY_TEMPLATE_ID',
    'EMAILJS_PRIVATE_KEY',
    'EMAILJS_PUBLIC_KEY',
    'EMAILJS_SERVICE_ID',
    'EMAILJS_TEMPLATE_ID',
  ]);
  assert.ok(Object.isFrozen(PROVIDER_VARIABLES));
});

test('makeCanaries gives every provider variable a distinct canary value', () => {
  const canaries = makeCanaries();
  assert.deepEqual(Object.keys(canaries).sort(), [...PROVIDER_VARIABLES].sort());
  for (const value of Object.values(canaries)) {
    assert.match(value, CANARY_VALUE);
  }
  assert.equal(new Set(Object.values(canaries)).size, PROVIDER_VARIABLES.length);
});

test('makeCanaries generates new values on every call', () => {
  const first = makeCanaries(['AIRTABLE_BASE_ID']);
  const second = makeCanaries(['AIRTABLE_BASE_ID']);
  assert.notEqual(first.AIRTABLE_BASE_ID, second.AIRTABLE_BASE_ID);
});

test('makeCanaries covers only the variables it is given', () => {
  assert.deepEqual(Object.keys(makeCanaries(['EMAILJS_SERVICE_ID', 'EMAILJS_TEMPLATE_ID'])).sort(), [
    'EMAILJS_SERVICE_ID',
    'EMAILJS_TEMPLATE_ID',
  ]);
});

test('makeCanaries refuses a name that is not a provider variable', () => {
  for (const name of ['PORT', 'HTTPS_PROXY', 'https_proxy', 'NODE_OPTIONS', 'airtable_base_id']) {
    assert.throws(() => makeCanaries([name]), /not a provider variable/, name);
  }
});

test('assertProviderVariables accepts canary values for provider variables', () => {
  assert.doesNotThrow(() => assertProviderVariables(makeCanaries()));
  assert.doesNotThrow(() => assertProviderVariables({}));
});

test('assertProviderVariables refuses any name outside the provider variables, in any letter case', () => {
  const value = 'canary_x';
  for (const name of ['PORT', 'HTTP_PROXY', 'https_proxy', 'no_proxy', 'NODE_USE_ENV_PROXY', 'NODE_OPTIONS', 'PATH', 'Airtable_Api_Key']) {
    assert.throws(() => assertProviderVariables({ [name]: value }), /not a provider variable/, name);
  }
});

test('assertProviderVariables refuses a value that is not a canary', () => {
  for (const value of ['', 'real-looking-key', 'canary_UPPER', 'canary_with space', 'canary_', 'xcanary_abc', 42, undefined]) {
    assert.throws(() => assertProviderVariables({ AIRTABLE_BASE_ID: value }), /canary value/, String(value));
  }
});

test('assertProviderVariables refuses something that is not a plain object', () => {
  for (const input of [null, undefined, 'AIRTABLE_BASE_ID=canary_x', ['AIRTABLE_BASE_ID']]) {
    assert.throws(() => assertProviderVariables(input), /plain object/);
  }
});
