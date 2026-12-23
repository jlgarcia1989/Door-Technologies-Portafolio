'use strict';
// The provider test double of design D3 of ci-pipeline. Both proxy variables of the server
// point at it, so axios sends it every provider call as a plain request whose target is the
// absolute URL. It answers only the two provider endpoints, with what the test set, records
// what it got, and refuses and records everything else. It never forwards anything.

const http = require('node:http');

/** @type {Readonly<Record<'airtable' | 'emailjs', (target: string) => boolean>>} */
const PROVIDER_ENDPOINTS = Object.freeze({
  airtable: (target) => target.startsWith('https://api.airtable.com/v0/'),
  emailjs: (target) => target === 'https://api.emailjs.com/api/v1.0/email/send',
});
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
 * @property {string} target the request target as received
 */

/**
 * @typedef {object} ProviderDouble
 * @property {string} url the proxy address to give the server, http://127.0.0.1:<port>
 * @property {ProviderCall[]} calls a copy of the provider calls received
 * @property {RefusedRequest[]} refused a copy of the refused requests; any of them fails a test
 * @property {(provider: ProviderName, answer: ProviderAnswer) => void} answer sets a provider's answer
 * @property {() => void} refuseProviderCalls drops the connection of every later provider call
 * @property {() => void} reset clears the records, the answers and the refusal mode
 * @property {() => Promise<void>} close stops the double
 */

/**
 * @param {string} target
 * @returns {ProviderName | undefined}
 */
function providerOf(target) {
  return /** @type {ProviderName[]} */ (Object.keys(PROVIDER_ENDPOINTS)).find((name) => PROVIDER_ENDPOINTS[name](target));
}

/**
 * @param {unknown} provider
 * @param {ProviderAnswer} answer
 * @returns {void}
 */
function assertAnswer(provider, { status, body }) {
  if (typeof provider !== 'string' || !Object.hasOwn(PROVIDER_ENDPOINTS, provider)) {
    throw new Error(`${String(provider)} is not a provider of the double: use airtable or emailjs`);
  }
  if (!Number.isInteger(status) || status < LOWEST_STATUS || status > HIGHEST_STATUS) {
    throw new Error(`the answer status must be an integer from ${LOWEST_STATUS} to ${HIGHEST_STATUS}`);
  }
  if (typeof body !== 'string' && (typeof body !== 'object' || body === null)) {
    throw new Error('the answer body must be a string or a JSON object or array');
  }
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
   * @param {http.ServerResponse} response
   */
  const sendRefusal = (response) => {
    response.writeHead(502, { connection: 'close', 'content-length': 0 }).end();
  };

  /**
   * @param {http.IncomingMessage} request
   * @param {http.ServerResponse} response
   * @param {Buffer} body
   */
  const handle = (request, response, body) => {
    const target = request.url ?? '';
    const method = request.method ?? '';
    const provider = providerOf(target);
    if (provider === undefined) {
      refused.push({ reason: target.startsWith('/') ? 'no absolute URL' : 'not a provider endpoint', method, target });
      sendRefusal(response);
      return;
    }
    calls.push({ provider, method, url: target, headers: { ...request.headers }, body });
    if (refuseProviders) {
      request.socket.destroy();
      return;
    }
    const answer = answers.get(provider);
    if (answer === undefined) {
      refused.push({ reason: 'no answer set', method, target });
      sendRefusal(response);
      return;
    }
    const isText = typeof answer.body === 'string';
    const payload = isText ? String(answer.body) : JSON.stringify(answer.body);
    response.writeHead(answer.status, {
      'content-type': isText ? 'text/plain; charset=utf-8' : 'application/json; charset=utf-8',
      'content-length': Buffer.byteLength(payload),
    });
    response.end(payload);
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
        refused.push({ reason: 'body too large', method: request.method ?? '', target: request.url ?? '' });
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
  server.on('connect', (request, socket) => {
    refused.push({ reason: 'connect tunnel', method: 'CONNECT', target: request.url ?? '' });
    socket.destroy();
  });
  server.on('upgrade', (request, socket) => {
    refused.push({ reason: 'upgrade', method: request.method ?? '', target: request.url ?? '' });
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

  return {
    url: `http://${address.address}:${address.port}`,
    get calls() {
      return calls.map((call) => ({ ...call }));
    },
    get refused() {
      return refused.map((record) => ({ ...record }));
    },
    answer(provider, answer) {
      assertAnswer(provider, answer);
      answers.set(provider, { status: answer.status, body: answer.body });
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
    close() {
      return new Promise((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
        server.closeAllConnections();
      });
    },
  };
}

module.exports = { startProviderDouble };
