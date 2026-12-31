// The rules of the link check (design D9 of ci-pipeline): each link of a Markdown document names a file, a folder
// or a heading of the repository. An address outside it is counted, and nothing requests it.

import path from 'node:path';
import { anchorsOf } from './markdown-anchors.mjs';
import { readLinks } from './markdown-links.mjs';
import { hideBlocks } from './markdown-text.mjs';

/** @typedef {import('../trace/command-line.mjs').GateResult} GateResult */
/** @typedef {import('../trace/trace-repository.mjs').Repository} Repository */
/** @typedef {{ line: number, message: string }} Problem */

/**
 * @typedef {object} Document
 * @property {string} file
 * @property {{ line: number, target: string }[]} links
 * @property {Set<string>} anchors
 * @property {Problem[]} problems of its blocks, and of what only looks like a link
 */

/**
 * @typedef {object} Names what a link can name
 * @property {Set<string>} files
 * @property {Set<string>} folders without a slash at their end; the root is `.`
 * @property {Map<string, Set<string>>} anchors of each document
 */

const DOCUMENT = /\.md$/i;
const OUTSIDE = /^(?:https?:|mailto:|\/\/)/i;
const SCHEME = /^[a-z][a-z0-9+.-]*:/i;

/**
 * @param {string} file
 * @returns {string[]} the folders that hold it, from its own to the root
 */
function foldersOf(file) {
  const folder = path.posix.dirname(file);
  return folder === '.' ? [folder] : [folder, ...foldersOf(folder)];
}

/**
 * @param {string} file
 * @param {string} source its text
 * @returns {Document}
 */
function openDocument(file, source) {
  const { text, problems: blockProblems } = hideBlocks(source);
  const { links, problems: linkProblems } = readLinks(text);
  return { file, links, anchors: anchorsOf(text), problems: [...blockProblems, ...linkProblems] };
}

/**
 * @param {string} target of a link that stays in the repository
 * @returns {string | null} what is wrong with it, whatever the repository holds
 */
function addressProblem(target) {
  if (target === '' || target === '#') {
    return 'it has no target';
  }
  if (SCHEME.test(target)) {
    return 'GitHub links no address of this kind';
  }
  try {
    decodeURIComponent(target);
    return null;
  } catch {
    return 'a percent sign in it encodes nothing';
  }
}

/**
 * @param {string} document
 * @param {string} target of one of its links, without a problem in its address
 * @returns {{ place: string, anchor: string }} the path that it names, from the root, and the anchor, which is
 *   empty when it names none
 */
function resolve(document, target) {
  const [page, ...fragment] = target.split('#');
  const [file] = page.split('?').map(decodeURIComponent);
  const start = file.startsWith('/') ? '.' : path.posix.dirname(document);
  return {
    place: file === '' ? document : path.posix.join(start, file),
    anchor: decodeURIComponent(fragment.join('#')),
  };
}

/**
 * @param {string} place
 * @param {Names} names
 * @returns {string | null}
 */
function placeProblem(place, { files, folders }) {
  if (/^\.\.(?:\/|$)/.test(place)) {
    return 'it points outside the repository';
  }
  const name = place.replace(/\/$/, '');
  if (files.has(place) || folders.has(name)) {
    return null;
  }
  const similar = [...files, ...folders].find((other) => other.toLowerCase() === name.toLowerCase());
  return `git tracks no ${place}${similar === undefined ? '' : `, only ${similar}`}`;
}

/**
 * @param {string} document
 * @param {string} target of one of its links
 * @param {Names} names
 * @returns {string | null} what is wrong with the link
 */
function linkProblem(document, target, names) {
  if (OUTSIDE.test(target)) {
    return null;
  }
  const problem = addressProblem(target);
  if (problem !== null) {
    return problem;
  }
  const { place, anchor } = resolve(document, target);
  const hasAnchor = anchor === '' || names.anchors.get(place)?.has(anchor);
  return placeProblem(place, names) ?? (hasAnchor ? null : `${place} has no heading or id ${anchor}`);
}

/**
 * @param {Document} document
 * @param {Names} names
 * @returns {string[]} its problems, in the order of its lines
 */
function failuresOf({ file, links, problems }, names) {
  const broken = links
    .map(({ line, target }) => ({ line, target, problem: linkProblem(file, target, names) }))
    .filter(({ problem }) => problem !== null)
    .map(({ line, target, problem }) => ({ line, message: `"${target}": ${problem}` }));
  return [...problems, ...broken]
    .sort((one, other) => one.line - other.line)
    .map(({ line, message }) => `${file}:${line}: ${message}`);
}

/**
 * @param {Repository} repository
 * @returns {GateResult}
 */
export function checkLinks({ files, read }) {
  const documents = files
    .filter((file) => DOCUMENT.test(file))
    .map((file) => openDocument(file, /** @type {string} */ (read(file))));
  const names = {
    files: new Set(files),
    folders: new Set(files.flatMap(foldersOf)),
    anchors: new Map(documents.map(({ file, anchors }) => [file, anchors])),
  };
  const targets = documents.flatMap(({ links }) => links.map(({ target }) => target));
  const inside = targets.filter((target) => !OUTSIDE.test(target));
  const toHeadings = inside.filter((target) => target.includes('#'));
  return {
    notes: [
      `documents: ${documents.length}, links to the repository: ${inside.length}, of them to a heading or an id: ${toHeadings.length}`,
      `addresses outside the repository, which the check does not request: ${targets.length - inside.length}`,
    ],
    failures: documents.flatMap((document) => failuresOf(document, names)),
  };
}
