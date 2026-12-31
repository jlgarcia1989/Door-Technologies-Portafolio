// Tooling tests of the rules of the link check (design D9 of ci-pipeline), with a negative control for each one.
// They prove a gate, so they carry no trace tag.

import test from 'node:test';
import assert from 'node:assert/strict';
import { checkLinks } from './link-rules.mjs';

const GUIDE = '# The guide\n\n## First step\n\n<a id="detail"></a>\n';

/**
 * @param {Record<string, string>} texts of files, by their paths
 * @returns {import('./link-rules.mjs').GateResult}
 */
function check(texts) {
  return checkLinks({ files: Object.keys(texts), read: (file) => texts[file] ?? null });
}

/**
 * @param {string} target of the only link of docs/index.md
 * @returns {string[]} what is wrong with it
 */
function failuresOf(target) {
  return check({
    'README.md': '# The shop\n',
    'assets/icons/a.svg': '',
    'docs/index.md': `# Index\n\n[a](${target})\n`,
    'docs/guide.md': GUIDE,
    'docs/img/a b.png': '',
    'src/shop.js': '# no heading\n',
  }).failures;
}

test('a repository whose links all name something passes, and the check says what it read', () => {
  assert.deepEqual(check({
    'README.md': '[a](docs/guide.md) [b](https://example.com) ![c](logo.png)\n',
    'docs/guide.md': '# Guide\n\n[a](../README.md) [b](#guide) [c](mailto:shop@example.com) [d](//example.com/x)\n',
    'logo.png': '',
    'src/shop.js': '// [a](missing.md)\n',
    'src/shop.mdx': '[a](missing.md)\n',
    'bin/cmd': '[a](missing.md)\n',
  }), {
    notes: [
      'documents: 2, links to the repository: 4, of them to a heading or an id: 1',
      'addresses outside the repository, which the check does not request: 3',
    ],
    failures: [],
  });
});

for (const [name, target] of [
  ['a file of the same folder', 'guide.md'],
  ['a file of another folder', '../src/shop.js'],
  ['a file from the root of the repository', '/docs/guide.md'],
  ['a file with an encoded space', 'img/a%20b.png'],
  ['a file with a space', '<img/a b.png>'],
  ['a file with a query', 'guide.md?plain=1'],
  ['a folder', 'img'],
  ['a folder with a slash', '../docs/img/'],
  ['a folder that holds only folders', '../assets'],
  ['its own folder', '.'],
  ['the root of the repository', '..'],
  ['the root of the repository with a slash', '/'],
  ['a heading of the same document', '#index'],
  ['a heading of another document', 'guide.md#first-step'],
  ['a heading of its own document by its path', './index.md#index'],
  ['a heading with an encoded letter', 'guide.md#first%2Dstep'],
  ['an id', '/docs/guide.md#detail'],
]) {
  test(`this link passes: ${name}`, () => {
    assert.deepEqual(failuresOf(target), []);
  });
}

for (const [name, target, problem] of [
  ['a missing file', 'gone.md', 'git tracks no docs/gone.md'],
  ['a missing folder', '../gone/', 'git tracks no gone/'],
  ['a missing file from the root', '/guide.md', 'git tracks no guide.md'],
  ['a missing file with a colon in its name', 'img/a:b.png', 'git tracks no docs/img/a:b.png'],
  ['a missing file whose name starts with two dots', '/..guide.md', 'git tracks no ..guide.md'],
  ['a file in another letter case', 'Guide.md', 'git tracks no docs/Guide.md, only docs/guide.md'],
  ['a file in small letters', '../readme.md', 'git tracks no readme.md, only README.md'],
  ['a folder in another letter case', 'IMG/', 'git tracks no docs/IMG/, only docs/img'],
  ['a file with a slash at its end', 'guide.md/', 'git tracks no docs/guide.md/, only docs/guide.md'],
  ['a path outside the repository', '../../other/README.md', 'it points outside the repository'],
  ['the folder of the repository', '../..', 'it points outside the repository'],
  ['a missing heading', 'guide.md#second-step', 'docs/guide.md has no heading or id second-step'],
  ['a missing heading of the same document', '#guide', 'docs/index.md has no heading or id guide'],
  ['a fragment with another hash', 'guide.md#detail#more', 'docs/guide.md has no heading or id detail#more'],
  ['a heading in another letter case', 'guide.md#First-Step', 'docs/guide.md has no heading or id First-Step'],
  ['a line of a file that is no document', '../src/shop.js#L1', 'src/shop.js has no heading or id L1'],
  ['a heading of a file that is no document', '../src/shop.js#no-heading', 'src/shop.js has no heading or id no-heading'],
  ['a heading of a folder', '..#the-shop', '. has no heading or id the-shop'],
  ['no target', '', 'it has no target'],
  ['only a hash', '#', 'it has no target'],
  ['a file of a machine', 'file:///c:/shop/README.md', 'GitHub links no address of this kind'],
  ['a drive', 'C:/shop/README.md', 'GitHub links no address of this kind'],
  ['a script', 'javascript:history.back', 'GitHub links no address of this kind'],
  ['a wrong percent sign', 'guide%.md', 'a percent sign in it encodes nothing'],
  ['a wrong percent sign in its fragment', 'guide.md#100%', 'a percent sign in it encodes nothing'],
]) {
  test(`this link fails: ${name}`, () => {
    assert.deepEqual(failuresOf(target), [`docs/index.md:3: "${target}": ${problem}`]);
  });
}

test('an address outside the repository is not judged, not even one that decodes to nothing', () => {
  for (const target of ['https://example.com/%E9', 'HTTP://example.com/100%', 'mailto:100%@example.com', '//example.com/%']) {
    assert.deepEqual(failuresOf(target), [], target);
  }
});

test('a document that nobody changed fails when the target of its link moves, and so does its link to a heading that changes', () => {
  const index = '[a](guide.md)\n[b](guide.md#first-step)\n';
  assert.deepEqual(check({ 'index.md': index, 'guide.md': GUIDE }).failures, []);
  assert.deepEqual(check({ 'index.md': index, 'docs/guide.md': GUIDE }).failures, [
    'index.md:1: "guide.md": git tracks no guide.md',
    'index.md:2: "guide.md#first-step": git tracks no guide.md',
  ]);
  assert.deepEqual(check({ 'index.md': index, 'guide.md': '# The guide\n\n## Step one\n' }).failures, [
    'index.md:2: "guide.md#first-step": guide.md has no heading or id first-step',
  ]);
});

test('a link in code or in a comment is not judged, and a heading in them has no anchor', () => {
  assert.deepEqual(check({
    'README.md': '`[a](gone.md)`\n\n```md\n[b](gone.md)\n## Example\n```\n\n<!--\n[c](gone.md)\n-->\n\n[d](#example)\n',
  }).failures, ['README.md:12: "#example": README.md has no heading or id example']);
});

test('a block that hides text fails, with its document and its line', () => {
  assert.deepEqual(check({ 'README.md': 'text\n\n```\n[a](gone.md)\n', 'docs/a.MD': '<!-- note\n' }).failures, [
    'README.md:3: this code fence never ends',
    'docs/a.MD:1: this comment never ends',
  ]);
});

test('what looks like a link and is none fails, with its document and its line', () => {
  assert.deepEqual(check({ 'README.md': 'text\n\n[a](my file.md) [b][c]\n', 'my file.md': '# Mine\n' }).failures, [
    'README.md:3: "(my file.md)": GitHub shows this as text, because no link has such a target',
    'README.md:3: "[c]": GitHub shows this as text, because the document defines no such label',
  ]);
});

test('every problem of every document is told, in the order of the files and of their lines', () => {
  assert.deepEqual(check({
    'a.md': '[a](gone.md)\n\n[b](a.md) [c](gone.md)\n\n```\n', 'b.md': '![d](gone.png)\n',
  }).failures, [
    'a.md:1: "gone.md": git tracks no gone.md',
    'a.md:3: "gone.md": git tracks no gone.md',
    'a.md:5: this code fence never ends',
    'b.md:1: "gone.png": git tracks no gone.png',
  ]);
});
