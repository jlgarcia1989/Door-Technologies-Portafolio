'use strict';
// The requests that the HTTP test files share (design D3 of ci-pipeline): the API routes, a valid
// request for each of them, with synthetic data, and the check of a status.

const assert = require('node:assert/strict');
const { describeResponse } = require('./request-helper.cjs');

/** @typedef {import('./request-helper.cjs').RequestOptions} RequestOptions */
/** @typedef {import('./request-helper.cjs').LocalResponse} LocalResponse */
/** @typedef {[string, RequestOptions]} ApiRequest the path, and how to request it */

const PROFILE = '/api/airtable/Profile';
const SUBMISSIONS = '/api/airtable/Contact%20Form%20Submissions';
const SEND_EMAIL = '/api/send-email';

const RECORDS = { records: [{ id: 'rec1', createdTime: '2026-01-02T03:04:05.000Z', fields: { Name: 'Ana Pérez' } }] };
const SUBMISSION = { records: [{ fields: { Name: 'Ana Pérez', Email: 'ana@example.com', Message: 'Hola, me interesa conversar.' } }] };
const MESSAGE = { from_name: 'Ana Pérez', from_email: 'ana@example.com', message: 'Hola, me interesa conversar.' };

/** @param {string} body @returns {RequestOptions} a POST that declares a JSON body, valid or not */
const postText = (body) => ({ method: 'POST', headers: { 'content-type': 'application/json' }, body });
/** @param {unknown} value @returns {RequestOptions} */
const post = (value) => postText(JSON.stringify(value));

/** @type {ApiRequest} */
const READ_TABLE = [PROFILE, {}];
/** @type {ApiRequest} */
const SAVE_RECORD = [SUBMISSIONS, post(SUBMISSION)];
/** @type {ApiRequest} */
const SEND_MESSAGE = [SEND_EMAIL, post(MESSAGE)];
/** @type {ApiRequest[]} a valid request for each API route, and for each method that it takes */
const VALID_REQUESTS = [READ_TABLE, [PROFILE, { method: 'HEAD' }], SAVE_RECORD, SEND_MESSAGE];

/**
 * Sends requests one by one. Their status shows which branch of the server answered.
 * @param {Pick<import('./site-under-test.cjs').Site, 'send'>} site
 * @param {number} status the status that every response must have
 * @param {ApiRequest[]} requests
 * @returns {Promise<LocalResponse[]>} the responses, in the same order
 */
async function expectStatus(site, status, requests) {
  /** @type {LocalResponse[]} */
  const responses = [];
  for (const [reference, options] of requests) {
    const response = await site.send(reference, options);
    assert.equal(response.status, status, `expected ${status}: ${describeResponse(options.method ?? 'GET', reference, response)}`);
    responses.push(response);
  }
  return responses;
}

module.exports = {
  PROFILE, SUBMISSIONS, SEND_EMAIL, RECORDS, SUBMISSION, MESSAGE,
  postText, post, READ_TABLE, SAVE_RECORD, SEND_MESSAGE, VALID_REQUESTS, expectStatus,
};
