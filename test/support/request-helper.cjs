'use strict';
// The request helper of design D3 of ci-pipeline. Every HTTP test sends its requests through
// it, and it sends them only to the server under test: with node:http and no agent, following
// no redirect, so a Location header reaches the scan like any other. It never prints a body,
// because the CI logs of a public repository are public.

const crypto = require('node:crypto');
const http = require('node:http');

/** The site's own origin, which the pages name in their canonical and Open Graph links. */
const SITE_ORIGIN = 'https://juliangarcia-portfolio.com';
const LOCAL_SERVER = /^http:\/\/127\.0\.0\.1:([1-9]\d{0,4})$/;
const HIGHEST_PORT = 65535;
const DEFAULT_TIME_LIMIT_MS = 10000;

/**
 * @typedef {object} LocalResponse
 * @property {number} status
 * @property {string} statusMessage
 * @property {http.IncomingHttpHeaders} headers
 * @property {Buffer} body
 */

/**
 * @typedef {object} RequestOptions
 * @property {string} [method] GET by default
 * @property {Record<string, string>} [headers]
 * @property {string | Buffer} [body]
 */

/**
 * @typedef {object} Requester
 * @property {(reference: string) => string} localPathOf the local path and query of a reference, or a refusal
 * @property {(reference: string, options?: RequestOptions) => Promise<LocalResponse>} send
 */

/**
 * @param {string} pathname
 * @returns {boolean} whether Express, which routes in any letter case, would take it as an API path
 */
function isApiPath(pathname) {
  const lower = pathname.toLowerCase();
  return lower === '/api' || lower.startsWith('/api/');
}

/**
 * Creates the helper for one server under test.
 * @param {{ serverOrigin: string, declaredApiPaths?: string[], timeLimitMs?: number }} options
 *   serverOrigin: http://127.0.0.1:<port>; declaredApiPaths: the /api/ paths the test may request
 * @returns {Requester}
 */
function createRequester({ serverOrigin, declaredApiPaths = [], timeLimitMs = DEFAULT_TIME_LIMIT_MS }) {
  const server = typeof serverOrigin === 'string' ? LOCAL_SERVER.exec(serverOrigin) : null;
  if (server === null || Number(server[1]) > HIGHEST_PORT) {
    throw new Error('the server origin must be the local server, at http://127.0.0.1:<port>');
  }
  if (!Array.isArray(declaredApiPaths) || !declaredApiPaths.every((path) => typeof path === 'string' && path.startsWith('/api/'))) {
    throw new Error('each declared API path must be a path that starts with /api/');
  }
  if (!Number.isInteger(timeLimitMs) || timeLimitMs <= 0) {
    throw new Error('the time limit must be a positive whole number of milliseconds');
  }
  const port = Number(server[1]);
  const declared = new Set(declaredApiPaths);

  /** @type {Requester['localPathOf']} */
  const localPathOf = (reference) => {
    if (typeof reference !== 'string') {
      throw new Error('a reference must be a string');
    }
    let url;
    try {
      url = new URL(reference, `${serverOrigin}/`);
    } catch {
      throw new Error(`refused: ${reference} is not the local server`);
    }
    if (url.origin !== SITE_ORIGIN && url.origin !== serverOrigin) {
      throw new Error(`refused: ${reference} is not the local server`);
    }
    let decodedPath;
    try {
      decodedPath = decodeURIComponent(url.pathname);
    } catch {
      throw new Error(`refused: cannot decode the path of ${reference}`);
    }
    if ((isApiPath(url.pathname) || isApiPath(decodedPath)) && !declared.has(url.pathname)) {
      throw new Error(`refused: ${url.pathname} is an /api/ path the test did not declare`);
    }
    return `${url.pathname}${url.search}`;
  };

  /** @type {Requester['send']} */
  const send = async (reference, { method = 'GET', headers = {}, body } = {}) => {
    if (process.env.NODE_USE_ENV_PROXY !== undefined) {
      throw new Error('NODE_USE_ENV_PROXY is set in the test process: unset it, so that requests go straight to the local server');
    }
    const path = localPathOf(reference);
    return new Promise((resolve, reject) => {
      const request = http.request({ host: '127.0.0.1', port, method, path, headers, agent: false }, (response) => {
        /** @type {Buffer[]} */
        const chunks = [];
        response.on('data', (chunk) => chunks.push(chunk));
        response.on('end', () =>
          resolve({
            status: response.statusCode ?? 0,
            statusMessage: response.statusMessage ?? '',
            headers: response.headers,
            body: Buffer.concat(chunks),
          }),
        );
        response.on('error', reject);
      });
      request.setTimeout(timeLimitMs, () => {
        request.destroy(new Error(`${method} ${path} passed the time limit of ${timeLimitMs} ms`));
      });
      request.on('error', reject);
      request.end(body);
    });
  };

  return { localPathOf, send };
}

/**
 * Describes a response for a failure message, by its length and SHA-256, never by its body.
 * @param {string} method
 * @param {string} path
 * @param {{ status: number, body: Buffer }} response
 * @returns {string}
 */
function describeResponse(method, path, { status, body }) {
  const digest = crypto.createHash('sha256').update(body).digest('hex');
  return `${method} ${path} -> ${status}, ${body.length} bytes, sha256 ${digest}`;
}

module.exports = { SITE_ORIGIN, createRequester, describeResponse };
