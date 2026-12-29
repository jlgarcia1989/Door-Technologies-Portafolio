'use strict';
// Tooling tests of the preconditions on the server's source (design D3, "Preconditions").

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { makeFolder } = require('./fixture-repository.cjs');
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

/**
 * Expects each source to have one problem, which says where it is.
 * @param {string[]} texts sources of one line
 * @param {RegExp} message
 */
function expectOneProblem(texts, message) {
  for (const text of texts) {
    // Another line first, so that a wrong number shows.
    const problems = problemsOf('const first = 1;\n' + text + '\n');
    assert.equal(problems.length, 1, text + '\n' + problems.join('\n'));
    assert.match(problems[0], /^server\.js: line 2: /, text);
    assert.match(problems[0], message, text);
  }
}

test('the modules of the list and the own files of the server meet the precondition, in every load form', () => {
  for (const text of [
    "const axios = require('axios');",
    "const cors = require('cors');",
    "require('dotenv').config();",
    "const express = require('express');",
    "const path = require('path');",
    "const path = require('node:path');",
    'const path = require( "path" );',
    "const mail = require('./lib/mail');",
    "const mail = require('../lib/mail.js');",
    "const routes = [...require('./routes')];",
    "const axios = await import('axios');",
    "import axios from 'axios';",
    "import express, { Router } from 'express';",
    "import * as path from 'node:path';",
    "import {\n  join,\n  resolve,\n} from 'path';",
    "import{join}from'path';",
    "import './lib/mail.js';",
    "export { join } from 'path';",
    "export * from './lib/mail.js';",
    'const isRequired = true; const important = isRequired; const { required, imported, $require, _import } = rules;',
  ]) {
    assert.deepEqual(problemsOf(text), [], text);
  }
});

test('a module that is not in the list breaks the precondition, in every load form', () => {
  expectOneProblem([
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
    "const Redis = require('ioredis');",
    "const { Redis } = require('@upstash/redis');",
    "const nodemailer = require('nodemailer');",
    "const { kv } = require('@vercel/kv');",
    "const { spawn } = require('node:child_process');",
    "const { parseEnv } = require('node:util');",
    "const fs = require('fs');",
    "const { kv } = await import('@vercel/kv');",
    "import { kv } from '@vercel/kv';",
    "import kv, { createClient } from '@vercel/kv';",
    "import * as kv from '@vercel/kv';",
    "import '@vercel/kv';",
    "export { kv } from '@vercel/kv';",
    "export * from '@vercel/kv';",
    "export * as kv from '@vercel/kv';",
    'const Redis = require("ioredis");',
    "const Redis = require ( 'ioredis' );",
  ], /loads '[^']+', which is not in the list/);
});

test('a name counts whole, so a part of a listed module is not in the list', () => {
  expectOneProblem([
    "const adapter = require('axios/lib/adapters/http.js');",
    "const { request } = require('undici/index.js');",
    "const posix = require('path/posix');",
    "const posix = require('node:path/posix');",
    "const axios = require('node:axios');",
    "const Axios = require('Axios');",
    "const client = require('#client');",
    "const client = require('/srv/client.js');",
    "const client = await import('file:///srv/client.mjs');",
    "const own = require('.');",
    "const nothing = require('');",
    "const constructor = require('constructor');",
  ], /loads '[^']*', which is not in the list/);
  // The precondition of dotenv sees its name there, too.
  assert.match(problemsOf("require('dotenv/config');").join('\n'), /line 1: loads 'dotenv\/config', which is not in the list/);
});

test('a load whose name is no plain text breaks the precondition', () => {
  expectOneProblem([
    'const client = require(name);',
    "const client = require('io' + 'redis');",
    "const client = require('./clients/' + name);",
    'const client = require(`ioredis`);',
    'const client = require(`./clients/${name}`);',
    'const client = await import(name);',
    "const client = require(isLocal ? './local' : 'ioredis');",
    'const client = require();',
  ], /no plain text/);
});

test('any other use of require or import breaks the precondition', () => {
  expectOneProblem([
    'const load = require;',
    'const clients = names.map(require);',
    "const client = module.require('axios');",
    "const client = module . require('axios');",
    "const client = module?.require('axios');",
    "const client = module['require']('axios');",
    "const client = require.main.require('axios');",
    "const file = require.resolve('axios');",
    "require.cache[file] = client;",
    "const client = require.call(null, 'axios');",
    "const client = (0, require)('axios');",
    'const here = import.meta.url;',
    '// The clients that we require are in the list.',
  ], /no plain text/);
});

test('the ways around a load break the precondition', () => {
  expectOneProblem([
    "const https = process.getBuiltinModule('node:https');",
    "const https = process['getBuiltinModule']('node:https');",
    'const { getBuiltinModule } = process;',
    'const load = createRequire(__filename);',
    'process.loadEnvFile();',
    "process.loadEnvFile('../.env');",
    'const { loadEnvFile } = process;',
  ], /names (?:getBuiltinModule|createRequire|loadEnvFile)/);
});

test('the problem of a load says what to do', () => {
  const [problem] = problemsOf("const express = require('express');\n\nconst Redis = require('ioredis');\n");
  assert.equal(
    problem,
    "server.js: line 3: loads 'ioredis', which is not in the list of test/support/preconditions.cjs. " +
      'Add its name there in the pull request that needs it, with a double if the module opens a connection',
  );
});

test('each load of a source has its problem, with its line', () => {
  const problems = problemsOf("const a = require('ioredis');\nconst b = require('nodemailer');\nconst c = require(name);\n");
  assert.deepEqual(problems.map((problem) => /line \d+/.exec(problem)?.[0]).sort(), ['line 1', 'line 2', 'line 3']);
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
    'axios.get(url, { proxy });',
    'axios.get(url, { timeout: 1000, proxy });',
    'axios.get(url, { adapter, timeout: 1000 });',
    'axios.get(url, {\n  timeout: 1000, // milliseconds\n  transport,\n});',
    'axios.get(url, {\n  timeout: 1000, // milliseconds\n  proxy // none\n});',
    "axios.get(url, { 'proxy': false });",
    'axios.get(url, { "adapter": custom });',
    "axios.get(url, { ['transport']: other });",
    "axios.get(url, { 'httpsAgent': agent });",
    'options.proxy = false;',
    'options . adapter = custom;',
    'options.transport ??= other;',
    'options.proxy ||= other;',
    'options.proxy &&= other;',
    "options['proxy'] = false;",
    "Reflect.set(options, 'adapter', custom);",
    'options.httpAgent = agent;',
    'client.defaults.adapter = custom;',
    'axios.get(url, { adapter(config) { return send(config); } });',
    'axios.get(url, { timeout: 1000, async adapter(config) { return send(config); } });',
    'axios.get(url, { get proxy() { return false; } });',
    'axios.get(url, { transport() { return other; } });',
    'axios.defaults = options;',
    'Object.assign(axios.defaults, options);',
  ]) {
    const problems = problemsOf(text);
    assert.equal(problems.length, 1, text);
    assert.match(problems[0], /axios/, text);
  }
});

test('the same words in another role are no option of axios', () => {
  for (const text of [
    "app.set('trust proxy', 1);",
    "app.set('trust proxy', ['loopback']);",
    'const settings = { "trust proxy": 1 };',
    "if (app.get('trust proxy') === 1) start();",
    'if (options.proxy === undefined) start();',
    'console.log(`behind ${proxy}`);',
    "const adapter = require('./lib/airtable.adapter.js');",
    "const { send } = require('./lib/proxy');",
    'function transport(message) { return send(message); }',
    '// The proxy of Render gives the address of the visitor.',
  ]) {
    assert.deepEqual(problemsOf(text), [], text);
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

test('readServerSources follows its own files in every load form', (t) => {
  const forms = {
    'a.js': "const a = require('./b');\n",
    'b.js': "const b = await import('./c.js');\n",
    'c.js': "import c from './d.js';\n",
    'd.js': "import './e.js';\n",
    'e.js': "export * from './f.js';\n",
    'f.js': "import './a.js';\n",
  };
  const dir = makeFolder(t, forms, 'preconditions-');
  assert.deepEqual(readServerSources(path.join(dir, 'a.js')).map((source) => source.path), Object.keys(forms));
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
