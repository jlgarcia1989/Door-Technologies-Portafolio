// Usage: node line-map.cjs <repoRoot> <baseRef> <mapping.json>
// Check of task 5.6 of the OpenSpec change cleanup-unused-files; its mapping is line-map.json.
// mapping.json: [{ "doc": "ai-specs/agents/x.md", "file": "server.js", "old": "162", "new": "149",
//                  "oldText": "`server.js:162`", "newText": "`server.js:149`" }, ...]
// For each entry: the lines <old> of <file> at <baseRef> must equal the lines <new> of the
// working-tree <file> (same text, same count); <oldText> must occur in <doc> at <baseRef>
// and <newText> in the working-tree <doc>. With "new": "?" the tool proposes the new range:
// the unique place where the old block occurs in the working-tree file.
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const [repoArg, baseRef, mappingFile] = process.argv.slice(2);
const repo = path.resolve(repoArg);
const mapping = JSON.parse(fs.readFileSync(mappingFile, 'utf8'));
const show = (ref, file) => execFileSync('git', ['show', `${ref}:${file}`], { cwd: repo, encoding: 'utf8', maxBuffer: 1 << 26 });
const lines = (text) => text.replace(/\r\n/g, '\n').split('\n');
const range = (spec) => {
  const [a, b] = spec.split('-').map(Number);
  return [a, b === undefined ? a : b];
};
const slice = (arr, [a, b]) => arr.slice(a - 1, b);

let failures = 0;
for (const entry of mapping) {
  const before = lines(show(baseRef, entry.file));
  const after = lines(fs.readFileSync(path.join(repo, entry.file), 'utf8'));
  const oldRange = range(entry.old);
  const block = slice(before, oldRange);
  if (entry.new === '?') {
    const hits = [];
    for (let i = 0; i + block.length <= after.length; i += 1) {
      if (block.every((l, k) => after[i + k] === l)) hits.push(i + 1);
    }
    const proposal = hits.map((h) => (block.length > 1 ? `${h}-${h + block.length - 1}` : `${h}`));
    console.log(`${entry.doc}: ${entry.file}:${entry.old} -> ${proposal.join(' or ') || 'NOT FOUND'}  [${block[0].trim().slice(0, 60)}]`);
    if (hits.length !== 1) failures += 1;
    continue;
  }
  const moved = slice(after, range(entry.new));
  const sameCode = moved.length === block.length && moved.every((l, k) => l === block[k]);
  const oldDoc = show(baseRef, entry.doc);
  const newDoc = fs.readFileSync(path.join(repo, entry.doc), 'utf8');
  const docOk = oldDoc.includes(entry.oldText) && newDoc.includes(entry.newText);
  const ok = sameCode && docOk;
  if (!ok) failures += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${entry.doc}: ${entry.oldText} -> ${entry.newText} | same code: ${sameCode} | doc text: ${docOk}`);
}
console.log(`entries: ${mapping.length}, failures: ${failures}`);
process.exit(failures ? 1 : 0);
