// Usage: node controls.cjs <repoRoot> <baseRef> <yaml-package-dir>
// The negative controls of the check scripts of the OpenSpec change cleanup-unused-files. Each one
// builds a bad input in a new temporary folder outside the repository, runs one check on it, and
// expects that check to fail with a given exit code and message. A check that passes on a bad
// input proves nothing, so this script fails if any control does not fail as expected.
// <baseRef> is the commit before the change: 33ab28c, or origin/main after the merge of task 7.3,
// whose tree is the same. Nothing here starts the server, sends a request or writes inside the
// repository; the fixture repositories are created with `git init` and `git add` only, and are
// deleted at the end.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync, execFileSync } = require('child_process');

const [repoArg, baseRef, yamlDir] = process.argv.slice(2);
if (!repoArg || !baseRef || !yamlDir) {
  console.error('usage: node controls.cjs <repoRoot> <baseRef> <yaml-package-dir>');
  process.exit(2);
}
const repo = path.resolve(repoArg);
const here = __dirname;
const YAML = require(yamlDir);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cleanup-controls-'));
const EMPTY_TREE = '4b825dc642cb6eb9a060e54bf8d69288fbee4904';

const write = (file, text) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
  return file;
};
const gitShow = (ref, file) => execFileSync('git', ['show', `${ref}:${file}`], { cwd: repo, encoding: 'utf8', maxBuffer: 1 << 26 });
/** A fixture folder that git tracks (index only, no commit). */
const fixtureRepo = (name, files) => {
  const dir = path.join(tmp, name);
  for (const [rel, text] of Object.entries(files)) write(path.join(dir, rel), text);
  execFileSync('git', ['init', '-q'], { cwd: dir });
  execFileSync('git', ['-c', 'core.autocrlf=false', 'add', '--', '.'], { cwd: dir });
  return dir;
};
/** Runs one check script with node and returns its exit code and output. */
const run = (args) => {
  const r = spawnSync(process.execPath, args, { cwd: tmp, encoding: 'utf8', maxBuffer: 1 << 26 });
  return { code: r.status, out: `${r.stdout}\n${r.stderr}` };
};
const editYaml = (text, edit) => {
  const doc = YAML.parseDocument(text);
  edit(doc);
  return doc.toString();
};

const controls = [
  {
    name: 'lockfile-compare: the base lockfile compared with itself still holds what only live-server needed',
    expect: { code: 1, has: 'only live-server needed but still present' },
    run: () => {
      const base = write(path.join(tmp, 'lock', 'base.json'), gitShow(baseRef, 'package-lock.json'));
      return run([path.join(here, 'lockfile-compare.cjs'), base, base, 'live-server']);
    },
  },
  {
    name: 'lockfile-compare: a retained entry with a changed version',
    expect: { code: 1, has: 'node_modules/express' },
    run: () => {
      const base = write(path.join(tmp, 'lock', 'base.json'), gitShow(baseRef, 'package-lock.json'));
      const lock = JSON.parse(fs.readFileSync(path.join(repo, 'package-lock.json'), 'utf8'));
      lock.packages['node_modules/express'].version = '0.0.0-control';
      const after = write(path.join(tmp, 'lock', 'changed.json'), JSON.stringify(lock, null, 2));
      return run([path.join(here, 'lockfile-compare.cjs'), base, after, 'live-server']);
    },
  },
  {
    name: 'audit-compare: the production audits in reverse order report new advisories',
    expect: { code: 1, has: 'new advisories:' },
    run: () => run([path.join(here, 'audit-compare.cjs'), path.join(here, 'audit-after-prod.json'), path.join(here, 'audit-before-prod.json')]),
  },
  {
    name: 'openapi-check: a schema that nothing references',
    expect: { code: 1, has: 'ControlOrphan' },
    run: () => {
      const text = editYaml(fs.readFileSync(path.join(repo, 'docs/reference/api-spec.yml'), 'utf8'), (doc) => {
        doc.setIn(['components', 'schemas', 'ControlOrphan'], doc.createNode({ type: 'object' }));
      });
      return run([path.join(here, 'openapi-check.cjs'), yamlDir, write(path.join(tmp, 'openapi', 'orphan.yml'), text)]);
    },
  },
  {
    name: 'openapi-check: two operations with the same operationId',
    expect: { code: 1, has: 'operationId' },
    run: () => {
      const text = editYaml(fs.readFileSync(path.join(repo, 'docs/reference/api-spec.yml'), 'utf8'), (doc) => {
        const ops = [];
        for (const [route, item] of Object.entries(doc.toJS().paths)) {
          for (const method of Object.keys(item)) if (item[method] && item[method].operationId) ops.push([route, method]);
        }
        const first = doc.getIn(['paths', ...ops[0], 'operationId']);
        doc.setIn(['paths', ...ops[1], 'operationId'], first);
      });
      return run([path.join(here, 'openapi-check.cjs'), yamlDir, write(path.join(tmp, 'openapi', 'duplicate.yml'), text)]);
    },
  },
  {
    name: 'openapi-check: a $ref to a schema that does not exist',
    expect: { code: 1, has: 'ControlMissing' },
    run: () => {
      const source = fs.readFileSync(path.join(repo, 'docs/reference/api-spec.yml'), 'utf8');
      const first = /\$ref:\s*['"]?#\/components\/schemas\/(\w+)['"]?/.exec(source);
      const text = source.replace(first[0], first[0].replace(first[1], 'ControlMissing'));
      return run([path.join(here, 'openapi-check.cjs'), yamlDir, write(path.join(tmp, 'openapi', 'missing-ref.yml'), text)]);
    },
  },
  {
    name: 'config-reads-check: four reads of keys that js/config.js does not define',
    expect: { code: 1, has: 'problems: 4' },
    run: () => {
      const dir = path.join(tmp, 'config-reads');
      write(path.join(dir, 'js', 'config.js'), "export const CONFIG = { A: { B: 1 }, C: 'c' };\n");
      write(path.join(dir, 'js', 'reader.js'), [
        "import { CONFIG } from './config.js';",
        'export const chain = CONFIG.A.Z;',
        'const { Q } = CONFIG.A;',
        'export class Reader { constructor() { this.cfg = CONFIG.A; } read() { return this.cfg.W + Q; } }',
        '',
      ].join('\n'));
      write(path.join(dir, 'index.html'), '<script type="module">import { CONFIG } from "./js/config.js"; console.error(CONFIG.NOPE);</script>\n');
      return run([path.join(here, 'config-reads-check.mjs'), dir]);
    },
  },
  {
    name: 'module-graph-check: a missing export, an untracked file, a wrong letter case and a missing module script',
    expect: { code: 1, has: 'problems: 4', alsoHas: ['differs only in letter case', 'is not tracked by git', "export named 'x'"] },
    run: () => {
      const dir = fixtureRepo('module-graph', {
        'js/a.js': "import { x } from './b.js';\nexport const a = x;\n",
        'js/b.js': 'export const z = 1;\n',
        'js/c.js': "import './missing.js';\n",
        'js/d.js': "import { y } from './Mixed-Case.js';\nexport const d = y;\n",
        'js/mixed-case.js': 'export const y = 1;\n',
        'index.html': '<script type="module" src="js/Gone.js"></script>\n',
      });
      return run(['--experimental-vm-modules', path.join(here, 'module-graph-check.mjs'), dir]);
    },
  },
  {
    name: 'line-map: a range that did not move, and the old text in the new document',
    expect: { code: 1, has: '' },
    run: () => {
      const mapping = [
        { doc: 'ai-specs/agents/software-architect.md', file: 'server.js', old: '201-204', new: '201-204', oldText: '(`server.js:201-204`)', newText: '(`server.js:188-191`)' },
        { doc: 'ai-specs/agents/software-architect.md', file: 'server.js', old: '201-204', new: '188-191', oldText: '(`server.js:201-204`)', newText: '(`server.js:201-204`)' },
      ];
      const file = write(path.join(tmp, 'line-map', 'bad.json'), JSON.stringify(mapping));
      const result = run([path.join(here, 'line-map.cjs'), repo, baseRef, file]);
      const failures = /failures:\s*(\d+)/i.exec(result.out);
      return { ...result, note: failures ? `failures reported: ${failures[1]}` : '' };
    },
  },
  {
    name: 'node --check: an ES module with a syntax error',
    expect: { code: 1, has: 'SyntaxError' },
    run: () => run(['--check', write(path.join(tmp, 'syntax', 'bad.mjs'), 'export const x = ;\n')]),
  },
  {
    name: 'link-check: a missing file, a missing heading and a stale known gap',
    expect: { code: 1, has: 'problems: 3', alsoHas: ['no tracked file or folder', 'no heading or id', 'stale known gap'] },
    run: () => {
      const dir = fixtureRepo('links', {
        'doc.md': '# Doc\n\nSee [the other](other.md#real-heading), [nothing](missing.md) and [a wrong heading](other.md#no-such-heading).\n',
        'other.md': '# Real heading\n',
      });
      const gaps = write(path.join(tmp, 'links-gaps.json'), JSON.stringify({ 'doc.md': { 'gone.md': 'control' } }));
      return run([path.join(here, 'link-check.cjs'), dir, EMPTY_TREE, gaps]);
    },
  },
  {
    name: 'endpoint-check: an /api/ path in another letter case stops the run before any request',
    expect: { code: 1, has: 'other /api/ paths: /API/airtable/control' },
    run: () => {
      const plan = JSON.parse(fs.readFileSync(path.join(here, 'endpoint-plan.json'), 'utf8'));
      plan.removed = [...plan.removed, 'API/airtable/control'];
      const file = write(path.join(tmp, 'endpoint', 'api-case.json'), JSON.stringify(plan));
      return run([path.join(here, 'endpoint-check.cjs'), repo, path.join(tmp, 'endpoint'), file, 'after', path.join(tmp, 'endpoint')]);
    },
  },
  {
    name: 'endpoint-check: a work folder inside the repository',
    expect: { code: 2, has: 'outside the repository' },
    run: () => {
      write(path.join(tmp, 'endpoint', 'keep'), '');
      return run([path.join(here, 'endpoint-check.cjs'), repo, repo, path.join(here, 'endpoint-plan.json'), 'after', path.join(tmp, 'endpoint')]);
    },
  },
  {
    name: 'endpoint-check: a plan that sets a provider key',
    expect: { code: 2, has: 'may not set AIRTABLE_API_KEY' },
    run: () => {
      const plan = JSON.parse(fs.readFileSync(path.join(here, 'endpoint-plan.json'), 'utf8'));
      plan.canaries.AIRTABLE_API_KEY = 'canary_key_control';
      const file = write(path.join(tmp, 'endpoint', 'key.json'), JSON.stringify(plan));
      return run([path.join(here, 'endpoint-check.cjs'), repo, path.join(tmp, 'endpoint'), file, 'after', path.join(tmp, 'endpoint')]);
    },
  },
  {
    name: 'endpoint-check: a server that loads .env from a path and calls fetch',
    expect: { code: 1, has: 'preconditions not met', alsoHas: ['dotenv', 'uses fetch'] },
    run: () => {
      const dir = fixtureRepo('endpoint-server', {
        'server.js': "require('dotenv').config({ path: '/elsewhere/.env' });\nfetch('https://example.invalid/');\n",
      });
      write(path.join(tmp, 'endpoint', 'keep'), '');
      return run([path.join(here, 'endpoint-check.cjs'), dir, path.join(tmp, 'endpoint'), path.join(here, 'endpoint-plan.json'), 'after', path.join(tmp, 'endpoint')]);
    },
  },
];

let failed = 0;
try {
  for (const control of controls) {
    const result = control.run();
    const expected = [control.expect.has, ...(control.expect.alsoHas || [])];
    const ok = result.code === control.expect.code && expected.every((text) => result.out.includes(text));
    if (!ok) failed += 1;
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${control.name}: exit ${result.code} (expected ${control.expect.code})${result.note ? `; ${result.note}` : ''}`);
    if (!ok) console.log(result.out.split('\n').filter(Boolean).slice(0, 12).map((l) => `       ${l}`).join('\n'));
  }
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
console.log(`controls: ${controls.length}; not failing as expected: ${failed}`);
process.exit(failed ? 1 : 0);
