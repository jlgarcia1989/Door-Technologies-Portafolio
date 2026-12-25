'use strict';
// Tooling tests of the preconditions on the server's source (design D3, "Preconditions").

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { checkServerSources, readServerSources } = require('./preconditions.cjs');

const REPO_ROOT = path.resolve(__dirname, '..', '..');

/** @param {string} text */
function problemsOf(text) {
  return checkServerSources([{ path: 'server.js', text }]);
}

test('the repository server.js meets every precondition', () => {
  const sources = readServerSources(path.join(REPO_ROOT, 'server.js'));
  assert.deepEqual(checkServerSources(sources), []);
});

test('a plain dotenv load meets the precondition', () => {
  assert.deepEqual(problemsOf("require('dotenv').config();\n"), []);
});

test('a dotenv load with options breaks the precondition', () => {
  const problems = problemsOf("require('dotenv').config({ path: '../.env' });\n");
  assert.equal(problems.length, 1);
  assert.match(problems[0], /server\.js: dotenv/);
});

test('each network module breaks the precondition, in every load form', () => {
  const cases = [
    "const https = require('https');",
    "const http = require('node:http');",
    "import net from 'net';",
    "const tls = await import('node:tls');",
    "const { request } = require('undici');",
    "const got = require('got');",
    "import fetch from 'node-fetch';",
    "const h2 = require('http2');",
    "const dgram = require('dgram');",
    "const superagent = require('superagent');",
    "const needle = require('needle');",
    "const ky = require('ky');",
    "const request = require('request');",
  ];
  for (const text of cases) {
    const problems = problemsOf(text);
    assert.equal(problems.length, 1, text);
    assert.match(problems[0], /network module/, text);
  }
});

test("Node.js's own clients break the precondition", () => {
  for (const text of [
    "await fetch('https://example.invalid');",
    'const f = globalThis.fetch;',
    'const g = global . fetch;',
    'const client = fetch;',
    "const ws = new WebSocket('wss://example.invalid');",
    "const es = new EventSource('https://example.invalid');",
  ]) {
    const problems = problemsOf(text);
    assert.equal(problems.length, 1, text);
    assert.match(problems[0], /Node\.js client/, text);
  }
});

test('the words of an error message about fetching are not a client', () => {
  assert.deepEqual(problemsOf('res.json({ error: "Failed to fetch data from Airtable" });'), []);
});

test('axios options or defaults that bypass the proxy break the precondition', () => {
  for (const text of [
    'axios.get(url, { proxy: false });',
    'const client = axios.create({ adapter: custom });',
    'axios.get(url, { httpsAgent: new HttpsProxyAgent(other) });',
    'axios.get(url, { httpsAgent });',
    'axios.get(url, { timeout: 1000, httpAgent });',
    "axios.get(url, { socketPath: '/var/run/other.sock' });",
    'axios.get(url, { transport: other });',
    'axios.defaults.proxy = false;',
    'axios . defaults . adapter = custom;',
  ]) {
    const problems = problemsOf(text);
    assert.equal(problems.length, 1, text);
    assert.match(problems[0], /axios/, text);
  }
});

test('touching a proxy variable breaks the precondition', () => {
  for (const text of ['delete process.env.HTTPS_PROXY;', "process.env.no_proxy = '*';"]) {
    const problems = problemsOf(text);
    assert.equal(problems.length, 1, text);
    assert.match(problems[0], /proxy variable/, text);
  }
});

test('a problem names the file it was found in', () => {
  const problems = checkServerSources([
    { path: 'server.js', text: "require('dotenv').config();" },
    { path: 'lib/mail.js', text: "const https = require('https');" },
  ]);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /^lib\/mail\.js: /);
});

test('readServerSources follows local requires and ignores packages', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'preconditions-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.mkdirSync(path.join(dir, 'lib'));
  fs.writeFileSync(path.join(dir, 'server.js'), "const express = require('express');\nconst mail = require('./lib/mail');\n");
  fs.writeFileSync(path.join(dir, 'lib', 'mail.js'), "const fmt = require('./format.js');\n");
  fs.writeFileSync(path.join(dir, 'lib', 'format.js'), 'module.exports = {};\n');
  const sources = readServerSources(path.join(dir, 'server.js'));
  assert.deepEqual(sources.map((source) => source.path), ['server.js', 'lib/mail.js', 'lib/format.js']);
});

test('readServerSources refuses a local require that leaves the server folder', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'preconditions-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, 'server.js'), "require('../outside');\n");
  assert.throws(() => readServerSources(path.join(dir, 'server.js')), /outside the server folder/);
});

test('readServerSources refuses a local require it cannot resolve', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'preconditions-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, 'server.js'), "require('./missing');\n");
  assert.throws(() => readServerSources(path.join(dir, 'server.js')), /cannot resolve/);
});
