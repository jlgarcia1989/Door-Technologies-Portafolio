// Finds the `// spec: <key>` tags of a test file. A tag belongs to the test, it, describe or suite
// call on the next line, and tags may stack above one call. Above all code, it belongs to the whole
// file. The tags of tests that a block comment turns off are no tags.

import { isTraceKey } from './trace-keys.mjs';

const TEST_FILE = /\.test\.[cm]?js$/;
const TAG_LIKE = /^\s*\/\/\s*spec\s*:/i;
const TAG = /^\s*\/\/ spec: (\S+)\s*$/;
const TEST_CALL = /^\s*(?:await\s+)?(?:test|it|describe|suite)(?:\.(?:only|skip|todo))?\s*\(/;
const HEADER_LINE = /^\s*(?:\/\/.*|(['"])use strict\1;?\s*)?$/;

/**
 * @typedef {object} Tag
 * @property {number} line counted from 1
 * @property {string} written the line as written, without the spaces around it
 * @property {string | null} key null when the tag is malformed
 * @property {boolean} attached whether it belongs to a test, or to the file
 */

/**
 * @param {string} file
 * @returns {boolean} whether its name is the one of a test file, which may hold tags
 */
export function isTestFile(file) {
  return TEST_FILE.test(file);
}

/**
 * Blanks every block comment that starts a line. One inside a line of code stays, because `/*` may
 * be part of a string there, as in a glob.
 * @param {string[]} lines
 * @returns {string[]}
 */
export function withoutBlockComments(lines) {
  let isOpen = false;
  return lines.map((line) => {
    let rest = line;
    while (isOpen || rest.trimStart().startsWith('/*')) {
      const end = rest.indexOf('*/', isOpen ? 0 : rest.indexOf('/*') + 2);
      isOpen = end === -1;
      if (isOpen) {
        return '';
      }
      rest = rest.slice(end + 2);
    }
    return rest;
  });
}

/**
 * @param {string[]} lines without block comments
 * @returns {number} how many lines come before the first line of code
 */
function headerLength(lines) {
  const firstCode = lines.findIndex((line, index) => !HEADER_LINE.test(line) && !(index === 0 && line.startsWith('#!')));
  return firstCode === -1 ? lines.length : firstCode;
}

/**
 * @param {string} text a JavaScript test file, with line feeds only
 * @returns {Tag[]} in the order of the file
 */
export function findTags(text) {
  const lines = withoutBlockComments(text.split('\n'));
  const header = headerLength(lines);
  return lines.flatMap((line, index) => {
    if (!TAG_LIKE.test(line)) {
      return [];
    }
    let next = index + 1;
    while (next < lines.length && TAG_LIKE.test(lines[next])) {
      next += 1;
    }
    const key = TAG.exec(line)?.[1];
    return [{
      line: index + 1,
      written: line.trim(),
      key: isTraceKey(key) ? key : null,
      attached: index < header || TEST_CALL.test(lines[next] ?? ''),
    }];
  });
}
