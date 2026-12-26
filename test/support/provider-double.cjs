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
const zlib = require('node:zlib');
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
 * @property {boolean} [compressed] sends the body with gzip, as a provider may; false by default
 * @property {string} [templateId] makes it the answer of EmailJS to the e-mails of that template, which wins over the
 *   answer to the others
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
 * @property {(provider: ProviderName, answer: ProviderAnswer) => void} answer sets a provider's answer to every later
 *   call, or to the e-mails of one template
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
function assertAnswer(provider, answer) {
  const { status, body, cutShort = false, compressed = false, templateId } = answer;
  /** @type {[isRight: boolean, problem: string][]} */
  const rules = [
    [typeof provider === 'string' && Object.hasOwn(PROVIDER_ENDPOINTS, provider), `${String(provider)} is not a provider of the double: use airtable or emailjs`],
    [Number.isInteger(status) && status >= LOWEST_STATUS && status <= HIGHEST_STATUS, `the answer status must be an integer from ${LOWEST_STATUS} to ${HIGHEST_STATUS}`],
    [typeof body === 'string' || (typeof body === 'object' && body !== null), 'the answer body must be a string or a JSON object or array'],
    [typeof cutShort === 'boolean' && !(cutShort && body === ''), 'an answer is cut short or not, with true or false, and an empty body cannot be cut short'],
    [typeof compressed === 'boolean', 'an answer is compressed or not, with true or false'],
    // An undefined template comes from a wrong name, and the answer would then be for every e-mail.
    [!('templateId' in answer) || (provider === 'emailjs' && typeof templateId === 'string' && templateId !== ''), 'only an answer of emailjs can be for one template, and its id is a text that is not empty'],
  ];
  const broken = rules.find(([isRight]) => !isRight);
  if (broken !== undefined) {
    throw new Error(broken[1]);
  }
}

/**
 * @param {Buffer} body the body of a call
 * @returns {unknown} the template that it names, when it is the JSON of an e-mail
 */
function templateOf(body) {
  try {
    return JSON.parse(String(body))?.template_id;
  } catch {
    return undefined;
  }
}

/**
 * @param {ProviderName} provider
 * @param {unknown} [templateId]
 * @returns {string} the key of an answer: one for each provider, and one for each template that has its own
 */
function answerKey(provider, templateId = '') {
  return `${provider} ${templateId}`;
}

/**
 * @param {http.IncomingMessage} request
 * @param {http.ServerResponse} response
 * @param {ProviderAnswer} answer
 * @returns {void}
 */
function sendAnswer(request, response, { status, body, cutShort, compressed }) {
  const isText = typeof body === 'string';
  const content = Buffer.from(isText ? body : JSON.stringify(body));
  const payload = compressed ? zlib.gzipSync(content) : content;
  response.writeHead(status, {
    'content-type': isText ? 'text/plain; charset=utf-8' : 'application/json; charset=utf-8',
    'content-length': payload.length,
    ...(compressed && { 'content-encoding': 'gzip' }),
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
  /** @type {Map<string, ProviderAnswer>} by the key of answerKey */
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
    const answer = answers.get(answerKey(provider, templateOf(body))) ?? answers.get(answerKey(provider));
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
      answers.set(answerKey(provider, answer.templateId), { ...answer });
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
