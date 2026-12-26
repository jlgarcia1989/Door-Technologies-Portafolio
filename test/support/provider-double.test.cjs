'use strict';
// Tooling tests of the provider test double (design D3 of ci-pipeline). Each call is sent the
// way a client sends it through an http:// proxy: in a CONNECT tunnel, with TLS.

const test = require('node:test');
const assert = require('node:assert/strict');
const { X509Certificate } = require('node:crypto');
const { once } = require('node:events');
const fs = require('node:fs');
const http = require('node:http');
const net = require('node:net');
const zlib = require('node:zlib');
const { startProviderDouble } = require('./provider-double.cjs');
const { openTunnel, sendThroughProxy } = require('./tunnel-client.cjs');

const AIRTABLE_TABLE_URL = 'https://api.airtable.com/v0/canary_base/Projects';
const EMAILJS_SEND_URL = 'https://api.emailjs.com/api/v1.0/email/send';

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

/**
 * Opens a connection that is in the middle of a request, whose headers the double has already read.
 * @param {string} url the double's address
 * @returns {Promise<net.Socket>}
 */
async function startRequest(url) {
  const socket = net.connect(Number(new URL(url).port), '127.0.0.1');
  socket.write('POST / HTTP/1.1\r\nHost: localhost\r\nExpect: 100-continue\r\nContent-Length: 10\r\n\r\n');
  await once(socket, 'data');
  return socket;
}

test('the double listens only on 127.0.0.1, on a port the system chose', () =>
  withDouble(async (double) => {
    assert.match(double.url, /^http:\/\/127\.0\.0\.1:[1-9]\d*$/);
  }));

test('the certificate of the double names the hosts whose tunnels it accepts', () =>
  withDouble(async (double) => {
    const { subjectAltName } = new X509Certificate(fs.readFileSync(double.certificateFile));
    assert.equal(subjectAltName, 'DNS:api.airtable.com, DNS:api.emailjs.com, DNS:positive-control.invalid');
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
    assert.equal(response.headers['content-type'], 'text/plain; charset=utf-8');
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

test('the double can cut an answer short: half of the body, and then a closed connection', () =>
  withDouble(async (double) => {
    for (const [body, length, half] of /** @type {[string | object, string, string][]} */ ([['two halves', '10', 'two h'], [{ a: 1 }, '7', '{"a'], ['1', '1', '']])) {
      double.answer('airtable', { status: 200, body, cutShort: true });
      await assert.rejects(sendThroughProxy(double, { target: AIRTABLE_TABLE_URL }), (/** @type {any} */ error) => {
        const { status, headers, body: received } = error.received;
        assert.deepEqual([error.code, status, headers['content-length'], String(received)], ['ECONNRESET', 200, length, half]);
        return true;
      });
    }
    double.answer('airtable', { status: 200, body: 'two halves' });
    assert.equal(String((await sendThroughProxy(double, { target: AIRTABLE_TABLE_URL })).body), 'two halves');
    assert.equal(double.calls.length, 4);
    assert.deepEqual(double.refused, []);
  }));

test('the double can compress an answer with gzip, which can be cut short too', () =>
  withDouble(async (double) => {
    const answer = { status: 200, body: { name: 'Ana Pérez' }, compressed: true };
    double.answer('airtable', answer);
    const { headers, body } = await sendThroughProxy(double, { target: AIRTABLE_TABLE_URL });
    assert.deepEqual([headers['content-encoding'], headers['content-length']], ['gzip', String(body.length)]);
    assert.equal(String(zlib.gunzipSync(body)), '{"name":"Ana Pérez"}');
    double.answer('airtable', { ...answer, cutShort: true });
    await assert.rejects(sendThroughProxy(double, { target: AIRTABLE_TABLE_URL }), (/** @type {any} */ error) => {
      assert.deepEqual(error.received.body, body.subarray(0, Math.floor(body.length / 2)));
      return true;
    });
    double.answer('airtable', { ...answer, compressed: false });
    const plain = await sendThroughProxy(double, { target: AIRTABLE_TABLE_URL });
    assert.deepEqual([plain.headers['content-encoding'], String(plain.body)], [undefined, '{"name":"Ana Pérez"}']);
  }));

test('an answer for one template is only for its e-mails, and wins over the answer to the others', () =>
  withDouble(async (double) => {
    const bodies = ['{"template_id":"one"}', '{"template_id":"other"}', '{}', 'null', 'no JSON', ''];
    const statuses = async () => {
      const responses = [];
      for (const body of bodies) {
        responses.push(await sendThroughProxy(double, { method: 'POST', target: EMAILJS_SEND_URL, body }));
      }
      return responses.map(({ status }) => status);
    };
    double.answer('emailjs', { status: 400, body: 'refused', templateId: 'one' });
    assert.deepEqual(await statuses(), [400, 502, 502, 502, 502, 502]);
    assert.deepEqual(double.refused.map(({ reason }) => reason), Array(5).fill('no answer set'));
    double.answer('emailjs', { status: 200, body: 'OK' });
    assert.deepEqual(await statuses(), [400, 200, 200, 200, 200, 200]);
    double.answer('emailjs', { status: 503, body: 'down', templateId: 'one' });
    assert.deepEqual(await statuses(), [503, 200, 200, 200, 200, 200]);
    double.reset();
    assert.deepEqual(await statuses(), Array(6).fill(502));
  }));

test('the double refuses and records every request that is not a provider call', () =>
  withDouble(async (double) => {
    double.answer('airtable', { status: 200, body: {} });
    double.answer('emailjs', { status: 200, body: 'OK' });
    const targets = [
      ['https://api.airtable.com/v1/x', 'not a provider endpoint'],
      ['https://api.airtable.com/api/v1.0/email/send', 'not a provider endpoint'],
      ['https://api.emailjs.com/v0/x', 'not a provider endpoint'],
      ['https://api.emailjs.com/api/v1.0/email/send-form', 'not a provider endpoint'],
      ['https://api.emailjs.com/api/v1.0/email/send?x=1', 'not a provider endpoint'],
      ['https://positive-control.invalid/', 'not a provider endpoint'],
      ['http://api.airtable.com/v0/x', 'not in a tunnel'],
      ['/v0/canary_base/Projects', 'not in a tunnel'],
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

test('the double refuses and records a tunnel to any other host', () =>
  withDouble(async (double) => {
    for (const target of ['https://example.com/v0/x', 'https://api.airtable.com:8443/v0/x', 'https://api.airtable.com.example.com/v0/x']) {
      await assert.rejects(sendThroughProxy(double, { target }), /answered 502/, target);
    }
    assert.deepEqual(
      double.refused,
      ['example.com:443', 'api.airtable.com:8443', 'api.airtable.com.example.com:443'].map((target) => ({ reason: 'tunnel to another host', method: 'CONNECT', target })),
    );
    assert.deepEqual(double.calls, []);
  }));

test('the double refuses a call that is not encrypted, as axios 1.15.2 sent it', () =>
  withDouble(async (double) => {
    double.answer('airtable', { status: 200, body: {} });
    const { port } = new URL(double.url);
    const status = await new Promise((resolve, reject) => {
      const request = http.get({ host: '127.0.0.1', port, path: AIRTABLE_TABLE_URL, agent: false }, (response) => {
        response.resume();
        resolve(response.statusCode);
      });
      request.on('error', reject);
    });
    assert.equal(status, 502);
    assert.deepEqual(double.refused, [{ reason: 'not in a tunnel', method: 'GET', target: AIRTABLE_TABLE_URL }]);
    assert.deepEqual(double.calls, []);
  }));

test('the double refuses a call whose Host header names another host than its tunnel', () =>
  withDouble(async (double) => {
    double.answer('airtable', { status: 200, body: {} });
    const response = await sendThroughProxy(double, { target: AIRTABLE_TABLE_URL, headers: { host: 'api.emailjs.com' } });
    assert.equal(response.status, 502);
    assert.deepEqual(double.refused, [{ reason: 'another Host header', method: 'GET', target: AIRTABLE_TABLE_URL }]);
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

test('a client that resets its connection in the middle of a request leaves no record', () =>
  withDouble(async (double) => {
    const socket = await startRequest(double.url);
    socket.resetAndDestroy();
    await sendThroughProxy(double, { target: '/later' });
    assert.deepEqual(double.refused.map(({ target }) => target), ['/later']);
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
    for (const cutShort of ['yes', 1, null]) {
      assert.throws(() => double.answer('airtable', { status: 200, body: 'x', cutShort }), /cut short/, String(cutShort));
    }
    assert.throws(() => double.answer('airtable', { status: 200, body: '', cutShort: true }), /cut short/);
    for (const compressed of ['yes', 1, null]) {
      assert.throws(() => double.answer('airtable', { status: 200, body: 'x', compressed }), /compressed/, String(compressed));
    }
    // An undefined one comes from a wrong name, and the answer would be for every e-mail.
    for (const templateId of [undefined, '', 7, null]) {
      assert.throws(() => double.answer('emailjs', { status: 200, body: 'x', templateId }), /template/, String(templateId));
    }
    assert.throws(() => double.answer('airtable', { status: 200, body: 'x', templateId: 'one' }), /template/);
    double.answer('airtable', { status: 200, body: '' });
  }));

test('a double closes while clients hold a tunnel and a request, and its certificate goes with it', { timeout: 20000 }, async () => {
  const double = await startProviderDouble();
  const { status, socket } = await openTunnel(double.url, 'api.airtable.com:443');
  assert.equal(status, 200);
  const held = [socket, await startRequest(double.url)];
  const ends = held.map((connection) => new Promise((resolve) => connection.on('error', () => {}).once('close', resolve).resume()));
  assert.equal(fs.existsSync(double.certificateFile), true);
  await double.close();
  await Promise.all(ends);
  assert.equal(fs.existsSync(double.certificateFile), false);
});

test('a closed double accepts no connection', async () => {
  const double = await startProviderDouble();
  await double.close();
  await assert.rejects(sendThroughProxy(double, { target: AIRTABLE_TABLE_URL }), { code: 'ECONNREFUSED' });
});
