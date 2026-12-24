'use strict';
// Tooling tests of the certificate that the provider double makes (design D3 of ci-pipeline).
// Node.js itself reads each certificate, and a TLS client and a TLS server of Node.js use it.

const test = require('node:test');
const assert = require('node:assert/strict');
const { X509Certificate, createPrivateKey } = require('node:crypto');
const tls = require('node:tls');
const { makeTestCertificate } = require('./test-certificate.cjs');

const HOSTS = ['first.invalid', 'second.invalid'];

/**
 * Runs one TLS handshake against a server on 127.0.0.1 that shows the given certificate.
 * @param {{ key: string, certificate: string }} shown
 * @param {tls.ConnectionOptions} options how the client connects
 * @returns {Promise<boolean>} whether the client trusts the server; rejects when it refuses it
 */
async function shakeHands({ key, certificate }, options) {
  const server = tls.createServer({ key, cert: certificate }, (socket) => socket.end());
  server.on('tlsClientError', () => {});
  await new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(undefined)));
  const { port } = /** @type {import('node:net').AddressInfo} */ (server.address());
  try {
    return await new Promise((resolve, reject) => {
      const client = tls.connect({ host: '127.0.0.1', port, ...options }, () => {
        resolve(client.authorized);
        client.destroy();
      });
      client.once('error', reject);
    });
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test('the certificate names exactly the given hosts', () => {
  const certificate = new X509Certificate(makeTestCertificate(HOSTS).certificate);
  assert.equal(certificate.subjectAltName, 'DNS:first.invalid, DNS:second.invalid');
  assert.equal(certificate.checkHost('first.invalid'), 'first.invalid');
  assert.equal(certificate.checkHost('second.invalid'), 'second.invalid');
  for (const other of ['third.invalid', 'www.first.invalid', 'invalid']) {
    assert.equal(certificate.checkHost(other), undefined, other);
  }
});

test('the certificate is signed with its own key, which comes with it', () => {
  const { key, certificate } = makeTestCertificate(HOSTS);
  const parsed = new X509Certificate(certificate);
  assert.equal(parsed.checkPrivateKey(createPrivateKey(key)), true);
  assert.equal(parsed.verify(parsed.publicKey), true);
  assert.equal(parsed.subject, 'CN=provider test double');
  assert.equal(parsed.issuer, parsed.subject);
  assert.equal(parsed.serialNumber, '01');
});

test('the certificate is valid from an hour before now to a day after', () => {
  const now = Date.UTC(2026, 11, 31, 23, 5, 9);
  const certificate = new X509Certificate(makeTestCertificate(HOSTS, now).certificate);
  assert.equal(certificate.validFromDate.toISOString(), '2026-12-31T22:05:09.000Z');
  assert.equal(certificate.validToDate.toISOString(), '2027-01-01T23:05:09.000Z');
  const current = new X509Certificate(makeTestCertificate(HOSTS).certificate);
  assert.ok(current.validFromDate.getTime() < Date.now() && Date.now() < current.validToDate.getTime());
});

test('the certificate is of version 3, the only one that can name hosts', () => {
  const { raw } = new X509Certificate(makeTestCertificate(HOSTS).certificate);
  assert.ok(raw.includes(Buffer.from('a003020102', 'hex')));
});

test('the certificate comes as a PEM text with lines of 64 characters', () => {
  const { certificate } = makeTestCertificate(HOSTS);
  assert.match(certificate, /^-----BEGIN CERTIFICATE-----\n(?:[A-Za-z0-9+/]{64}\n)+[A-Za-z0-9+/=]{1,64}\n-----END CERTIFICATE-----\n$/);
});

test('a length takes one byte up to 127, and more bytes above it', () => {
  // With one host of 125 characters the list of hosts takes 127 bytes, and with one of 126 it takes 128.
  for (const [size, start] of /** @type {[number, string][]} */ ([[125, '307f827d'], [126, '308180827e']])) {
    const host = 'a'.repeat(size);
    const { raw } = new X509Certificate(makeTestCertificate([host]).certificate);
    assert.ok(raw.includes(Buffer.concat([Buffer.from(start, 'hex'), Buffer.from(host)])), `${size} characters`);
  }
});

test('each certificate has a key of its own', () => {
  assert.notEqual(makeTestCertificate(HOSTS).key, makeTestCertificate(HOSTS).key);
});

test('a list of hosts of any length gives a certificate that names them all', () => {
  const hosts = [];
  for (let count = 1; count <= 40; count += 1) {
    hosts.push(`host-${count}.invalid`);
    const { subjectAltName } = new X509Certificate(makeTestCertificate(hosts).certificate);
    assert.equal(subjectAltName, hosts.map((host) => `DNS:${host}`).join(', '), `${count} hosts`);
  }
});

test('a client accepts the certificate only when it trusts it, and only for its hosts', async () => {
  const shown = makeTestCertificate(HOSTS);
  for (const servername of HOSTS) {
    assert.equal(await shakeHands(shown, { servername, ca: shown.certificate }), true, servername);
  }
  await assert.rejects(shakeHands(shown, { servername: HOSTS[0] }), { code: 'DEPTH_ZERO_SELF_SIGNED_CERT' });
  await assert.rejects(shakeHands(shown, { servername: HOSTS[0], ca: makeTestCertificate(HOSTS).certificate }));
  await assert.rejects(shakeHands(shown, { servername: 'third.invalid', ca: shown.certificate }), { code: 'ERR_TLS_CERT_ALTNAME_INVALID' });
});
