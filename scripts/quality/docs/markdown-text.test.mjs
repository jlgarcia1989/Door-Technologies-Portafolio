// Tooling tests of the parts of a Markdown document that hold no link and no heading (design D9 of ci-pipeline).
// GitHub's own rendering of each text, read from its API on 2026-12-24, shows what the case leaves and nothing
// else, unless the case says so. They prove a gate, so they carry no trace tag.

import test from 'node:test';
import assert from 'node:assert/strict';
import { hideBlocks, hideInline } from './markdown-text.mjs';

/**
 * @param {string[]} lines of a document without a problem
 * @returns {string[]} those that hold something once its blocks are hidden
 */
function linesLeft(lines) {
  const { text, problems } = hideBlocks(lines.join('\n'));
  assert.deepEqual(problems, []);
  return text.split('\n').filter((line) => line.trim() !== '');
}

test('a hidden block leaves its lines without a text, so every other line keeps its number', () => {
  assert.deepEqual(hideBlocks('one\n```js\ncode\n```\nfive\n<!--\nnote\n-->\nnine\n'), {
    text: 'one\n\n\n\nfive\n\n\n   \nnine\n', problems: [],
  });
});

test('what follows a comment on its last line is left, and keeps its position', () => {
  assert.deepEqual(hideBlocks('<!-- a\nb --> <a href="c.md">d</a> --> e\nf'), {
    text: '\n      <a href="c.md">d</a> --> e\nf', problems: [],
  });
});

for (const [name, lines] of /** @type {[string, string[]][]} */ ([
  ['of tildes', ['~~~', 'code', '~~~', 'text']],
  ['with a language', ['```js', 'code', '```', 'text']],
  ['right after a paragraph', ['text', '```', 'code', '```']],
  ['with a longer end', ['```', 'code', '`````', 'text']],
  ['with spaces after its end', ['```', 'code', '```  ', 'text']],
  ['that shows a shorter fence', ['````md', '```js', 'code', '```', '````', 'text']],
  ['that shows a fence of the other kind', ['```', '~~~ js', 'code', '```', 'text']],
  ['that shows an item with a fence', ['```', '- ```', 'code', '```', 'text']],
  ['that shows a comment', ['```', '<!--', '```', 'text']],
  ['in an item', ['  ```', '  code', '  ```', 'text']],
  ['that starts an item', ['- ```', '  code', '  ```', 'text']],
  ['that starts a numbered item', ['12. ```', '    code', '    ```', 'text']],
  ['that starts an item of an item', ['- 1) ~~~', '     code', '     ~~~', 'text']],
  ['that starts an item with other marks', ['* + ```', '    code', '    ```', 'text']],
  ['that starts an item, with tabs', ['-\t```', '\tcode', '\t```', 'text']],
  ['in a quote', ['> ```', '> code', '> ```', 'text']],
])) {
  test(`a block of code is hidden: one ${name}`, () => {
    assert.deepEqual(linesLeft(lines), ['text']);
  });
}

for (const [name, lines] of /** @type {[string, string[]][]} */ ([
  ['two backticks', ['``', 'text', '``']],
  ['two tildes', ['~~text~~', 'text']],
  ['backticks right after a hyphen', ['-```js', 'text']],
  ['backticks with another one after them', ['``` a ` b', 'text', '``` c ` d']],
  ['backticks after a word', ['see ```', 'text', 'see ```']],
  ['a comment on one line', ['<!-- note -->', 'text']],
  ['a comment after a word', ['see <!--', 'text', '-->']],
  ['a comment in an indented block of code', ['    <!--', 'text', '    -->']],
])) {
  test(`these start no block: ${name}`, () => {
    assert.deepEqual(linesLeft(lines), lines);
  });
}

for (const [name, lines] of /** @type {[string, string[]][]} */ ([
  ['with blank lines', ['<!--', 'note', '', 'note', '-->', 'text']],
  ['with a fence that has no end', ['<!-- note', '```', '-->', 'text']],
  ['after spaces', ['   <!--', '    note', '-->', 'text']],
])) {
  test(`a comment that starts a line is hidden: one ${name}`, () => {
    assert.deepEqual(linesLeft(lines), ['text']);
  });
}

test('a block without an end hides the rest of the document', () => {
  assert.equal(hideBlocks('a\n```\nb\nc').text, 'a\n\n\n');
  assert.equal(hideBlocks('a\n<!-- b\nc').text, 'a\n\n');
});

test('a line separator of Unicode ends no line', () => {
  const lines = ['<!-- a\u2028b --> c', '``` d\u2028` e', '<!--', 'f\u2028g --> h'];
  assert.deepEqual(hideBlocks(lines.join('\n')), { text: [lines[0], lines[1], '', '        h'].join('\n'), problems: [] });
  assert.deepEqual(hideBlocks('```\n```\u2028a\n```').problems.map(({ line }) => line), [2]);
});

for (const [name, lines, line, message] of /** @type {[string, string[], number, string][]} */ ([
  ['a fence without an end', ['text', '```js', 'code'], 2, 'this code fence never ends'],
  ['a fence whose end is shorter', ['````', 'code', '```'], 1, 'this code fence never ends'],
  ['a fence whose end is of the other kind', ['~~~', 'code', '```'], 1, 'this code fence never ends'],
  ['a fence whose end has a marker', ['- ```', 'code', '- ```'], 1, 'this code fence never ends'],
  ['a comment without an end', ['text', '', '<!-- note', '```', '```'], 3, 'this comment never ends'],
  ['a fence inside another of its length', ['```md', 'code', '```js', 'code', '```'], 3, 'this code fence is inside the one of line 1, which needs more marks'],
  ['a longer fence inside another', ['~~~', '~~~~ js', '~~~~'], 2, 'this code fence is inside the one of line 1, which needs more marks'],
])) {
  test(`a block that hides more or less than its author meant is a problem: ${name}`, () => {
    assert.deepEqual(hideBlocks(lines.join('\n')).problems, [{ line, message }]);
  });
}

for (const [name, lines, line] of /** @type {[string, string[], number][]} */ ([
  ['a line that holds only a tag', ['<Step-2>', '```md', 'code', '```', '</Step-2>'], 2],
  ['the end of a tag', ['</div>', '~~~', 'code', '~~~'], 2],
  ['a tag of a block, with more after it', ['<details><summary>text</summary>', '```', 'code', '```'], 2],
  ['a tag of a block that goes on in the next line', ['<p', 'align="center">', '```', 'code', '```'], 3],
  ['a tag and a line of text', ['<details>', 'text', '```', 'code', '```'], 3],
  ['a tag in an item', ['- <br/> ', '  ```', '  code', '  ```'], 2],
  ['a tag in a quote', ['> <img src="b.png">', '> ```', '> code', '> ```'], 2],
  ['a tag below text, where GitHub needs none', ['text', '<Good>', '```', 'code', '```'], 3],
])) {
  test(`a block of code needs a blank line after ${name}`, () => {
    assert.deepEqual(hideBlocks(lines.join('\n')).problems, [{ line, message: 'this code fence needs a blank line after the tag above it' }]);
  });
}

test('a block of code needs a blank line after each tag of a block, whatever comes after the tag', () => {
  const tags = [
    'details', 'summary', 'div', 'p', 'center', 'blockquote', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'dl', 'li', 'dt', 'dd',
    'table', 'thead', 'tbody', 'tr', 'th', 'td',
  ];
  const allowed = tags.filter((tag) => hideBlocks(`<${tag} class="a">text\n\`\`\`\ncode\n\`\`\``).problems.length === 0);
  assert.deepEqual(allowed, []);
});

for (const [name, lines, left] of /** @type {[string, string[], string[]][]} */ ([
  ['the text of an item, with tabs', ['- a', '\t```', '\tcode', '\t```'], ['- a']],
  ['an inline tag with its end', ['<a id="b"></a>', '```', 'code', '```'], ['<a id="b"></a>']],
  ['a tag with a name that only starts like a block', ['<pre-b>a</pre-b>', '```', 'code', '```'], ['<pre-b>a</pre-b>']],
  ['a name in angle brackets, with more after it', ['<folder>/', '```', 'code', '```'], ['<folder>/']],
  ['an address in angle brackets', ['<https://example.com>', '```', 'code', '```'], ['<https://example.com>']],
  ['a tag after a word', ['a <br>', '```', 'code', '```'], ['a <br>']],
  ['a comment', ['<!-- note -->', '```', 'code', '```'], ['<!-- note -->']],
  ['a tag and a blank line', ['a', '', '<Good>', ' ', '```', 'code', '```', '', '</Good>'], ['a', '<Good>', '</Good>']],
  ['a block of code that holds a tag', ['```', '<div>', '```', '```js', 'code', '```'], []],
])) {
  test(`a block of code needs no blank line after ${name}`, () => {
    assert.deepEqual(linesLeft(lines), left);
  });
}

/**
 * @param {string} text
 * @returns {string} what is left once its inline code, comments and escaped marks are blank, with one space
 *   for several
 */
function inlineLeft(text) {
  const left = hideInline(text);
  assert.equal(left.length, text.length, 'every character keeps its position');
  assert.equal(left.split('\n').length, text.split('\n').length, 'every line keeps its number');
  return left.replace(/ +/g, ' ').trim();
}

for (const [name, text, left] of [
  ['inline code', 'a `b` c', 'a c'],
  ['code with a backtick inside', 'a ``b ` c`` d', 'a d'],
  ['code with two backticks inside', 'a `b``c` d', 'a d'],
  ['code over two lines of a paragraph', 'a `b\nc` d', 'a \n d'],
  ['code that ends with a backslash', '`a\\` b `c`', 'b'],
  ['an escaped backtick, which starts no code', '\\`a b` c', 'a b` c'],
  ['a backtick without its pair', 'a `` b ` c', 'a `` b ` c'],
  ['a pair of backticks in two paragraphs', 'a ` b\n\nc ` d', 'a ` b\n\nc ` d'],
  ['a pair of backticks in two paragraphs with a space between them', 'a ` b\n \t\nc ` d', 'a ` b\n \t\nc ` d'],
  ['a pair of backticks in two items', '- a ` b\n- c ` d', '- a ` b\n- c ` d'],
  ['a pair of backticks in two numbered items', '1. a ` b\n2. c ` d', '1. a ` b\n2. c ` d'],
  ['a pair of backticks in two items numbered in another way', '1) a ` b\n  2) c ` d', '1) a ` b\n 2) c ` d'],
  ['a pair of backticks in a heading and its text', '# a ` b\nc\n## d ` e', '# a ` b\nc\n## d ` e'],
  ['a pair of backticks in a paragraph and a quote', 'a ` b\n> c ` d', 'a ` b\n> c ` d'],
  ['a pair of backticks in two rows', '| a |\n| - |\n| b ` c |\n| d ` e |', '| a |\n| - |\n| b ` c |\n| d ` e |'],
  ['code that goes on after a hyphen or a hash', 'a `b\n-c\n#d` e', 'a \n \n e'],
  ['a comment', 'a <!-- b --> c', 'a c'],
  ['a comment over two lines', 'a <!-- b\nc --> d', 'a \n d'],
  ['two comments', '<!-- a --> b <!-- c --> d', 'b d'],
  ['a comment without an end in its paragraph', 'a <!-- b\n\nc --> d', 'a <!-- b\n\nc --> d'],
  ['a comment mark in code', '`<!--` a `-->`', 'a'],
  ['a backtick in a comment', 'a <!-- ` --> b ` c', 'a b ` c'],
  ['escaped brackets', '\\[a\\](b)', 'a (b)'],
  ['an escaped backslash before a bracket', '[a\\\\](b)', '[a ](b)'],
  ['an escaped comment', '\\<!-- a -->', '!-- a -->'],
  ['any other escaped character', 'a\\_b\\(c', 'a\\_b\\(c'],
]) {
  test(`only what GitHub shows as text is left: ${name}`, () => {
    assert.equal(inlineLeft(text), left);
  });
}
