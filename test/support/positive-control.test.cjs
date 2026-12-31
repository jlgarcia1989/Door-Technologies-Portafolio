'use strict';
// Tooling tests of the positive control (design D3 of ci-pipeline). The other cases run the
// control against a fake repository whose axios is a small stub.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { startProviderDouble } = require('./provider-double.cjs');
const { runPositiveControl } = require('./positive-control.cjs');
const { sendThroughProxy } = require('./tunnel-client.cjs');

const REPO_ROOT = path.resolve(__dirname, '..', '..');
const SILENT_AXIOS = "'use strict';\nmodule.exports = { async get() {} };\n";
/** It sends an https:// URL to the proxy in the clear, as axios 1.15.2 did. */
const PLAIN_AXIOS = `'use strict';
const http = require('node:http');
const { hostname, port } = new URL(process.env.HTTP_PROXY);
module.exports = {
  get: (url) => new Promise((resolve) => {
    http.get({ host: hostname, port, path: url, agent: false }, (response) => response.resume().once('end', resolve));
  }),
};
`;

/**
 * The source of a stub axios that sends each request through the proxy with the client of these tests.
 * @param {{ extraTargets?: string[], otherHost?: boolean, exitCode?: number }} [options]
 *   extraTargets: requests added after the first; otherHost: send to another host;
 *   exitCode: the exit code set after the second request
 * @returns {string}
 */
function proxiedAxiosSource({ extraTargets = [], otherHost = false, exitCode = 0 } = {}) {
  return `'use strict';
const { sendThroughProxy } = require(${JSON.stringify(path.join(__dirname, 'tunnel-client.cjs'))});
const send = (target) => sendThroughProxy({ url: process.env.HTTP_PROXY }, { target }).catch(() => {});
let extras = ${JSON.stringify(extraTargets)};
let sent = 0;
module.exports = {
  async get(url) {
    await send(${otherHost ? "url.replace('.invalid', '.example')" : 'url'});
    for (const target of extras) {
      await send(target);
    }
    extras = [];
    sent += 1;
    if (sent === 2) {
      process.exitCode = ${Number(exitCode)};
    }
  },
};
`;
}

/**
 * Builds a fake repository whose axios has the given source, or no entry file at all.
 * @param {string | undefined} axiosSource
 * @returns {string} the repository's absolute path
 */
function makeFakeRepository(axiosSource) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fake-repository-'));
  fs.writeFileSync(path.join(root, 'package.json'), '{ "name": "fake-repository", "private": true }\n');
  const axiosFolder = path.join(root, 'node_modules', 'axios');
  fs.mkdirSync(axiosFolder, { recursive: true });
  fs.writeFileSync(path.join(axiosFolder, 'package.json'), '{ "name": "axios", "main": "index.js" }\n');
  if (axiosSource !== undefined) {
    fs.writeFileSync(path.join(axiosFolder, 'index.js'), axiosSource);
  }
  return root;
}

/**
 * Runs a test body with a new double and, when given, a fake repository; removes both.
 * @param {string | undefined | null} axiosSource null for the repository itself
 * @param {(double: Awaited<ReturnType<typeof startProviderDouble>>, repoRoot: string) => Promise<void>} body
 * @returns {Promise<void>}
 */
async function withDouble(axiosSource, body) {
  const double = await startProviderDouble();
  const repoRoot = axiosSource === null ? REPO_ROOT : makeFakeRepository(axiosSource);
  try {
    await body(double, repoRoot);
  } finally {
    await double.close();
    if (repoRoot !== REPO_ROOT) {
      fs.rmSync(repoRoot, { recursive: true, force: true });
    }
  }
}

test('the repository axios sends both positive-control requests to the double, which is then clean', () =>
  withDouble(null, async (double, repoRoot) => {
    await runPositiveControl({ double, repoRoot });
    assert.deepEqual(double.refused, []);
    assert.deepEqual(double.calls, []);
  }));

test('a client that sends exactly the two requests through the proxy passes the control', () =>
  withDouble(proxiedAxiosSource(), async (double, repoRoot) => {
    await runPositiveControl({ double, repoRoot });
    assert.deepEqual(double.refused, []);
  }));

test('the control fails when the client cannot trust the certificate of the double', () =>
  withDouble(null, async (double, repoRoot) => {
    const other = await startProviderDouble();
    try {
      const distrusted = Object.create(double, { certificateFile: { value: other.certificateFile } });
      await assert.rejects(runPositiveControl({ double: distrusted, repoRoot }), /0 provider calls and 1 other requests/);
      assert.deepEqual(double.refused.map(({ target }) => target), ['http://positive-control.invalid/']);
    } finally {
      await other.close();
    }
  }));

test('the control fails when the requests do not reach the double', () =>
  withDouble(SILENT_AXIOS, async (double, repoRoot) => {
    await assert.rejects(runPositiveControl({ double, repoRoot }), /positive control failed/);
  }));

test('the control fails when the https:// request does not come through a tunnel', () =>
  withDouble(PLAIN_AXIOS, async (double, repoRoot) => {
    await assert.rejects(runPositiveControl({ double, repoRoot }), /0 provider calls and 2 other requests/);
  }));

test('the control fails when the double records more than the two requests', () =>
  withDouble(proxiedAxiosSource({ extraTargets: ['https://positive-control.invalid/extra'] }), async (double, repoRoot) => {
    await assert.rejects(runPositiveControl({ double, repoRoot }), /positive control failed/);
  }));

test('the control fails when the double records two other requests', () =>
  withDouble(proxiedAxiosSource({ otherHost: true }), async (double, repoRoot) => {
    await assert.rejects(runPositiveControl({ double, repoRoot }), /positive control failed/);
  }));

test('the control fails when the double also records a provider call', () =>
  withDouble(proxiedAxiosSource({ extraTargets: ['https://api.airtable.com/v0/base/table'] }), async (double, repoRoot) => {
    double.answer('airtable', { status: 200, body: {} });
    await assert.rejects(runPositiveControl({ double, repoRoot }), /1 provider calls/);
  }));

test('the control fails when its client fails to load axios', () =>
  withDouble(undefined, async (double, repoRoot) => {
    await assert.rejects(runPositiveControl({ double, repoRoot }), /ended with 1/);
  }));

test('the control fails when its client ends with an error, even after both requests', () =>
  withDouble(proxiedAxiosSource({ exitCode: 3 }), async (double, repoRoot) => {
    await assert.rejects(runPositiveControl({ double, repoRoot }), /ended with 3/);
  }));

test('the control needs a double with no records', () =>
  withDouble(null, async (double, repoRoot) => {
    await sendThroughProxy(double, { target: '/earlier' });
    await assert.rejects(runPositiveControl({ double, repoRoot }), /no records/);
    double.reset();
    double.answer('airtable', { status: 200, body: {} });
    await sendThroughProxy(double, { target: 'https://api.airtable.com/v0/base/table' });
    assert.deepEqual(double.refused, []);
    await assert.rejects(runPositiveControl({ double, repoRoot }), /no records/);
  }));

test('the control needs the absolute path of a repository', () =>
  withDouble(null, async (double) => {
    const emptyFolder = fs.mkdtempSync(path.join(os.tmpdir(), 'not-a-repository-'));
    const relativeRoot = path.relative(process.cwd(), REPO_ROOT) || '.';
    try {
      for (const repoRoot of [relativeRoot, emptyFolder, undefined]) {
        await assert.rejects(runPositiveControl({ double, repoRoot }), /absolute path of a repository/, String(repoRoot));
      }
    } finally {
      fs.rmSync(emptyFolder, { recursive: true, force: true });
    }
  }));
