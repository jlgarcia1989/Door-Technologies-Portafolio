'use strict';
// The environment of the server under test (design D3 of ci-pipeline). It is built from
// scratch, never inherited, so no proxy, Node.js option or real provider value of the test
// process can reach the server. The server's preload reports the names it got, never the
// values, and checkEnvironmentNames compares them with the built ones.

const path = require('node:path');
const { assertProviderVariables } = require('./canaries.cjs');

/**
 * Names Node.js adds itself: two for the IPC channel, which it removes before the server's code
 * runs, and the folder of the coverage, which it gives to every child process of a run that
 * measures it.
 */
const NODE_ADDED_VARIABLES = Object.freeze(['NODE_CHANNEL_FD', 'NODE_CHANNEL_SERIALIZATION_MODE', 'NODE_V8_COVERAGE']);

/**
 * Names libuv copies from the parent on Windows when the given environment lacks them: its
 * required variables other than PATH and SystemRoot, which the harness always sets
 * (probe of 2026-12-22).
 */
const WINDOWS_ADDED_VARIABLES = Object.freeze([
  'HOMEDRIVE', 'HOMEPATH', 'LOGONSERVER', 'SYSTEMDRIVE', 'TEMP', 'USERDOMAIN', 'USERNAME', 'USERPROFILE', 'WINDIR',
]);

const LOOPBACK_PROXY = /^http:\/\/127\.0\.0\.1:([1-9]\d{0,4})$/;
const HIGHEST_PORT = 65535;

/**
 * @typedef {object} ServerEnvironmentOptions
 * @property {Pick<import('./provider-double.cjs').ProviderDouble, 'url' | 'certificateFile'>} double the test double, to
 *   which the server sends its provider calls
 * @property {Record<string, string>} providerVariables canary values of provider variables
 * @property {Record<string, string | undefined>} [parentEnvironment] where PATH and SystemRoot come from
 * @property {string} [platform] the platform the server runs on
 */

/**
 * Reads a variable of the parent by its exact name and, on Windows, in any letter case.
 * @param {Record<string, string | undefined>} environment
 * @param {string} name
 * @param {string} platform
 * @returns {string}
 */
function readParentVariable(environment, name, platform) {
  let value = environment[name];
  if (value === undefined && platform === 'win32') {
    const key = Object.keys(environment).find((candidate) => candidate.toUpperCase() === name.toUpperCase());
    value = key === undefined ? undefined : environment[key];
  }
  if (typeof value !== 'string' || value === '') {
    throw new Error(`${name} is not set in the test process, and the server needs it`);
  }
  return value;
}

/**
 * Builds the server's environment from scratch.
 * @param {ServerEnvironmentOptions} options
 * @returns {Record<string, string>}
 */
function buildServerEnvironment({
  double: { url, certificateFile },
  providerVariables,
  parentEnvironment = process.env,
  platform = process.platform,
}) {
  const proxy = typeof url === 'string' ? LOOPBACK_PROXY.exec(url) : null;
  if (proxy === null || Number(proxy[1]) > HIGHEST_PORT) {
    throw new Error('the proxy must be the test double, at http://127.0.0.1:<port>');
  }
  if (typeof certificateFile !== 'string' || !path.isAbsolute(certificateFile)) {
    throw new Error('the certificate of the test double must be the absolute path of a file');
  }
  assertProviderVariables(providerVariables);
  /** @type {Record<string, string>} */
  const environment = { PATH: readParentVariable(parentEnvironment, 'PATH', platform) };
  if (platform === 'win32') {
    environment.SystemRoot = readParentVariable(parentEnvironment, 'SystemRoot', platform);
  }
  environment.PORT = '0';
  environment.HTTP_PROXY = url;
  environment.HTTPS_PROXY = url;
  // Node.js itself then opens the tunnels, so axios runs the same code as without a proxy.
  environment.NODE_USE_ENV_PROXY = '1';
  environment.NODE_EXTRA_CA_CERTS = certificateFile;
  return { ...environment, ...providerVariables };
}

/**
 * Compares the names the server reported with the environment it was given.
 * @param {unknown} reportedNames the names the server's preload reported over IPC
 * @param {Record<string, string>} environment the environment the server was given
 * @param {string} [platform] the platform the server ran on
 * @returns {string[]} one line per problem, sorted, naming variables and never values
 */
function checkEnvironmentNames(reportedNames, environment, platform = process.platform) {
  if (!Array.isArray(reportedNames) || !reportedNames.every((name) => typeof name === 'string')) {
    throw new Error('the reported names must be an array of strings');
  }
  /** @type {(name: string) => string} */
  const keyOf = platform === 'win32' ? (name) => name.toUpperCase() : (name) => name;
  const builtNames = Object.keys(environment);
  const expected = new Set(builtNames.map(keyOf));
  const allowed = new Set([...NODE_ADDED_VARIABLES, ...(platform === 'win32' ? WINDOWS_ADDED_VARIABLES : [])].map(keyOf));
  const reported = new Set(reportedNames.map(keyOf));
  /** @type {string[]} */
  const problems = [];
  for (const name of reportedNames) {
    if (!expected.has(keyOf(name)) && !allowed.has(keyOf(name))) {
      problems.push(`unexpected variable ${name}`);
    }
  }
  for (const name of builtNames) {
    if (!reported.has(keyOf(name))) {
      problems.push(`missing variable ${name}`);
    }
  }
  return problems.sort();
}

module.exports = { buildServerEnvironment, checkEnvironmentNames };
