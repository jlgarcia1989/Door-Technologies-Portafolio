'use strict';
// The preconditions of design D3 of ci-pipeline, checked on server.js and every local
// module it loads before any server starts. The provider double sees only clients that
// honor the proxy variables, so the server may use no other client and no option that
// bypasses the proxy. Ported from the endpoint check of cleanup-unused-files.

const fs = require('node:fs');
const path = require('node:path');

const NETWORK_MODULES = [
  'http', 'https', 'http2', 'net', 'tls', 'dgram', 'undici',
  'node-fetch', 'got', 'superagent', 'request', 'needle', 'ky',
];
const MODULE_NAME = `(?:node:)?(?:${NETWORK_MODULES.join('|')})`;
const NETWORK_MODULE_LOAD = new RegExp(
  `(?:\\brequire\\s*\\(|\\bimport\\s*\\(|\\bfrom)\\s*['"]${MODULE_NAME}['"]|\\bimport\\s+['"]${MODULE_NAME}['"]`,
);
const NODE_CLIENTS =
  /(?<![.\w$])fetch\s*\(|\b(?:globalThis|global)\s*\.\s*fetch\b|=\s*fetch\s*[;,)]|\bnew\s+(?:WebSocket|EventSource)\b/;
// The first three are ordinary words, so each one counts only as the name of an option, with its colon.
const AXIOS_BYPASS_OPTIONS = /\b(?:proxy|adapter|transport)\s*:|\b(?:httpAgent|httpsAgent|socketPath)\b/;
const AXIOS_DEFAULTS = /\baxios\s*\.\s*defaults\b/;
const PROXY_VARIABLE = /_(?:PROXY|proxy)\b/;
const DOTENV_MENTION = /dotenv/g;
const DOTENV_PLAIN_LOAD = /\brequire\s*\(\s*['"]dotenv['"]\s*\)\s*\.\s*config\s*\(\s*\)/g;
const LOCAL_SPECIFIER = /(?:\brequire\s*\(|\bimport\s*\(|\bfrom)\s*['"](\.{1,2}\/[^'"]+)['"]/g;
const RESOLVE_SUFFIXES = ['', '.js', '.cjs', '.mjs', '.json', '/index.js'];

/**
 * @typedef {object} ServerSource
 * @property {string} path the file path relative to the server's folder, with forward slashes
 * @property {string} text the file's text
 */

/**
 * Checks the server's source texts for anything that would bypass the provider double.
 * @param {ServerSource[]} sources
 * @returns {string[]} one line per problem, empty when every precondition holds
 */
function checkServerSources(sources) {
  /** @type {string[]} */
  const problems = [];
  for (const { path: file, text } of sources) {
    const mentions = (text.match(DOTENV_MENTION) ?? []).length;
    const plainLoads = (text.match(DOTENV_PLAIN_LOAD) ?? []).length;
    if (mentions !== plainLoads) {
      problems.push(`${file}: dotenv is used other than as require('dotenv').config() with no options`);
    }
    if (NETWORK_MODULE_LOAD.test(text)) {
      problems.push(`${file}: loads a network module that would not go through the provider double`);
    }
    if (NODE_CLIENTS.test(text)) {
      problems.push(`${file}: uses a Node.js client (fetch, WebSocket or EventSource) that ignores the proxy variables`);
    }
    if (AXIOS_BYPASS_OPTIONS.test(text) || AXIOS_DEFAULTS.test(text)) {
      problems.push(`${file}: gives axios a proxy, an adapter, an agent, a socket or a transport, or changes its defaults`);
    }
    if (PROXY_VARIABLE.test(text)) {
      problems.push(`${file}: touches a proxy variable`);
    }
  }
  return problems;
}

/**
 * @param {string} folder the server's folder
 * @param {string} fromFile the absolute path of the requiring file
 * @param {string} specifier a relative specifier
 * @returns {string} the absolute path of the resolved file
 */
function resolveLocal(folder, fromFile, specifier) {
  const base = path.resolve(path.dirname(fromFile), specifier);
  const relative = path.relative(folder, base);
  if (relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    throw new Error(`${specifier} in ${path.relative(folder, fromFile)} points outside the server folder`);
  }
  for (const suffix of RESOLVE_SUFFIXES) {
    const candidate = base + suffix;
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return candidate;
    }
  }
  throw new Error(`cannot resolve ${specifier} from ${path.relative(folder, fromFile)}`);
}

/**
 * Reads the server's entry file and every local module it loads, depth first.
 * @param {string} entryFile the absolute path of server.js
 * @returns {ServerSource[]}
 */
function readServerSources(entryFile) {
  const folder = path.dirname(entryFile);
  /** @type {ServerSource[]} */
  const sources = [];
  const seen = new Set();
  /** @param {string} file */
  const visit = (file) => {
    if (seen.has(file)) {
      return;
    }
    seen.add(file);
    const text = fs.readFileSync(file, 'utf8');
    sources.push({ path: path.relative(folder, file).split(path.sep).join('/'), text });
    for (const match of text.matchAll(LOCAL_SPECIFIER)) {
      visit(resolveLocal(folder, file, match[1]));
    }
  };
  visit(entryFile);
  return sources;
}

module.exports = { checkServerSources, readServerSources };
