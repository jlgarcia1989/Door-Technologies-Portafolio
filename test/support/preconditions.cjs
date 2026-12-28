'use strict';
// The preconditions of design D3 of ci-pipeline, checked on server.js and every local
// module it loads before any server starts. The provider double sees only clients that
// honor the proxy variables, so the server may load only the modules of a closed list, and use
// no other client and no option that bypasses the proxy. The check is for a mistake, such as a new
// client without its double. It does not look for a source that hides on purpose. Ported from the endpoint check of cleanup-unused-files.

const fs = require('node:fs');
const path = require('node:path');

/**
 * The modules that the server may load, besides its own files. A change that needs one more adds its
 * name here in the same pull request, with a double in the harness if the module opens a connection.
 */
const ALLOWED_MODULES = ['axios', 'cors', 'dotenv', 'express', 'path'];
const OWN_FILE = /^\.{1,2}\//;
/** Each use of the two words that load a module, with the dot before one that belongs to an object. */
const LOAD_WORD = /(?:(?<!\.\.)\.\s*)?(?<![\w$])(?:require|import)(?![\w$])/g;
/** The uses of those words that name a module with a plain text. */
const PLAIN_LOAD = /(?:require|import)\s*\(\s*(['"])([^'"\n]*)\1\s*\)|import(?:[\w$\s{},*]+?\bfrom)?\s*(['"])([^'"\n]*)\3/y;
/** The end of an import or of an export that names a module. */
const FROM_LOAD = /(?<![\w$])from\s*(['"])([^'"\n]*)\1/g;
const WAY_AROUND = /\b(?:getBuiltinModule|createRequire|loadEnvFile)\b/g;
const NODE_CLIENTS =
  /(?<![.\w$])fetch\s*\(|\b(?:globalThis|global)\s*\.\s*fetch\b|=\s*fetch\s*[;,)]|\bnew\s+(?:WebSocket|EventSource)\b/;
const AXIOS_BYPASS_NAMES = /\b(?:httpAgent|httpsAgent|socketPath)\b/;
// These three are ordinary words, so each one counts only where it can be the name of an option.
const AXIOS_BYPASS_OPTIONS = [
  // { proxy: false }
  /\b(?:proxy|adapter|transport)\s*:/,
  // { 'proxy': false } and options['proxy'], but not 'trust proxy'
  /(['"`])(?:proxy|adapter|transport)\1/,
  // options.proxy = false
  /\.\s*(?:proxy|adapter|transport)\s*(?:=(?!=)|(?:\|\||&&|\?\?)=)/,
  // { proxy }, also on a line of its own, but not the value in a template
  /(?:(?<!\$)[{,]|^)\s*(?:proxy|adapter|transport)\s*(?:[,}]|\/[/*])/m,
  // { adapter(config) { … } }, but not a function with that name
  /(?<!\bfunction\s*)\b(?:proxy|adapter|transport)\s*\([^()]*\)\s*\{/,
];
const AXIOS_DEFAULTS = /\baxios\s*\.\s*defaults\b/;
const PROXY_VARIABLE = /_(?:PROXY|proxy)\b/;
const DOTENV_MENTION = /dotenv/g;
const DOTENV_PLAIN_LOAD = /\brequire\s*\(\s*['"]dotenv['"]\s*\)\s*\.\s*config\s*\(\s*\)/g;
const RESOLVE_SUFFIXES = ['', '.js', '.cjs', '.mjs', '.json', '/index.js'];

/**
 * @typedef {object} ServerSource
 * @property {string} path the file path relative to the server's folder, with forward slashes
 * @property {string} text the file's text
 */

/**
 * @param {string} text
 * @returns {{ names: { name: string, index: number }[], unclear: number[] }} the modules that a source loads
 *   by a plain name, and where it uses require or import in any other way
 */
function loadsOf(text) {
  const names = [...text.matchAll(FROM_LOAD)].map((match) => ({ name: match[2], index: match.index }));
  /** @type {number[]} */
  const unclear = [];
  for (const { 0: use, index } of text.matchAll(LOAD_WORD)) {
    // A use that starts with the dot of an object is never plain.
    PLAIN_LOAD.lastIndex = index;
    const load = PLAIN_LOAD.exec(text);
    if (load === null) {
      unclear.push(index + use.length);
    } else {
      names.push({ name: load[2] ?? load[4], index: index + load[0].length });
    }
  }
  return { names, unclear };
}

/**
 * @param {string} text
 * @returns {string[]} one problem for each load that the harness does not accept, with its line
 */
function loadProblems(text) {
  const { names, unclear } = loadsOf(text);
  const isRefused = (/** @type {{ name: string }} */ { name }) =>
    !OWN_FILE.test(name) && !ALLOWED_MODULES.includes(name === 'node:path' ? 'path' : name);
  const lineOf = (/** @type {number} */ index) => text.slice(0, index).split('\n').length;
  const problems = [
    ...names.filter(isRefused).map(({ name, index }) =>
      `line ${lineOf(index)}: loads '${name}', which is not in the list of test/support/preconditions.cjs. ` +
      'Add its name there in the pull request that needs it, with a double if the module opens a connection'),
    ...unclear.map((index) =>
      `line ${lineOf(index)}: uses the word require or import with no plain text for the name of the module, ` +
      'so the harness cannot tell what it loads. Write the name as a plain text, and leave the word out of the comments'),
    ...[...text.matchAll(WAY_AROUND)].map(({ 0: name, index }) =>
      `line ${lineOf(index)}: names ${name}, which loads what the harness cannot see. Load the module by its name`),
  ];
  // An import with "from" is found by its two words, and a line can repeat one.
  return [...new Set(problems)];
}

/**
 * @param {string} text
 * @returns {boolean} whether it can give axios a way to its provider that the double does not see
 */
function bypassesProxy(text) {
  return [AXIOS_BYPASS_NAMES, AXIOS_DEFAULTS, ...AXIOS_BYPASS_OPTIONS].some((pattern) => pattern.test(text));
}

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
    problems.push(...loadProblems(text).map((problem) => `${file}: ${problem}`));
    if (NODE_CLIENTS.test(text)) {
      problems.push(`${file}: uses a Node.js client (fetch, WebSocket or EventSource) that ignores the proxy variables`);
    }
    if (bypassesProxy(text)) {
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
    for (const { name } of loadsOf(text).names.filter((load) => OWN_FILE.test(load.name))) {
      visit(resolveLocal(folder, file, name));
    }
  };
  visit(entryFile);
  return sources;
}

module.exports = { checkServerSources, readServerSources };
