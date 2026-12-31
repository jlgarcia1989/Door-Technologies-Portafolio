'use strict';
// The canary scan of design D3 of ci-pipeline: where, if anywhere, a response holds a
// canary value. Findings name the variable, never its value or the response body,
// because the CI logs of a public repository are public.

/**
 * @typedef {object} ScannedResponse
 * @property {string} [statusMessage] the reason phrase of the status line
 * @property {Record<string, string | string[] | undefined>} headers header names in lower case
 * @property {Buffer | string} body the raw body
 */

/**
 * @typedef {object} CanaryFinding
 * @property {string} name the provider variable whose canary was found
 * @property {string} where 'status message', 'header name', 'header <name>' or 'body'
 */

/**
 * Lists every place where a canary value appears in a response, once per place.
 * @param {ScannedResponse} response
 * @param {Record<string, string>} canaries provider variable name to canary value
 * @returns {CanaryFinding[]}
 */
function findCanaries(response, canaries) {
  const entries = Object.entries(canaries);
  if (entries.length === 0) {
    throw new Error('the scan needs at least one canary');
  }
  /** @type {CanaryFinding[]} */
  const findings = [];
  /**
   * @param {string} where
   * @param {Buffer | string} haystack
   */
  const scan = (where, haystack) => {
    for (const [name, value] of entries) {
      if (haystack.includes(value)) {
        findings.push({ name, where });
      }
    }
  };
  scan('status message', response.statusMessage ?? '');
  const headers = Object.entries(response.headers ?? {});
  scan('header name', headers.map(([headerName]) => headerName).join('\n'));
  for (const [headerName, value] of headers) {
    const values = Array.isArray(value) ? value : [value ?? ''];
    scan(`header ${headerName}`, values.join('\n'));
  }
  scan('body', Buffer.isBuffer(response.body) ? response.body : Buffer.from(String(response.body ?? '')));
  return findings;
}

module.exports = { findCanaries };
