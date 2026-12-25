// Tooling tests of the anchors that a link can name in a Markdown document (design D9 of ci-pipeline). The
// headings are real ones, or forms whose text comes from GitHub's own rendering, both read from its API on
// 2026-12-24. They prove a gate, so they carry no trace tag.

import test from 'node:test';
import assert from 'node:assert/strict';
import { anchorsOf } from './markdown-anchors.mjs';

/**
 * @param {string} text
 * @returns {string[]}
 */
const listOf = (text) => [...anchorsOf(text)];

for (const [heading, anchor] of [
  ['1. Core principles', '1-core-principles'],
  ['Requirement: the "strict" check (A/B), C & D+E!', 'requirement-the-strict-check-ab-c--de'],
  ['Step 1 — Load the specification', 'step-1--load-the-specification'],
  ['🎯 Visión General del Proyecto', '-visión-general-del-proyecto'],
  ['🛠️ Stack Tecnológico', '\uFE0F-stack-tecnológico'],
  ['¿Qué hace?: ÁRBOL Ñandú', 'qué-hace-árbol-ñandú'],
  ['A name_with_underscores and a-hyphen', 'a-name_with_underscores-and-a-hyphen'],
  ['Declare `skip_specs` instead', 'declare-skip_specs-instead'],
  ['`new URL(input[, base])`', 'new-urlinput-base'],
  ['Contextual typing for `steps.<step_id>` objects', 'contextual-typing-for-stepsstep_id-objects'],
  ['``a ` _b_`` and `[c](d)`', 'a--_b_-and-cd'],
  ['`a` <sup>b</sup> `c`', 'a-b-c'],
  ['`a`` _b_ c`', 'a-_b_-c'],
  ['``a``` _b_`` c', 'a-_b_-c'],
  ['``_a_` b', 'a-b'],
  ['`_a_``b c', 'ab-c'],
  ['\\``_a_` b', '_a_-b'],
  ['The `` ` `` sign', 'the--sign'],
  ['` a `` _b_ ` c', 'a--_b_-c'],
  ['a ` b` `c ` `  `', 'a--b-c----'],
  ['a `  b  `', 'a--b-'],
  ['a _ b', 'a-_-b'],
  ['**a** *b* ~~c~~', 'a-b-c'],
  ["Event: 'open-file' _macOS_ __Experimental__", 'event-open-file-macos-experimental'],
  ['[Documentation](https://example.com/a) | [API reference](b.md#c "t")', 'documentation--api-reference'],
  ['Join us! [![Badge](https://example.com/b.png)](https://example.com/c)', 'join-us-'],
  ['![Logo](logo.png) Name', '-name'],
  ['[a] b [c][d]', 'a-b-cd'],
  ['a <sup>b</sup> <br> c', 'a-b--c'],
  ['a <change> b', 'a--b'],
  ['Clone the repository <!-- omit in toc -->', 'clone-the-repository-'],
  ['a &amp; b &lt;c&gt; &#169;', 'a--b-c-'],
  ['1\\. a\\_b \\*c\\*', '1-a_b-c'],
]) {
  test(`the anchor of a heading is the one that GitHub gives it: ${heading}`, () => {
    assert.deepEqual(listOf(`## ${heading}`), [anchor]);
  });
}

test('headings with the same anchor get a number, whatever their capitals', () => {
  assert.deepEqual(listOf('# Probes\n\n## Probes\n\ntext\n\n### probes\n\n## Checks'), ['probes', 'probes-1', 'probes-2', 'checks']);
});

for (const [name, text, anchors] of /** @type {[string, string, string[]][]} */ ([
  ['the six levels', '# a\n## b\n### c\n#### d\n##### e\n###### f', ['a', 'b', 'c', 'd', 'e', 'f']],
  ['spaces and tabs around it', '   ##\ta \t\n##  \t b', ['a', 'b']],
  ['hashes that close it', '## a ##\n## b #c\n## d#\n## e \t## \t', ['a', 'b-c', 'd', 'e']],
  ['no blank line around it', 'text\n## a\ntext', ['a']],
])) {
  test(`this is a heading: ${name}`, () => {
    assert.deepEqual(listOf(text), anchors);
  });
}

for (const [name, text] of [
  ['seven hashes', '####### a'],
  ['no space after the hashes', '#a'],
  ['hashes inside a line', 'a # b'],
  ['an indented block', '    # a'],
]) {
  test(`this is no heading: ${name}`, () => {
    assert.deepEqual(listOf(text), []);
  });
}

for (const [name, text] of [
  ['an underlined one', 'a\n===\n\nb\n---'],
  ['one in HTML', '<h2>a</h2>'],
  ['one in a quote', '> ## a'],
  ['one in an item', '- ## a'],
]) {
  test(`GitHub shows this heading, and the check does not know its anchor: ${name}`, () => {
    assert.deepEqual(listOf(text), []);
  });
}

test('an id or a name in a tag is an anchor, in small letters as GitHub writes it', () => {
  const text = '<A ID="One"></A> <a class="k" name=\'two\'>a</a>\n<div\nid = three name="four">\n\n## <a id="five"></a>Title';
  assert.deepEqual(listOf(text), ['title', 'one', 'two', 'three', 'four', 'five']);
});

for (const [name, text] of [
  ['in inline code', '`<a id="b">`'],
  ['in a comment', '<!-- <a id="b"></a> -->'],
  ['outside a tag', 'a id="b" < c id="d" >'],
  ['of another attribute', '<a data-id="b" class="id=c"></a>'],
]) {
  test(`this is no id: one ${name}`, () => {
    assert.deepEqual(listOf(text), []);
  });
}
