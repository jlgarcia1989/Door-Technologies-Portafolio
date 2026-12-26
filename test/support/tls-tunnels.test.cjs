'use strict';
// Tooling tests of the tunnels of the provider double (design D3 of ci-pipeline). A small server
// answers each request with the host of the tunnel that carried it.

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const net = require('node:net');
const path = require('node:path');
const { makeFolder } = require('./fixture-repository.cjs');
const { makeTestCertificate } = require('./test-certificate.cjs');
const { acceptTunnels } = require('./tls-tunnels.cjs');
const { openTunnel, sendThroughProxy } = require('./tunnel-client.cjs');

const HOSTS = ['first.invalid', 'second.invalid'];
const LIMITS = { timeout: 20000 };

/**
 * @typedef {object} TunnelServer
 * @property {string} url
 * @property {string} certificateFile
 * @property {[string, string][]} refused the reason and the target of each refused tunnel
 * @property {() => Promise<void>} close rejects never, and settles only when no connection is left
 */

/**
 * Starts a server that accepts tunnels to the test hosts, and closes it with its test.
 * @param {import('node:test').TestContext} t
 * @returns {Promise<TunnelServer>}
 */
async function startTunnelServer(t) {
  const { key, certificate } = makeTestCertificate(HOSTS);
  const folder = makeFolder(t, { 'certificate.pem': certificate }, 'tunnel-certificate-');
  /** @type {[string, string][]} */
  const refused = [];
  const server = http.createServer((request, response) => {
    response.end(`${request.method} ${tunnels.hostOf(request.socket)} ${request.url}`);
  });
  const tunnels = acceptTunnels(server, {
    hosts: HOSTS,
    key,
    certificate,
    onRefusal: (reason, target) => refused.push([reason, target]),
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(undefined)));
  /** @type {Promise<void> | undefined} */
  let closed;
  const close = () => {
    closed ??= new Promise((resolve) => {
      server.close(() => resolve());
      server.closeAllConnections();
      tunnels.close();
    });
    return closed;
  };
  t.after(close);
  const { port } = /** @type {net.AddressInfo} */ (server.address());
  return { url: `http://127.0.0.1:${port}`, certificateFile: path.join(folder, 'certificate.pem'), refused, close };
}

/**
 * @param {net.Socket} socket
 * @returns {Promise<void>} settles when the connection has ended, however it ended
 */
function endOf(socket) {
  return new Promise((resolve) => {
    socket.on('error', () => {});
    socket.once('close', () => resolve());
    socket.resume();
  });
}

test('a request in a tunnel reaches the server, which knows the host of the tunnel', LIMITS, async (t) => {
  const server = await startTunnelServer(t);
  const first = await sendThroughProxy(server, { target: 'https://first.invalid/a?b=1', method: 'POST', body: 'text' });
  assert.equal(first.status, 200);
  assert.equal(String(first.body), 'POST first.invalid /a?b=1');
  const second = await sendThroughProxy(server, { target: 'https://second.invalid/' });
  assert.equal(String(second.body), 'GET second.invalid /');
  assert.deepEqual(server.refused, []);
});

test('a request outside a tunnel has no host', LIMITS, async (t) => {
  const server = await startTunnelServer(t);
  const { body } = await sendThroughProxy(server, { target: 'http://first.invalid/a' });
  assert.equal(String(body), 'GET undefined http://first.invalid/a');
  assert.deepEqual(server.refused, []);
});

test('a tunnel to anything but port 443 of a test host gets 502 and is reported', LIMITS, async (t) => {
  const server = await startTunnelServer(t);
  const targets = ['third.invalid:443', 'first.invalid:8443', 'first.invalid', 'www.first.invalid:443', 'first.invalid.example:443'];
  for (const target of targets) {
    const { status, socket } = await openTunnel(server.url, target);
    assert.equal(status, 502, target);
    await endOf(socket);
  }
  assert.deepEqual(server.refused, targets.map((target) => ['tunnel to another host', target]));
});

test('a tunnel that carries something other than TLS is reported, and ends', LIMITS, async (t) => {
  const server = await startTunnelServer(t);
  const { status, socket } = await openTunnel(server.url, 'first.invalid:443');
  assert.equal(status, 200);
  socket.write('GET / HTTP/1.1\r\nHost: first.invalid\r\n\r\n');
  await endOf(socket);
  assert.deepEqual(server.refused, [['no TLS in the tunnel', 'first.invalid:443']]);
});

test('what a client sends right behind its request for a tunnel belongs to the tunnel', LIMITS, async (t) => {
  const server = await startTunnelServer(t);
  const { port } = new URL(server.url);
  const socket = net.connect(Number(port), '127.0.0.1');
  socket.write('CONNECT second.invalid:443 HTTP/1.1\r\nHost: second.invalid:443\r\n\r\nGET / HTTP/1.1\r\n\r\n');
  await endOf(socket);
  assert.deepEqual(server.refused, [['no TLS in the tunnel', 'second.invalid:443']]);
});

test('a client that drops its tunnel leaves no record, and the server working', LIMITS, async (t) => {
  const server = await startTunnelServer(t);
  for (const target of ['first.invalid:443', 'third.invalid:443']) {
    const { socket } = await openTunnel(server.url, target);
    socket.on('error', () => {});
    socket.resetAndDestroy();
  }
  const { body } = await sendThroughProxy(server, { target: 'https://first.invalid/after' });
  assert.equal(String(body), 'GET first.invalid /after');
  assert.deepEqual(server.refused, [['tunnel to another host', 'third.invalid:443']]);
});

test('closing the tunnels ends those that are open, so that the server can close', LIMITS, async (t) => {
  const server = await startTunnelServer(t);
  const accepted = await openTunnel(server.url, 'first.invalid:443');
  const refused = await openTunnel(server.url, 'third.invalid:443');
  const ends = [accepted, refused].map(({ socket }) => endOf(socket));
  await server.close();
  await Promise.all(ends);
});
