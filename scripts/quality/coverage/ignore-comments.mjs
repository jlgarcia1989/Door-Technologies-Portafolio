// The comments that hide code from a coverage tool (design D4 of ci-pipeline). Each one needs its entry in an
// exclusion registry, and the report of Node.js, which measures here, lacks the lines that its own ones hide.

import { lineAt } from './line-locations.mjs';

/** One of Node.js, or of another tool that the standard lists for JavaScript. */
const IGNORE_COMMENT = /(?:\/\/[^\S\n]*|\/\*\s*)(?:node:coverage\s+(?:ignore|disable)|(?:istanbul|[cv]8)\s+ignore)\b/g;
// The two that Node.js reads, only when they are written like this.
const HIDE_NEXT = /\/\* node:coverage ignore next (?:(\d+) )?\*\//;
const SWITCH = /\/\* node:coverage (enable|disable) \*\//;

/**
 * @param {string} text a JavaScript file, with line feeds only
 * @returns {number[]} the lines where an ignore comment starts, counted from 1
 */
export function findIgnoreComments(text) {
  return [...new Set([...text.matchAll(IGNORE_COMMENT)].map(({ index }) => lineAt(text, index)))];
}

/**
 * @param {string} line
 * @returns {number} how many of the next lines its comment hides
 */
function hiddenAfter(line) {
  const comment = HIDE_NEXT.exec(line);
  return comment === null ? 0 : Number(comment[1] ?? 1);
}

/**
 * Follows the rules of Node.js, which reports blank lines and comments too. A last line end starts no other
 * line, and an empty file has one.
 * @param {string} text a JavaScript file, with line feeds only
 * @returns {Set<number>} the lines that its report holds, counted from 1
 */
export function reportedLines(text) {
  /** @type {Set<number>} */
  const reported = new Set();
  let toHide = 0;
  let isOff = false;
  for (const [index, line] of text.replace(/\n$/, '').split('\n').entries()) {
    if (toHide > 0 || isOff) {
      toHide = Math.max(0, toHide - 1);
    } else {
      reported.add(index + 1);
      toHide = hiddenAfter(line);
    }
    // This one counts on a hidden line too, and ends what another one hides.
    const status = SWITCH.exec(line)?.[1];
    if (status !== undefined) {
      toHide = 0;
      isOff = status === 'disable';
    }
  }
  return reported;
}
