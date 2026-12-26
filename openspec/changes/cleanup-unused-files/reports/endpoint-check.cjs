// Usage: node endpoint-check.cjs <repoRoot> <workDir> <plan.json> <baseline|after> <outDir>
// The local endpoint check of design D3 of the OpenSpec change cleanup-unused-files (tasks 3.1
// and 6.4): a local server whose providers, Airtable and EmailJS, are replaced by a sink. The
// development guide, section "Local endpoint check", describes the mode for later changes, which
// write their own plan file and output folder and never copy this driver.
// - Plan file: the route under check, the variables it must reveal in the baseline, the canary
//   values, the removed paths, the run-time references, and the pre-existing gaps with their
//   owning changes (knownMissing, notUrls). endpoint-plan.json is this change's plan.
// - Preconditions, checked before anything starts: server.js loads dotenv with no path, so the
//   working directory decides; and its only outbound client is axios, the client that the
//   positive control covers. Node's own clients (fetch, WebSocket, EventSource, http, https and
//   the other network modules) ignore the proxy variables. NODE_USE_ENV_PROXY=1 would make them
//   honor the variables, but Node then refuses every axios request before it connects, because
//   axios's Host header does not match the proxy (env-proxy-probe.cjs). So no environment lets
//   the sink see both kinds, and a server that loads another client, or sets the axios options
//   proxy or adapter, which can route around the variables, stops the run.
// - Environment, built from scratch: SystemRoot, PATH, PORT, HTTPS_PROXY, HTTP_PROXY and the
//   canary values. AIRTABLE_API_KEY, EMAILJS_PRIVATE_KEY and NODE_USE_ENV_PROXY stay unset.
// - Sink: both proxy variables point at a port that this driver holds, and it closes every
//   connection it receives.
// - URL plan: built first. The run stops before any request if it holds an /api/ path, in any
//   letter case, other than the plan's route.
// - Positive control: before the server starts, a child process with the same environment sends
//   a request to https://positive-control.invalid/ and one to http://positive-control.invalid/
//   through the repository's own axios. The sink must count exactly two connections, or the run
//   stops.
// - Server: `node <repoRoot>/server.js`, never npm, in a new folder under <workDir> outside the
//   repository, so dotenv finds no .env. While it runs, any connection to the sink fails the run.
// - Files: a path counts as present only if HEAD tracks it with exactly that letter case (Render
//   runs Linux), and a served file's bytes on disk must equal its blob in HEAD, so the recorded
//   hashes are those of the committed files. Bodies are compared with those bytes, because the
//   fallback answers every unknown path with index.html and status 200.
// - A referenced file that is not tracked fails, unless knownMissing lists it. A file name in a
//   script that is not tracked fails, unless notUrls says why it is not a URL. An entry of either
//   list that no longer matches fails too, so both stay exact.
// - Evidence, written to <outDir> as endpoint-<mode>.json and endpoint-<mode>.md: the commit,
//   and per request the method, path, status, body length, Content-Length and SHA-256, and the
//   control, sink and canary counts. Never environment values, machine paths or server logs.
'use strict';
const fs = require('fs');
const path = require('path');
const http = require('http');
const net = require('net');
const crypto = require('crypto');
const { spawn, execFileSync } = require('child_process');

const USAGE = 'usage: node endpoint-check.cjs <repoRoot> <workDir> <plan.json> <baseline|after> <outDir>';
const [repoArg, workArg, planArg, mode, outArg] = process.argv.slice(2);
if (!repoArg || !workArg || !planArg || !['baseline', 'after'].includes(mode) || !outArg) {
  console.error(USAGE);
  process.exit(2);
}
const repo = path.resolve(repoArg);
const work = path.resolve(workArg);
const outDir = path.resolve(outArg);
const SITE_ORIGIN = 'https://juliangarcia-portfolio.com';
const API_PATH = /^\/api(\/|$)/i;
// Variables a plan may never set: the two keys would let the server reach a provider, and
// NODE_USE_ENV_PROXY would make every axios request fail before the sink could see it.
const NEVER_SET = ['AIRTABLE_API_KEY', 'EMAILJS_PRIVATE_KEY', 'NODE_USE_ENV_PROXY', 'NODE_OPTIONS', 'NO_PROXY', 'ALL_PROXY'];
const BASE_ENV = ['SystemRoot', 'PATH', 'PORT', 'HTTPS_PROXY', 'HTTP_PROXY'];
const NETWORK_MODULES = ['http', 'https', 'http2', 'net', 'tls', 'dgram', 'undici', 'node-fetch', 'got', 'superagent', 'request', 'needle', 'ky'];
// Uses of Node's own clients, which ignore the proxy variables without NODE_USE_ENV_PROXY: a call
// or a reference to the global fetch, and a new WebSocket or EventSource. Words in strings, such
// as "Failed to fetch data", do not match.
const NODE_CLIENTS = /(?<![.\w$])(fetch)\s*\(|\b(?:globalThis|global)\s*\.\s*(fetch)\b|=\s*(fetch)\s*[;,)]|\bnew\s+(WebSocket|EventSource)\b/;
// axios options that can route a request around the proxy variables.
const AXIOS_BYPASS_OPTIONS = /\b(proxy|adapter)\s*:/;
const CONTROL_URLS = ['https://positive-control.invalid/', 'http://positive-control.invalid/'];
// Runs in the control process: argv[1] is the repository's package.json, argv[2] the URLs.
const CONTROL_SCRIPT = `'use strict';
const axios = require('module').createRequire(process.argv[1])('axios');
(async () => {
  const outcomes = [];
  for (const url of JSON.parse(process.argv[2])) {
    const scheme = url.split(':')[0];
    try {
      const res = await axios.get(url, { timeout: 5000 });
      outcomes.push('axios ' + scheme + ': response ' + res.status);
    } catch (error) {
      outcomes.push('axios ' + scheme + ': ' + (error.code || 'error without code'));
    }
  }
  process.stdout.write(JSON.stringify(outcomes));
})();`;
const FILE_EXT = /\.(html|png|jpe?g|svg|webp|gif|ico|pdf|css|js|mjs|json|xml|txt|woff2?)$/i;

const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const stop = (message, code = 1) => {
  console.error(`stopped: ${message}`);
  process.exit(code);
};

/** Reads the plan file and refuses anything that could reach a provider or hide a real value. */
function loadPlan(file) {
  const plan = JSON.parse(fs.readFileSync(file, 'utf8'));
  const lists = ['routeReveals', 'removed', 'runtimeReferences'];
  if (typeof plan.route !== 'string' || !API_PATH.test(plan.route)) stop('the plan needs a route under /api/', 2);
  for (const key of lists) if (!Array.isArray(plan[key])) stop(`the plan needs the list "${key}"`, 2);
  for (const key of ['canaries', 'knownMissing', 'notUrls']) {
    if (!plan[key] || typeof plan[key] !== 'object' || Array.isArray(plan[key])) stop(`the plan needs the object "${key}"`, 2);
  }
  for (const [name, value] of Object.entries(plan.canaries)) {
    if (!/^[A-Z][A-Z0-9_]*$/.test(name) || NEVER_SET.includes(name) || BASE_ENV.includes(name) || /^(NODE_|NPM_)/.test(name)) {
      stop(`the plan may not set ${name}`, 2);
    }
    if (!/^canary_[a-z0-9_]+$/.test(value)) stop(`the canary for ${name} must match canary_[a-z0-9_]+`, 2);
  }
  for (const name of plan.routeReveals) if (!(name in plan.canaries)) stop(`routeReveals names ${name}, which has no canary`, 2);
  return plan;
}

/** Fails unless server.js meets the two preconditions of the mode (design D3). */
function checkPreconditions() {
  const source = fs.readFileSync(path.join(repo, 'server.js'), 'utf8');
  const problems = [];
  const dotenvMentions = (source.match(/dotenv/g) || []).length;
  const plainLoads = (source.match(/require\(\s*['"]dotenv['"]\s*\)\s*\.config\(\s*\)|require\(\s*['"]dotenv\/config['"]\s*\)/g) || []).length;
  if (dotenvMentions !== plainLoads) problems.push('server.js uses dotenv other than as require(\'dotenv\').config() with no arguments, so the working directory may not decide which .env it loads');
  const names = NETWORK_MODULES.map((m) => m.replace(/[.-]/g, '\\$&')).join('|');
  const loads = [...source.matchAll(new RegExp(`(?:require\\(\\s*|from\\s+|import\\(\\s*)['"](?:node:)?(${names})['"]`, 'g'))].map((m) => m[1]);
  if (loads.length) problems.push(`server.js loads ${[...new Set(loads)].join(', ')}, which the positive control does not cover`);
  const nodeClient = NODE_CLIENTS.exec(source);
  if (nodeClient) problems.push(`server.js uses ${nodeClient.slice(1).find(Boolean)}, a Node client that ignores the proxy variables`);
  const bypass = AXIOS_BYPASS_OPTIONS.exec(source);
  if (bypass) problems.push(`server.js sets an option "${bypass[1]}", which can route axios around the proxy variables`);
  return problems;
}

/** The files that HEAD tracks, and their blob ids, by exact path. */
function trackedFiles() {
  const out = execFileSync('git', ['ls-tree', '-r', '-z', 'HEAD'], { cwd: repo, encoding: 'utf8', maxBuffer: 1 << 26 });
  const blobs = new Map();
  for (const entry of out.split('\0').filter(Boolean)) {
    const [meta, file] = entry.split('\t');
    const [, type, id] = meta.split(' ');
    if (type === 'blob') blobs.set(file, id);
  }
  return blobs;
}

/** A port that is free now on 127.0.0.1. */
function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

/** Whether something accepts TCP connections on the port. */
function portAccepts(port) {
  return new Promise((resolve) => {
    const socket = net.connect(port, '127.0.0.1');
    socket.on('connect', () => { socket.destroy(); resolve(true); });
    socket.on('error', () => resolve(false));
  });
}

/** Sends one request to the local server and collects the whole response. */
function request(port, method, urlPath) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path: encodeURI(urlPath), method, agent: false }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
    });
    req.on('error', reject);
    req.setTimeout(15000, () => req.destroy(new Error('timeout')));
    req.end();
  });
}

/** Waits until the child process exits, or the time runs out. */
function waitForExit(child, ms) {
  if (child.exitCode !== null || child.signalCode !== null) return Promise.resolve();
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    child.once('exit', () => { clearTimeout(timer); resolve(); });
  });
}

/** Turns a reference into a site path, `{ dynamic }` for a template, or null for an outside URL. */
function toLocalPath(ref, basePath) {
  let value = ref.trim();
  if (!value || /^(#|mailto:|tel:|javascript:|data:|blob:)/i.test(value)) return null;
  if (value.startsWith(SITE_ORIGIN)) value = value.slice(SITE_ORIGIN.length) || '/';
  else if (/^[a-z][a-z0-9+.-]*:/i.test(value) || value.startsWith('//')) return null;
  if (value.includes('${')) return { dynamic: value };
  return decodeURIComponent(new URL(value, 'http://local' + basePath).pathname);
}

/** Collects the local references of the pages, fragments, modules, stylesheets and site files. */
function collectReferences(tracked) {
  const refs = new Map();
  const jsStrings = new Map();
  const dynamic = [];
  const add = (map, urlPath, source) => {
    if (!map.has(urlPath)) map.set(urlPath, new Set());
    map.get(urlPath).add(source);
  };
  const read = (rel) => fs.readFileSync(path.join(repo, rel), 'utf8');
  const importPattern = /\bfrom\s*['"]([^'"]+)['"]|\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)|^\s*import\s*['"]([^'"]+)['"]/gm;
  const scanScript = (code, source, moduleBase) => {
    for (const m of code.matchAll(importPattern)) {
      const local = toLocalPath(m[1] || m[2] || m[3], moduleBase);
      if (local && typeof local === 'string') add(refs, local, `${source} (import)`);
    }
    // An import specifier resolves against its module, so the file-name scan leaves it out.
    for (const m of code.replace(importPattern, '').matchAll(/(['"`])([^'"`\s]+?)\1/g)) {
      if (!FILE_EXT.test(m[2].split(/[?#]/)[0])) continue;
      // A relative file name in a page script resolves against the page, and every page is at the root.
      const local = toLocalPath(m[2], '/');
      if (local && typeof local === 'object') dynamic.push(`${source}: ${local.dynamic}`);
      else if (local) add(jsStrings, local, source);
    }
  };
  const files = [...tracked.keys()].sort();
  const pages = files.filter((f) => !f.includes('/') && f.endsWith('.html'));
  const fragments = files.filter((f) => /^components\/[^/]+\.html$/.test(f));
  for (const file of [...pages, ...fragments]) {
    const html = read(file);
    // Fragments are injected into root pages, so their references resolve against '/'.
    for (const m of html.matchAll(/\b(href|src|content|poster|data-src)\s*=\s*(["'])(.*?)\2/gis)) {
      const [, attr, , value] = m;
      if (attr.toLowerCase() === 'content' && !value.startsWith(SITE_ORIGIN) && !FILE_EXT.test(value)) continue;
      const local = toLocalPath(value, '/');
      if (local && typeof local === 'object') dynamic.push(`${file}: ${local.dynamic}`);
      else if (local) add(refs, local, `${file} (${attr})`);
    }
    for (const m of html.matchAll(/srcset\s*=\s*(["'])(.*?)\1/gis)) {
      for (const part of m[2].split(',')) {
        const local = toLocalPath(part.trim().split(/\s+/)[0], '/');
        if (local && typeof local === 'string') add(refs, local, `${file} (srcset)`);
      }
    }
    for (const m of html.matchAll(/url\(\s*(['"]?)([^'")]+)\1\s*\)/gi)) {
      const local = toLocalPath(m[2], '/');
      if (local && typeof local === 'string') add(refs, local, `${file} (css url)`);
    }
    for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
      if (m[2].trim()) scanScript(m[2], `${file} (inline script)`, '/');
    }
  }
  for (const rel of files.filter((f) => f.startsWith('js/') && f.endsWith('.js'))) {
    scanScript(read(rel), rel, '/' + rel.slice(0, rel.lastIndexOf('/') + 1));
  }
  for (const rel of files.filter((f) => f.startsWith('css/') && f.endsWith('.css'))) {
    for (const m of read(rel).matchAll(/url\(\s*(['"]?)([^'")]+)\1\s*\)|@import\s+(['"])([^'"]+)\3/gi)) {
      const local = toLocalPath(m[2] || m[4], '/' + rel.slice(0, rel.lastIndexOf('/') + 1));
      if (local && typeof local === 'string') add(refs, local, `${rel} (css)`);
    }
  }
  for (const file of ['sitemap.xml', 'robots.txt'].filter((f) => tracked.has(f))) {
    add(refs, '/' + file, 'site root file');
    for (const m of read(file).matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>|^Sitemap:\s*(\S+)/gim)) {
      const local = toLocalPath(m[1] || m[2], '/');
      if (local && typeof local === 'string') add(refs, local, file);
    }
  }
  return { pages, refs, jsStrings, dynamic };
}

/** Runs the positive control and returns its outcomes; the sink counts its connections. */
async function runPositiveControl(cwd, env) {
  const control = spawn(process.execPath, ['-e', CONTROL_SCRIPT, path.join(repo, 'package.json'), JSON.stringify(CONTROL_URLS)],
    { cwd, env, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  let out = '';
  let err = '';
  control.stdout.on('data', (d) => { out += d; });
  control.stderr.on('data', (d) => { err += d; });
  await waitForExit(control, 30000);
  if (control.exitCode !== 0) {
    control.kill();
    throw new Error(`the positive control failed (exit code ${control.exitCode}): ${err.split('\n')[0]}`);
  }
  return JSON.parse(out);
}

/** Writes the evidence files to the output folder. */
function writeEvidence(results) {
  const base = path.join(outDir, `endpoint-${mode}`);
  fs.writeFileSync(`${base}.json`, JSON.stringify(results, null, 2) + '\n');
  const lines = [
    `# Endpoint check: ${mode}`,
    '',
    `Run of design D3 at ${results.ranAt}, Node.js ${results.node}, on commit \`${results.commit}\`, with the plan \`${results.plan}\` (SHA-256 \`${results.planSha256.slice(0, 16)}\`). Written by \`endpoint-check.cjs\` (SHA-256 \`${results.driverSha256.slice(0, 16)}\`); the same data is in \`endpoint-${mode}.json\`.`,
    '',
    `- Preconditions: ${results.preconditions.length ? results.preconditions.join('; ') : 'met (server.js loads dotenv with no path, and its only outbound client is axios)'}.`,
    `- Positive control: ${results.control.connections} sink connections (exactly ${results.control.expected} expected); outcomes: ${results.control.outcomes.join(', ')}.`,
    `- Sink connections while the server ran: ${results.sink.connectionsWhileServerRan}.`,
    `- Served files whose bytes on disk equal their blob in HEAD: ${results.blobs.matching} of ${results.blobs.checked}.`,
    `- Responses scanned for canary values: ${results.canary.responsesScanned}; responses that hold one: ${results.canary.carriers.length ? results.canary.carriers.join(', ') : 'none'}.`,
    `- Failures: ${results.failures.length}.`,
    '',
    '| Method | Path | Status | Body bytes | Content-Length | SHA-256 of the body (first 16 hex digits) |',
    '|---|---|---|---|---|---|',
    ...results.evidence.map((e) => `| ${e.method} | \`${e.path}\` | ${e.status} | ${e.bodyLength} | ${e.contentLength ?? 'none'} | \`${e.sha256.slice(0, 16)}\` |`),
  ];
  fs.writeFileSync(`${base}.md`, lines.join('\n') + '\n');
}

(async () => {
  const plan = loadPlan(path.resolve(planArg));
  const canaryValues = Object.values(plan.canaries);
  const revealed = plan.routeReveals.map((name) => plan.canaries[name]);
  const cwd = path.join(work, `endpoint-cwd-${mode}`);
  const relToRepo = path.relative(repo, cwd);
  const outside = relToRepo === '..' || relToRepo.startsWith('..' + path.sep) || path.isAbsolute(relToRepo);
  if (!outside) stop('the work folder must be outside the repository', 2);
  if (!fs.existsSync(outDir) || !fs.statSync(outDir).isDirectory()) stop('the output folder does not exist', 2);
  const preconditions = checkPreconditions();
  if (preconditions.length) stop(`preconditions not met: ${preconditions.join('; ')}`);

  const results = {
    mode,
    ranAt: new Date().toISOString(),
    node: process.version,
    commit: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: repo, encoding: 'utf8' }).trim(),
    plan: path.basename(planArg),
    planSha256: sha256(fs.readFileSync(path.resolve(planArg))),
    driverSha256: sha256(fs.readFileSync(__filename)),
    preconditions,
    control: { expected: CONTROL_URLS.length, connections: 0, outcomes: [] },
    sink: { connectionsWhileServerRan: 0 },
    blobs: { checked: 0, matching: 0 },
    canary: { responsesScanned: 0, carriers: [] },
    checks: [],
    failures: [],
    knownMissing: [],
    notUrls: [],
    dynamicReferences: [],
    evidence: [],
  };
  const fail = (msg) => results.failures.push(msg);

  // The URL plan, built before anything runs, from the files that HEAD tracks.
  const tracked = trackedFiles();
  const trackedLower = new Map([...tracked.keys()].map((f) => [f.toLowerCase(), f]));
  const relOf = (urlPath) => (urlPath === '/' ? 'index.html' : urlPath.replace(/^\//, ''));
  const diskFile = (urlPath) => (tracked.has(relOf(urlPath)) ? path.join(repo, relOf(urlPath)) : null);
  const caseNote = (urlPath) => {
    const near = trackedLower.get(relOf(urlPath).toLowerCase());
    return near && near !== relOf(urlPath) ? `; git tracks it only as ${near}, and Render's file system is case-sensitive` : '';
  };
  const { pages, refs, jsStrings, dynamic } = collectReferences(tracked);
  const jsOnDisk = [...jsStrings].filter(([p]) => diskFile(p)).sort();
  const jsNotOnDisk = [...jsStrings].filter(([p]) => !diskFile(p)).sort();
  const urlPlan = new Set([
    ...pages.map((p) => '/' + p), '/',
    ...[...refs.keys()].sort(),
    ...jsOnDisk.map(([p]) => p),
    plan.route,
    ...plan.removed.map((r) => '/' + r),
  ]);
  const forbidden = [...urlPlan].filter((p) => API_PATH.test(p) && p !== plan.route);
  if (forbidden.length) stop(`before any request, the plan holds other /api/ paths: ${forbidden.join(', ')}`);
  const unplannedRuntime = plan.runtimeReferences.filter((p) => !urlPlan.has(p));
  if (unplannedRuntime.length) fail(`run-time references missing from the plan: ${unplannedRuntime.join(', ')}`);

  // The served files must be the committed ones, byte for byte.
  const servedFiles = [...new Set([...urlPlan].map((p) => diskFile(p)).filter(Boolean).map((f) => path.relative(repo, f).split(path.sep).join('/')))].sort();
  const rawIds = execFileSync('git', ['hash-object', '--no-filters', '--stdin-paths'], { cwd: repo, input: servedFiles.join('\n') + '\n', encoding: 'utf8' }).trim().split('\n');
  servedFiles.forEach((file, i) => {
    results.blobs.checked += 1;
    if (rawIds[i] === tracked.get(file)) results.blobs.matching += 1;
    else fail(`the working copy of ${file} differs from its blob in HEAD (line endings or an uncommitted change)`);
  });

  fs.rmSync(cwd, { recursive: true, force: true });
  fs.mkdirSync(cwd, { recursive: true });

  // The sink: both proxy variables point here, and it closes every connection.
  let sinkConnections = 0;
  const sink = net.createServer((socket) => { sinkConnections += 1; socket.destroy(); });
  await new Promise((resolve) => sink.listen(0, '127.0.0.1', resolve));
  const proxy = `http://127.0.0.1:${sink.address().port}`;
  const port = await freePort();
  const env = {
    SystemRoot: process.env.SystemRoot,
    PATH: process.env.PATH,
    PORT: String(port),
    HTTPS_PROXY: proxy,
    HTTP_PROXY: proxy,
    ...plan.canaries,
  };

  let child = null;
  const responses = new Map();
  const requestPath = async (method, urlPath) => {
    if (!urlPlan.has(urlPath)) throw new Error(`path outside the plan: ${urlPath}`);
    const key = `${method} ${urlPath}`;
    if (responses.has(key)) return responses.get(key);
    const res = await request(port, method, urlPath);
    responses.set(key, res);
    const contentLength = res.headers['content-length'] === undefined ? null : Number(res.headers['content-length']);
    results.evidence.push({ method, path: urlPath, status: res.status, bodyLength: res.body.length, contentLength, sha256: sha256(res.body) });
    return res;
  };

  try {
    // Positive control (constitution 2.4): a count of zero would prove nothing.
    results.control.outcomes = await runPositiveControl(cwd, env);
    await delay(300);
    results.control.connections = sinkConnections;
    if (sinkConnections !== results.control.expected) {
      throw new Error(`positive control: the sink counted ${sinkConnections} connections, expected ${results.control.expected}; stopped before the server started`);
    }
    results.checks.push(`positive control: the sink counted ${sinkConnections} connections, one per request (${results.control.outcomes.join(', ')})`);
    sinkConnections = 0;

    child = spawn(process.execPath, [path.join(repo, 'server.js')], { cwd, env, stdio: ['ignore', 'ignore', 'ignore'], windowsHide: true });
    let up = false;
    for (let i = 0; i < 100 && !up; i += 1) {
      if (child.exitCode !== null) break;
      up = await portAccepts(port);
      if (!up) await delay(150);
    }
    if (!up) throw new Error(`the server did not start (exit code ${child.exitCode})`);
    const indexBytes = fs.readFileSync(path.join(repo, 'index.html'));
    const isFallback = (res) => res.status === 200 && res.body.equals(indexBytes);
    const servesDisk = (res, file) => res.status === 200 && res.body.equals(fs.readFileSync(file));

    let pagesOk = 0;
    for (const page of pages) {
      const res = await requestPath('GET', '/' + page);
      if (servesDisk(res, path.join(repo, page))) pagesOk += 1;
      else fail(`page /${page}: status ${res.status}, ${isFallback(res) ? 'the index.html fallback' : 'body differs from disk'}`);
    }
    if (!isFallback(await requestPath('GET', '/'))) fail('/ does not return index.html');
    results.checks.push(`pages: ${pagesOk}/${pages.length} return 200 with their own bytes; / returns index.html`);

    let refsOk = 0;
    let refsOnDisk = 0;
    for (const urlPath of [...refs.keys()].sort()) {
      const disk = diskFile(urlPath);
      const res = await requestPath('GET', urlPath);
      const sources = [...refs.get(urlPath)].join('; ');
      if (!disk) {
        const owner = plan.knownMissing[urlPath];
        if (owner) results.knownMissing.push(`${urlPath} <- ${sources}; owned by ${owner}; status ${res.status}${isFallback(res) ? ', the fallback' : ''}`);
        else fail(`reference not tracked: ${urlPath} <- ${sources} (status ${res.status}${isFallback(res) ? ', the fallback' : ''}${caseNote(urlPath)})`);
        continue;
      }
      refsOnDisk += 1;
      if (servesDisk(res, disk)) refsOk += 1;
      else fail(`reference ${urlPath}: status ${res.status}, body differs from disk`);
    }
    for (const [urlPath, owner] of Object.entries(plan.knownMissing)) {
      if (!refs.has(urlPath) || diskFile(urlPath)) fail(`stale knownMissing entry ${urlPath} (${owner}): it is no longer a missing reference`);
    }
    results.checks.push(`referenced local files that git tracks: ${refsOk}/${refsOnDisk} return 200 with their own bytes; known missing: ${results.knownMissing.length}`);

    let stringsOk = 0;
    for (const [urlPath] of jsOnDisk) {
      const res = await requestPath('GET', urlPath);
      if (servesDisk(res, diskFile(urlPath))) stringsOk += 1;
      else fail(`file name in a script ${urlPath}: status ${res.status}, body differs from disk`);
    }
    for (const [urlPath, sources] of jsNotOnDisk) {
      const reason = plan.notUrls[urlPath];
      if (reason) results.notUrls.push(`${urlPath} <- ${[...sources].join('; ')}: ${reason}`);
      else fail(`file name in a script, not tracked: ${urlPath} <- ${[...sources].join('; ')}${caseNote(urlPath)}`);
    }
    for (const [urlPath, reason] of Object.entries(plan.notUrls)) {
      if (!jsNotOnDisk.some(([p]) => p === urlPath)) fail(`stale notUrls entry ${urlPath} (${reason}): no script names it any more, or it is tracked`);
    }
    results.checks.push(`file names in scripts that git tracks: ${stringsOk}/${jsOnDisk.length} served with their own bytes; not URLs: ${results.notUrls.length}`);
    for (const runtimePath of plan.runtimeReferences) {
      const res = await requestPath('GET', runtimePath);
      const disk = diskFile(runtimePath);
      if (!disk || !servesDisk(res, disk)) fail(`run-time reference ${runtimePath}: status ${res.status}, not served from disk${caseNote(runtimePath)}`);
    }
    results.checks.push(`run-time references served from disk: ${plan.runtimeReferences.join(', ')}`);
    results.dynamicReferences = dynamic;

    const route = plan.route;
    const routeGet = await requestPath('GET', route);
    const routeHead = await requestPath('HEAD', route);
    const getType = String(routeGet.headers['content-type']).split(';')[0];
    const headType = String(routeHead.headers['content-type']).split(';')[0];
    const headLength = Number(routeHead.headers['content-length']);
    const routeCanaries = canaryValues.filter((v) => routeGet.body.includes(v));
    const headMatchesGet = routeHead.status === routeGet.status && headType === getType && headLength === routeGet.body.length && routeHead.body.length === 0;
    if (!headMatchesGet) fail(`HEAD ${route}: status ${routeHead.status}, ${headType}, Content-Length ${headLength}, does not match GET (status ${routeGet.status}, ${getType}, ${routeGet.body.length} bytes)`);
    if (mode === 'baseline') {
      const all = revealed.every((v) => routeGet.body.includes(v));
      if (routeGet.status === 200 && getType === 'application/json' && all) {
        results.checks.push(`GET ${route}: DETECTED, status 200, application/json, the body holds the canary values of ${plan.routeReveals.join(', ')}; HEAD answers the same status, type and length with no body`);
      } else {
        fail(`GET ${route}: the baseline did not detect the route (status ${routeGet.status}, ${getType}, canaries ${routeCanaries.length})`);
      }
    } else if (isFallback(routeGet) && routeCanaries.length === 0) {
      results.checks.push(`GET ${route}: PASS, the index.html fallback, no canary value; HEAD answers the same status, type and length with no body`);
    } else {
      fail(`GET ${route}: status ${routeGet.status}, fallback ${isFallback(routeGet)}, canaries ${routeCanaries.length}`);
    }

    for (const rel of plan.removed) {
      const res = await requestPath('GET', '/' + rel);
      const disk = diskFile('/' + rel);
      if (mode === 'baseline') {
        if (disk && servesDisk(res, disk)) results.checks.push(`/${rel}: tracked and served (removed or renamed by the change)`);
        else fail(`/${rel}: expected tracked and served in the baseline${caseNote('/' + rel)}`);
      } else if (!disk && isFallback(res)) {
        results.checks.push(`/${rel}: PASS, gone; answers the index.html fallback`);
      } else {
        fail(`/${rel}: tracked ${Boolean(disk)}, status ${res.status}, fallback ${isFallback(res)}`);
      }
    }

    // In the baseline the route itself is expected to hold canaries; any other holder fails.
    const carriers = [...responses]
      .filter(([key, res]) => (mode === 'after' || (key !== `GET ${route}`)) && canaryValues.some((v) => res.body.includes(v)))
      .map(([key]) => key);
    const extraInRoute = mode === 'baseline' ? canaryValues.filter((v) => !revealed.includes(v) && routeGet.body.includes(v)) : [];
    results.canary = { responsesScanned: responses.size, carriers };
    if (carriers.length) fail(`canary values found in: ${carriers.join(', ')}`);
    if (extraInRoute.length) fail(`GET ${route} also holds ${extraInRoute.length} canary value(s) the plan does not expect it to reveal`);
    results.checks.push(`responses scanned for canary values: ${responses.size}; holders ${mode === 'baseline' ? 'besides GET of the route' : 'anywhere'}: ${carriers.length}`);

    const contactJs = responses.get('GET /js/contact.js');
    if (contactJs) results.checks.push(`/js/contact.js headers: Cache-Control "${contactJs.headers['cache-control']}", ETag ${contactJs.headers.etag ? 'present' : 'absent'}, Last-Modified ${contactJs.headers['last-modified'] ? 'present' : 'absent'}`);
  } catch (error) {
    fail(`run error: ${error.message}`);
  } finally {
    if (child) {
      child.kill();
      await waitForExit(child, 5000);
    }
    await new Promise((resolve) => sink.close(resolve));
  }
  if (child) {
    results.sink.connectionsWhileServerRan = sinkConnections;
    if (sinkConnections) fail(`the sink received ${sinkConnections} connection(s) while the server ran: an outbound call was attempted`);
    results.checks.push(`sink connections while the server ran: ${sinkConnections}`);
  }
  results.checks.push(`served files whose bytes on disk equal their blob in HEAD: ${results.blobs.matching}/${results.blobs.checked}`);

  writeEvidence(results);
  fs.rmSync(cwd, { recursive: true, force: true });
  console.log(`mode: ${mode} | commit: ${results.commit.slice(0, 7)} | requests: ${results.evidence.length} | evidence: endpoint-${mode}.json and endpoint-${mode}.md`);
  for (const c of results.checks) console.log(`  ok   ${c}`);
  console.log(`  known missing references: ${results.knownMissing.length}`);
  for (const m of results.knownMissing) console.log(`       ${m}`);
  console.log(`  file names in scripts that are not URLs: ${results.notUrls.length}`);
  for (const m of results.notUrls) console.log(`       ${m}`);
  console.log(`  dynamic references (not requested): ${results.dynamicReferences.length}`);
  for (const m of results.dynamicReferences) console.log(`       ${m}`);
  console.log(`failures: ${results.failures.length}`);
  for (const f of results.failures) console.log(`  FAIL ${f}`);
  process.exit(results.failures.length ? 1 : 0);
})();
