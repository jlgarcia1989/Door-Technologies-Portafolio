'use strict';
// HTTP tests of the capability provider-configuration: the configuration of Airtable and EmailJS
// stays inside the server, and each value goes only to its provider. Every test runs the real
// server with canary values, and a double answers for both providers (design D3 of ci-pipeline).

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { PROVIDER_VARIABLES } = require('./support/canaries.cjs');
const { collectInventory } = require('./support/inventory.cjs');
const { describeResponse } = require('./support/request-helper.cjs');
const { startSite } = require('./support/site-under-test.cjs');

/** @typedef {import('./support/request-helper.cjs').RequestOptions} RequestOptions */
/** @typedef {import('./support/site-under-test.cjs').Site} Site */

const LIMITS = { timeout: 60000 };
const PROFILE = '/api/airtable/Profile';
const SUBMISSIONS = '/api/airtable/Contact%20Form%20Submissions';
const SEND_EMAIL = '/api/send-email';
const FORMER_CONFIGURATION = '/api/emailjs-config';
const UNKNOWN_API_PATH = '/api/unknown';
/** The largest body that the server's JSON parser takes: Express's default. */
const PARSER_LIMIT_BYTES = 100 * 1024;
/** A status that the server never chooses itself, so it shows that a provider's error came through. */
const PROVIDER_ERROR = 429;

/** What the inventory finds that is no file to request, each with its owner. */
const OWNED_REFERENCES = {
  knownMissing: { '/assets/og-image.png': 'content-and-accessibility-fixes' },
  notUrls: { '/Julian_Garcia_CV_Premium.pdf': 'the name that js/cv-generator.js gives to the downloaded PDF' },
  runtimeReferences: {},
};

const RECORDS = { records: [{ id: 'rec1', createdTime: '2026-01-02T03:04:05.000Z', fields: { Name: 'Ana Pérez' } }] };
const SUBMISSION = { records: [{ fields: { Name: 'Ana Pérez', Email: 'ana@example.com', Message: 'Hola, me interesa conversar.' } }] };
const MESSAGE = { from_name: 'Ana Pérez', from_email: 'ana@example.com', message: 'Hola, me interesa conversar.' };

/** @param {string} body @returns {RequestOptions} a POST that declares a JSON body, valid or not */
const postText = (body) => ({ method: 'POST', headers: { 'content-type': 'application/json' }, body });
/** @param {unknown} value @returns {RequestOptions} */
const post = (value) => postText(JSON.stringify(value));

/** @type {[string, RequestOptions][]} a valid request for each API route, and for each method that it takes */
const VALID_REQUESTS = [
  [PROFILE, {}],
  [PROFILE, { method: 'HEAD' }],
  [SUBMISSIONS, post(SUBMISSION)],
  [SEND_EMAIL, post(MESSAGE)],
];

/**
 * Sends requests one by one. Their status shows which branch of the server answered.
 * @param {Site} site
 * @param {number} status the status that every response must have
 * @param {[string, RequestOptions][]} requests
 * @returns {Promise<void>}
 */
async function expectStatus(site, status, requests) {
  for (const [reference, options] of requests) {
    const response = await site.send(reference, options);
    assert.equal(response.status, status, `expected ${status}: ${describeResponse(options.method ?? 'GET', reference, response)}`);
  }
}

/**
 * Requests every page of the site and every file that the pages reference.
 * @param {Site} site
 * @returns {Promise<void>}
 */
async function requestEveryFile(site) {
  const { files, knownMissing, problems } = collectInventory({ repoRoot: site.repoRoot, owned: OWNED_REFERENCES });
  assert.deepEqual(problems, []);
  for (const { sitePath, file } of files) {
    const response = await site.send(sitePath);
    // The server answers an unknown path with its home page and 200, so only the bytes tell them apart.
    const isTheFile = response.body.equals(fs.readFileSync(path.join(site.repoRoot, file)));
    assert.ok(isTheFile, `not the bytes of ${file}: ${describeResponse('GET', sitePath, response)}`);
  }
  await expectStatus(site, 200, knownMissing.map(({ sitePath }) => [sitePath, {}]));
}

// spec: provider-configuration/no-response-reveals-provider-configuration/every-path-answers-without-the-configured-values
test('every path answers without the configured values', LIMITS, async (t) => {
  const site = await startSite(t, { apiPaths: [PROFILE, SUBMISSIONS, SEND_EMAIL, FORMER_CONFIGURATION, UNKNOWN_API_PATH] });
  await requestEveryFile(site);

  await expectStatus(site, 200, [
    ['/no-such-page', {}],
    ['/no-such-page', post({})],
    [UNKNOWN_API_PATH, {}],
    [FORMER_CONFIGURATION, {}],
    [PROFILE, { method: 'DELETE' }],
  ]);
  await expectStatus(site, 301, [['/css', {}]]);
  await expectStatus(site, 204, [[SEND_EMAIL, { method: 'OPTIONS' }]]);

  await expectStatus(site, 400, [
    [SUBMISSIONS, postText('{')],
    [SEND_EMAIL, postText('{')],
    [SEND_EMAIL, post({ ...MESSAGE, from_name: undefined })],
    [SEND_EMAIL, post({ ...MESSAGE, from_email: undefined })],
    [SEND_EMAIL, post({ ...MESSAGE, message: undefined })],
  ]);
  const tooLarge = post({ ...MESSAGE, message: 'x'.repeat(PARSER_LIMIT_BYTES) });
  await expectStatus(site, 413, [[SUBMISSIONS, tooLarge], [SEND_EMAIL, tooLarge]]);
  await expectStatus(site, 500, [
    [SEND_EMAIL, { method: 'POST' }],
    [SEND_EMAIL, post({ ...MESSAGE, from_name: 7 })],
  ]);

  site.double.answer('airtable', { status: 200, body: RECORDS });
  site.double.answer('emailjs', { status: 200, body: 'OK' });
  await expectStatus(site, 200, VALID_REQUESTS);
  site.double.answer('airtable', { status: PROVIDER_ERROR, body: { error: 'too many requests' } });
  site.double.answer('emailjs', { status: PROVIDER_ERROR, body: 'too many requests' });
  await expectStatus(site, PROVIDER_ERROR, VALID_REQUESTS);
  site.double.refuseProviderCalls();
  await expectStatus(site, 500, VALID_REQUESTS);

  assert.deepEqual(site.leaks, []);
});

// spec: provider-configuration/no-response-reveals-provider-configuration/the-former-configuration-route-reveals-nothing
test('the former configuration route reveals nothing', LIMITS, async (t) => {
  const configured = PROVIDER_VARIABLES.filter((name) => name.startsWith('EMAILJS_'));
  const site = await startSite(t, { configured, apiPaths: [FORMER_CONFIGURATION] });
  await site.send(FORMER_CONFIGURATION);
  await site.send(FORMER_CONFIGURATION, { method: 'HEAD' });
  assert.deepEqual(site.leaks, []);
});

// spec: provider-configuration/no-response-reveals-provider-configuration/missing-configuration-answers-without-the-configured-values
test('missing configuration answers without the configured values', LIMITS, async (t) => {
  const missing = ['AIRTABLE_API_KEY', 'EMAILJS_PUBLIC_KEY'];
  const configured = PROVIDER_VARIABLES.filter((name) => !missing.includes(name));
  const site = await startSite(t, { configured, apiPaths: [PROFILE, SUBMISSIONS, SEND_EMAIL] });
  await expectStatus(site, 500, VALID_REQUESTS);
  assert.deepEqual(site.leaks, []);
  assert.equal(site.double.calls.length, 0);
});

/**
 * Fails when a call to a provider holds a configured value of the other one. A request to anywhere
 * else needs no check here, because the double refuses it, and that fails the test.
 * @param {Site} site
 * @returns {void}
 */
function expectNoValueOfTheOtherProvider(site) {
  for (const { provider, url, headers, body } of site.double.calls) {
    const sent = [url, JSON.stringify(headers), String(body)].join('\n');
    const isForeign = (/** @type {string} */ name) => !name.startsWith(`${provider.toUpperCase()}_`);
    const found = Object.keys(site.canaries).filter((name) => isForeign(name) && sent.includes(site.canaries[name]));
    assert.deepEqual(found, [], `a call to ${provider} holds values of the other provider`);
  }
}

// spec: provider-configuration/provider-configuration-goes-only-to-its-provider/reading-a-table
test('a table is read from the configured base with the API key', LIMITS, async (t) => {
  const site = await startSite(t, { apiPaths: [PROFILE] });
  site.double.answer('airtable', { status: 200, body: RECORDS });
  const { status, body } = await site.send(PROFILE);
  assert.equal(status, 200);
  assert.deepEqual(JSON.parse(String(body)), RECORDS);

  const { AIRTABLE_BASE_ID, AIRTABLE_API_KEY } = site.canaries;
  assert.deepEqual(site.double.calls.map(({ method, url, headers }) => [method, url, headers.authorization]), [
    ['GET', `https://api.airtable.com/v0/${AIRTABLE_BASE_ID}/Profile`, `Bearer ${AIRTABLE_API_KEY}`],
  ]);
  expectNoValueOfTheOtherProvider(site);
});

// spec: provider-configuration/provider-configuration-goes-only-to-its-provider/saving-a-record
test('a record is saved in the configured base with the API key', LIMITS, async (t) => {
  const site = await startSite(t, { apiPaths: [SUBMISSIONS] });
  site.double.answer('airtable', { status: 200, body: RECORDS });
  const { status, body } = await site.send(SUBMISSIONS, post(SUBMISSION));
  assert.equal(status, 200);
  assert.deepEqual(JSON.parse(String(body)), RECORDS);

  const { AIRTABLE_BASE_ID, AIRTABLE_API_KEY } = site.canaries;
  const { calls } = site.double;
  assert.deepEqual(calls.map(({ method, url, headers }) => [method, url, headers.authorization]), [
    ['POST', `https://api.airtable.com/v0/${AIRTABLE_BASE_ID}/Contact%20Form%20Submissions`, `Bearer ${AIRTABLE_API_KEY}`],
  ]);
  assert.equal(calls[0].headers['content-type'], 'application/json');
  assert.deepEqual(JSON.parse(String(calls[0].body)), SUBMISSION);
  expectNoValueOfTheOtherProvider(site);
});

// spec: provider-configuration/provider-configuration-goes-only-to-its-provider/sending-a-contact-message
test('a contact message becomes two e-mails with the EmailJS values, one for each template', LIMITS, async (t) => {
  const site = await startSite(t, { apiPaths: [SEND_EMAIL] });
  site.double.answer('emailjs', { status: 200, body: 'OK' });
  const { status, body } = await site.send(SEND_EMAIL, post(MESSAGE));
  assert.equal(status, 200);
  assert.equal(JSON.parse(String(body)).success, true);

  const { EMAILJS_SERVICE_ID, EMAILJS_PUBLIC_KEY, EMAILJS_PRIVATE_KEY, EMAILJS_TEMPLATE_ID, EMAILJS_AUTOREPLY_TEMPLATE_ID } = site.canaries;
  const { calls } = site.double;
  const request = ['POST', 'https://api.emailjs.com/api/v1.0/email/send', 'application/json'];
  assert.deepEqual(calls.map(({ method, url, headers }) => [method, url, headers['content-type']]), [request, request]);
  const payloads = calls.map((call) => JSON.parse(String(call.body)));
  const account = [EMAILJS_SERVICE_ID, EMAILJS_PUBLIC_KEY, EMAILJS_PRIVATE_KEY];
  assert.deepEqual(payloads.map((payload) => [payload.service_id, payload.user_id, payload.accessToken]), [account, account]);
  // The server sends both at once, so they arrive in any order.
  assert.deepEqual(payloads.map((payload) => payload.template_id).sort(), [EMAILJS_TEMPLATE_ID, EMAILJS_AUTOREPLY_TEMPLATE_ID].sort());
  expectNoValueOfTheOtherProvider(site);
});
