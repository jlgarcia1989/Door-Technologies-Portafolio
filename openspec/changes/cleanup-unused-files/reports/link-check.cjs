// Usage: node link-check.cjs <repoRoot> <baseRef> <knownGaps.json>
// Check of task 5.5 of the OpenSpec change cleanup-unused-files. It reads every Markdown file that
// differs from <baseRef> (committed, staged or in the working tree; deleted files excepted) and
// resolves each relative link and image in it: inline, reference-style and HTML (href, src).
// - A target counts as present only if git tracks it under exactly that path, letter case
//   included, or if it is a folder that holds tracked files.
// - A fragment (#heading) must name a heading of the target Markdown file, as GitHub builds its
//   anchors, or an id or name attribute in it.
// - Code spans and fenced code blocks are skipped. Outside URLs and mailto: links are not checked.
// knownGaps.json lists broken links that predate the change, each with its owning change:
//   { "<document>": { "<link target as written>": "<owning change>" } }
// A listed gap passes; a listed gap that no longer occurs, or that now resolves, fails.
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const [repoArg, baseRef, gapsFile] = process.argv.slice(2);
if (!repoArg || !baseRef || !gapsFile) {
  console.error('usage: node link-check.cjs <repoRoot> <baseRef> <knownGaps.json>');
  process.exit(2);
}
const repo = path.resolve(repoArg);
const knownGaps = JSON.parse(fs.readFileSync(gapsFile, 'utf8'));
const git = (args) => execFileSync('git', args, { cwd: repo, encoding: 'utf8', maxBuffer: 1 << 26 });
const tracked = new Set(git(['ls-files', '-z']).split('\0').filter(Boolean));
const folders = new Set([...tracked].flatMap((f) => f.split('/').slice(0, -1).map((_, i, parts) => parts.slice(0, i + 1).join('/'))));
const documents = git(['diff', '--name-only', '--diff-filter=d', '-z', baseRef, '--', '*.md'])
  .split('\0').filter(Boolean).filter((f) => tracked.has(f)).sort();

/** Markdown text without fenced code blocks and code spans, which hold no links. */
function stripCode(text) {
  return text.replace(/^(```|~~~)[^\n]*\n[\s\S]*?^\1[^\n]*$/gm, '').replace(/`+[^`\n]*`+/g, '');
}

/** The anchors GitHub gives the headings of a Markdown file, plus explicit id and name attributes. */
function anchorsOf(file) {
  const text = stripCode(fs.readFileSync(path.join(repo, file), 'utf8'));
  const seen = new Map();
  const anchors = new Set();
  for (const m of fs.readFileSync(path.join(repo, file), 'utf8').replace(/^(```|~~~)[^\n]*\n[\s\S]*?^\1[^\n]*$/gm, '').matchAll(/^#{1,6}\s+(.+?)\s*#*\s*$/gm)) {
    const base = m[1]
      .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/`([^`]*)`/g, '$1')
      .replace(/<[^>]+>/g, '')
      .trim()
      .toLowerCase()
      .replace(/[^\p{L}\p{M}\p{N}\p{Pc} -]/gu, '')
      .replace(/ /g, '-');
    const count = seen.get(base) || 0;
    seen.set(base, count + 1);
    anchors.add(count ? `${base}-${count}` : base);
  }
  for (const m of text.matchAll(/\b(?:id|name)\s*=\s*["']([^"']+)["']/g)) anchors.add(m[1]);
  return anchors;
}

/** Every link target written in a Markdown file. */
function targetsOf(file) {
  const text = stripCode(fs.readFileSync(path.join(repo, file), 'utf8'));
  const targets = [];
  for (const m of text.matchAll(/!?\[[^\]]*\]\(\s*<?([^)\s>]+)>?(?:\s+["'][^"']*["'])?\s*\)/g)) targets.push(m[1]);
  for (const m of text.matchAll(/^\s{0,3}\[[^\]]+\]:\s*<?(\S+?)>?(?:\s+["'][^"']*["'])?\s*$/gm)) targets.push(m[1]);
  for (const m of text.matchAll(/<(?:a|img)\b[^>]*\b(?:href|src)\s*=\s*["']([^"']+)["']/gi)) targets.push(m[1]);
  return targets;
}

const problems = [];
const gapsSeen = new Set();
const anchorCache = new Map();
let checked = 0;
for (const doc of documents) {
  for (const target of targetsOf(doc)) {
    if (/^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith('//')) continue;
    checked += 1;
    const [rawPath, fragment] = target.split('#');
    const decoded = decodeURIComponent(rawPath.split('?')[0]);
    const rel = decoded ? path.posix.normalize(path.posix.join(path.posix.dirname(doc), decoded)).replace(/\/$/, '') : doc;
    let reason = null;
    if (rel.startsWith('..')) reason = 'points outside the repository';
    else if (!tracked.has(rel) && !folders.has(rel)) {
      const near = [...tracked].find((f) => f.toLowerCase() === rel.toLowerCase());
      reason = near ? `differs only in letter case from ${near}` : 'no tracked file or folder';
    } else if (fragment && rel.endsWith('.md') && tracked.has(rel)) {
      if (!anchorCache.has(rel)) anchorCache.set(rel, anchorsOf(rel));
      if (!anchorCache.get(rel).has(fragment)) reason = `no heading or id "${fragment}" in ${rel}`;
    }
    if (!reason) continue;
    const owner = knownGaps[doc] && knownGaps[doc][target];
    if (owner) gapsSeen.add(`${doc}\0${target}`);
    else problems.push(`${doc}: ${target}: ${reason}`);
  }
}
const gapList = Object.entries(knownGaps).flatMap(([doc, entries]) => Object.entries(entries).map(([target, owner]) => ({ doc, target, owner })));
for (const gap of gapList) {
  if (!gapsSeen.has(`${gap.doc}\0${gap.target}`)) problems.push(`stale known gap: ${gap.doc}: ${gap.target} (${gap.owner}) no longer occurs or now resolves`);
}
console.log(`documents that differ from ${baseRef}: ${documents.length}`);
for (const doc of documents) console.log(`  ${doc}`);
console.log(`relative links checked: ${checked}`);
console.log(`known gaps: ${gapsSeen.size}`);
for (const gap of gapList.filter((g) => gapsSeen.has(`${g.doc}\0${g.target}`))) console.log(`  ${gap.doc}: ${gap.target} -> ${gap.owner}`);
console.log(`problems: ${problems.length}`);
for (const p of problems) console.log(`  ${p}`);
process.exit(problems.length ? 1 : 0);
