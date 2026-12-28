// Usage: node hook-cases.cjs <hook file>
// Evidence for tasks 3.2 and 6.2 of the OpenSpec change adopt-standard-1-2-0 (design D5). It feeds
// the hook the six simulated pushes of the design, with the real HEAD, in the input format of the
// standard's configuration.md, section 6: one line per ref, "<local ref> <local sha> <remote ref>
// <remote sha>". For each push it checks the exit code, and whether the hook prints the warning of
// the missing structure check and the message that blocks main. Nothing is pushed.
// It exits 1 when any push behaves otherwise, and 2 on a usage error.
'use strict';
const { execFileSync, spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

if (process.argv[2] === undefined || !fs.existsSync(process.argv[2])) {
  console.error('usage: node hook-cases.cjs <hook file>');
  process.exit(2);
}
const hook = path.resolve(process.argv[2]);
const head = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const zero = '0'.repeat(40);
const WARNING = '[structure] scripts/quality/structure/check-structure.mjs is missing';
const BLOCKED = 'Direct push to main is blocked.';
const toBranch = `refs/heads/x ${head} refs/heads/feat/x 2222`;
const toMain = `refs/heads/y ${head} refs/heads/main 2222`;

/** @type {{ name: string, lines: string[], exit: number, warning: boolean, blocked: boolean }[]} */
const PUSHES = [
  { name: 'a push to main', lines: [toMain], exit: 1, warning: false, blocked: true },
  { name: 'a push to a branch', lines: [toBranch], exit: 0, warning: true, blocked: false },
  { name: 'a branch deletion', lines: [`(delete) ${zero} refs/heads/feat/x ${head}`], exit: 0, warning: false, blocked: false },
  { name: 'a deletion of main', lines: [`(delete) ${zero} refs/heads/main ${head}`], exit: 1, warning: false, blocked: true },
  { name: 'a branch, then main', lines: [toBranch, toMain], exit: 1, warning: true, blocked: true },
  { name: 'main, then a branch', lines: [toMain, toBranch], exit: 1, warning: false, blocked: true },
];

/** @param {boolean} value @returns {string} */
const yesNo = (value) => (value ? 'yes' : 'no');

console.log(`hook: ${hook}`);
console.log(`HEAD: ${head}`);
console.log('| Push | Exit | Warning | Blocked | Result |');
console.log('|---|---|---|---|---|');
let failures = 0;
for (const push of PUSHES) {
  const run = spawnSync('sh', [hook, 'origin', 'url'], { input: `${push.lines.join('\n')}\n`, encoding: 'utf8' });
  const output = `${run.stdout ?? ''}${run.stderr ?? ''}`;
  const warning = output.includes(WARNING);
  const blocked = output.includes(BLOCKED);
  const ok = run.status === push.exit && warning === push.warning && blocked === push.blocked;
  if (!ok) failures += 1;
  const expected = ok ? 'ok' : `FAIL: expected exit ${push.exit}, warning ${yesNo(push.warning)}, blocked ${yesNo(push.blocked)}`;
  console.log(`| ${push.name} | ${run.status} | ${yesNo(warning)} | ${yesNo(blocked)} | ${expected} |`);
}
console.log(`hook-cases: ${PUSHES.length} pushes, ${failures} failed`);
process.exit(failures === 0 ? 0 : 1);
