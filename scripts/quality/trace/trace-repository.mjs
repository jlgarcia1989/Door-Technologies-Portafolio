// Opens the git work tree that the gates read: which files it holds, and their text, now or in a commit.

import fs from 'node:fs';
import path from 'node:path';
import { askGit, runGit } from './git-command.mjs';
import { InputError } from './input-error.mjs';

/**
 * @typedef {object} Repository
 * @property {string[]} files the files that git tracks or would track, in code-unit order
 * @property {(file: string) => string | null} read the text of one of those files, with line feeds
 *   only and without a byte-order mark; null for any other path
 */

/** A root that the check cannot use. */
export class RootError extends InputError {}

/**
 * @param {string} text of a file
 * @returns {string} the text with line feeds only and without its byte-order mark
 */
export function normalizeText(text) {
  return text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
}

/**
 * @param {string} repoRoot
 * @returns {void}
 * @throws {RootError} when the path is not absolute, or is not the top level of a git work tree
 */
export function checkRoot(repoRoot) {
  if (!path.isAbsolute(repoRoot)) {
    throw new RootError(`${repoRoot} is not an absolute path`);
  }
  // Git cannot start in a folder that is none.
  const isFolder = fs.statSync(repoRoot, { throwIfNoEntry: false })?.isDirectory() ?? false;
  const pathToTopLevel = isFolder ? askGit(repoRoot, ['rev-parse', '--show-cdup']) : null;
  if (pathToTopLevel === null) {
    throw new RootError(`${repoRoot} is not a git work tree`);
  }
  if (pathToTopLevel.trim() !== '') {
    throw new RootError(`${repoRoot} is not the top level of a git work tree`);
  }
}

/**
 * @param {string} repoRoot
 * @returns {Repository}
 * @throws {RootError} when it cannot be the root, as checkRoot says
 */
export function openRepository(repoRoot) {
  checkRoot(repoRoot);
  const listed = runGit(repoRoot, ['ls-files', '-z', '--cached', '--others', '--exclude-standard']).split('\0');
  // The index still lists a file that was deleted from the folder and not yet from git.
  const files = new Set(listed.filter((file) => file !== '' && fs.existsSync(path.join(repoRoot, file))).sort());
  return {
    files: [...files],
    read: (file) => (files.has(file) ? normalizeText(fs.readFileSync(path.join(repoRoot, file), 'utf8')) : null),
  };
}

/**
 * @param {string} repoRoot
 * @param {string} commit
 * @param {string} file
 * @returns {string | null} its text in that commit, as `read` gives the one of the work tree; null when the
 *   commit does not hold it
 */
export function readFileAt(repoRoot, commit, file) {
  const text = askGit(repoRoot, ['cat-file', 'blob', `${commit}:${file}`]);
  return text === null ? null : normalizeText(text);
}
