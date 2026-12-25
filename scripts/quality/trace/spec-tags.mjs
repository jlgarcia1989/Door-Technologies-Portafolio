// Finds the `// spec: <key>` tags of a test file. A tag belongs to the test, it, describe or suite
// call on the next line, and tags may stack above one call. Above all code, it belongs to the whole
// file, which then has a test. The tags of tests that a block comment turns off are no tags. It also
// finds the tests that prove nothing, because a run skips them or they have no function to run.

import { isTraceKey } from './trace-keys.mjs';

const TEST_FILE = /\.test\.[cm]?js$/;
const TAG_LIKE = /^\s*\/\/\s*spec\s*:/i;
const TAG = /^\s*\/\/ spec: (\S+)\s*$/;
const TEST_CALL = /^\s*(?:await\s+)?(?:test|it|describe|suite)(?:\.(?:only|skip|todo))?\s*\(/;
/** `test.skip` and `t.todo()`, the options `skip: true` and `{ todo }`, and the like. */
const SKIP =
  /\.\s*(?:skip|todo)\b|(?<![\w$.'"-])(['"]?)(?:skip|todo)\1\s*:|(?:^|[{,])\s*(?:skip|todo)\s*(?:$|[,}])/;
/** A call that ends after the name of the test, or after its options. Node.js passes such a test. */
const WITHOUT_FUNCTION =
  /^\s*(?:await\s+)?(?:test|it|describe|suite)(?:\.only)?\s*\(\s*(['"`])(?:\\.|(?!\1)[^\\])*\1\s*(?:,\s*\{[^{}]*\}\s*)?\)/;
const LINE_COMMENT = /^\s*\/\//;
const HEADER_LINE = /^\s*(?:\/\/.*|(['"])use strict\1;?\s*)?$/;

/**
 * @typedef {object} Tag
 * @property {number} line counted from 1
 * @property {string} written the line as written, without the spaces around it
 * @property {string | null} key null when the tag is malformed
 * @property {boolean} attached whether it belongs to a test, or to a file with tests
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
 * be part of a string there, as in a glob. So does one that nothing ends: as a comment it would be an
 * error of syntax, so it is text of a template literal, and what follows it is code.
 * @param {string[]} lines
 * @returns {string[]}
 */
export function withoutBlockComments(lines) {
  const lastEnd = lines.findLastIndex((line) => line.includes('*/'));
  let isOpen = false;
  return lines.map((line, index) => {
    let rest = line;
    while (isOpen || rest.trimStart().startsWith('/*')) {
      const end = rest.indexOf('*/', isOpen ? 0 : rest.indexOf('/*') + 2);
      if (end === -1) {
        isOpen = index < lastEnd;
        return isOpen ? '' : rest;
      }
      isOpen = false;
      rest = rest.slice(end + 2);
    }
    return rest;
  });
}

/**
 * @param {string[]} lines without block comments
 * @returns {number} how many lines come before the first line of code; none in a file without a test, to which no
 *   tag can belong
 */
function headerLength(lines) {
  if (!lines.some((line) => TEST_CALL.test(line))) {
    return 0;
  }
  return lines.findIndex((line, index) => !HEADER_LINE.test(line) && !(index === 0 && line.startsWith('#!')));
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

/**
 * @param {string} text a JavaScript test file, with line feeds only
 * @returns {number[]} the lines with a test that a run can leave out (skip), that may fail (todo), or that has
 *   no function
 */
export function findIdleTests(text) {
  /** @param {string} line */
  const isIdle = (line) => !LINE_COMMENT.test(line) && (SKIP.test(line) || WITHOUT_FUNCTION.test(line));
  return withoutBlockComments(text.split('\n')).flatMap((line, index) => (isIdle(line) ? [index + 1] : []));
}
