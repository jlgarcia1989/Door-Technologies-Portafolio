// Tooling tests of the links that the link check finds in a Markdown document (design D9 of ci-pipeline). GitHub's
// own rendering of each text, read from its API on 2026-12-24, has the same targets, unless the case says so. They
// prove a gate, so they carry no trace tag.

import test from 'node:test';
import assert from 'node:assert/strict';
import { linksOf } from './markdown-links.mjs';

/**
 * @param {string} text
 * @returns {string[]} the targets of its links
 */
const targetsOf = (text) => linksOf(text).map(({ target }) => target);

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

test('the links come in the order of the text, each with its line', () => {
  assert.deepEqual(linksOf('[a](b.md) <a href="c.md">d</a>\n\n[r]: e.md\n`[x](y.md)`\n![f](g.png) [h\ni](j.md) [r]'), [
    { line: 1, target: 'b.md' },
    { line: 1, target: 'c.md' },
    { line: 3, target: 'e.md' },
    { line: 5, target: 'g.png' },
    { line: 6, target: 'j.md' },
  ]);
});
