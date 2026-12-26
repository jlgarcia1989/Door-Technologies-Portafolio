// Tooling tests of the lines that hold code (design D4 of ci-pipeline). They prove a gate, so they carry
// no trace tag.

import test from 'node:test';
import assert from 'node:assert/strict';
import { codeLines, pageCodeLines } from './code-lines.mjs';

/** @param {...string} lines @returns {string} */
const text = (...lines) => `${lines.join('\n')}\n`;

test('a line of JavaScript holds code unless it is blank or a comment', () => {
  assert.deepEqual([...codeLines(text(
    '/**',
    ' * What it does.',
    ' */',
    'export function price() { // in pesos',
    '',
    '  // a note',
    '  /* here */ const files = "a/**/b";',
    '\t',
    '}',
  ))], [4, 7, 9]);
});

test('an opening of a comment inside a template literal hides the code below it only up to the next end of one', () => {
  // As a comment it would be an error of syntax, so without an end it is text.
  assert.deepEqual([...codeLines(text('const glob = `', '/*`;', 'send();'))], [1, 2, 3]);
  assert.deepEqual([...codeLines(text('/* a note', 'on two lines */', 'const glob = `', '/* one */ /*`;', 'send();'))], [3, 4, 5]);
  assert.deepEqual([...codeLines(text('const glob = `', '/*`;', 'send();', '/* a note */', 'send();'))], [1, 5]);
});

test('a file without code has no line of code', () => {
  assert.deepEqual([...codeLines('')], []);
  assert.deepEqual([...codeLines(text('// only a comment'))], []);
});

/** @type {[string, string[], number[]][]} */
const PAGES = [
  ['an inline script, with its two tags', ['<p>', '<script>', 'let a;', '', '</script>', '<p>'], [2, 3, 5]],
  ['a script with comments, one of them before its end tag', ['<script>', '// a note', 'let a; // now', '/* one', ' * two */', '// </script>', '<p>'], [1, 3, 6]],
  ['a module, in capitals and with its tag on two lines', ['<SCRIPT type="module"', '  defer>let a;', '</SCRIPT >', '<p>'], [1, 2, 3]],
  ['a script on one line', ['<p><script>let a;</script><p>', '<p>'], [1]],
  ['two scripts', ['<script>a</script>', '<p>', '<script>', 'b</script>'], [1, 3, 4]],
  ['a script that no tag ends', ['<p>', '<script>', 'let a;'], [2, 3, 4]],
  ['a script that names another tag', ['<script>', 'x = "</scripts>";', 'let a;', '</script>', '<p>'], [1, 2, 3, 4]],
  ['a script after a comment with an external one', ['<!-- <script src="old.js"> -->', '<script>', 'let a;', '</script>'], [2, 3, 4]],
  ['an external script', ['<script src="js/main.js"></script>', '<script defer', ' SRC = x.js></script>'], []],
  ['a script whose data attribute is called src', ['<script data-src="x.js">', 'let a;', '</script>'], [1, 2, 3]],
  ['JSON for search engines, and other JSON', ['<script type="application/ld+json">', '{}', '</script>', "<script type='application/json'>", '{}', '</script>', '<script type=application/json>{}</script>'], []],
  ['a type that is no JSON', ['<script type="application/jsonp">', 'let a;', '</script>'], [1, 2, 3]],
  ['an element whose name starts with script', ['<script-player>', '<p>', '</script-player>'], []],
  ['event handlers', ['<button onclick="move(1)">', '<img', 'ONERROR = hide()', '>', '<p>on time</p>', '<p data-on="x">', '<p data-onclick="x">'], [1, 3]],
  ['event handlers without a space before them', ['<svg/onload=draw()>', '<img src="x"onerror="hide()">', "<img src='x'onerror='hide()'>"], [1, 2, 3]],
  ['event handlers on several lines', ['<p onclick="', '  move(\'1\');', '">', '<p>', "<p onclick = 'move(", "  1)'>", '<p>'], [1, 2, 3, 5, 6]],
  ['an event handler whose quote nothing ends', ['<p>', '<p onclick="move()>', '<p>'], [2, 3, 4]],
  ['a javascript: URL', ['<a href="javascript:move()">', "<a href = ' JavaScript:move()'>", '<p>JavaScript: the language</p>'], [1, 2]],
  ['javascript: URLs on several lines', ['<a href="', '  javascript:move(', '1)">', '<p>', "<a href='javascript:", "move()'>", '<p>', '<a href=javascript:move()>', '<p>'], [1, 2, 3, 5, 6, 8]],
];

for (const [name, lines, expected] of PAGES) {
  test(`the code of a page: ${name}`, () => {
    assert.deepEqual([...pageCodeLines(text(...lines))].sort((one, other) => one - other), expected);
  });
}
