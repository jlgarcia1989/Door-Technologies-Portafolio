// The parts of a Markdown document where GitHub shows no link and no heading: its code and its comments (design
// D9 of ci-pipeline). They become blank, so what is left keeps its line. This module also holds the pieces of the
// syntax that the readers of the links and of the anchors share.

/** @typedef {{ line: number, message: string }} Problem */

/**
 * @typedef {object} Block a block of code between fences, or a comment that starts a line and goes on in the next one
 * @property {number} first the index of its first line
 * @property {number} last the index of its last line, which is the last one of the document when it never ends
 * @property {boolean} hasEnd
 * @property {string} [marks] of its first fence; a comment has none
 */

/** What comes before the content of a line in quotes and in lists, and before the one that starts an item. */
export const CONTAINERS = /(?:[ \t>]|(?:[-*+]|\d+[.)])[ \t])*/.source;
/** A sign after the backslash that takes its meaning away. It captures the sign. */
export const ESCAPED = /\\([!-/:-@[-`{-~])/.source;
/** The value of an HTML attribute. It captures the value in one of its groups. */
export const VALUE = /(?:"([^"]*)"|'([^']*)'|([^\s"'<=>`]+))/.source;

// With a backtick after them, the marks are those of inline code.
const FENCE = new RegExp(`^${CONTAINERS}${/(?<marks>`{3,}(?!.*`)|~{3,})/.source}`, 's');
const LINE_IN_FENCE = /^[ \t>]*(?<marks>`{3,}|~{3,})(?<rest>.*)$/s;
// A comment that ends on its first line is left to hideInline.
const COMMENT = /^ {0,3}<!--(?!.*-->)/s;
const TO_COMMENT_END = /^.*?-->/s;
// A line that starts a block of HTML: it holds only a tag, or it starts with one of these, whatever comes next.
const HTML = new RegExp(`^${CONTAINERS}</?(?:${[
  /[a-z][a-z\d-]*(?:\s[^<>]*)?\/?>\s*$/.source,
  /(?:details|summary|div|p|center|blockquote|h[1-6]|[uod]l|li|d[dt]|table|t(?:head|body|[rhd]))(?:[\s>]|$)/.source,
].join('|')})`, 'i');

// A character of a paragraph. A line end is one, unless a blank line, a quote, a row, a heading or an item follows.
const IN_PARAGRAPH = /(?:[^\n]|\n(?![ \t]*(?:\n|$|[>|]|#{1,6}[ \t]|(?:[-*+]|\d+[.)])[ \t])))/.source;
// The one that starts first wins, so a comment can hold a backtick, and code can hold the mark of a comment.
const INLINE = new RegExp([
  /\\[\\[\]<`]/.source,
  `<!--${IN_PARAGRAPH}*?-->`,
  `${/(?<!`)(?<marks>`+)(?!`)/.source}${IN_PARAGRAPH}+?${/(?<!`)\k<marks>(?!`)/.source}`,
].join('|'), 'g');

/**
 * @param {string} part of a document
 * @returns {string} as many spaces, with its line ends
 */
const blank = (part) => part.replace(/[^\n]/g, ' ');

/**
 * @param {string[]} match of a pattern that captures in one of its groups
 * @returns {string} what it captured
 */
export function capturedIn(match) {
  const [, captured] = match.filter((group) => group !== undefined);
  return captured;
}

/**
 * @param {string} content of a line inside a block of code
 * @param {string} marks of the block
 * @returns {string | null} what follows the marks of the line; null when it has none that could end the block
 */
function afterMarks(content, marks) {
  const fence = LINE_IN_FENCE.exec(content)?.groups;
  return fence?.marks.startsWith(marks) ? fence.rest.trim() : null;
}

/**
 * @param {string} content of a line inside a block
 * @param {string} [marks] of the block
 * @returns {boolean} whether the block ends there
 */
const isEnd = (content, marks) => (marks === undefined ? content.includes('-->') : afterMarks(content, marks) === '');

/**
 * @param {string[]} lines of a document
 * @param {number} first the index of one of them
 * @returns {Block | null} the block that starts there
 */
function blockAt(lines, first) {
  const marks = FENCE.exec(lines[first])?.groups?.marks;
  if (marks === undefined && !COMMENT.test(lines[first])) {
    return null;
  }
  const inside = lines.slice(first + 1).findIndex((content) => isEnd(content, marks));
  return inside === -1
    ? { first, last: lines.length - 1, hasEnd: false, marks }
    : { first, last: first + 1 + inside, hasEnd: true, marks };
}

/**
 * @param {string[]} lines of a document
 * @returns {Block[]}
 */
function blocksOf(lines) {
  /** @type {Block[]} */
  const blocks = [];
  let index = 0;
  while (index < lines.length) {
    const block = blockAt(lines, index);
    if (block !== null) {
      blocks.push(block);
    }
    index = (block?.last ?? index) + 1;
  }
  return blocks;
}

/**
 * @param {string[]} lines of a document
 * @param {Block[]} blocks its blocks
 * @returns {string[]} the lines without them; what follows a comment on its last line is left
 */
function withoutBlocks(lines, blocks) {
  const shown = [...lines];
  for (const { first, last, hasEnd, marks } of blocks) {
    shown.fill('', first, last + 1);
    if (hasEnd && marks === undefined) {
      shown[last] = lines[last].replace(TO_COMMENT_END, blank);
    }
  }
  return shown;
}

/**
 * @param {string[]} above the lines above a block of code, without the blocks before it
 * @returns {boolean} whether one of them starts a block of HTML, which goes on until a blank line
 */
function isInHtml(above) {
  const lastBlank = above.findLastIndex((content) => content.trim() === '');
  return above.slice(lastBlank + 1).some((content) => HTML.test(content));
}

/**
 * @param {number} index of a line
 * @param {string} message
 * @returns {Problem}
 */
const problemAt = (index, message) => ({ line: index + 1, message });

/**
 * @param {Block} block
 * @param {string[]} lines of its document
 * @param {string[]} shown those lines without its blocks
 * @returns {Problem[]}
 */
function problemsOf({ first, last, hasEnd, marks }, lines, shown) {
  if (marks === undefined) {
    return hasEnd ? [] : [problemAt(first, 'this comment never ends')];
  }
  const nested = `this code fence is inside the one of line ${first + 1}, which needs more marks`;
  return [
    ...(hasEnd ? [] : [problemAt(first, 'this code fence never ends')]),
    ...(isInHtml(shown.slice(0, first)) ? [problemAt(first, 'this code fence needs a blank line after the tag above it')] : []),
    ...lines.slice(first + 1, last)
      .flatMap((content, inside) => (afterMarks(content, marks) ? [problemAt(first + 1 + inside, nested)] : [])),
  ];
}

/**
 * Blanks the blocks of code between fences, and the comments that start a line and go on in the next ones.
 * @param {string} text of a document, with line feeds only
 * @returns {{ text: string, problems: Problem[] }} a problem for each block that hides more, or less, than its
 *   author meant
 */
export function hideBlocks(text) {
  const lines = text.split('\n');
  const blocks = blocksOf(lines);
  const shown = withoutBlocks(lines, blocks);
  return { text: shown.join('\n'), problems: blocks.flatMap((block) => problemsOf(block, lines, shown)) };
}

/**
 * Blanks the inline code and the comments of the paragraphs, and the escaped characters that would start one of
 * them or a link.
 * @param {string} text of a document without its blocks
 * @returns {string}
 */
export function hideInline(text) {
  return text.replace(INLINE, blank);
}
