// The links and the images of a Markdown document (design D9 of ci-pipeline). It can find a link where GitHub
// shows none, such as one around another one, so the check can ask for more than GitHub needs.

import { lineAt } from '../coverage/line-locations.mjs';
import {
  CONTAINERS, ESCAPED, VALUE, capturedIn, hideInline,
} from './markdown-text.mjs';

/** Spaces, with one line end at most. It never stops before a space, so a long run is read once. */
const GAP = /[ \t]*(?:\n[ \t]*)?(?![ \t])/.source;
const TITLE = /(?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\((?:\\.|[^()\\])*\))/.source;
const IN_BRACKETS = /<([^<>\n]*)>/.source;
const WITH_PARENTHESES = /((?!<)(?:\\.|\((?:\\.|[^\s()\\])*\)|[^\s()\\])*)/.source;
/** The forms of a link. Each one captures the target. */
const FORMS = [
  // [text](target "title"), and the same for an image. The text is not read, because it can hold an image.
  new RegExp(`\\]\\(${GAP}(?:${IN_BRACKETS}|${WITH_PARENTHESES})(?:${GAP}${TITLE})?${GAP}\\)`, 'g'),
  // [label]: target "title". A label that starts with ^ is the one of a footnote.
  new RegExp(`(?<![^\\n])${CONTAINERS}\\[(?!\\^)[^\\]\\n]+\\]:${GAP}(?:${IN_BRACKETS}|([^\\s<]\\S*))(?:${GAP}${TITLE})?[ \\t]*(?![^\\n])`, 'g'),
  // <a href="target"> and <img src="target">
  new RegExp(`<(?:a|img)\\s(?:[^>]*?\\s)?(?:href|src)\\s*=\\s*${VALUE}`, 'gi'),
];
const EVERY_ESCAPED = new RegExp(ESCAPED, 'g');

/**
 * @param {string} text of a document without its blocks, with line feeds only
 * @returns {{ line: number, target: string }[]} its links and images, in the order of the text
 */
export function linksOf(text) {
  const shown = hideInline(text);
  return FORMS
    .flatMap((form) => [...shown.matchAll(form)])
    .sort((one, other) => one.index - other.index)
    .map((match) => ({ line: lineAt(text, match.index), target: capturedIn(match).replace(EVERY_ESCAPED, '$1') }));
}
