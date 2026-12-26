// Tooling tests of the script that brings the pinned tools of the workflow (design D11 of ci-pipeline). Another
// script answers in the place of curl, so no test uses the network. They prove a gate, so they carry no trace tag.

import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { makeFolder } = require('../../test/support/fixture-repository.cjs');

const SCRIPT = forShell(fileURLToPath(new URL('./fetch-pinned-tool.sh', import.meta.url)));
const ADDRESS = 'https://tools.example.invalid/tool-1.2.3.tar.gz';
/** It records what the script asks for. Then it gives the archive of the test, or fails as curl does. */
const CURL = `#!/bin/sh
printf '%s\\n' "$@" > "$CURL_ASKED"
[ -f "$CURL_GIVES" ] || exit 22
while [ "$#" -gt 1 ]; do
  if [ "$1" = --output ]; then cp "$CURL_GIVES" "$2"; fi
  shift
done
`;
/** The folders of the shell and its tools. Git for Windows brings them, and the PATH of a terminal can lack them. */
const SHELL_FOLDERS = process.platform === 'win32'
  ? [path.resolve(execFileSync('git', ['--exec-path'], { encoding: 'utf8' }).trim(), '../../../usr/bin')]
  : [];

/** @typedef {{ status: number | null, stdout: string, stderr: string }} Outcome */

/**
 * @param {string} file
 * @returns {string} its path as the shell takes it on every system
 */
function forShell(file) {
  return file.replaceAll('\\', '/');
}

/**
 * Runs the shell in a folder. What the folder holds comes before every other program.
 * @param {string} folder
 * @param {string[]} args
 * @param {Record<string, string>} [variables]
 * @returns {Outcome}
 */
function runShell(folder, args, variables = {}) {
  const inherited = Object.entries(process.env).filter(([name]) => name.toUpperCase() !== 'PATH');
  const PATH = [folder, ...SHELL_FOLDERS, process.env.PATH].join(path.delimiter);
  const shell = path.join(...SHELL_FOLDERS, 'sh');
  return spawnSync(shell, args, {
    cwd: folder, env: { ...Object.fromEntries(inherited), ...variables, PATH }, encoding: 'utf8', windowsHide: true,
  });
}

/**
 * @param {import('node:test').TestContext} t
 * @param {Record<string, string>} files path in the archive -> text
 * @returns {{ archive: string, sha256: string }} the path of a .tar.gz with them, and its SHA-256
 */
function makeArchive(t, files) {
  const archive = path.join(makeFolder(t, {}, 'pinned-archive-'), 'tool.tar.gz');
  const folder = makeFolder(t, files, 'pinned-files-');
  // The archive of a release says that its program can run, and tar keeps that.
  Object.keys(files).forEach((file) => fs.chmodSync(path.join(folder, file), 0o755));
  const { status, stderr } = runShell(folder, ['-c', 'tar -czf - -- * > "$0"', forShell(archive)]);
  assert.equal(status, 0, stderr);
  return { archive, sha256: sha256Of(fs.readFileSync(archive)) };
}

/**
 * @param {string | Buffer} data
 * @returns {string}
 */
function sha256Of(data) {
  return crypto.createHash('sha256').update(data).digest('hex');
}

/**
 * Runs the script with the double of curl.
 * @param {import('node:test').TestContext} t
 * @param {(folder: string) => string[]} argumentsFor gives its arguments for the folder of the tool
 * @param {string} [archive] what curl gives. Without it, curl fails
 * @returns {Outcome & { folder: string, left: string[], asked: string[] | null }} also what the script left in the
 *   folder, and the arguments of curl, or null when nothing called it
 */
function fetchTool(t, argumentsFor, archive = 'missing.tar.gz') {
  const double = makeFolder(t, { curl: CURL }, 'pinned-curl-');
  fs.chmodSync(path.join(double, 'curl'), 0o755);
  const folder = makeFolder(t, {}, 'pinned-tool-');
  const asked = path.join(double, 'asked.txt');
  const outcome = runShell(double, [SCRIPT, ...argumentsFor(forShell(folder))], { CURL_ASKED: asked, CURL_GIVES: archive });
  return {
    ...outcome,
    folder,
    left: fs.readdirSync(folder),
    asked: fs.existsSync(asked) ? fs.readFileSync(asked, 'utf8').trimEnd().split('\n') : null,
  };
}

const TOOL = '#!/bin/sh\necho "tool 1.2.3 with $1"\n';

test('it leaves only the tool, ready to run', (t) => {
  const { archive, sha256 } = makeArchive(t, { LICENSE: 'MIT', 'README.md': 'A tool', 'docs/use.md': 'Use it', tool: TOOL });
  const { status, stderr, left, folder } = fetchTool(t, (to) => [ADDRESS, sha256, 'tool', to], archive);
  assert.equal(status, 0, stderr);
  assert.deepEqual(left, ['tool']);
  assert.equal(fs.readFileSync(path.join(folder, 'tool'), 'utf8'), TOOL);
  assert.equal(runShell(folder, ['-c', './tool "an argument"']).stdout, 'tool 1.2.3 with an argument\n');
});

test('it asks for the address over HTTPS only, also after a redirect, and takes no error page', (t) => {
  const { archive, sha256 } = makeArchive(t, { LICENSE: 'MIT', tool: TOOL });
  const { asked } = fetchTool(t, (to) => [ADDRESS, sha256, 'tool', to], archive);
  assert.ok(asked !== null);
  assert.equal(asked.at(-1), ADDRESS);
  assert.ok(asked.includes('--fail'));
  for (const option of ['--proto', '--proto-redir']) {
    assert.equal(asked[asked.indexOf(option) + 1], '=https', option);
  }
});

test('it prints the name and the SHA-256 of each licence file of the archive', (t) => {
  const licences = {
    LICENSE: 'MIT\n', 'docs/licence.txt': 'The same, in British', 'third party/COPYING': 'GPL', 'third party/Notice.md': 'Thanks',
  };
  const { archive, sha256 } = makeArchive(t, { ...licences, 'docs/use.md': 'No licence here', tool: TOOL });
  const { status, stdout } = fetchTool(t, (to) => [ADDRESS, sha256, 'tool', to], archive);
  assert.equal(status, 0);
  assert.deepEqual(
    stdout.trimEnd().split('\n').sort(),
    Object.entries(licences).map(([name, text]) => `licence file: ${sha256Of(text)} ${name}`).sort(),
  );
});

test('it says that an archive has no licence file', (t) => {
  const { archive, sha256 } = makeArchive(t, { 'README.md': 'A tool', tool: TOOL });
  const { status, stdout } = fetchTool(t, (to) => [ADDRESS, sha256, 'tool', to], archive);
  assert.equal(status, 0);
  assert.equal(stdout, 'licence file: none in the archive\n');
});

test('an archive with another SHA-256 stops it, and leaves nothing', (t) => {
  const { archive, sha256 } = makeArchive(t, { LICENSE: 'MIT', tool: TOOL });
  const expected = sha256Of('the archive that was reviewed');
  const { status, stdout, stderr, left } = fetchTool(t, (to) => [ADDRESS, expected, 'tool', to], archive);
  assert.equal(status, 1);
  assert.equal(stderr, `pinned tool: the SHA-256 of ${ADDRESS} is ${sha256}, and not ${expected}\n`);
  assert.equal(stdout, '');
  assert.deepEqual(left, []);
});

test('a download that fails stops it, and leaves nothing', (t) => {
  const { status, stderr, left } = fetchTool(t, (to) => [ADDRESS, sha256Of('never read'), 'tool', to]);
  assert.equal(status, 1);
  assert.equal(stderr, `pinned tool: cannot download ${ADDRESS}\n`);
  assert.deepEqual(left, []);
});

test('an archive without the tool stops it, and leaves nothing', (t) => {
  // The name is no pattern: the point of `t.ol` stands for a point.
  const { archive, sha256 } = makeArchive(t, { LICENSE: 'MIT', 'another-tool': TOOL, tool: TOOL });
  const { status, stderr, left } = fetchTool(t, (to) => [ADDRESS, sha256, 't.ol', to], archive);
  assert.equal(status, 1);
  assert.match(stderr, /^pinned tool: the archive has no t\.ol$/m);
  assert.deepEqual(left, []);
});

const HASH = sha256Of('an archive');
for (const [name, argumentsFor, message] of /** @type {[string, (folder: string) => string[], RegExp][]} */ ([
  ['no argument', () => [], /^usage: /],
  ['an argument too few', () => [ADDRESS, HASH, 'tool'], /^usage: /],
  ['an argument too many', (to) => [ADDRESS, HASH, 'tool', to, 'more'], /^usage: /],
  ['an address without encryption', (to) => [ADDRESS.replace('https', 'http'), HASH, 'tool', to], /does not start with https:\/\//],
  ['an option in the place of the address', (to) => ['--config=file', HASH, 'tool', to], /does not start with https:\/\//],
  ['an empty SHA-256', (to) => [ADDRESS, '', 'tool', to], /is not a SHA-256/],
  ['a short SHA-256', (to) => [ADDRESS, HASH.slice(1), 'tool', to], /is not a SHA-256/],
  ['a long SHA-256', (to) => [ADDRESS, `${HASH}0`, 'tool', to], /is not a SHA-256/],
  ['a SHA-256 in capitals', (to) => [ADDRESS, HASH.toUpperCase(), 'tool', to], /is not a SHA-256/],
  ['a folder that does not exist', (to) => [ADDRESS, HASH, 'tool', `${to}/missing`], /is no folder/],
])) {
  test(`it refuses ${name} before it asks for anything`, (t) => {
    const { status, stderr, asked, left } = fetchTool(t, argumentsFor);
    assert.equal(status, 2);
    assert.match(stderr, message);
    assert.equal(asked, null);
    assert.deepEqual(left, []);
  });
}

test('it removes the archive that it downloaded', (t) => {
  const { archive, sha256 } = makeArchive(t, { LICENSE: 'MIT', tool: TOOL });
  const { asked } = fetchTool(t, (to) => [ADDRESS, sha256, 'tool', to], archive);
  assert.ok(asked !== null);
  const downloaded = asked[asked.indexOf('--output') + 1];
  const { status } = runShell(makeFolder(t, {}, 'pinned-look-'), ['-c', 'test -e "$0" || test -e "$(dirname "$0")"', downloaded]);
  assert.equal(status, 1, `${downloaded} is still there`);
});
