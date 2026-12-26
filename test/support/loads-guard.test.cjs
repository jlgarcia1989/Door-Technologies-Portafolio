'use strict';
// Tooling tests of the loads guard (design D3 of ci-pipeline). Only dotenv is ever loaded for
// real here: its module reads no file until config() runs. server.js and the CV scripts are
// checked through their resolved URLs, never loaded, because the scraper starts its sync as
// soon as it loads.

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { forbiddenReason } = require('./loads-guard.cjs');

const REPO_ROOT = path.resolve(__dirname, '..', '..');

/**
 * @param {...string} parts a path inside the repository
 * @returns {string} its file URL
 */
function urlOf(...parts) {
  return pathToFileURL(path.join(REPO_ROOT, ...parts)).href;
}

test('the guard refuses server.js, which runs only in its own process', () => {
  assert.match(String(forbiddenReason(urlOf('server.js'))), /server\.js/);
});

test('the guard refuses both CV scripts', () => {
  assert.match(String(forbiddenReason(urlOf('scripts', 'scrape-to-airtable.js'))), /CV script/);
  assert.match(String(forbiddenReason(urlOf('scripts', 'generate-pdf.js'))), /CV script/);
});

test('the guard refuses dotenv, wherever it is installed', () => {
  assert.match(String(forbiddenReason(urlOf('node_modules', 'dotenv', 'lib', 'main.js'))), /dotenv/);
  assert.match(String(forbiddenReason(pathToFileURL(path.join(path.sep, 'elsewhere', 'node_modules', 'dotenv', 'config.js')).href)), /dotenv/);
});

test('the guard allows everything else', () => {
  const allowed = [
    urlOf('node_modules', 'axios', 'dist', 'node', 'axios.cjs'),
    urlOf('test', 'support', 'server-process.cjs'),
    urlOf('scripts', 'quality', 'trace', 'trace-check.mjs'),
    urlOf('js', 'server-like.js'),
    urlOf('node_modules', 'dotenv-expand', 'lib', 'main.js'),
    'node:fs',
  ];
  for (const url of allowed) {
    assert.equal(forbiddenReason(url), undefined, url);
  }
});

test('on Windows the guard compares paths in any letter case', { skip: process.platform !== 'win32' }, () => {
  assert.notEqual(forbiddenReason(urlOf('SERVER.JS')), undefined);
  assert.notEqual(forbiddenReason(urlOf('Scripts', 'Generate-PDF.js')), undefined);
});

test('once loaded, the guard refuses a forbidden module for require and for import', async () => {
  assert.throws(() => require('dotenv'), /a test process must not load dotenv/);
  await assert.rejects(import('dotenv'), /a test process must not load dotenv/);
});
