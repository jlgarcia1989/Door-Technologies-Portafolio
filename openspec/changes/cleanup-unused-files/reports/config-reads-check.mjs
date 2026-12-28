// Usage: node config-reads-check.mjs <repoRoot>
// Check of task 5.1 of the OpenSpec change cleanup-unused-files. It loads `js/config.js` without
// running any other module, then finds every read of CONFIG in `js/` and in the inline scripts of
// the pages and fragments: member chains (`CONFIG.A.B`), destructuring (`const { A } = CONFIG.B`)
// and aliases (`this.config = CONFIG.B`, then `this.config.A`). It passes when every read names a
// key that `js/config.js` defines. Keys that nothing reads are listed for information.
import fs from 'node:fs';
import path from 'node:path';

const [repoArg] = process.argv.slice(2);
if (!repoArg) {
  console.error('usage: node config-reads-check.mjs <repoRoot>');
  process.exit(2);
}
const repo = path.resolve(repoArg);
const configSource = fs.readFileSync(path.join(repo, 'js', 'config.js'), 'utf8');
if (/^\s*import\b/m.test(configSource)) {
  console.error('js/config.js imports another module; this check loads it on its own');
  process.exit(2);
}
const { CONFIG } = await import(`data:text/javascript;base64,${Buffer.from(configSource).toString('base64')}`);

/** Every key path that js/config.js defines, down to the leaves. */
function definedPaths(node, prefix = []) {
  return Object.entries(node).flatMap(([key, value]) => {
    const here = [...prefix, key];
    const isBranch = value !== null && typeof value === 'object' && !(value instanceof RegExp) && !Array.isArray(value);
    return isBranch ? [here.join('.'), ...definedPaths(value, here)] : [here.join('.')];
  });
}

/** The scripts to scan: every module in js/ except config.js, and every inline script of the pages. */
function sources() {
  const list = [];
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    return e.isDirectory() ? walk(full) : [full];
  });
  for (const full of walk(path.join(repo, 'js')).filter((f) => f.endsWith('.js')).sort()) {
    const rel = path.relative(repo, full).split(path.sep).join('/');
    if (rel !== 'js/config.js') list.push({ name: rel, code: fs.readFileSync(full, 'utf8') });
  }
  const pages = fs.readdirSync(repo).filter((f) => f.endsWith('.html'));
  const fragments = fs.existsSync(path.join(repo, 'components'))
    ? fs.readdirSync(path.join(repo, 'components')).filter((f) => f.endsWith('.html')).map((f) => `components/${f}`)
    : [];
  for (const file of [...pages, ...fragments].sort()) {
    const html = fs.readFileSync(path.join(repo, file), 'utf8');
    let index = 0;
    for (const m of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)) {
      index += 1;
      if (m[1].trim()) list.push({ name: `${file} (inline script ${index})`, code: m[1] });
    }
  }
  return list;
}

const reads = [];
const problems = [];
// Follows the keys while they name configuration objects. Once a key names a value (a string, a
// number, a RegExp), the rest of the chain is a property of that value, such as `.includes`.
const record = (source, keys, how) => {
  let cursor = CONFIG;
  const used = [];
  for (const key of keys) {
    if (cursor === null || typeof cursor !== 'object' || cursor instanceof RegExp || Array.isArray(cursor)) break;
    if (!Object.prototype.hasOwnProperty.call(cursor, key)) {
      problems.push(`${source}: ${how} reads CONFIG.${[...used, key].join('.')}, which js/config.js does not define`);
      return;
    }
    used.push(key);
    cursor = cursor[key];
  }
  reads.push(used.join('.'));
};
for (const { name, code } of sources()) {
  // Aliases first, so their reads can be resolved: `<alias> = CONFIG.A.B;`
  const aliases = [];
  for (const m of code.matchAll(/([A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*)\s*=\s*CONFIG((?:\.[A-Za-z_$][\w$]*)+)\s*;/g)) {
    aliases.push({ alias: m[1], keys: m[2].slice(1).split('.') });
  }
  for (const m of code.matchAll(/\bCONFIG((?:\.[A-Za-z_$][\w$]*)+)/g)) record(name, m[1].slice(1).split('.'), 'a member chain');
  for (const m of code.matchAll(/\{([^{}=]+)\}\s*=\s*CONFIG((?:\.[A-Za-z_$][\w$]*)*)/g)) {
    const base = m[2] ? m[2].slice(1).split('.') : [];
    for (const part of m[1].split(',')) {
      const key = part.split(':')[0].trim();
      if (key) record(name, [...base, key], 'destructuring');
    }
  }
  for (const { alias, keys } of aliases) {
    const escaped = alias.replace(/[.$]/g, (c) => `\\${c}`);
    for (const m of code.matchAll(new RegExp(`${escaped}((?:\\.[A-Za-z_$][\\w$]*)+)`, 'g'))) {
      record(name, [...keys, ...m[1].slice(1).split('.')], `the alias ${alias}`);
    }
  }
}

const readSet = new Set(reads);
const unread = definedPaths(CONFIG).filter((p) => ![...readSet].some((r) => r === p || r.startsWith(`${p}.`) || p.startsWith(`${r}.`)));
console.log(`keys defined: ${definedPaths(CONFIG).join(', ')}`);
console.log(`reads found: ${reads.length}, naming ${readSet.size} keys: ${[...readSet].sort().join(', ')}`);
console.log(`keys that nothing reads (information): ${unread.length ? unread.join(', ') : 'none'}`);
console.log(`problems: ${problems.length}`);
for (const p of problems) console.log(`  ${p}`);
process.exit(problems.length ? 1 : 0);
