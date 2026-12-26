// The anchors that a link can name in a Markdown document (design D9 of ci-pipeline): those that GitHub gives its
// headings, and the ids and the names of its HTML. It does not know a heading that is underlined, written in HTML,
// or inside a quote or a list, so a link to one of them fails.

import {
  ESCAPED, VALUE, capturedIn, hideInline,
} from './markdown-text.mjs';

const HEADING = /(?<![^\n]) {0,3}#{1,6}[ \t]([^\n]*)/g;
/** The hashes that close a heading. */
const CLOSING_HASHES = /(?<![ \t])[ \t]+#+$/;
/** What a heading holds and its anchor leaves out. Inline code and an escaped sign keep the text that they capture. */
const MARKS = new RegExp([
  /(?<ticks>`+)(?!`)(?<code>.+?)(?<!`)\k<ticks>(?!`)/.source,
  /`+/.source, // backticks that start no code
  ESCAPED,
  /!\[[^\]]*\]\([^)]*\)/.source, // an image
  /\]\([^)]*\)/.source, // the target of a link
  /<[^>]+>/.source, // a tag or a comment
  /&#?\w+;/.source, // an entity, which stands for a sign
  /(?<![\p{L}\p{N}_])_+(?=[^\s_])|(?<=[^\s_])_+(?![\p{L}\p{N}_])/u.source, // the marks of emphasis
].join('|'), 'gu');
const NOT_IN_ANCHOR = /[^\p{L}\p{M}\p{N}\p{Pc} -]/gu;

const TAG = /<[a-z][^<>]*>/gi;
const ID = new RegExp(`\\s(?:id|name)\\s*=\\s*${VALUE}`, 'gi');

/**
 * @param {string} code between its marks
 * @returns {string} the code without the space at each end that only keeps it apart from its marks
 */
function shownCode(code) {
  return code.startsWith(' ') && code.endsWith(' ') && /[^ ]/.test(code) ? code.slice(1, -1) : code;
}

/**
 * @param {string} heading in Markdown, without the hashes that start it
 * @returns {string} its anchor, without the number that a repeated one gets
 */
function anchorOf(heading) {
  return heading
    .trim()
    .replace(CLOSING_HASHES, '')
    .replace(MARKS, (_marks, _ticks, code = '', sign = '') => shownCode(code) + sign)
    .toLowerCase()
    .replace(NOT_IN_ANCHOR, '')
    .replaceAll(' ', '-');
}

/**
 * @param {string} text of a document without its blocks, with line feeds only
 * @returns {Set<string>} its anchors, without the hash
 */
export function anchorsOf(text) {
  /** @type {Set<string>} */
  const anchors = new Set();
  /** @type {Map<string, number>} */
  const times = new Map();
  for (const [, heading] of text.matchAll(HEADING)) {
    const anchor = anchorOf(heading);
    const count = times.get(anchor) ?? 0;
    times.set(anchor, count + 1);
    anchors.add(count === 0 ? anchor : `${anchor}-${count}`);
  }
  // GitHub writes them in small letters, whatever the document says.
  const ids = [...hideInline(text).matchAll(TAG)].flatMap(([tag]) => [...tag.matchAll(ID)]);
  ids.forEach((id) => anchors.add(capturedIn(id).toLowerCase()));
  return anchors;
}
