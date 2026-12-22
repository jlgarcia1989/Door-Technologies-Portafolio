// Usage: node audit-compare.cjs <before.json> <after.json>
// Check of task 2.4 of the OpenSpec change cleanup-unused-files. Both files are the output of
// `npm audit --json`, or of `npm audit --omit=dev --json`. It prints the counts by severity, the
// packages that are no longer flagged, and each flagged package with its severity, its own
// advisories and the fix npm reports. It passes when no advisory is new: every advisory of the
// second report, by package and URL, is also in the first one.
'use strict';
const fs = require('fs');

const [beforeFile, afterFile] = process.argv.slice(2);
if (!beforeFile || !afterFile) {
  console.error('usage: node audit-compare.cjs <before.json> <after.json>');
  process.exit(2);
}

/** Reads an `npm audit --json` report and checks that it has the fields this script uses. */
function load(file) {
  const report = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (!report.metadata || !report.metadata.vulnerabilities || typeof report.vulnerabilities !== 'object') {
    console.error(`${file} is not an npm audit report`);
    process.exit(2);
  }
  return report;
}

/** Describes npm's `fixAvailable` field. */
function describeFix(fixAvailable) {
  if (fixAvailable === true) return 'fix within the current version ranges';
  if (fixAvailable && typeof fixAvailable === 'object') {
    return `fix needs ${fixAvailable.name}@${fixAvailable.version}${fixAvailable.isSemVerMajor ? ' (new major version)' : ''}`;
  }
  return 'no fix';
}

/** Maps each flagged package to its severity, its own advisory URLs and its fix. */
function flaggedPackages(report) {
  const map = new Map();
  for (const [name, entry] of Object.entries(report.vulnerabilities)) {
    const urls = new Set(entry.via.filter((via) => typeof via === 'object').map((via) => via.url));
    map.set(name, { severity: entry.severity, direct: entry.isDirect, urls, fix: describeFix(entry.fixAvailable) });
  }
  return map;
}

const before = load(beforeFile);
const after = load(afterFile);
const flaggedBefore = flaggedPackages(before);
const flaggedAfter = flaggedPackages(after);
const newAdvisories = [];
for (const [name, entry] of flaggedAfter) {
  for (const url of entry.urls) {
    if (!flaggedBefore.has(name) || !flaggedBefore.get(name).urls.has(url)) newAdvisories.push(`${name} ${url}`);
  }
}

const counts = (report) => {
  const v = report.metadata.vulnerabilities;
  return `critical ${v.critical}, high ${v.high}, moderate ${v.moderate}, low ${v.low}, total ${v.total}`;
};
console.log(`before: ${counts(before)}`);
console.log(`after:  ${counts(after)}`);
const gone = [...flaggedBefore.keys()].filter((name) => !flaggedAfter.has(name)).sort();
console.log(`no longer flagged (${gone.length}): ${gone.join(', ')}`);
console.log(`still flagged (${flaggedAfter.size}):`);
for (const name of [...flaggedAfter.keys()].sort()) {
  const entry = flaggedAfter.get(name);
  const own = entry.urls.size
    ? `${entry.urls.size} own ${entry.urls.size === 1 ? 'advisory' : 'advisories'}`
    : 'flagged through its dependencies';
  console.log(`  ${name}: ${entry.severity}${entry.direct ? ', direct dependency' : ''}; ${own}; ${entry.fix}`);
}
console.log(`new advisories: ${newAdvisories.length}`);
for (const line of newAdvisories) console.log(`  ${line}`);
process.exit(newAdvisories.length ? 1 : 0);
