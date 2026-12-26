// The links and the images of a Markdown document, and what only looks like one (design D9 of ci-pipeline). It can
// find a link where GitHub shows none, such as one around another one, so the check can ask for more than GitHub needs.

import { lineAt } from '../coverage/line-locations.mjs';
import {
  CONTAINERS, ESCAPED, VALUE, capturedIn, hideInline,
} from './markdown-text.mjs';

/** @typedef {import('./markdown-text.mjs').Problem} Problem */
/** @typedef {{ index: number, message: string }} Finding a problem at an index of the text */

/** Spaces, with one line end at most. It never stops before a space, so a long run is read once. */
const GAP = /[ \t]*(?:\n[ \t]*)?(?![ \t])/.source;
const TITLE = /(?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\((?:\\.|[^()\\])*\))/.source;
const IN_BRACKETS = /<([^<>\n]*)>/.source;
const WITH_PARENTHESES = /((?!<)(?:\\.|\((?:\\.|[^\s()\\])*\)|[^\s()\\])*)/.source;
/** [text](target "title"), and the same for an image. The text is not read, because it can hold an image. */
const INLINE = `\\]\\(${GAP}(?:${IN_BRACKETS}|${WITH_PARENTHESES})(?:${GAP}${TITLE})?${GAP}\\)`;
/** [label]: target "title". A label that starts with ^ is the one of a footnote. */
const DEFINITION = new RegExp(`(?<![^\\n])${CONTAINERS}\\[(?!\\^)[^\\]\\n]+\\]:${GAP}(?:${IN_BRACKETS}|([^\\s<]\\S*))(?:${GAP}${TITLE})?[ \\t]*(?![^\\n])`, 'g');
/** The forms of a link. Each one captures the target. */
const FORMS = [
  new RegExp(INLINE, 'g'),
  DEFINITION,
  // <a href="target"> and <img src="target">
  new RegExp(`<(?:a|img)\\s(?:[^>]*?\\s)?(?:href|src)\\s*=\\s*${VALUE}`, 'gi'),
];
/** An inline link, or else what starts like one after its text. Only the second one has a rest. */
const INLINE_OR_REST = new RegExp(`${INLINE}|\\](?<rest>\\([^)\\n]*\\)?)`, 'g');
/** The label after the text of a link, or a text that is its own label. With a target after it, a label is a text. */
const REFERENCE = /(?<=\])\[(?!\^)[^\][]+\](?!\()|\[(?!\^)[^\][]+\]\[\]/g;
const EVERY_ESCAPED = new RegExp(ESCAPED, 'g');

/**
 * @param {string} text
 * @returns {string} the text in one line, with single spaces
 */
const inOneLine = (text) => text.replace(/\s+/g, ' ');

/**
 * @param {string} text of a document
 * @param {string} shown that text without its inline code, which a label can hold
 * @param {number} open the index of the bracket that opens a label
 * @returns {string} the label as GitHub compares it with the others
 */
const labelAt = (text, shown, open) => inOneLine(text.slice(open + 1, shown.indexOf(']', open)).trim()).toLowerCase();

/**
 * @param {string} text of a document
 * @param {string} shown that text without its inline code
 * @returns {Finding[]} what follows the text of a link and is no target
 */
function findNoTargets(text, shown) {
  return [...shown.matchAll(INLINE_OR_REST)].filter(({ groups }) => groups?.rest !== undefined).map(({ 0: match, index }) => ({
    index, message: `"${text.slice(index + 1, index + match.length)}": GitHub shows this as text, because no link has such a target`,
  }));
}

/**
 * @param {string} text of a document
 * @param {string} shown that text without its inline code
 * @returns {Finding[]} the labels that the document does not define
 */
function findNoLabels(text, shown) {
  const defined = new Set([...shown.matchAll(DEFINITION)]
    .map(({ 0: match, index }) => labelAt(text, shown, index + match.indexOf('['))));
  return [...shown.matchAll(REFERENCE)].filter(({ index }) => !defined.has(labelAt(text, shown, index))).map(({ 0: match, index }) => ({
    index, message: `"${inOneLine(text.slice(index, index + match.length))}": GitHub shows this as text, because the document defines no such label`,
  }));
}

/**
 * @param {string} text of a document without its blocks, with line feeds only
 * @returns {{ links: { line: number, target: string }[], problems: Problem[] }} its links and images, and what only
 *   looks like one, in the order of the text
 */
export function readLinks(text) {
  const shown = hideInline(text);
  const links = FORMS
    .flatMap((form) => [...shown.matchAll(form)])
    .sort((one, other) => one.index - other.index)
    .map((match) => ({ line: lineAt(text, match.index), target: capturedIn(match).replace(EVERY_ESCAPED, '$1') }));
  const problems = [...findNoTargets(text, shown), ...findNoLabels(text, shown)]
    .sort((one, other) => one.index - other.index)
    .map(({ index, message }) => ({ line: lineAt(text, index), message }));
  return { links, problems };
}
