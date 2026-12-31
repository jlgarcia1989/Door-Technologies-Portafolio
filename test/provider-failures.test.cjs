'use strict';
// HTTP tests of the capability provider-failures: a failed call to Airtable or EmailJS reaches the
// client as an error, also when the provider's answer began with a status 200. Every test runs the
// real server, and a double answers for both providers (designs D2, D3 and D7 of ci-pipeline).

const test = require('node:test');
const assert = require('node:assert/strict');
const { PROFILE, SUBMISSIONS, SEND_EMAIL, RECORDS, READ_TABLE, SAVE_RECORD, SEND_MESSAGE, expectStatus } = require('./support/api-requests.cjs');
const { startSite } = require('./support/site-under-test.cjs');

/** @typedef {import('./support/site-under-test.cjs').Site} Site */
/** @typedef {import('./support/api-requests.cjs').ApiRequest} ApiRequest */

const LIMITS = { timeout: 60000 };
const API_PATHS = [PROFILE, SUBMISSIONS, SEND_EMAIL];
/** A valid request for each API route. */
const REQUESTS = [READ_TABLE, SAVE_RECORD, SEND_MESSAGE];

/**
 * Sends requests whose call to the provider fails. The double's record shows that each one made its
 * call, so the error does not come from an earlier check of the server.
 * @param {Site} site
 * @param {number} status the status that every response must have
 * @param {ApiRequest[]} requests
 * @returns {Promise<void>}
 */
async function expectErrors(site, status, requests) {
  for (const request of requests) {
    const earlierCalls = site.double.calls.length;
    const [{ body }] = await expectStatus(site, status, [request]);
    assert.deepEqual(Object.keys(JSON.parse(String(body))), ['error']);
    assert.ok(site.double.calls.length > earlierCalls, `no provider call for ${request[0]}`);
  }
}

// spec: provider-failures/a-failed-provider-call-is-answered-as-an-error/reading-a-table-when-the-answer-breaks
test('reading a table answers with an error when the answer of Airtable breaks', LIMITS, async (t) => {
  const site = await startSite(t, { apiPaths: [PROFILE] });
  site.double.answer('airtable', { status: 200, body: RECORDS, cutShort: true });
  await expectErrors(site, 500, [READ_TABLE]);
});

// spec: provider-failures/a-failed-provider-call-is-answered-as-an-error/saving-a-record-when-the-answer-breaks
test('saving a record answers with an error when the answer of Airtable breaks', LIMITS, async (t) => {
  const site = await startSite(t, { apiPaths: [SUBMISSIONS] });
  site.double.answer('airtable', { status: 200, body: RECORDS, cutShort: true });
  await expectErrors(site, 500, [SAVE_RECORD]);
});

// spec: provider-failures/a-failed-provider-call-is-answered-as-an-error/sending-a-contact-message-when-the-answer-breaks
test('sending a contact message answers with an error when the answer of EmailJS breaks', LIMITS, async (t) => {
  const site = await startSite(t, { apiPaths: [SEND_EMAIL] });
  site.double.answer('emailjs', { status: 200, body: 'OK', cutShort: true });
  await expectErrors(site, 500, [SEND_MESSAGE]);
});

// spec: provider-failures/a-failed-provider-call-is-answered-as-an-error/a-provider-gives-no-answer
test('every route answers with an error when its provider gives no answer', LIMITS, async (t) => {
  const site = await startSite(t, { apiPaths: API_PATHS });
  site.double.refuseProviderCalls();
  await expectErrors(site, 500, REQUESTS);
});

// spec: provider-failures/a-failed-provider-call-is-answered-as-an-error/a-provider-answers-with-an-error-status
test('an error status of a provider reaches the client, whether the request or the provider is at fault', LIMITS, async (t) => {
  const site = await startSite(t, { apiPaths: API_PATHS });
  for (const status of [400, 503]) {
    site.double.answer('airtable', { status, body: { error: { type: 'NOT_ANSWERED' } } });
    site.double.answer('emailjs', { status, body: 'The e-mail was not sent' });
    await expectErrors(site, status, REQUESTS);
  }
});

// spec: provider-failures/a-failed-provider-call-is-answered-as-an-error/emailjs-refuses-only-one-of-the-two-e-mails
test('a contact message answers with an error when EmailJS refuses only one of its two e-mails', LIMITS, async (t) => {
  for (const [email, template] of [['notification', 'EMAILJS_TEMPLATE_ID'], ['confirmation', 'EMAILJS_AUTOREPLY_TEMPLATE_ID']]) {
    await t.test(`the ${email}`, LIMITS, async (subtest) => {
      const site = await startSite(subtest, { apiPaths: [SEND_EMAIL] });
      site.double.answer('emailjs', { status: 200, body: 'OK' });
      site.double.answer('emailjs', { status: 400, body: 'The template is not valid', templateId: site.canaries[template] });
      await expectErrors(site, 400, [SEND_MESSAGE]);
    });
  }
});

// spec: provider-failures/a-failed-provider-call-is-answered-as-an-error/a-provider-answers-with-neither-a-success-nor-an-error
test('a status under 400 that is no success never reaches the client', LIMITS, async (t) => {
  const site = await startSite(t, { apiPaths: API_PATHS });
  site.double.answer('airtable', { status: 399, body: {} });
  site.double.answer('emailjs', { status: 399, body: 'Neither a success nor an error' });
  await expectErrors(site, 500, REQUESTS);
});

// spec: provider-failures/a-failed-provider-call-is-answered-as-an-error/airtable-answers-with-no-json-object
test('an answer of Airtable that nobody can read never reaches the client as a success', LIMITS, async (t) => {
  const site = await startSite(t, { apiPaths: [PROFILE, SUBMISSIONS] });
  for (const body of ['<!DOCTYPE html><title>Airtable</title>', '', JSON.stringify(RECORDS).slice(0, -1), 'null', '[]', '7']) {
    site.double.answer('airtable', { status: 200, body });
    await expectErrors(site, 500, [READ_TABLE, SAVE_RECORD]);
  }
});
