'use strict';
// Lists the routes that the source of the server defines (design D3 of ci-pipeline, "Routes"), so
// that a test can say which ones it requests, and fail on a new one. It reads the calls as they are
// written, and lists what it cannot tell from a route: too many routes fail a test, a hidden one does not.

const http = require('node:http');

const ROUTE_CALLS = [...http.METHODS.map((method) => method.toLowerCase()).filter((name) => /^\w+$/.test(name)), 'all', 'route', 'use'];
const CALL = new RegExp(`\\.\\s*(${ROUTE_CALLS.join('|')})\\s*\\(`, 'g');
const AXIOS_BEFORE = /(?<![\w$.])axios\s*$/;
const TEXT_ONLY = /^(['"`])([^'"`\\$]*)\1$/;
/** @type {Record<string, string>} */
const CLOSED_BY = { '(': ')', '[': ']', '{': '}' };

/**
 * @param {string} text
 * @param {number} start where a quote opens a text
 * @returns {number} where the text closes, or the length of the source when it never does
 */
function endOfText(text, start) {
  const quote = text[start];
  let at = start + 1;
  while (at < text.length && text[at] !== quote) {
    if (text[at] === '\n' && quote !== '`') {
      return text.length;
    }
    at += text[at] === '\\' ? 2 : 1;
  }
  return at;
}

/**
 * @param {string} text
 * @param {number} start where the arguments of a call begin
 * @returns {{ argument: string, isOnly: boolean } | undefined} the first argument, or nothing when it never ends
 */
function firstArgument(text, start) {
  /** @type {string[]} */
  const open = [];
  for (let at = start; at < text.length; at += 1) {
    const character = text[at];
    if (open.length === 0 && (character === ',' || character === ')')) {
      const isOnly = character === ')' || /^\s*\)/.test(text.slice(at + 1));
      return { argument: text.slice(start, at).trim(), isOnly };
    }
    if (`'"\``.includes(character)) {
      at = endOfText(text, at);
    } else if (character in CLOSED_BY) {
      open.push(CLOSED_BY[character]);
    } else if (')]}'.includes(character) && open.pop() !== character) {
      return undefined;
    }
  }
  return undefined;
}

/**
 * Lists each call that can define a route, and each middleware with a path of its own.
 * @param {import('./preconditions.cjs').ServerSource[]} sources
 * @returns {string[]} such as "GET /api/airtable/:tableId", in the order of the sources; a path that is
 *   no plain text stays as it is written
 * @throws {Error} when the first argument of a call cannot be read
 */
function routesOf(sources) {
  /** @type {string[]} */
  const routes = [];
  for (const { path: file, text } of sources) {
    for (const { 0: call, 1: name, index } of text.matchAll(CALL)) {
      if (AXIOS_BEFORE.test(text.slice(0, index))) {
        continue;
      }
      const first = firstArgument(text, index + call.length);
      if (first === undefined) {
        throw new Error(`${file}: cannot read the first argument of .${name}(`);
      }
      // With one argument, a method such as get reads a setting, and a middleware takes every path.
      if (!first.isOnly || name === 'route') {
        routes.push(`${name.toUpperCase()} ${first.argument.replace(TEXT_ONLY, '$2')}`);
      }
    }
  }
  return routes;
}

module.exports = { routesOf };
