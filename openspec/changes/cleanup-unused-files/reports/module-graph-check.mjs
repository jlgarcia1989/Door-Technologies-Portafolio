// Usage: node --experimental-vm-modules module-graph-check.mjs <siteRoot>
// Check of tasks 5.1, 5.2 and 6.2 of the OpenSpec change cleanup-unused-files. It parses every
// ES module under <siteRoot>/js and every inline module of the root and components/ HTML pages,
// links the whole graph without evaluating any module, and reports syntax errors, imports of
// missing files, imports of names a module does not export, and module scripts whose file is
// missing. Classic inline scripts are parsed with vm.Script (syntax only).
// Every imported file and module script must be tracked by git under exactly that path, letter
// case included: Windows file names ignore case, and Render runs Linux, where they do not.
// <siteRoot> must therefore be a git work tree.
import vm from 'node:vm';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL, fileURLToPath } from 'node:url';

const root = path.resolve(process.argv[2] ?? '.');
const rootUrl = pathToFileURL(root + path.sep).href;
const modules = new Map();
const problems = [];
const edges = [];

let tracked;
try {
  tracked = new Set(execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26 }).split('\0').filter(Boolean));
} catch {
  console.error('the site root must be a git work tree: this check compares every path with git ls-files');
  process.exit(2);
}
const trackedLower = new Map([...tracked].map((f) => [f.toLowerCase(), f]));

/** Why git does not track the file under exactly this path, or null when it does. */
function untrackedReason(fileUrl) {
  const rel = path.relative(root, fileURLToPath(fileUrl)).split(path.sep).join('/');
  if (tracked.has(rel)) return null;
  const near = trackedLower.get(rel.toLowerCase());
  return near ? `${rel} differs only in letter case from ${near}, which git tracks` : `${rel} is not tracked by git`;
}

function listJs(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listJs(full));
    else if (entry.name.endsWith('.js')) out.push(full);
  }
  return out;
}

function moduleFor(url, source) {
  if (modules.has(url)) return modules.get(url);
  const mod = new vm.SourceTextModule(source, { identifier: url });
  modules.set(url, mod);
  return mod;
}

function resolveSpecifier(specifier, referrer) {
  if (specifier.startsWith('/')) return pathToFileURL(path.join(root, specifier)).href;
  if (specifier.startsWith('./') || specifier.startsWith('../')) {
    return new URL(specifier, referrer.replace(/#.*$/, '')).href;
  }
  throw new Error(`non-relative specifier '${specifier}'`);
}

async function linker(specifier, referencingModule) {
  const target = resolveSpecifier(specifier, referencingModule.identifier);
  edges.push(`${short(referencingModule.identifier)} -> ${short(target)} ('${specifier}')`);
  const file = fileURLToPath(target);
  const reason = untrackedReason(target);
  if (reason) throw new Error(`'${specifier}' imported by ${short(referencingModule.identifier)}: ${reason}`);
  if (!fs.existsSync(file)) throw new Error(`missing file for '${specifier}' imported by ${short(referencingModule.identifier)}`);
  return moduleFor(target, fs.readFileSync(file, 'utf8'));
}

function short(url) {
  return url.startsWith(rootUrl) ? url.slice(rootUrl.length) : url;
}

const roots = [];
for (const file of listJs(path.join(root, 'js'))) {
  const url = pathToFileURL(file).href;
  try {
    roots.push(moduleFor(url, fs.readFileSync(file, 'utf8')));
  } catch (error) {
    problems.push(`syntax: ${short(url)}: ${error.message}`);
  }
}

const pages = [
  ...fs.readdirSync(root).filter((f) => f.endsWith('.html')).map((f) => path.join(root, f)),
  ...(fs.existsSync(path.join(root, 'components'))
    ? fs.readdirSync(path.join(root, 'components')).filter((f) => f.endsWith('.html')).map((f) => path.join(root, 'components', f))
    : []),
];
let inlineModules = 0;
let classicScripts = 0;
for (const page of pages) {
  const html = fs.readFileSync(page, 'utf8');
  const pageUrl = pathToFileURL(page).href;
  const scriptRe = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let match;
  let n = 0;
  while ((match = scriptRe.exec(html)) !== null) {
    const attrs = match[1];
    const body = match[2];
    const isModule = /\btype\s*=\s*["']module["']/i.test(attrs);
    const src = /\bsrc\s*=\s*["']([^"']+)["']/i.exec(attrs);
    if (src) {
      if (isModule && !/^[a-z]+:|^\/\//i.test(src[1])) {
        const target = resolveSpecifier(src[1].startsWith('.') || src[1].startsWith('/') ? src[1] : './' + src[1], pageUrl);
        const reason = untrackedReason(target);
        if (reason) problems.push(`module script ${src[1]} in ${short(pageUrl)}: ${reason}`);
        else if (!fs.existsSync(fileURLToPath(target))) problems.push(`missing module script ${src[1]} in ${short(pageUrl)}`);
      }
      continue;
    }
    if (!body.trim()) continue;
    n += 1;
    const id = `${pageUrl}#inline-${n}`;
    try {
      if (isModule) {
        roots.push(moduleFor(id, body));
        inlineModules += 1;
      } else if (!/\btype\s*=/i.test(attrs) || /\btype\s*=\s*["'](text|application)\/javascript["']/i.test(attrs)) {
        new vm.Script(body, { filename: short(id) });
        classicScripts += 1;
      }
    } catch (error) {
      problems.push(`syntax: ${short(id)}: ${error.message}`);
    }
  }
}

for (const mod of roots) {
  if (mod.status !== 'unlinked') continue;
  try {
    // In Node 26, link() also instantiates the graph: a missing export throws here.
    await mod.link(linker);
    if (mod.status !== 'linked') problems.push(`not linked: ${short(mod.identifier)} (${mod.status})`);
  } catch (error) {
    problems.push(`link: ${short(mod.identifier)}: ${error.message}`);
  }
}

const unlinked = [...modules.values()].filter((m) => m.status !== 'linked' && m.status !== 'evaluated');
console.log(`modules parsed: ${modules.size} (inline modules: ${inlineModules}); classic inline scripts parsed: ${classicScripts}`);
console.log(`import edges: ${edges.length}`);
for (const edge of [...new Set(edges)].sort()) console.log(`  ${edge}`);
console.log(`modules not linked: ${unlinked.length}${unlinked.length ? ' -> ' + unlinked.map((m) => short(m.identifier) + ':' + m.status).join(', ') : ''}`);
console.log(`problems: ${problems.length}`);
for (const p of problems) console.log(`  ${p}`);
process.exit(problems.length || unlinked.length ? 1 : 0);
