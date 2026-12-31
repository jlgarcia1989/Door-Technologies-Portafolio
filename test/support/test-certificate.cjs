'use strict';
// The certificate of the provider double (design D3 of ci-pipeline). Node.js reads certificates
// but does not make them, so this module writes the few parts of a self-signed one (RFC 5280),
// in the DER encoding, and node:crypto signs it. The key exists only in the memory of the
// process that asks for it. A server under test trusts the certificate, and nothing else does.

const { generateKeyPairSync, sign } = require('node:crypto');

/** The DER tags that the certificate uses. RFC 5280 gives the last three their meaning. */
const TAG = Object.freeze({
  INTEGER: 0x02,
  BIT_STRING: 0x03,
  OCTET_STRING: 0x04,
  OBJECT_IDENTIFIER: 0x06,
  UTF8_STRING: 0x0c,
  UTC_TIME: 0x17,
  SEQUENCE: 0x30,
  SET: 0x31,
  DNS_NAME: 0x82,
  VERSION: 0xa0,
  EXTENSIONS: 0xa3,
});
/** The object identifiers that the certificate uses, encoded: 2.5.4.3, 2.5.29.17 and 1.2.840.10045.4.3.2. */
const COMMON_NAME = Buffer.from([0x55, 0x04, 0x03]);
const SUBJECT_ALTERNATIVE_NAME = Buffer.from([0x55, 0x1d, 0x11]);
const ECDSA_WITH_SHA256 = Buffer.from([0x2a, 0x86, 0x48, 0xce, 0x3d, 0x04, 0x03, 0x02]);

const NAME = 'provider test double';
const VERSION_3 = Buffer.from([2]);
const SERIAL_NUMBER = Buffer.from([1]);
const NO_UNUSED_BITS = Buffer.from([0]);
const HOUR_MS = 60 * 60 * 1000;
const PEM_LINE = /.{1,64}/g;

/**
 * Encodes the length of an element: one byte up to 127, and above that the number of bytes that
 * follow, with those bytes.
 * @param {number} length
 * @returns {Buffer}
 */
function encodeLength(length) {
  if (length < 0x80) {
    return Buffer.from([length]);
  }
  const bytes = [];
  for (let rest = length; rest > 0; rest = Math.floor(rest / 256)) {
    bytes.unshift(rest % 256);
  }
  return Buffer.from([0x80 + bytes.length, ...bytes]);
}

/**
 * Encodes one element: its tag, its length and its content.
 * @param {number} tag
 * @param {...Uint8Array} parts the content, in order
 * @returns {Buffer}
 */
function element(tag, ...parts) {
  const content = Buffer.concat(parts);
  return Buffer.concat([Buffer.from([tag]), encodeLength(content.length), content]);
}

/**
 * @param {number} time in milliseconds
 * @returns {Buffer} the time as YYMMDDHHMMSSZ, the form of RFC 5280 until 2049
 */
function encodeTime(time) {
  const digits = new Date(time).toISOString().replaceAll(/\D/g, '');
  return element(TAG.UTC_TIME, Buffer.from(`${digits.slice(2, 14)}Z`));
}

/**
 * Makes a self-signed certificate for the given hosts, valid from an hour ago for a day from now.
 * @param {readonly string[]} hosts
 * @param {number} [now] in milliseconds
 * @returns {{ key: string, certificate: string }} the private key and the certificate, as PEM texts
 */
function makeTestCertificate(hosts, now = Date.now()) {
  const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const signatureAlgorithm = element(TAG.SEQUENCE, element(TAG.OBJECT_IDENTIFIER, ECDSA_WITH_SHA256));
  const commonName = element(TAG.SEQUENCE, element(TAG.OBJECT_IDENTIFIER, COMMON_NAME), element(TAG.UTF8_STRING, Buffer.from(NAME)));
  const name = element(TAG.SEQUENCE, element(TAG.SET, commonName));
  const hostNames = element(TAG.SEQUENCE, ...hosts.map((host) => element(TAG.DNS_NAME, Buffer.from(host))));
  const alternativeName = element(TAG.SEQUENCE, element(TAG.OBJECT_IDENTIFIER, SUBJECT_ALTERNATIVE_NAME), element(TAG.OCTET_STRING, hostNames));
  const content = element(
    TAG.SEQUENCE,
    element(TAG.VERSION, element(TAG.INTEGER, VERSION_3)),
    element(TAG.INTEGER, SERIAL_NUMBER),
    signatureAlgorithm,
    name,
    element(TAG.SEQUENCE, encodeTime(now - HOUR_MS), encodeTime(now + 24 * HOUR_MS)),
    name,
    publicKey.export({ type: 'spki', format: 'der' }),
    element(TAG.EXTENSIONS, element(TAG.SEQUENCE, alternativeName)),
  );
  const signature = element(TAG.BIT_STRING, NO_UNUSED_BITS, sign('sha256', content, privateKey));
  const lines = element(TAG.SEQUENCE, content, signatureAlgorithm, signature).toString('base64').match(PEM_LINE) ?? [];
  return {
    key: String(privateKey.export({ type: 'pkcs8', format: 'pem' })),
    certificate: ['-----BEGIN CERTIFICATE-----', ...lines, '-----END CERTIFICATE-----', ''].join('\n'),
  };
}

module.exports = { makeTestCertificate };
