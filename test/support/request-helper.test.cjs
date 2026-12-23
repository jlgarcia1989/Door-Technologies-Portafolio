'use strict';
// Tooling tests of the request helper (design D3 of ci-pipeline).

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const http = require('node:http');
const { SITE_ORIGIN, createRequester, describeResponse } = require('./request-helper.cjs');

const FIXED_ORIGIN = 'http://127.0.0.1:43210';

/**
 * Runs a test body with a local HTTP server that records each request it gets.
 * @param {(request: http.IncomingMessage, response: http.ServerResponse) => void} handler
 * @param {(serverOrigin: string, seen: string[]) => Promise<void>} body
 * @returns {Promise<void>}
 */
async function withLocalServer(handler, body) {
  /** @type {string[]} */
  const seen = [];
  const server = http.createServer((request, response) => {
    seen.push(`${request.method} ${request.url}`);
    handler(request, response);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(undefined)));
  const address = /** @type {import('node:net').AddressInfo} */ (server.address());
  try {
    await body(`http://127.0.0.1:${address.port}`, seen);
  } finally {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(() => resolve(undefined)));
  }
}

test('the site origin is the one the pages name', () => {
  assert.equal(SITE_ORIGIN, 'https://juliangarcia-portfolio.com');
});

test('a link to the site origin maps to the same local path, with its query', () => {
  const { localPathOf } = createRequester({ serverOrigin: FIXED_ORIGIN });
  assert.equal(localPathOf('https://juliangarcia-portfolio.com/about.html?tab=cv#top'), '/about.html?tab=cv');
  assert.equal(localPathOf('https://juliangarcia-portfolio.com'), '/');
});

test('a path, a relative reference or the local origin stays a local path', () => {
  const { localPathOf } = createRequester({ serverOrigin: FIXED_ORIGIN });
  assert.equal(localPathOf('/index.html'), '/index.html');
  assert.equal(localPathOf('css/base.css'), '/css/base.css');
  assert.equal(localPathOf(`${FIXED_ORIGIN}/assets/a.png`), '/assets/a.png');
});

test('every other origin is refused, including protocol-relative and backslash forms', () => {
  const { localPathOf } = createRequester({ serverOrigin: FIXED_ORIGIN });
  const refused = [
    'https://example.com/',
    '//example.com/x',
    '\\\\example.com\\x',
    '/\\example.com/x',
    'http://juliangarcia-portfolio.com/',
    'https://www.juliangarcia-portfolio.com/',
    'https://juliangarcia-portfolio.com:8443/',
    'mailto:someone@example.com',
    'javascript:void(0)',
    'http://127.0.0.1:1/',
    'http://localhost:43210/',
  ];
  for (const reference of refused) {
    assert.throws(() => localPathOf(reference), /not the local server/, reference);
  }
});

test('an /api/ path the test did not declare is refused, in any letter case or encoding', () => {
  const { localPathOf } = createRequester({ serverOrigin: FIXED_ORIGIN });
  const refused = [
    '/api/emailjs-config',
    '/API/emailjs-config',
    '/Api/airtable/Projects',
    '/%61pi/airtable/Projects',
    'https://juliangarcia-portfolio.com/api/send-email',
    '/api',
    '/api/',
  ];
  for (const reference of refused) {
    assert.throws(() => localPathOf(reference), /\/api\/ path the test did not declare/, reference);
  }
  assert.equal(localPathOf('/apiary.html'), '/apiary.html');
});

test('a declared /api/ path is allowed only exactly as declared', () => {
  const { localPathOf } = createRequester({ serverOrigin: FIXED_ORIGIN, declaredApiPaths: ['/api/emailjs-config'] });
  assert.equal(localPathOf('/api/emailjs-config'), '/api/emailjs-config');
  for (const reference of ['/API/emailjs-config', '/api/emailjs-config/', '/api/send-email']) {
    assert.throws(() => localPathOf(reference), /did not declare/, reference);
  }
});

test('a path that cannot be decoded is refused', () => {
  const { localPathOf } = createRequester({ serverOrigin: FIXED_ORIGIN });
  assert.throws(() => localPathOf('/assets/%E0%A4%A'), /cannot decode/);
});

test('a reference must be a string', () => {
  const { localPathOf } = createRequester({ serverOrigin: FIXED_ORIGIN });
  for (const reference of [undefined, null, 42, new URL('https://juliangarcia-portfolio.com/')]) {
    assert.throws(() => localPathOf(/** @type {any} */ (reference)), /must be a string/, String(reference));
  }
});

test('the requester needs the local server, declared /api/ paths and a positive time limit', () => {
  const refusedOrigins = [
    'http://example.com:80',
    'https://127.0.0.1:43210',
    'http://127.0.0.1',
    'http://127.0.0.1:0',
    'http://127.0.0.1:65536',
    undefined,
  ];
  for (const serverOrigin of refusedOrigins) {
    assert.throws(() => createRequester({ serverOrigin: /** @type {any} */ (serverOrigin) }), /127\.0\.0\.1/, String(serverOrigin));
  }
  for (const declaredApiPaths of [['/other'], ['api/x'], ['/api'], 'nope']) {
    assert.throws(
      () => createRequester({ serverOrigin: FIXED_ORIGIN, declaredApiPaths: /** @type {any} */ (declaredApiPaths) }),
      /declared API path/,
      String(declaredApiPaths),
    );
  }
  for (const timeLimitMs of [0, -1, 1.5, '100']) {
    assert.throws(
      () => createRequester({ serverOrigin: FIXED_ORIGIN, timeLimitMs: /** @type {any} */ (timeLimitMs) }),
      /time limit/,
      String(timeLimitMs),
    );
  }
});

test('the helper sends the request to the local server and gives the status, headers and body', () =>
  withLocalServer(
    (request, response) => {
      const chunks = [];
      request.on('data', (chunk) => chunks.push(chunk));
      request.on('end', () => {
        response.writeHead(201, 'Made', { 'x-seen-type': String(request.headers['content-type']) });
        response.end(Buffer.concat(chunks));
      });
    },
    async (serverOrigin, seen) => {
      const { send } = createRequester({ serverOrigin, declaredApiPaths: ['/api/send-email'] });
      const response = await send('/api/send-email', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{"name":"Ana"}',
      });
      assert.equal(response.status, 201);
      assert.equal(response.statusMessage, 'Made');
      assert.equal(response.headers['x-seen-type'], 'application/json');
      assert.equal(response.body.toString('utf8'), '{"name":"Ana"}');
      assert.deepEqual(seen, ['POST /api/send-email']);
    },
  ));

test('the helper follows no redirect, so the Location header reaches the scan', () =>
  withLocalServer(
    (request, response) => {
      response.writeHead(302, { location: '/elsewhere' });
      response.end();
    },
    async (serverOrigin, seen) => {
      const { send } = createRequester({ serverOrigin });
      const response = await send('https://juliangarcia-portfolio.com/old-page');
      assert.equal(response.status, 302);
      assert.equal(response.headers.location, '/elsewhere');
      assert.deepEqual(seen, ['GET /old-page']);
    },
  ));

test('the helper sends nothing to a refused reference', () =>
  withLocalServer(
    (request, response) => response.end(),
    async (serverOrigin, seen) => {
      const { send } = createRequester({ serverOrigin });
      await assert.rejects(send('/api/emailjs-config'), /did not declare/);
      await assert.rejects(send('https://example.com/'), /not the local server/);
      assert.deepEqual(seen, []);
    },
  ));

test('the helper stops when NODE_USE_ENV_PROXY is set in the test process', () =>
  withLocalServer(
    (request, response) => response.end(),
    async (serverOrigin, seen) => {
      const { send } = createRequester({ serverOrigin });
      process.env.NODE_USE_ENV_PROXY = '1';
      try {
        await assert.rejects(send('/index.html'), /NODE_USE_ENV_PROXY/);
      } finally {
        delete process.env.NODE_USE_ENV_PROXY;
      }
      assert.deepEqual(seen, []);
    },
  ));

test('a request that passes the time limit is stopped', { timeout: 5000 }, () =>
  withLocalServer(
    () => {},
    async (serverOrigin) => {
      const { send } = createRequester({ serverOrigin, timeLimitMs: 200 });
      await assert.rejects(send('/slow'), /time limit/);
    },
  ));

test('a response description names the method, path, status, length and SHA-256, and never the body', () => {
  const body = Buffer.from('a body that must stay out of the logs');
  const digest = crypto.createHash('sha256').update(body).digest('hex');
  const description = describeResponse('GET', '/index.html', { status: 200, body });
  assert.equal(description, `GET /index.html -> 200, ${body.length} bytes, sha256 ${digest}`);
  assert.equal(description.includes('logs'), false);
});
