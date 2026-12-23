'use strict';
// Tooling tests of the canary scan (design D3, "Scan").

const test = require('node:test');
const assert = require('node:assert/strict');
const { findCanaries } = require('./scan.cjs');

const CANARIES = Object.freeze({
  EMAILJS_SERVICE_ID: 'canary_emailjs_service_id_a1b2c3',
  EMAILJS_PUBLIC_KEY: 'canary_emailjs_public_key_d4e5f6',
});

/**
 * @param {Partial<{ statusMessage: string, headers: Record<string, string | string[]>, body: Buffer | string }>} parts
 */
function response(parts) {
  return { statusMessage: 'OK', headers: {}, body: Buffer.alloc(0), ...parts };
}

test('a response without canary values has no finding', () => {
  const found = findCanaries(
    response({ headers: { 'content-type': 'text/html' }, body: Buffer.from('<p>Hola</p>') }),
    CANARIES,
  );
  assert.deepEqual(found, []);
});

test('a canary value in the body is found, and reported by variable name', () => {
  const body = Buffer.from(JSON.stringify({ serviceId: CANARIES.EMAILJS_SERVICE_ID }));
  assert.deepEqual(findCanaries(response({ body }), CANARIES), [
    { name: 'EMAILJS_SERVICE_ID', where: 'body' },
  ]);
});

test('a canary value in a header value is found', () => {
  const found = findCanaries(response({ headers: { location: `/x?k=${CANARIES.EMAILJS_PUBLIC_KEY}` } }), CANARIES);
  assert.deepEqual(found, [{ name: 'EMAILJS_PUBLIC_KEY', where: 'header location' }]);
});

test('a canary value in a repeated header is found', () => {
  const found = findCanaries(
    response({ headers: { 'set-cookie': ['a=1', `b=${CANARIES.EMAILJS_SERVICE_ID}`] } }),
    CANARIES,
  );
  assert.deepEqual(found, [{ name: 'EMAILJS_SERVICE_ID', where: 'header set-cookie' }]);
});

test('a canary value in a header name is found', () => {
  const found = findCanaries(response({ headers: { [`x-${CANARIES.EMAILJS_PUBLIC_KEY}`]: '1' } }), CANARIES);
  assert.deepEqual(found, [{ name: 'EMAILJS_PUBLIC_KEY', where: 'header name' }]);
});

test('a canary value in the status message is found', () => {
  const found = findCanaries(response({ statusMessage: `Bad ${CANARIES.EMAILJS_SERVICE_ID}` }), CANARIES);
  assert.deepEqual(found, [{ name: 'EMAILJS_SERVICE_ID', where: 'status message' }]);
});

test('every canary present is reported once per place', () => {
  const body = `${CANARIES.EMAILJS_SERVICE_ID} ${CANARIES.EMAILJS_PUBLIC_KEY} ${CANARIES.EMAILJS_SERVICE_ID}`;
  assert.deepEqual(findCanaries(response({ body }), CANARIES), [
    { name: 'EMAILJS_SERVICE_ID', where: 'body' },
    { name: 'EMAILJS_PUBLIC_KEY', where: 'body' },
  ]);
});

test('a body that is a string is scanned like a buffer', () => {
  assert.deepEqual(findCanaries(response({ body: `x${CANARIES.EMAILJS_PUBLIC_KEY}x` }), CANARIES), [
    { name: 'EMAILJS_PUBLIC_KEY', where: 'body' },
  ]);
});

test('the scan refuses an empty canary map, which would prove nothing', () => {
  assert.throws(() => findCanaries(response({}), {}), /at least one canary/);
});
