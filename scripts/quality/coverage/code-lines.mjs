// Which lines hold code (design D4 of ci-pipeline). Node.js reports blank lines and comments as lines that
// ran, so the gates leave them out. In a page only some lines hold code, and nothing measures them yet.

import { withoutBlockComments } from '../trace/spec-tags.mjs';

const NO_CODE = /^\s*(?:\/\/.*)?$/;
const SCRIPT_START = /<script(?=[\s/>])([^>]*)>/gi;
const SCRIPT_END = /<\/script(?=[\s/>])/i;
const EXTERNAL = /\ssrc\s*=/i;
const JSON_DATA = /\stype\s*=\s*(["']?)application\/(?:ld\+)?json\1(?:\s|$)/i;
/** An event handler and a `javascript:` URL, each with its value when it is in quotes. */
const CODE_ATTRIBUTES = [
  /(?<=^|[\s"'/])on[a-z]+\s*=(?:\s*(?:"[^"]*|'[^']*))?/gim,
  /=\s*(?:"\s*javascript:[^"]*|'\s*javascript:[^']*|javascript:)/gi,
];

/**
 * @param {string} text a JavaScript file, with line feeds only
 * @returns {Set<number>} its lines that are neither blank nor a comment, counted from 1
 */
export function codeLines(text) {
  return new Set(withoutBlockComments(text.split('\n')).flatMap((line, index) => (NO_CODE.test(line) ? [] : [index + 1])));
}

/**
 * Finds the code that a page itself holds. In doubt it takes a line as code: a script inside a comment
 * counts, for example. A script that the page loads from a file is no code of the page.
 * @param {string} html a page, with line feeds only
 * @returns {Set<number>} the lines of the tags and of the code of its inline scripts, and those of its event
 *   handlers and `javascript:` URLs
 */
export function pageCodeLines(html) {
  /** @param {number} position @returns {number} */
  const lineAt = (position) => html.slice(0, position).split('\n').length;
  const attributes = CODE_ATTRIBUTES.flatMap((pattern) => [...html.matchAll(pattern)])
    .flatMap(({ index, 0: text }) => text.split('\n').map((_, offset) => lineAt(index) + offset));
  const scripts = [...html.matchAll(SCRIPT_START)]
    .filter(({ 1: tag }) => !EXTERNAL.test(tag) && !JSON_DATA.test(tag))
    .flatMap(({ index }) => {
      const length = html.slice(index).search(SCRIPT_END);
      const script = html.slice(index, length === -1 ? undefined : index + length);
      return [1, ...codeLines(script), script.split('\n').length].map((line) => lineAt(index) + line - 1);
    });
  return new Set([...attributes, ...scripts]);
}
