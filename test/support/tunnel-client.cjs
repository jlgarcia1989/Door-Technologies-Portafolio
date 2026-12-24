'use strict';
// Sends requests the way a client sends them through an http:// proxy, for the tests of the
// harness: an https:// URL inside a CONNECT tunnel, with TLS, and any other target as it is.
// It uses no proxy support of Node.js or axios, so it also checks the double against a client
// that shares no code with the server under test.

const { once } = require('node:events');
const fs = require('node:fs');
const http = require('node:http');
const tls = require('node:tls');

/**
 * @typedef {object} Proxy
 * @property {string} url the proxy's address, http://127.0.0.1:<port>
 * @property {string} [certificateFile] the certificate to trust; without it, those that Node.js trusts
 */

/**
 * @typedef {object} ProxiedRequest
 * @property {string} target the absolute URL, or any other request target
 * @property {string} [method]
 * @property {Record<string, string>} [headers]
 * @property {string | Buffer} [body]
 */

/** @typedef {{ status: number | undefined, headers: http.IncomingHttpHeaders, body: Buffer }} ProxiedResponse */

/**
 * @param {string} proxyUrl
 * @returns {{ host: string, port: string, agent: false }} where to connect, with a new connection each time
 */
function addressOf(proxyUrl) {
  const { hostname, port } = new URL(proxyUrl);
  return { host: hostname, port, agent: false };
}

/**
 * Asks a proxy for a tunnel.
 * @param {string} proxyUrl
 * @param {string} authority the host and the port of the tunnel's other end
 * @returns {Promise<{ status: number | undefined, socket: import('node:net').Socket }>}
 */
function openTunnel(proxyUrl, authority) {
  return new Promise((resolve, reject) => {
    const request = http.request({ ...addressOf(proxyUrl), method: 'CONNECT', path: authority });
    request.once('connect', (response, socket) => resolve({ status: response.statusCode, socket }));
    request.once('error', reject);
    request.end();
  });
}

/**
 * @param {http.RequestOptions} options
 * @param {string | Buffer} [body]
 * @returns {Promise<ProxiedResponse>} rejects when the response breaks, with what arrived as `received` of the error
 */
function exchange(options, body) {
  return new Promise((resolve, reject) => {
    const request = http.request(options, (response) => {
      /** @type {Buffer[]} */
      const chunks = [];
      const received = () => ({ status: response.statusCode, headers: response.headers, body: Buffer.concat(chunks) });
      response.on('data', (chunk) => chunks.push(chunk));
      response.on('end', () => resolve(received()));
      response.on('error', (error) => reject(Object.assign(error, { received: received() })));
    });
    request.on('error', reject);
    request.end(body);
  });
}

/**
 * Sends one request through a proxy.
 * @param {Proxy} proxy
 * @param {ProxiedRequest} request
 * @returns {Promise<ProxiedResponse>} rejects when the proxy refuses the tunnel, or drops the connection
 */
async function sendThroughProxy({ url, certificateFile }, { target, method = 'GET', headers = {}, body }) {
  if (!target.startsWith('https://')) {
    return exchange({ ...addressOf(url), method, path: target, headers }, body);
  }
  const { hostname, port, pathname, search } = new URL(target);
  const { status, socket } = await openTunnel(url, `${hostname}:${port || 443}`);
  if (status !== 200) {
    throw new Error(`the proxy answered ${status} to the request for a tunnel`);
  }
  const ca = certificateFile === undefined ? undefined : fs.readFileSync(certificateFile);
  const connection = tls.connect({ socket, servername: hostname, ca });
  // Node.js gives up a request when its connection already has something to read, and the proxy's
  // part of the TLS handshake can be there. So the request waits for the end of the handshake.
  await once(connection, 'secureConnect');
  return exchange({ createConnection: () => connection, method, path: `${pathname}${search}`, headers: { host: hostname, ...headers } }, body);
}

module.exports = { openTunnel, sendThroughProxy };
