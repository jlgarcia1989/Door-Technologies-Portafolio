// Reads from git which lines a change touched (design D4 of ci-pipeline): what the work tree holds and the
// base commit does not. In CI the work tree is HEAD. A line that only moved with its file did not change.

import fs from 'node:fs';
import path from 'node:path';
import { runGit } from '../trace/git-command.mjs';
import { InputError } from '../trace/input-error.mjs';

// A line of git ends with a line feed only. For `^`, `$` and `.` it also ends at other characters.
const SECTION_START = /(?<![^\n])diff --git /;
const HUNK_START = /(?<![^\n])(?=@@ )/;
// A path with odd characters comes in quotes, which this leaves out.
const PATH = /(?<![^\n])(?:\+\+\+ b\/|rename to (?!"))([^\n]+?)\t?(?![^\n])/;
const HUNK = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/;
const MOVED_FROM = 'rename from ';
/** A line end of JavaScript that git does not count. No editor writes it, and it would shift every number. */
const LONE_RETURN = /\r(?!\n)/;

/**
 * @typedef {object} FileChange
 * @property {boolean} isNew whether the base holds nothing at this path, as with a file that moved here
 * @property {string} [movedFrom] for a file that moved here, its path in the base as git writes it. One with odd
 *   characters stays in quotes, so it names no file
 * @property {Set<number>} added the lines that are new or changed, by their number in the work tree
 * @property {Set<number>} removed the lines that are gone or changed, by their number in the base
 */

/**
 * @param {number} first
 * @param {number} count
 * @returns {number[]}
 */
function numbersFrom(first, count) {
  return Array.from({ length: count }, (_, index) => first + index);
}

/**
 * @param {string} hunk
 * @returns {{ added: number[], removed: number[] }} the numbers of its lines on each side
 */
function readHunk(hunk) {
  const [oldFirst, oldCount = 1, newFirst, newCount = 1] = (/** @type {RegExpExecArray} */ (HUNK.exec(hunk))).slice(1);
  return { added: numbersFrom(Number(newFirst), Number(newCount)), removed: numbersFrom(Number(oldFirst), Number(oldCount)) };
}

/**
 * @param {string} patch what git diff-index writes, without lines of context
 * @returns {Map<string, FileChange>} path -> its change, without the files that the change deletes
 * @throws {InputError} for a path that it cannot read
 */
export function readPatch(patch) {
  /** @type {Map<string, FileChange>} */
  const changes = new Map();
  // Each line of a file has a sign before it, so only git itself starts a line with these words.
  for (const section of patch.split(SECTION_START).slice(1)) {
    const [header, ...hunks] = section.split(HUNK_START);
    const lines = header.split('\n');
    /** @param {string} words */
    const says = (words) => lines.some((line) => line.startsWith(words));
    const file = PATH.exec(header)?.[1];
    // Without a hunk or a new path, as when only the mode changes, no line changed.
    if (file === undefined && (hunks.length > 0 || says('rename to ')) && !says('deleted file mode ')) {
      throw new InputError(`the check cannot read a path of git: ${lines[0]}`);
    }
    if (file !== undefined) {
      const sides = hunks.map(readHunk);
      const movedFrom = lines.find((line) => line.startsWith(MOVED_FROM))?.slice(MOVED_FROM.length);
      changes.set(file, {
        isNew: says('new file mode ') || movedFrom !== undefined,
        ...(movedFrom === undefined ? {} : { movedFrom }),
        added: new Set(sides.flatMap(({ added }) => added)),
        removed: new Set(sides.flatMap(({ removed }) => removed)),
      });
    }
  }
  return changes;
}

/**
 * @param {string} repoRoot
 * @param {string} base the commit to compare with
 * @param {string[]} extensions of the files to compare, such as js, in any letter case
 * @returns {Map<string, FileChange>} path -> its change, without the files that the change deletes
 * @throws {InputError} for a path that it cannot read, or a file whose lines git numbers in another way
 */
export function changedFiles(repoRoot, base, extensions) {
  const paths = extensions.map((extension) => `:(icase)*.${extension}`);
  // A plumbing command, because the settings of the user change what `git diff` writes. The flags do the
  // same for .gitattributes, which could hide a change as binary or behind a program.
  const changes = readPatch(runGit(repoRoot, [
    '-c', 'core.quotePath=false', 'diff-index', '--patch', '--unified=0', '--find-renames',
    '--text', '--no-ext-diff', '--no-textconv', base, '--', ...paths,
  ]));
  /** @param {string} file */
  const textOf = (file) => fs.readFileSync(path.join(repoRoot, file), 'utf8');
  // Git compares no file that it does not track yet, and the next commit would hold it.
  for (const file of runGit(repoRoot, ['ls-files', '-z', '--others', '--exclude-standard', '--', ...paths]).split('\0')) {
    if (file !== '') {
      const lines = textOf(file).replace(/\n$/, '').split('\n');
      changes.set(file, { isNew: true, added: new Set(numbersFrom(1, lines.length)), removed: new Set() });
    }
  }
  const shifted = [...changes.keys()].filter((file) => LONE_RETURN.test(textOf(file)));
  if (shifted.length > 0) {
    throw new InputError(
      `git and JavaScript do not number the lines of these files alike, because a carriage return without a line feed ends one: ${shifted.join(', ')}`);
  }
  return changes;
}
