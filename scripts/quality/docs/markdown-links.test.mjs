// Tooling tests of the links that the link check finds in a Markdown document (design D9 of ci-pipeline). GitHub's
// own rendering of each text, read from its API on 2026-12-24, has the same targets, and shows as text what the
// check reports, unless the case says so. They prove a gate, so they carry no trace tag.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readLinks } from './markdown-links.mjs';

/**
 * @param {string} text
 * @returns {string[]} the targets of its links
 */
const targetsOf = (text) => readLinks(text).links.map(({ target }) => target);

for (const [name, text, targets] of /** @type {[string, string, string[]][]} */ ([
  ['a link', 'See [the guide](docs/guide.md).', ['docs/guide.md']],
  ['an image', '![a](b.png)', ['b.png']],
  ['an image inside a link', '[![a](b.png)](c.md)', ['b.png', 'c.md']],
  ['a title in double quotes', '[a](b.md "t (u")', ['b.md']],
  ['a title in single quotes', "[a](b.md 't')", ['b.md']],
  ['a title in parentheses', '[a](b.md (t))', ['b.md']],
  ['a title with an escaped quote', '[a](b.md "t \\" u")', ['b.md']],
  ['a title on the next line', '[a](b.md\n"t")', ['b.md']],
  ['a target in angle brackets', '[a](<b c.md>)', ['b c.md']],
  ['spaces around the target', '[a]( b.md )', ['b.md']],
  ['a target on the next line', '[a](\n  b.md)', ['b.md']],
  ['parentheses in the target', '[a](b(1).md)', ['b(1).md']],
  ['an escaped parenthesis in the target', '[a](b\\(1.md)', ['b(1.md']],
  ['other escaped characters in the target', '[a](b\\_\\@\\~c\\d.md)', ['b_@~c\\d.md']],
  ['an empty target', '[a]()', ['']],
  ['an empty target in angle brackets', '[a](<>)', ['']],
  ['text over two lines', '[a\nb](c.md)', ['c.md']],
  ['brackets in the text', '[a [b] c](d.md)', ['d.md']],
  ['code in the text', '[`]` a](b.md)', ['b.md']],
  ['a link in a row, a quote, an item and a heading', '| [a](b.md) | [c](d.md) |\n> [e](f.md)\n- [g](h.md)\n# [i](j.md)', ['b.md', 'd.md', 'f.md', 'h.md', 'j.md']],
  ['a reference', '[a][the r]\n\n[the r]: b.md  ', ['b.md']],
  ['a reference with a title', '[r]\n\n[r]: <b c.md> "t"', ['b c.md']],
  ['a reference with its target on the next line', '[r]\n\n[r]:\n  b.md', ['b.md']],
  ['a reference in an item', '- [r]\n\n  [r]: b.md', ['b.md']],
  ['an HTML link', 'a <a href="b.md">c</a>', ['b.md']],
  ['an HTML link with an empty target', 'a <a href="">c</a>', ['']],
  ['an HTML link in single quotes', "a <a href='b.md'>c</a>", ['b.md']],
  ['an HTML link without quotes', 'a <a href=b.md>c</a>', ['b.md']],
  ['an HTML link in capitals', 'a <A HREF = "b.md">c</A>', ['b.md']],
  ['an HTML link over two lines', 'a <a class="k"\nhref="b.md">c</a>', ['b.md']],
  ['an HTML image with another source', '<img data-src="c.png" src="b.png">', ['b.png']],
  ['an address', '[a](https://example.com/x_(y)#z)', ['https://example.com/x_(y)#z']],
])) {
  test(`the check finds the target of ${name}`, () => {
    assert.deepEqual(targetsOf(text), targets);
  });
}

for (const [name, text] of [
  ['a space before the target', '[a] (b.md)'],
  ['a space in the target', '[a](b c.md)'],
  ['a target after a blank line', '[a](\n\nb.md)'],
  ['an angle bracket without its pair', '[a](<b.md)'],
  ['an escaped bracket', '[a\\](b.md)'],
  ['a link in inline code', '`[a](b.md)` ``[c](d.md) ` ``'],
  ['a link in a comment', 'a <!-- [b](c.md) <a href="d.md"> -->'],
  ['a definition with more words', '[a]: b is a word'],
  ['a definition after a word', '[r]\n\na [r]: b.md'],
  ['a definition with an angle bracket without its pair', '[r]\n\n[r]: <b.md'],
  ['a footnote', 'a[^1]\n\n[^1]: b.md'],
  ['another tag', '<abbr href="b.md">a</abbr> <imgs src="b.png">'],
  ['a tag in inline code', '`<a href="b.md">`'],
  ['a tag without a target', '<a id="b">a</a> <a data-href="b.md">a</a>'],
]) {
  test(`this is no link: ${name}`, () => {
    assert.deepEqual(targetsOf(text), []);
  });
}

// GitHub shows no link here, or no link with this target.
for (const [name, text, targets] of /** @type {[string, string, string[]][]} */ ([
  ['a link around another one', '[a [b](c.md) d](e.md)', ['c.md', 'e.md']],
  ['a target without its opening bracket', 'a](b.md)', ['b.md']],
  ['a definition that nobody uses', '[r]: b.md', ['b.md']],
  ['a link in an indented block of code', 'a\n\n    [b](c.md)', ['c.md']],
  ['a link in an HTML block', '<div>\n[a](b.md)\n</div>', ['b.md']],
])) {
  test(`the check judges all the same: ${name}`, () => {
    assert.deepEqual(targetsOf(text), targets);
  });
}

const NO_TARGET = 'GitHub shows this as text, because no link has such a target';
const NO_LABEL = 'GitHub shows this as text, because the document defines no such label';
for (const [name, text, shown, reason] of [
  ['a space in the target', '[a](b c.md)', '(b c.md)', NO_TARGET],
  ['a space in the target of an image', '![a](b c.png)', '(b c.png)', NO_TARGET],
  ['a space in the target of a link around an image', '[![a](b.png)](c d.md)', '(c d.md)', NO_TARGET],
  ['a title without its quotes', '[a](b.md the title)', '(b.md the title)', NO_TARGET],
  ['an angle bracket without its pair in the target', '[a](<b.md)', '(<b.md)', NO_TARGET],
  ['a target that never ends', '[a](b.md\n\nc)', '(b.md', NO_TARGET],
  ['a target after an empty line', '[a](\n\nb.md)', '(', NO_TARGET],
  ['code in the target', '[a](b `c`.md)', '(b `c`.md)', NO_TARGET],
  ['a label that nothing defines', '[a][b]', '[b]', NO_LABEL],
  ['a label that nothing defines, after an image', '![a][b]', '[b]', NO_LABEL],
  ['a label over two lines that nothing defines', '[a][b\n  c]', '[b c]', NO_LABEL],
  ['a text that is no label', '[a][]', '[a][]', NO_LABEL],
  ['a text whose own label is another one', '[a][b]\n\n[a]: c.md', '[b]', NO_LABEL],
  ['a label whose definition has more words', '[a][b]\n\n[b]: c d.md', '[b]', NO_LABEL],
  ['a label of code that nothing defines', '[a][`c`]\n\n[`b`]: d.md', '[`c`]', NO_LABEL],
  ['a label with an escaped bracket that nothing defines', '[a][b\\]c]\n\n[b\\]d]: e.md', '[b\\]c]', NO_LABEL],
  ['a blank label', '[a][ ]', '[ ]', NO_LABEL],
]) {
  test(`this looks like a link, and is none: ${name}`, () => {
    assert.deepEqual(readLinks(text).problems, [{ line: 1, message: `"${shown}": ${reason}` }]);
  });
}

for (const [name, text, targets] of /** @type {[string, string, string[]][]} */ ([
  ['a label in other letters and spaces', '[a][ The\n É]\n\n[the   é ]: b.md', ['b.md']],
  ['a text that is its own label', '[a][]\n\n[a]: b.md', ['b.md']],
  ['a label of code', '[a][`b`] [`c`][]\n\n[`b`]: d.md\n[`c`]: e.md', ['d.md', 'e.md']],
  ['a label with an escaped bracket', '[a][b\\]c]\n\n[b\\]c]: d.md', ['d.md']],
  ['a label that a quote or an item defines', '[a][b] [c][d]\n\n> [b]: e.md\n\n- [d]: f.md', ['e.md', 'f.md']],
  ['an image with a label around it', '[![a](b.png)][c]\n\n[c]: d.md', ['b.png', 'd.md']],
  ['a link after a text in brackets', '[a][b](c.md)', ['c.md']],
  ['a title that looks like another target', '[a](b.md "](c d)")', ['b.md']],
  ['texts in brackets', '[a] and [b] [c]\n- [x] d\n- [ ] e[][]', []],
  ['an escaped bracket', '[a\\](b c) [d]\\[e]', []],
  ['footnotes', 'a[^1][^2]\n\n[^1]: b\n[^2]: c', []],
  ['code and a comment', '`[a](b c.md)` `[a][b]` <!-- [a][b] [a](b c.md) -->', []],
])) {
  test(`nothing here only looks like a link: ${name}`, () => {
    const { links, problems } = readLinks(text);
    assert.deepEqual({ targets: links.map(({ target }) => target), problems }, { targets, problems: [] });
  });
}

test('what only looks like a link comes in the order of the text, each with its line', () => {
  assert.deepEqual(readLinks('[a](b.md)\n[c][d] [e](f g.md)\n\n[h][] [i][j]').problems, [
    { line: 2, message: `"[d]": ${NO_LABEL}` },
    { line: 2, message: `"(f g.md)": ${NO_TARGET}` },
    { line: 4, message: `"[h][]": ${NO_LABEL}` },
    { line: 4, message: `"[j]": ${NO_LABEL}` },
  ]);
});

test('the links come in the order of the text, each with its line', () => {
  assert.deepEqual(readLinks('[a](b.md) <a href="c.md">d</a>\n\n[r]: e.md\n`[x](y.md)`\n![f](g.png) [h\ni](j.md) [r]').links, [
    { line: 1, target: 'b.md' },
    { line: 1, target: 'c.md' },
    { line: 3, target: 'e.md' },
    { line: 5, target: 'g.png' },
    { line: 6, target: 'j.md' },
  ]);
});
