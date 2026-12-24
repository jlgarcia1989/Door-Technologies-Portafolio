// Opens the git work tree that the trace check reads: which files it holds, and their text.

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const GIT_BUFFER_BYTES = 64 * 1024 * 1024;

/**
 * @typedef {object} Repository
 * @property {string[]} files the files that git tracks or would track, in code-unit order
 * @property {(file: string) => string | null} read the text of one of those files, with line feeds
 *   only and without a byte-order mark; null for any other path
 */

/** A root that the check cannot use. */
export class RootError extends Error {}

/**
 * @param {string} repoRoot
 * @returns {Repository}
 * @throws {RootError} when the path is not absolute, or is not the top level of a git work tree
 */
export function openRepository(repoRoot) {
  if (!path.isAbsolute(repoRoot)) {
    throw new RootError(`${repoRoot} is not an absolute path`);
  }
  /** @param {...string} args */
  const git = (...args) => execFileSync('git', args, {
    cwd: repoRoot,
    encoding: 'utf8',
    stdio: 'pipe',
    maxBuffer: GIT_BUFFER_BYTES,
  });
  let pathToTopLevel;
  try {
    pathToTopLevel = git('rev-parse', '--show-cdup').trim();
  } catch (error) {
    throw new RootError(`${repoRoot} is not a git work tree`, { cause: error });
  }
  if (pathToTopLevel !== '') {
    throw new RootError(`${repoRoot} is not the top level of a git work tree`);
  }
  const listed = git('ls-files', '-z', '--cached', '--others', '--exclude-standard').split('\0');
  // The index still lists a file that was deleted from the folder and not yet from git.
  const files = new Set(listed.filter((file) => file !== '' && fs.existsSync(path.join(repoRoot, file))).sort());
  return {
    files: [...files],
    read: (file) => (files.has(file)
      ? fs.readFileSync(path.join(repoRoot, file), 'utf8').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
      : null),
  };
}
