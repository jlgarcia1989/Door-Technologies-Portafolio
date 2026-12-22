// Usage: node endpoint-check.cjs <repoRoot> <workDir> <baseline|after>
// Check of design D3 (tasks 3.1 and 6.4) of the OpenSpec change cleanup-unused-files: a local
// server whose providers, Airtable and EmailJS, are replaced by a sink.
// - Environment, built from scratch: SystemRoot, PATH, PORT, HTTPS_PROXY, HTTP_PROXY and three
//   EmailJS canary values. AIRTABLE_API_KEY and EMAILJS_PRIVATE_KEY stay unset.
// - Sink: both proxy variables point at a port that this driver holds, and it closes every
//   connection it receives.
// - URL plan: built first. The run stops before any request if the plan holds an /api/ path other
//   than /api/emailjs-config.
// - Positive control: before the server starts, a child process with the same environment sends
//   one request to https://positive-control.invalid/ and one to http://positive-control.invalid/
//   through the repository's own axios. The sink must count exactly two connections, or the run
//   stops.
// - Server: `node <repoRoot>/server.js`, never npm, in a new folder under <workDir> outside the
//   repository, so dotenv finds no .env. While it runs, any connection to the sink fails the run.
// - Bodies are compared with the files on disk, because the fallback answers every unknown path
//   with index.html and status 200.
// - A referenced file that is not on disk fails, unless KNOWN_MISSING lists it with the change
//   that owns it. A file name in a script that is not on disk fails, unless NOT_URLS says why it
//   is not a URL. An entry of either list that no longer matches fails too, so both stay exact.
// - Evidence, written next to this script as endpoint-<mode>.json and endpoint-<mode>.md: per
//   request the method, path, status, body length, Content-Length and SHA-256, and the control,
//   sink and canary counts. Never environment values or server logs.
'use strict';
const fs = require('fs');
const path = require('path');
const http = require('http');
const net = require('net');
const crypto = require('crypto');
const { spawn } = require('child_process');

const [repoArg, workArg, mode] = process.argv.slice(2);
if (!repoArg || !workArg || !['baseline', 'after'].includes(mode)) {
  console.error('usage: node endpoint-check.cjs <repoRoot> <workDir> <baseline|after>');
  process.exit(2);
}
const repo = path.resolve(repoArg);
const work = path.resolve(workArg);
const SITE_ORIGIN = 'https://juliangarcia-portfolio.com';
const ROUTE = '/api/emailjs-config';
const REMOVED = [
  'js/services/emailService.js', // renamed to email-service.js (design D5)
  'js/services/airtableService.js',
  'cv-template.html',
  'skills-lock.json',
  'assets/antigravity_platform_mockup.png',
  'assets/securefin_system_mockup.png',
  'assets/signature.png',
];
// Fetched at run time by a module, so a page never links them (design, Context).
const RUNTIME_REFERENCES = ['/components/header.html', '/components/footer.html', '/cv-print.html', '/index.html'];
const KNOWN_MISSING = new Map([
  ['/assets/og-image.png', 'content-and-accessibility-fixes'],
]);
const NOT_URLS = new Map([
  ['/Julian_Garcia_CV_Premium.pdf', 'a download file name for html2pdf, not a URL'],
]);
const CANARY = {
  EMAILJS_SERVICE_ID: 'canary_service_7f3a91',
  EMAILJS_TEMPLATE_ID: 'canary_template_9c1d42',
  EMAILJS_PUBLIC_KEY: 'canary_public_4b8e63',
};
const CANARY_VALUES = Object.values(CANARY);
const CONTROL_URLS = ['https://positive-control.invalid/', 'http://positive-control.invalid/'];
// Runs in the control process: argv[1] is the repository's package.json, argv[2] the URLs.
const CONTROL_SCRIPT = `'use strict';
const axios = require('module').createRequire(process.argv[1])('axios');
(async () => {
  const outcomes = [];
  for (const url of JSON.parse(process.argv[2])) {
    try {
      const res = await axios.get(url, { timeout: 5000 });
      outcomes.push('response ' + res.status);
    } catch (error) {
      outcomes.push(error.code || 'error without code');
    }
  }
  process.stdout.write(JSON.stringify(outcomes));
})();`;
const FILE_EXT = /\.(html|png|jpe?g|svg|webp|gif|ico|pdf|css|js|mjs|json|xml|txt|woff2?)$/i;

const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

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
function collectReferences() {
  const refs = new Map();
  const jsStrings = new Map();
  const dynamic = [];
  const add = (map, urlPath, source) => {
    if (!map.has(urlPath)) map.set(urlPath, new Set());
    map.get(urlPath).add(source);
  };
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
  const pages = fs.readdirSync(repo).filter((f) => f.endsWith('.html')).sort();
  const fragments = fs.existsSync(path.join(repo, 'components'))
    ? fs.readdirSync(path.join(repo, 'components')).filter((f) => f.endsWith('.html')).sort().map((f) => 'components/' + f)
    : [];
  for (const file of [...pages, ...fragments]) {
    const html = fs.readFileSync(path.join(repo, file), 'utf8');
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
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    return e.isDirectory() ? walk(full) : [full];
  });
  for (const full of walk(path.join(repo, 'js')).filter((f) => f.endsWith('.js')).sort()) {
    const rel = path.relative(repo, full).split(path.sep).join('/');
    scanScript(fs.readFileSync(full, 'utf8'), rel, '/' + rel.slice(0, rel.lastIndexOf('/') + 1));
  }
  for (const full of walk(path.join(repo, 'css')).filter((f) => f.endsWith('.css')).sort()) {
    const rel = path.relative(repo, full).split(path.sep).join('/');
    const css = fs.readFileSync(full, 'utf8');
    for (const m of css.matchAll(/url\(\s*(['"]?)([^'")]+)\1\s*\)|@import\s+(['"])([^'"]+)\3/gi)) {
      const local = toLocalPath(m[2] || m[4], '/' + rel.slice(0, rel.lastIndexOf('/') + 1));
      if (local && typeof local === 'string') add(refs, local, `${rel} (css)`);
    }
  }
  for (const file of ['sitemap.xml', 'robots.txt']) {
    const full = path.join(repo, file);
    if (!fs.existsSync(full)) continue;
    add(refs, '/' + file, 'site root file');
    for (const m of fs.readFileSync(full, 'utf8').matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>|^Sitemap:\s*(\S+)/gim)) {
      const local = toLocalPath(m[1] || m[2], '/');
      if (local && typeof local === 'string') add(refs, local, file);
    }
  }
  return { pages, refs, jsStrings, dynamic };
}

/** The file on disk that a site path names, or null. */
function diskFile(urlPath) {
  const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\//, '');
  const full = path.join(repo, rel);
  return fs.existsSync(full) && fs.statSync(full).isFile() ? full : null;
}

/** Runs the positive control and returns the axios outcomes; the sink counts its connections. */
async function runPositiveControl(cwd, env) {
  const control = spawn(process.execPath, ['-e', CONTROL_SCRIPT, path.join(repo, 'package.json'), JSON.stringify(CONTROL_URLS)],
    { cwd, env, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  let out = '';
  let err = '';
  control.stdout.on('data', (d) => { out += d; });
  control.stderr.on('data', (d) => { err += d; });
  await waitForExit(control, 20000);
  if (control.exitCode !== 0) {
    control.kill();
    throw new Error(`the positive control failed (exit code ${control.exitCode}): ${err.split('\n')[0]}`);
  }
  return JSON.parse(out);
}

/** Writes the evidence files next to this script. */
function writeEvidence(results) {
  const base = path.join(__dirname, `endpoint-${mode}`);
  fs.writeFileSync(`${base}.json`, JSON.stringify(results, null, 2) + '\n');
  const lines = [
    `# Endpoint check: ${mode}`,
    '',
    `Run of design D3 at ${results.ranAt}, Node.js ${results.node}. Written by \`endpoint-check.cjs\`; the same data is in \`endpoint-${mode}.json\`.`,
    '',
    `- Positive control: ${results.control.connections} sink connections (exactly 2 expected); axios outcomes: ${results.control.outcomes.join(', ')}.`,
    `- Sink connections while the server ran: ${results.sink.connectionsWhileServerRan}.`,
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
  const results = {
    mode,
    ranAt: new Date().toISOString(),
    node: process.version,
    control: { connections: 0, outcomes: [] },
    sink: { connectionsWhileServerRan: 0 },
    canary: { responsesScanned: 0, carriers: [] },
    checks: [],
    failures: [],
    knownMissing: [],
    notUrls: [],
    dynamicReferences: [],
    evidence: [],
  };
  const fail = (msg) => results.failures.push(msg);
  const cwd = path.join(work, `endpoint-cwd-${mode}`);
  const relToRepo = path.relative(repo, cwd);
  if (!relToRepo.startsWith('..') && !path.isAbsolute(relToRepo)) {
    console.error('stopped: the work folder must be outside the repository');
    process.exit(2);
  }
  fs.rmSync(cwd, { recursive: true, force: true });
  fs.mkdirSync(cwd, { recursive: true });

  // The URL plan, built before anything runs.
  const { pages, refs, jsStrings, dynamic } = collectReferences();
  const jsOnDisk = [...jsStrings].filter(([p]) => diskFile(p)).sort();
  const jsNotOnDisk = [...jsStrings].filter(([p]) => !diskFile(p)).sort();
  const plan = new Set([
    ...pages.map((p) => '/' + p), '/',
    ...[...refs.keys()].sort(),
    ...jsOnDisk.map(([p]) => p),
    ROUTE,
    ...REMOVED.map((r) => '/' + r),
  ]);
  const forbidden = [...plan].filter((p) => p.startsWith('/api/') && p !== ROUTE);
  if (forbidden.length) {
    console.error(`stopped before any request: the plan holds other /api/ paths: ${forbidden.join(', ')}`);
    process.exit(1);
  }
  const unplannedRuntime = RUNTIME_REFERENCES.filter((p) => !plan.has(p));
  if (unplannedRuntime.length) fail(`run-time references missing from the plan: ${unplannedRuntime.join(', ')}`);

  // The sink: both proxy variables point here, and it closes every connection.
  let sinkConnections = 0;
  const sink = net.createServer((socket) => { sinkConnections += 1; socket.destroy(); });
  await new Promise((resolve) => sink.listen(0, '127.0.0.1', resolve));
  const proxy = `http://127.0.0.1:${sink.address().port}`;
  const port = await freePort();
  const env = { SystemRoot: process.env.SystemRoot, PATH: process.env.PATH, PORT: String(port), HTTPS_PROXY: proxy, HTTP_PROXY: proxy, ...CANARY };

  let child = null;
  const responses = new Map();
  const fetchPath = async (method, urlPath) => {
    if (!plan.has(urlPath)) throw new Error(`path outside the plan: ${urlPath}`);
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
    await delay(200);
    results.control.connections = sinkConnections;
    if (sinkConnections !== CONTROL_URLS.length) {
      throw new Error(`positive control: the sink counted ${sinkConnections} connections, expected ${CONTROL_URLS.length}; stopped before the server started`);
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
      const res = await fetchPath('GET', '/' + page);
      if (servesDisk(res, path.join(repo, page))) pagesOk += 1;
      else fail(`page /${page}: status ${res.status}, ${isFallback(res) ? 'the index.html fallback' : 'body differs from disk'}`);
    }
    if (!isFallback(await fetchPath('GET', '/'))) fail('/ does not return index.html');
    results.checks.push(`pages: ${pagesOk}/${pages.length} return 200 with their own bytes; / returns index.html`);

    let refsOk = 0;
    let refsOnDisk = 0;
    for (const urlPath of [...refs.keys()].sort()) {
      const disk = diskFile(urlPath);
      const res = await fetchPath('GET', urlPath);
      const sources = [...refs.get(urlPath)].join('; ');
      if (!disk) {
        if (KNOWN_MISSING.has(urlPath)) results.knownMissing.push(`${urlPath} <- ${sources}; owned by ${KNOWN_MISSING.get(urlPath)}; status ${res.status}${isFallback(res) ? ', the fallback' : ''}`);
        else fail(`reference not on disk: ${urlPath} <- ${sources} (status ${res.status}${isFallback(res) ? ', the fallback' : ''})`);
        continue;
      }
      refsOnDisk += 1;
      if (servesDisk(res, disk)) refsOk += 1;
      else fail(`reference ${urlPath}: status ${res.status}, body differs from disk`);
    }
    for (const [urlPath, owner] of KNOWN_MISSING) {
      if (!refs.has(urlPath) || diskFile(urlPath)) fail(`stale KNOWN_MISSING entry ${urlPath} (${owner}): it is no longer a missing reference`);
    }
    results.checks.push(`referenced local files on disk: ${refsOk}/${refsOnDisk} return 200 with their own bytes; known missing: ${results.knownMissing.length}`);

    let stringsOk = 0;
    for (const [urlPath] of jsOnDisk) {
      const res = await fetchPath('GET', urlPath);
      if (servesDisk(res, diskFile(urlPath))) stringsOk += 1;
      else fail(`file name in a script ${urlPath}: status ${res.status}, body differs from disk`);
    }
    for (const [urlPath, sources] of jsNotOnDisk) {
      if (NOT_URLS.has(urlPath)) results.notUrls.push(`${urlPath} <- ${[...sources].join('; ')}: ${NOT_URLS.get(urlPath)}`);
      else fail(`file name in a script, not on disk: ${urlPath} <- ${[...sources].join('; ')}`);
    }
    for (const [urlPath, reason] of NOT_URLS) {
      if (!jsNotOnDisk.some(([p]) => p === urlPath)) fail(`stale NOT_URLS entry ${urlPath} (${reason}): no script names it any more, or it is on disk`);
    }
    results.checks.push(`file names in scripts on disk: ${stringsOk}/${jsOnDisk.length} served with their own bytes; not URLs: ${results.notUrls.length}`);
    for (const runtimePath of RUNTIME_REFERENCES) {
      const res = await fetchPath('GET', runtimePath);
      const disk = diskFile(runtimePath);
      if (!disk || !servesDisk(res, disk)) fail(`run-time reference ${runtimePath}: status ${res.status}, not served from disk`);
    }
    results.checks.push(`run-time references served from disk: ${RUNTIME_REFERENCES.join(', ')}`);
    results.dynamicReferences = dynamic;

    const routeGet = await fetchPath('GET', ROUTE);
    const routeHead = await fetchPath('HEAD', ROUTE);
    const getType = String(routeGet.headers['content-type']).split(';')[0];
    const headType = String(routeHead.headers['content-type']).split(';')[0];
    const headLength = Number(routeHead.headers['content-length']);
    const routeCanaries = CANARY_VALUES.filter((v) => routeGet.body.includes(v));
    const headMatchesGet = routeHead.status === routeGet.status && headType === getType && headLength === routeGet.body.length && routeHead.body.length === 0;
    if (!headMatchesGet) fail(`HEAD ${ROUTE}: status ${routeHead.status}, ${headType}, Content-Length ${headLength}, does not match GET (status ${routeGet.status}, ${getType}, ${routeGet.body.length} bytes)`);
    if (mode === 'baseline') {
      if (routeGet.status === 200 && getType === 'application/json' && routeCanaries.length === CANARY_VALUES.length) {
        results.checks.push(`GET ${ROUTE}: DETECTED, status 200, application/json, the body holds all ${routeCanaries.length} canary values; HEAD answers the same status, type and length with no body`);
      } else {
        fail(`GET ${ROUTE}: the baseline did not detect the route (status ${routeGet.status}, ${getType}, canaries ${routeCanaries.length})`);
      }
    } else if (isFallback(routeGet) && routeCanaries.length === 0) {
      results.checks.push(`GET ${ROUTE}: PASS, the index.html fallback, no canary value; HEAD answers the same status, type and length with no body`);
    } else {
      fail(`GET ${ROUTE}: status ${routeGet.status}, fallback ${isFallback(routeGet)}, canaries ${routeCanaries.length}`);
    }

    for (const rel of REMOVED) {
      const res = await fetchPath('GET', '/' + rel);
      const disk = diskFile('/' + rel);
      if (mode === 'baseline') {
        if (disk && servesDisk(res, disk)) results.checks.push(`/${rel}: on disk and served (removed or renamed by the change)`);
        else fail(`/${rel}: expected on disk and served in the baseline`);
      } else if (!disk && isFallback(res)) {
        results.checks.push(`/${rel}: PASS, gone; answers the index.html fallback`);
      } else {
        fail(`/${rel}: on disk ${Boolean(disk)}, status ${res.status}, fallback ${isFallback(res)}`);
      }
    }

    const carriers = [...responses]
      .filter(([key, res]) => (mode === 'after' || key !== `GET ${ROUTE}`) && CANARY_VALUES.some((v) => res.body.includes(v)))
      .map(([key]) => key);
    results.canary = { responsesScanned: responses.size, carriers };
    if (carriers.length) fail(`canary values found in: ${carriers.join(', ')}`);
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

  writeEvidence(results);
  fs.rmSync(cwd, { recursive: true, force: true });
  console.log(`mode: ${mode} | requests: ${results.evidence.length} | evidence: endpoint-${mode}.json and endpoint-${mode}.md`);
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
