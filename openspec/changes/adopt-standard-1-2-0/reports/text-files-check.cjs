// Usage: node text-files-check.cjs <repository root>
// Evidence for tasks 3.3 and 6.2 of the OpenSpec change adopt-standard-1-2-0 (design D6). Every text
// file that a commit would hold ends with a newline and has no CR byte. The files are the tracked
// ones and the untracked ones that no ignore rule matches, read from the working tree. A tracked file
// whose working tree differs from the index is a problem too, because the commit would hold the
// index's bytes, not the ones read here. A file is text when git treats it as text: git ls-files
// --eol reports w/-text for content git calls binary, and attr/-text for a binary attribute; both are
// skipped. An empty file passes. A symbolic link or a submodule is skipped. It exits 1 on any problem.
'use strict';
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const repo = path.resolve(process.argv[2] || '.');
/** @param {string[]} args @returns {string} */
const git = (args) => execFileSync('git', args, { cwd: repo, encoding: 'utf8', maxBuffer: 1 << 26 });

// git ls-files -s: "<mode> <object> <stage>\t<path>"; links (120000) and submodules (160000) are not files.
const notFiles = new Set(git(['ls-files', '-s', '-z']).split('\0').filter(Boolean)
  .filter((line) => line.startsWith('120000 ') || line.startsWith('160000 '))
  .map((line) => line.slice(line.indexOf('\t') + 1)));

/** @param {string[]} extra @returns {{ file: string, worktree: string, attributes: string }[]} */
const listed = (extra) => git(['ls-files', '--eol', '-z', ...extra]).split('\0').filter(Boolean).map((entry) => {
  const tab = entry.indexOf('\t');
  const info = entry.slice(0, tab);
  return {
    file: entry.slice(tab + 1),
    worktree: (/w\/(\S*)/.exec(info) ?? ['', ''])[1],
    attributes: (/attr\/(.*)$/.exec(info) ?? ['', ''])[1].trim(),
  };
});
const entries = [...listed([]), ...listed(['--others', '--exclude-standard'])];

const problems = git(['diff', '--name-only', '-z']).split('\0').filter(Boolean)
  .map((file) => `${file}: the working tree differs from the index`);
let text = 0;
let binary = 0;
let skipped = 0;
for (const { file, worktree, attributes } of entries) {
  const full = path.join(repo, file);
  if (notFiles.has(file) || !fs.existsSync(full) || !fs.lstatSync(full).isFile()) {
    skipped += 1;
    continue;
  }
  if (worktree === '-text' || attributes.split(/\s+/).includes('-text')) {
    binary += 1;
    continue;
  }
  text += 1;
  const bytes = fs.readFileSync(full);
  if (bytes.includes(13)) problems.push(`${file}: has a CR byte`);
  if (bytes.length > 0 && bytes[bytes.length - 1] !== 10) problems.push(`${file}: no final newline`);
}

for (const problem of problems) console.log(`FAIL ${problem}`);
console.log(`text-files-check: ${entries.length} files, ${text} text, ${binary} binary, ${skipped} skipped; problems: ${problems.length}`);
process.exit(problems.length === 0 ? 0 : 1);
