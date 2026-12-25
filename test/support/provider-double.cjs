'use strict';
// The provider test double of design D3 of ci-pipeline. Both proxy variables of the server
// point at it, so the server asks it for a tunnel to the provider's host for every call, and
// starts TLS inside. The double ends that TLS itself, with a certificate made for the run. It
// answers only the two provider endpoints, with what the test set, records what it got, and
// refuses and records everything else. It never forwards anything.

const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { makeTestCertificate } = require('./test-certificate.cjs');
const { acceptTunnels } = require('./tls-tunnels.cjs');

/** @type {Readonly<Record<'airtable' | 'emailjs', (url: string) => boolean>>} */
const PROVIDER_ENDPOINTS = Object.freeze({
  airtable: (url) => url.startsWith('https://api.airtable.com/v0/'),
  emailjs: (url) => url === 'https://api.emailjs.com/api/v1.0/email/send',
});
/** The hosts of the providers, and the host of the positive control, which is no provider. */
const TUNNEL_HOSTS = Object.freeze(['api.airtable.com', 'api.emailjs.com', 'positive-control.invalid']);
const BODY_LIMIT_BYTES = 1024 * 1024;
const LOWEST_STATUS = 200;
const HIGHEST_STATUS = 599;

/**
 * @typedef {'airtable' | 'emailjs'} ProviderName
 */

/**
 * @typedef {object} ProviderAnswer
 * @property {number} status the status, from 200 to 599
 * @property {string | object} body a string is sent as text, anything else as JSON
 * @property {boolean} [cutShort] sends half of the body, and then closes the connection; false by default
 */

/**
 * @typedef {object} ProviderCall
 * @property {ProviderName} provider
 * @property {string} method
 * @property {string} url the absolute URL the server called
 * @property {http.IncomingHttpHeaders} headers
 * @property {Buffer} body
 */

/**
 * @typedef {object} RefusedRequest
 * @property {string} reason
 * @property {string} method
 * @property {string} target the absolute URL of a request in a tunnel, and the target as received of any other
 */

/**
 * @typedef {object} ProviderDouble
 * @property {string} url the proxy address to give the server, http://127.0.0.1:<port>
 * @property {string} certificateFile the certificate that the server must trust, removed when the double closes
 * @property {ProviderCall[]} calls a copy of the provider calls received
 * @property {RefusedRequest[]} refused a copy of the refused requests; any of them fails a test
 * @property {(provider: ProviderName, answer: ProviderAnswer) => void} answer sets a provider's answer
 * @property {() => void} refuseProviderCalls drops the connection of every later provider call
 * @property {() => void} reset clears the records, the answers and the refusal mode
 * @property {() => Promise<void>} close stops the double
 */

/**
 * @param {string} url
 * @returns {ProviderName | undefined}
 */
function providerOf(url) {
  return /** @type {ProviderName[]} */ (Object.keys(PROVIDER_ENDPOINTS)).find((name) => PROVIDER_ENDPOINTS[name](url));
}

/**
 * @param {unknown} provider
 * @param {ProviderAnswer} answer
 * @returns {void}
 */
function assertAnswer(provider, { status, body, cutShort = false }) {
  if (typeof provider !== 'string' || !Object.hasOwn(PROVIDER_ENDPOINTS, provider)) {
    throw new Error(`${String(provider)} is not a provider of the double: use airtable or emailjs`);
  }
  if (!Number.isInteger(status) || status < LOWEST_STATUS || status > HIGHEST_STATUS) {
    throw new Error(`the answer status must be an integer from ${LOWEST_STATUS} to ${HIGHEST_STATUS}`);
  }
  if (typeof body !== 'string' && (typeof body !== 'object' || body === null)) {
    throw new Error('the answer body must be a string or a JSON object or array');
  }
  if (typeof cutShort !== 'boolean' || (cutShort && body === '')) {
    throw new Error('an answer is cut short or not, with true or false, and an empty body cannot be cut short');
  }
}

/**
 * @param {http.IncomingMessage} request
 * @param {http.ServerResponse} response
 * @param {ProviderAnswer} answer
 * @returns {void}
 */
function sendAnswer(request, response, { status, body, cutShort }) {
  const isText = typeof body === 'string';
  const payload = Buffer.from(isText ? body : JSON.stringify(body));
  response.writeHead(status, {
    'content-type': isText ? 'text/plain; charset=utf-8' : 'application/json; charset=utf-8',
    'content-length': payload.length,
  });
  if (cutShort) {
    response.write(payload.subarray(0, Math.floor(payload.length / 2)), () => request.socket.destroy());
    return;
  }
  response.end(payload);
}

/**
 * Starts the double on 127.0.0.1, on a port the operating system chooses.
 * @returns {Promise<ProviderDouble>}
 */
async function startProviderDouble() {
  /** @type {ProviderCall[]} */
  const calls = [];
  /** @type {RefusedRequest[]} */
  const refused = [];
  /** @type {Map<ProviderName, ProviderAnswer>} */
  const answers = new Map();
  let refuseProviders = false;

  /**
   * @param {http.IncomingMessage} request
   * @returns {string} its absolute URL when it came through a tunnel, and its target as received when not
   */
  const urlOf = (request) => {
    const host = tunnels.hostOf(request.socket);
    const target = request.url ?? '';
    return host === undefined ? target : `https://${host}${target}`;
  };

  /**
   * @param {string} reason
   * @param {http.IncomingMessage} request
   */
  const recordRefusal = (reason, request) => {
    refused.push({ reason, method: request.method ?? '', target: urlOf(request) });
  };

  /**
   * @param {string} reason
   * @param {http.IncomingMessage} request
   * @param {http.ServerResponse} response
   */
  const refuse = (reason, request, response) => {
    recordRefusal(reason, request);
    response.writeHead(502, { connection: 'close', 'content-length': 0 }).end();
  };

  /**
   * @param {http.IncomingMessage} request
   * @param {http.ServerResponse} response
   * @param {Buffer} body
   */
  const handle = (request, response, body) => {
    const host = tunnels.hostOf(request.socket);
    if (host === undefined) {
      refuse('not in a tunnel', request, response);
      return;
    }
    if (request.headers.host !== host) {
      refuse('another Host header', request, response);
      return;
    }
    const url = urlOf(request);
    const provider = providerOf(url);
    if (provider === undefined) {
      refuse('not a provider endpoint', request, response);
      return;
    }
    calls.push({ provider, method: request.method ?? '', url, headers: { ...request.headers }, body });
    if (refuseProviders) {
      request.socket.destroy();
      return;
    }
    const answer = answers.get(provider);
    if (answer === undefined) {
      refuse('no answer set', request, response);
      return;
    }
    sendAnswer(request, response, answer);
  };

  const server = http.createServer((request, response) => {
    /** @type {Buffer[]} */
    const chunks = [];
    let size = 0;
    let tooLarge = false;
    request.on('data', (chunk) => {
      if (tooLarge) {
        return;
      }
      size += chunk.length;
      if (size > BODY_LIMIT_BYTES) {
        tooLarge = true;
        recordRefusal('body too large', request);
        request.socket.destroy();
        return;
      }
      chunks.push(chunk);
    });
    request.on('end', () => {
      if (!tooLarge) {
        handle(request, response, Buffer.concat(chunks));
      }
    });
  });
  const { key, certificate } = makeTestCertificate(TUNNEL_HOSTS);
  const tunnels = acceptTunnels(server, {
    hosts: TUNNEL_HOSTS,
    key,
    certificate,
    onRefusal: (reason, target) => refused.push({ reason, method: 'CONNECT', target }),
  });
  server.on('upgrade', (request, socket) => {
    recordRefusal('upgrade', request);
    socket.destroy();
  });
  server.on('clientError', (error, socket) => {
    if (typeof error.code === 'string' && error.code.startsWith('HPE_')) {
      refused.push({ reason: 'malformed request', method: '', target: '' });
    }
    socket.destroy();
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      server.off('error', reject);
      resolve(undefined);
    });
  });
  const address = server.address();
  if (address === null || typeof address === 'string' || address.address !== '127.0.0.1') {
    server.close();
    throw new Error('the double must listen on 127.0.0.1 only');
  }
  const certificateFolder = fs.mkdtempSync(path.join(os.tmpdir(), 'provider-double-'));
  const certificateFile = path.join(certificateFolder, 'certificate.pem');
  fs.writeFileSync(certificateFile, certificate);

  return {
    url: `http://${address.address}:${address.port}`,
    certificateFile,
    get calls() {
      return calls.map((call) => ({ ...call }));
    },
    get refused() {
      return refused.map((record) => ({ ...record }));
    },
    answer(provider, answer) {
      assertAnswer(provider, answer);
      answers.set(provider, { status: answer.status, body: answer.body, cutShort: answer.cutShort });
    },
    refuseProviderCalls() {
      refuseProviders = true;
    },
    reset() {
      calls.length = 0;
      refused.length = 0;
      answers.clear();
      refuseProviders = false;
    },
    async close() {
      fs.rmSync(certificateFolder, { recursive: true, force: true });
      await new Promise((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve(undefined)));
        server.closeAllConnections();
        tunnels.close();
      });
    },
  };
}

module.exports = { startProviderDouble };
