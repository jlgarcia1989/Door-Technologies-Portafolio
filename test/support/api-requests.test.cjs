'use strict';
// Tooling tests of the requests that the HTTP test files share (design D3 of ci-pipeline). The
// site here is a fake one, which answers every request with the same status.

const test = require('node:test');
const assert = require('node:assert/strict');
const api = require('./api-requests.cjs');

/**
 * @param {number} status
 * @returns {{ site: { send: Function }, sent: unknown[][] }} a site, and what it was asked
 */
function fakeSite(status) {
  /** @type {unknown[][]} */
  const sent = [];
  return {
    sent,
    site: {
      async send(reference, options) {
        sent.push([reference, options]);
        return { status, statusMessage: '', headers: {}, body: Buffer.from(`secret ${sent.length}`) };
      },
    },
  };
}

test('there is one valid request for each API route, and for each method that it takes', () => {
  assert.deepEqual(
    api.VALID_REQUESTS.map(([reference, { method = 'GET' }]) => [method, reference]),
    [
      ['GET', '/api/airtable/Profile'],
      ['HEAD', '/api/airtable/Profile'],
      ['POST', '/api/airtable/Contact%20Form%20Submissions'],
      ['POST', '/api/send-email'],
    ],
  );
  assert.deepEqual([api.READ_TABLE, api.SAVE_RECORD, api.SEND_MESSAGE], api.VALID_REQUESTS.filter(([, { method }]) => method !== 'HEAD'));
});

test('a POST declares its JSON body, and a text can be one that is not valid', () => {
  assert.deepEqual(api.post({ a: 'ñ' }), { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"a":"ñ"}' });
  assert.deepEqual(api.postText('{'), { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{' });
  assert.deepEqual(JSON.parse(String(api.SAVE_RECORD[1].body)), api.SUBMISSION);
  assert.deepEqual(JSON.parse(String(api.SEND_MESSAGE[1].body)), api.MESSAGE);
});

test('the requests go out in order, and their responses come back', async () => {
  const { site, sent } = fakeSite(200);
  const responses = await api.expectStatus(site, 200, [api.READ_TABLE, api.SAVE_RECORD]);
  assert.deepEqual(sent, [api.READ_TABLE, api.SAVE_RECORD]);
  assert.deepEqual(responses.map(({ body }) => String(body)), ['secret 1', 'secret 2']);
});

test('another status fails, with the request and no body in the message', async () => {
  const { site, sent } = fakeSite(500);
  await assert.rejects(api.expectStatus(site, 200, [api.SEND_MESSAGE, api.READ_TABLE]), ({ message }) => {
    assert.match(message, /^expected 200: POST \/api\/send-email -> 500, 8 bytes, sha256 [0-9a-f]{64}(?!\S)/);
    assert.doesNotMatch(message, /secret/);
    return true;
  });
  assert.equal(sent.length, 1);
  await assert.rejects(api.expectStatus(site, 200, [api.READ_TABLE]), /expected 200: GET \/api\/airtable\/Profile -> 500/);
});
