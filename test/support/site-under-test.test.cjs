'use strict';
// Tooling tests of the site that the HTTP tests start (design D3 of ci-pipeline). Fake sites in
// temporary folders do what the real server must never do.

const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { PROVIDER_VARIABLES } = require('./canaries.cjs');
const { fakeTest } = require('./fake-test.cjs');
const { makeFolder } = require('./fixture-repository.cjs');
const { startSite } = require('./site-under-test.cjs');
const { environmentOfCommand, withEnvironment } = require('./with-environment.cjs');

const REPO_ROOT = path.resolve(__dirname, '..', '..');
const LIMITS = { timeout: 60000 };

/** @param {string} name @returns {string} code that loads a package of this repository from anywhere */
const load = (name) => `require(${JSON.stringify(path.join(REPO_ROOT, 'node_modules', name))})`;

const FAKE_SERVER = `'use strict';
const express = require('express');
const axios = require('axios');
const app = express();
app.get('/leak', (request, response) => {
  response.set('x-base', process.env.AIRTABLE_BASE_ID).send('the key is ' + process.env.EMAILJS_PUBLIC_KEY);
});
app.get('/elsewhere', async (request, response) => {
  const outcomes = [];
  for (const url of ['https://api.airtable.com/' + process.env.AIRTABLE_BASE_ID, 'https://example.com/']) {
    outcomes.push(await axios.get(url).then(() => 'answered', () => 'refused'));
  }
  response.send(outcomes.join());
});
app.get('/variables', (request, response) => {
  response.json(Object.keys(process.env));
});
app.get('/end', () => process.exit(3));
app.get('/log', (request, response) => {
  console.error('the route failed: ' + (request.query.secret ? process.env.EMAILJS_PUBLIC_KEY : 'no value'));
  response.status(500).send('failed');
});
app.use((request, response) => response.send('fine'));
app.listen(process.env.PORT);
`;
const REAL_AXIOS = `module.exports = ${load('axios')};\n`;
const REAL_EXPRESS = `module.exports = ${load('express')};\n`;

/**
 * @param {Pick<import('node:test').TestContext, 'after'>} t
 * @param {{ server?: string, axios?: string, express?: string }} [sources]
 * @returns {{ repoRoot: string, evidenceFolder: string }} a fake site, and a folder for its evidence
 */
function makeFakeSite(t, { server = FAKE_SERVER, axios = REAL_AXIOS, express = REAL_EXPRESS } = {}) {
  const repoRoot = makeFolder(t, {
    'package.json': '{ "name": "fake-site", "private": true }\n',
    'server.js': server,
    'node_modules/axios/index.js': axios,
    'node_modules/express/index.js': express,
  }, 'fake-site-');
  return { repoRoot, evidenceFolder: path.join(repoRoot, 'evidence') };
}

/** The fake site of every test that needs no other, so that its positive control runs only once. */
const FAKE_SITE = makeFakeSite(test);

/** @returns {boolean} whether this process listens on a port, as an open double does */
const isListening = () => process.getActiveResourcesInfo().includes('TCPServerWrap');

/**
 * Fails when a double was not closed. A closed one stays in the list for a moment, until the
 * operating system lets its port go.
 * @returns {Promise<void>}
 */
async function assertNothingListens() {
  const deadline = Date.now() + 2000;
  while (isListening() && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  assert.equal(isListening(), false, 'a double still listens');
}

test('a site answers with the server of this repository, and ends with its test', LIMITS, async (t) => {
  const { context, diagnostics, end } = fakeTest();
  t.after(end);
  const site = await startSite(context, { evidenceFolder: FAKE_SITE.evidenceFolder });
  assert.equal(site.repoRoot, REPO_ROOT);
  assert.deepEqual(Object.keys(site.canaries), PROVIDER_VARIABLES);
  const { status, body } = await site.send('/robots.txt');
  assert.equal(status, 200);
  assert.deepEqual(body, fs.readFileSync(path.join(REPO_ROOT, 'robots.txt')));
  assert.deepEqual(site.leaks, []);
  assert.deepEqual(diagnostics, []);
  assert.equal(isListening(), true);
  await end();
  await assert.rejects(site.send('/robots.txt'), { code: 'ECONNREFUSED' });
  await assertNothingListens();
});

test('a canary value in a response is listed by its variable and its place, and fails the test', LIMITS, async (t) => {
  const { context, diagnostics, end } = fakeTest();
  t.after(() => end().catch(() => {}));
  const site = await startSite(context, FAKE_SITE);
  await site.send('/');
  assert.deepEqual(site.leaks, []);
  await site.send('https://juliangarcia-portfolio.com/leak?a=1#top');
  const leaks = ['GET /leak?a=1: AIRTABLE_BASE_ID in header x-base', 'GET /leak?a=1: EMAILJS_PUBLIC_KEY in body'];
  assert.deepEqual(site.leaks, leaks);
  site.leaks.length = 0;
  const message = `a response holds a configured value:\n${leaks.join('\n')}`;
  await assert.rejects(end(), { message }, 'a test cannot clear the findings');
  assert.deepEqual(diagnostics, [message, 'the server under test: its error output was empty']);
  await assertNothingListens();
});

test('a request that the double refuses fails the test, and no message holds a canary value', LIMITS, async (t) => {
  const { context, end } = fakeTest();
  t.after(() => end().catch(() => {}));
  const site = await startSite(context, FAKE_SITE);
  assert.deepEqual(Object.keys(site.double), ['answer', 'refuseProviderCalls', 'calls'], 'a test cannot clear the record');
  assert.equal(String((await site.send('/elsewhere')).body), 'refused,refused');
  const { AIRTABLE_BASE_ID } = site.canaries;
  await site.send(`/leak?a=${AIRTABLE_BASE_ID}&b=${AIRTABLE_BASE_ID}`);
  await assert.rejects(end(), {
    message: [
      'a response holds a configured value:',
      'GET /leak?a=<AIRTABLE_BASE_ID>&b=<AIRTABLE_BASE_ID>: AIRTABLE_BASE_ID in header x-base',
      'GET /leak?a=<AIRTABLE_BASE_ID>&b=<AIRTABLE_BASE_ID>: EMAILJS_PUBLIC_KEY in body',
      'the double refused a request:',
      'GET https://api.airtable.com/<AIRTABLE_BASE_ID>: not a provider endpoint',
      'CONNECT example.com:443: tunnel to another host',
    ].join('\n'),
  });
  await assertNothingListens();
});

test('only the configured variables reach the server, each with a new canary value', LIMITS, async (t) => {
  const { context, end } = fakeTest();
  t.after(end);
  const options = { ...FAKE_SITE, configured: ['AIRTABLE_BASE_ID', 'EMAILJS_SERVICE_ID'] };
  const [first, second] = await Promise.all([startSite(context, options), startSite(context, options)]);
  assert.deepEqual(Object.keys(first.canaries), options.configured);
  for (const name of options.configured) {
    assert.notEqual(first.canaries[name], second.canaries[name]);
  }
  /** @type {string[]} */
  const names = JSON.parse(String((await first.send('/variables')).body));
  assert.deepEqual(names.filter((name) => PROVIDER_VARIABLES.includes(name)), options.configured);
});

test('a test may request only the API paths that it declares', LIMITS, async (t) => {
  const { context, end } = fakeTest();
  t.after(end);
  const [declaring, silent] = await Promise.all([
    startSite(context, { ...FAKE_SITE, apiPaths: ['/api/declared'] }),
    startSite(context, FAKE_SITE),
  ]);
  assert.equal(String((await declaring.send('/api/declared')).body), 'fine');
  await assert.rejects(declaring.send('/api/other'), /did not declare/);
  await assert.rejects(silent.send('/api/declared'), /did not declare/);
});

test('a site with an API path that is none ends with its test, like any other', LIMITS, async (t) => {
  const { context, end } = fakeTest();
  t.after(end);
  await assert.rejects(startSite(context, { ...FAKE_SITE, apiPaths: ['/declared'] }), /\/api\//);
  await end();
  await assertNothingListens();
});

test('the positive control runs once for each repository, before its first server', LIMITS, async (t) => {
  const { context, end } = fakeTest();
  t.after(end);
  const fake = makeFakeSite(t, {
    express: `require('node:fs').appendFileSync(require('node:path').join(__dirname, '../../loads.log'), 'server ');\n${REAL_EXPRESS}`,
    axios: `require('node:fs').appendFileSync(require('node:path').join(__dirname, '../../loads.log'), 'axios ');\n${REAL_AXIOS}`,
  });
  await startSite(context, fake);
  await startSite(context, fake);
  // The control loads only axios. A server loads Express, which says that it starts, and then axios too.
  const loads = fs.readFileSync(path.join(fake.repoRoot, 'loads.log'), 'utf8');
  assert.equal(loads, 'axios server axios server axios ');
});

test('without a positive control that passes, no server starts, and nothing keeps listening', LIMITS, async (t) => {
  const { context, end } = fakeTest();
  t.after(end);
  const fake = makeFakeSite(t, {
    express: `require('node:fs').writeFileSync(require('node:path').join(__dirname, '../../started.txt'), 'yes');\n${REAL_EXPRESS}`,
    axios: 'module.exports = { async get() {} };\n',
  });
  await assert.rejects(startSite(context, fake), /the positive control failed/);
  await assert.rejects(startSite(context, fake), /the positive control failed/);
  assert.equal(fs.existsSync(path.join(fake.repoRoot, 'started.txt')), false);
  await assertNothingListens();
});

test('a server that does not start, or that ends with an error, leaves nothing listening', LIMITS, async (t) => {
  const { context, end } = fakeTest();
  t.after(() => end().catch(() => {}));
  await assert.rejects(startSite(context, makeFakeSite(t, { server: 'process.exit(4);\n' })), /exited before it reported its port, with 4/);
  await assertNothingListens();
  const site = await startSite(context, FAKE_SITE);
  await assert.rejects(site.send('/end'));
  await assert.rejects(end(), /the server ended with 3, not 0/);
  await assertNothingListens();
});

test('every step of the end runs, and a failed test prints each problem and the output of its server', LIMITS, async (t) => {
  const { context, diagnostics, end } = fakeTest({ passed: false });
  t.after(() => end().catch(() => {}));
  // A file in the place of the evidence folder makes that step fail, after the server's own failure.
  const evidenceFolder = path.join(FAKE_SITE.repoRoot, 'package.json');
  const site = await startSite(context, { ...FAKE_SITE, evidenceFolder });
  await site.send('/leak');
  await site.send('/elsewhere');
  await site.send('/log');
  await assert.rejects(site.send('/end'));
  const problems = [
    /^a response holds a configured value:\nGET \/leak: AIRTABLE_BASE_ID in header x-base\nGET \/leak: EMAILJS_PUBLIC_KEY in body$/,
    /^the double refused a request:\nGET https:\/\/api\.airtable\.com\/<AIRTABLE_BASE_ID>: not a provider endpoint\nCONNECT example\.com:443: tunnel to another host$/,
    /^the server ended with 3, not 0/,
    /EEXIST/,
  ];
  await assert.rejects(end(), ({ message }) => {
    assert.equal(message, diagnostics.slice(0, -1).join('\n'));
    return true;
  });
  assert.equal(diagnostics.length, problems.length + 1);
  problems.forEach((problem, index) => assert.match(diagnostics[index], problem));
  assert.equal(diagnostics.at(-1), 'the server under test: its error output ends with:\nthe route failed: no value');
  await assertNothingListens();
});

test('a failed test without a problem of the harness prints the output of its server, unless it holds a canary', LIMITS, async (t) => {
  for (const [target, printed] of [
    ['/log', 'its error output ends with:\nthe route failed: no value'],
    ['/log?secret=1', 'its error output holds a canary value, so it is not shown'],
  ]) {
    const { context, diagnostics, end } = fakeTest({ passed: false });
    t.after(end);
    const site = await startSite(context, FAKE_SITE);
    await site.send(target);
    await end();
    assert.deepEqual(diagnostics, [`the server under test: ${printed}`]);
  }
});

test('the runner shows why a test failed, although its body failed first', LIMITS, (t) => {
  const file = `const test = require('node:test');
const { startSite } = require(${JSON.stringify(path.join(__dirname, 'site-under-test.cjs'))});
test('a failing test', async (t) => {
  const site = await startSite(t, ${JSON.stringify(FAKE_SITE)});
  await site.send('/elsewhere');
  await site.send('/log');
  throw new Error('the body failed');
});
`;
  const folder = makeFolder(t, { 'failing.test.cjs': file }, 'failing-test-');
  const { status, stdout } = spawnSync(process.execPath, ['--test', '--test-reporter=tap', path.join(folder, 'failing.test.cjs')], {
    encoding: 'utf8', env: environmentOfCommand(), windowsHide: true,
  });
  assert.equal(status, 1, stdout);
  for (const line of ['the body failed', 'CONNECT example.com:443: tunnel to another host', 'the route failed: no value']) {
    assert.ok(stdout.includes(line), `the runner does not show "${line}":\n${stdout}`);
  }
});

test('HARNESS_REPO_ROOT names another repository, and each test says so', LIMITS, async (t) => {
  const { repoRoot, evidenceFolder } = FAKE_SITE;
  const { context, diagnostics, end } = fakeTest();
  t.after(end);
  const site = await withEnvironment({ HARNESS_REPO_ROOT: repoRoot }, () => startSite(context, { evidenceFolder }));
  assert.equal(site.repoRoot, repoRoot);
  assert.equal(String((await site.send('/')).body), 'fine');
  assert.deepEqual(diagnostics, [`HARNESS_REPO_ROOT is set: the server under test is that of ${repoRoot}`]);
  await withEnvironment({ HARNESS_REPO_ROOT: '' }, () => assert.rejects(startSite(context, { evidenceFolder }), /absolute path of a repository/));
});

test('the evidence of a test file lists the requests of its last run, and no canary value', LIMITS, async (t) => {
  const filePath = path.join(FAKE_SITE.repoRoot, 'test', 'some-capability.test.cjs');
  const first = fakeTest({ fullName: 'the first test', filePath });
  t.after(first.end);
  const second = fakeTest({ fullName: 'a group > the second test', filePath });
  t.after(() => second.end().catch(() => {}));
  const evidenceFolder = makeFolder(t, { 'some-capability.md': 'the evidence of an earlier run\n' }, 'evidence-');
  const options = { ...FAKE_SITE, evidenceFolder };

  const site = await startSite(first.context, options);
  await site.send('/a?b=1');
  await site.send('/', { method: 'POST', body: 'x' });
  await first.end();
  const leaking = await startSite(second.context, options);
  const { body } = await leaking.send(`/leak?${leaking.canaries.EMAILJS_PUBLIC_KEY}`);
  await assert.rejects(second.end(), /a response holds a configured value/);

  /** @param {string | Buffer} content */
  const digest = (content) => crypto.createHash('sha256').update(content).digest('hex');
  assert.equal(fs.readFileSync(path.join(evidenceFolder, 'some-capability.md'), 'utf8'), [
    '# Requests of some-capability.test.cjs',
    '',
    '## the first test',
    '',
    `- GET /a?b=1 -> 200, 4 bytes, sha256 ${digest('fine')}`,
    `- POST / -> 200, 4 bytes, sha256 ${digest('fine')}`,
    '',
    '## a group > the second test',
    '',
    `- GET /leak?<EMAILJS_PUBLIC_KEY> -> 200, ${body.length} bytes, sha256 ${digest(body)}`,
    '',
  ].join('\n'));
});
