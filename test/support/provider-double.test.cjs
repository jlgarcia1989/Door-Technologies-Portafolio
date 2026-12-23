'use strict';
// Tooling tests of the provider test double (design D3 of ci-pipeline). Each request is
// sent the way axios sends a call through an http:// proxy: a plain request whose target
// is the absolute URL.

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const net = require('node:net');
const { startProviderDouble } = require('./provider-double.cjs');

const AIRTABLE_TABLE_URL = 'https://api.airtable.com/v0/canary_base/Projects';
const EMAILJS_SEND_URL = 'https://api.emailjs.com/api/v1.0/email/send';

/**
 * Sends one request to the double, as axios does through an http:// proxy.
 * @param {{ url: string }} double
 * @param {{ method?: string, target: string, headers?: Record<string, string>, body?: string | Buffer }} request
 * @returns {Promise<{ status: number | undefined, headers: http.IncomingHttpHeaders, body: Buffer }>}
 */
function sendThroughProxy(double, { method = 'GET', target, headers = {}, body }) {
  const { port } = new URL(double.url);
  return new Promise((resolve, reject) => {
    const request = http.request(
      { host: '127.0.0.1', port, method, path: target, headers, agent: false },
      (response) => {
        const chunks = [];
        response.on('data', (chunk) => chunks.push(chunk));
        response.on('end', () => resolve({ status: response.statusCode, headers: response.headers, body: Buffer.concat(chunks) }));
        response.on('error', reject);
      },
    );
    request.on('error', reject);
    request.end(body);
  });
}

/**
 * Runs a test body with a new double, and always closes it.
 * @param {(double: Awaited<ReturnType<typeof startProviderDouble>>) => Promise<void>} body
 * @returns {Promise<void>}
 */
async function withDouble(body) {
  const double = await startProviderDouble();
  try {
    await body(double);
  } finally {
    await double.close();
  }
}

test('the double listens only on 127.0.0.1, on a port the system chose', () =>
  withDouble(async (double) => {
    assert.match(double.url, /^http:\/\/127\.0\.0\.1:[1-9]\d*$/);
  }));

test('the double answers a call to the Airtable API with what the test set, and records it', () =>
  withDouble(async (double) => {
    double.answer('airtable', { status: 200, body: { records: [{ id: 'rec1' }] } });
    const response = await sendThroughProxy(double, {
      target: AIRTABLE_TABLE_URL,
      headers: { host: 'api.airtable.com', authorization: 'Bearer canary_key' },
    });
    assert.equal(response.status, 200);
    assert.match(String(response.headers['content-type']), /^application\/json/);
    assert.deepEqual(JSON.parse(response.body.toString('utf8')), { records: [{ id: 'rec1' }] });
    const [call, ...others] = double.calls;
    assert.deepEqual(others, []);
    assert.equal(call.provider, 'airtable');
    assert.equal(call.method, 'GET');
    assert.equal(call.url, AIRTABLE_TABLE_URL);
    assert.equal(call.headers.authorization, 'Bearer canary_key');
    assert.equal(call.body.length, 0);
    assert.deepEqual(double.refused, []);
  }));

test('the double answers a call to the EmailJS send endpoint, and records its body', () =>
  withDouble(async (double) => {
    double.answer('emailjs', { status: 200, body: 'OK' });
    const payload = JSON.stringify({ service_id: 'canary_service', template_id: 'canary_template' });
    const response = await sendThroughProxy(double, {
      method: 'POST',
      target: EMAILJS_SEND_URL,
      headers: { host: 'api.emailjs.com', 'content-type': 'application/json' },
      body: payload,
    });
    assert.equal(response.status, 200);
    assert.equal(response.body.toString('utf8'), 'OK');
    assert.equal(double.calls.length, 1);
    assert.equal(double.calls[0].provider, 'emailjs');
    assert.equal(double.calls[0].method, 'POST');
    assert.equal(double.calls[0].body.toString('utf8'), payload);
    assert.deepEqual(double.refused, []);
  }));

test('the double answers with the status the test set, such as a provider error', () =>
  withDouble(async (double) => {
    double.answer('airtable', { status: 422, body: { error: { type: 'INVALID_REQUEST' } } });
    const response = await sendThroughProxy(double, { target: AIRTABLE_TABLE_URL });
    assert.equal(response.status, 422);
    assert.deepEqual(double.refused, []);
  }));

test('the double refuses and records every request that is not a provider call', () =>
  withDouble(async (double) => {
    double.answer('airtable', { status: 200, body: {} });
    double.answer('emailjs', { status: 200, body: 'OK' });
    const targets = [
      ['https://example.com/v0/x', 'not a provider endpoint'],
      ['https://api.airtable.com/v1/x', 'not a provider endpoint'],
      ['http://api.airtable.com/v0/x', 'not a provider endpoint'],
      ['https://api.airtable.com:8443/v0/x', 'not a provider endpoint'],
      ['https://user@api.airtable.com/v0/x', 'not a provider endpoint'],
      ['https://api.airtable.com.example.com/v0/x', 'not a provider endpoint'],
      ['https://api.emailjs.com/api/v1.0/email/send-form', 'not a provider endpoint'],
      ['https://api.emailjs.com/api/v1.0/email/send?x=1', 'not a provider endpoint'],
      ['/v0/canary_base/Projects', 'no absolute URL'],
    ];
    for (const [target] of targets) {
      const response = await sendThroughProxy(double, { method: 'POST', target, body: '{}' });
      assert.equal(response.status, 502, target);
    }
    assert.deepEqual(
      double.refused.map(({ reason, method, target }) => [target, reason, method]),
      targets.map(([target, reason]) => [target, reason, 'POST']),
    );
    assert.deepEqual(double.calls, []);
  }));

test('the double refuses and records a CONNECT tunnel', () =>
  withDouble(async (double) => {
    await assert.rejects(sendThroughProxy(double, { method: 'CONNECT', target: 'api.airtable.com:443' }));
    assert.deepEqual(double.refused, [{ reason: 'connect tunnel', method: 'CONNECT', target: 'api.airtable.com:443' }]);
    assert.deepEqual(double.calls, []);
  }));

test('the double refuses and records an upgrade request', () =>
  withDouble(async (double) => {
    double.answer('airtable', { status: 200, body: {} });
    await assert.rejects(
      sendThroughProxy(double, { target: AIRTABLE_TABLE_URL, headers: { connection: 'Upgrade', upgrade: 'websocket' } }),
    );
    assert.deepEqual(double.refused, [{ reason: 'upgrade', method: 'GET', target: AIRTABLE_TABLE_URL }]);
    assert.deepEqual(double.calls, []);
  }));

test('the double refuses and records a malformed request', () =>
  withDouble(async (double) => {
    const { port } = new URL(double.url);
    await new Promise((resolve) => {
      const socket = net.connect(Number(port), '127.0.0.1', () => socket.end('NOT HTTP\r\n\r\n'));
      socket.on('error', () => {});
      socket.on('close', resolve);
      socket.resume();
    });
    assert.deepEqual(double.refused, [{ reason: 'malformed request', method: '', target: '' }]);
    assert.deepEqual(double.calls, []);
  }));

test('a provider call with no answer set is recorded and refused', () =>
  withDouble(async (double) => {
    const response = await sendThroughProxy(double, { target: AIRTABLE_TABLE_URL });
    assert.equal(response.status, 502);
    assert.equal(double.calls.length, 1);
    assert.deepEqual(double.refused, [{ reason: 'no answer set', method: 'GET', target: AIRTABLE_TABLE_URL }]);
  }));

test('the double can refuse the provider calls, to drive the refused-connection branch', () =>
  withDouble(async (double) => {
    double.answer('airtable', { status: 200, body: {} });
    double.refuseProviderCalls();
    await assert.rejects(sendThroughProxy(double, { target: AIRTABLE_TABLE_URL }));
    assert.equal(double.calls.length, 1);
    assert.equal(double.calls[0].url, AIRTABLE_TABLE_URL);
    assert.deepEqual(double.refused, []);
  }));

test('a request body over the limit is refused and recorded', () =>
  withDouble(async (double) => {
    double.answer('emailjs', { status: 200, body: 'OK' });
    const body = Buffer.alloc(1024 * 1024 + 1, 0x61);
    await assert.rejects(sendThroughProxy(double, { method: 'POST', target: EMAILJS_SEND_URL, body }));
    assert.deepEqual(double.refused, [{ reason: 'body too large', method: 'POST', target: EMAILJS_SEND_URL }]);
    assert.deepEqual(double.calls, []);
  }));

test('reset clears the records, the answers and the refusal mode', () =>
  withDouble(async (double) => {
    double.answer('airtable', { status: 200, body: {} });
    double.refuseProviderCalls();
    await assert.rejects(sendThroughProxy(double, { target: AIRTABLE_TABLE_URL }));
    double.reset();
    assert.deepEqual(double.calls, []);
    const response = await sendThroughProxy(double, { target: AIRTABLE_TABLE_URL });
    assert.equal(response.status, 502);
    assert.deepEqual(double.refused, [{ reason: 'no answer set', method: 'GET', target: AIRTABLE_TABLE_URL }]);
  }));

test('the records the double gives are copies, which a test cannot change', () =>
  withDouble(async (double) => {
    double.answer('airtable', { status: 200, body: {} });
    await sendThroughProxy(double, { target: AIRTABLE_TABLE_URL });
    double.calls.pop();
    double.refused.push({ reason: 'invented', method: 'GET', target: '/' });
    assert.equal(double.calls.length, 1);
    assert.deepEqual(double.refused, []);
  }));

test('an answer must name a provider, a status from 200 to 599, and a text or JSON body', () =>
  withDouble(async (double) => {
    assert.throws(() => double.answer('render', { status: 200, body: {} }), /provider/);
    for (const status of [199, 600, 200.5, '200', undefined]) {
      assert.throws(() => double.answer('airtable', { status, body: {} }), /status/, String(status));
    }
    for (const body of [undefined, null, 42, true]) {
      assert.throws(() => double.answer('airtable', { status: 200, body }), /body/, String(body));
    }
  }));

test('a closed double accepts no connection', async () => {
  const double = await startProviderDouble();
  await double.close();
  await assert.rejects(sendThroughProxy(double, { target: AIRTABLE_TABLE_URL }), { code: 'ECONNREFUSED' });
});
