'use strict';
// Canary values for the provider variables of server.js (design D3 of ci-pipeline).
// A test may set only these variables, and only to values generated for the run, so
// no canary can name a proxy variable or PORT and redirect or override the harness.

const crypto = require('node:crypto');

/** The provider variables that server.js reads: the only names a test may set. */
const PROVIDER_VARIABLES = Object.freeze([
  'AIRTABLE_BASE_ID',
  'AIRTABLE_API_KEY',
  'EMAILJS_SERVICE_ID',
  'EMAILJS_TEMPLATE_ID',
  'EMAILJS_AUTOREPLY_TEMPLATE_ID',
  'EMAILJS_PUBLIC_KEY',
  'EMAILJS_PRIVATE_KEY',
]);

const CANARY_VALUE = /^canary_[a-z0-9_]+$/;

/**
 * @param {string} name
 * @returns {void}
 */
function assertProviderVariableName(name) {
  if (!PROVIDER_VARIABLES.includes(name)) {
    throw new Error(`${name} is not a provider variable of server.js`);
  }
}

/**
 * Creates a new canary value for each given provider variable.
 * @param {readonly string[]} [names] provider variable names; all seven by default
 * @returns {Record<string, string>} variable name to canary value
 */
function makeCanaries(names = PROVIDER_VARIABLES) {
  /** @type {Record<string, string>} */
  const canaries = {};
  for (const name of names) {
    assertProviderVariableName(name);
    canaries[name] = `canary_${name.toLowerCase()}_${crypto.randomBytes(6).toString('hex')}`;
  }
  return canaries;
}

/**
 * Throws unless every entry names a provider variable and holds a canary value.
 * @param {unknown} variables the variables a test wants to give the server
 * @returns {void}
 */
function assertProviderVariables(variables) {
  if (variables === null || typeof variables !== 'object' || Array.isArray(variables)) {
    throw new Error('the provider variables must be a plain object');
  }
  for (const [name, value] of Object.entries(variables)) {
    assertProviderVariableName(name);
    if (typeof value !== 'string' || !CANARY_VALUE.test(value)) {
      throw new Error(`${name} must hold a canary value (canary_ followed by lower-case letters, digits or underscores)`);
    }
  }
}

module.exports = { PROVIDER_VARIABLES, makeCanaries, assertProviderVariables };
