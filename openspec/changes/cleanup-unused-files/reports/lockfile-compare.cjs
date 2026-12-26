// Usage: node lockfile-compare.cjs <before/package-lock.json> <after/package-lock.json> <removedRootDependency>
// Check of task 2.2 (design D2) of the OpenSpec change cleanup-unused-files. It passes when:
// 1. no entry is added;
// 2. the removed entries are exactly the packages that only <removedRootDependency> needed;
// 3. every retained entry keeps its version, resolved and integrity, and no other field changes
//    except the dev, devOptional and optional flags;
// 4. the dev flags match reachability: an entry reachable from a runtime dependency of the root
//    has neither dev nor devOptional, and every other entry has one of them.
'use strict';
const fs = require('fs');

const [beforeFile, afterFile, removedDep] = process.argv.slice(2);
if (!beforeFile || !afterFile || !removedDep) {
  console.error('usage: node lockfile-compare.cjs <before> <after> <removedRootDependency>');
  process.exit(2);
}
const before = JSON.parse(fs.readFileSync(beforeFile, 'utf8')).packages;
const after = JSON.parse(fs.readFileSync(afterFile, 'utf8')).packages;
const FLAGS = new Set(['dev', 'devOptional', 'optional']);
const problems = [];

/** Resolves a dependency name from a lockfile entry the way Node resolves node_modules. */
function resolve(packages, fromKey, name) {
  let base = fromKey;
  for (;;) {
    const candidate = (base ? `${base}/` : '') + `node_modules/${name}`;
    if (packages[candidate]) return candidate;
    if (!base) return null;
    const cut = base.lastIndexOf('/node_modules/');
    base = cut === -1 ? '' : base.slice(0, cut);
  }
}

/** Every entry reachable from the given root dependency names. */
function closure(packages, rootNames) {
  const seen = new Set();
  const queue = rootNames.map((n) => resolve(packages, '', n)).filter(Boolean);
  while (queue.length) {
    const key = queue.pop();
    if (seen.has(key)) continue;
    seen.add(key);
    const entry = packages[key];
    const deps = { ...entry.dependencies, ...entry.optionalDependencies, ...entry.peerDependencies };
    for (const name of Object.keys(deps)) {
      const target = resolve(packages, key, name);
      if (target) queue.push(target);
      else if (!(entry.optionalDependencies && name in entry.optionalDependencies) && !(entry.peerDependenciesMeta && entry.peerDependenciesMeta[name] && entry.peerDependenciesMeta[name].optional)) {
        problems.push(`unresolved dependency ${name} of ${key}`);
      }
    }
  }
  return seen;
}

const keys = (p) => Object.keys(p).filter((k) => k !== '');
const rootDeps = (p, field) => Object.keys((p[''] && p[''][field]) || {});

// 1 and 2: added and removed entries.
const added = keys(after).filter((k) => !before[k]);
const removed = keys(before).filter((k) => !after[k]).sort();
const others = [...rootDeps(before, 'dependencies'), ...rootDeps(before, 'devDependencies'), ...rootDeps(before, 'optionalDependencies')].filter((n) => n !== removedDep);
const keptByOthers = closure(before, others);
const onlyRemoved = [...closure(before, [removedDep])].filter((k) => !keptByOthers.has(k)).sort();
if (added.length) problems.push(`added entries: ${added.join(', ')}`);
const missingRemovals = onlyRemoved.filter((k) => after[k]);
const extraRemovals = removed.filter((k) => !onlyRemoved.includes(k));
if (missingRemovals.length) problems.push(`entries only ${removedDep} needed but still present: ${missingRemovals.join(', ')}`);
if (extraRemovals.length) problems.push(`entries removed although something else needs them: ${extraRemovals.join(', ')}`);

// 3: retained entries.
let flagChanges = 0;
for (const key of keys(after)) {
  if (!before[key]) continue;
  for (const field of ['version', 'resolved', 'integrity']) {
    if (before[key][field] !== after[key][field]) problems.push(`${key}: ${field} changed`);
  }
  const fields = new Set([...Object.keys(before[key]), ...Object.keys(after[key])]);
  for (const field of fields) {
    if (['version', 'resolved', 'integrity'].includes(field)) continue;
    if (FLAGS.has(field)) {
      if (before[key][field] !== after[key][field]) flagChanges += 1;
      continue;
    }
    if (JSON.stringify(before[key][field]) !== JSON.stringify(after[key][field])) problems.push(`${key}: field ${field} changed`);
  }
}

// 4: dev flags against reachability in the new lockfile.
const runtime = closure(after, [...rootDeps(after, 'dependencies'), ...rootDeps(after, 'optionalDependencies')]);
let runtimeCount = 0;
let devCount = 0;
for (const key of keys(after)) {
  const entry = after[key];
  const isDev = Boolean(entry.dev || entry.devOptional);
  if (runtime.has(key)) {
    runtimeCount += 1;
    if (isDev) problems.push(`${key} is reachable from a runtime dependency but flagged dev`);
  } else {
    devCount += 1;
    if (!isDev) problems.push(`${key} is not reachable from a runtime dependency but has no dev flag`);
  }
}

console.log(`root dependencies after: ${rootDeps(after, 'dependencies').join(', ')}`);
console.log(`root devDependencies after: ${rootDeps(after, 'devDependencies').join(', ')}`);
console.log(`entries before: ${keys(before).length}, after: ${keys(after).length}, added: ${added.length}, removed: ${removed.length} (only ${removedDep} needed: ${onlyRemoved.length})`);
console.log(`retained entries with a changed dev/devOptional/optional flag: ${flagChanges}`);
console.log(`after: runtime entries ${runtimeCount}, development-only entries ${devCount}`);
console.log(`problems: ${problems.length}`);
for (const p of problems) console.log(`  ${p}`);
process.exit(problems.length ? 1 : 0);
