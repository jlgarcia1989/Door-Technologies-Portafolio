'use strict';
// Tooling tests of the server's environment (design D3 of ci-pipeline).

const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { makeCanaries } = require('./canaries.cjs');
const { buildServerEnvironment, checkEnvironmentNames } = require('./server-environment.cjs');

const PROXY_URL = 'http://127.0.0.1:45678';
const DOUBLE = Object.freeze({ url: PROXY_URL, certificateFile: path.join(os.tmpdir(), 'double', 'certificate.pem') });
const LINUX_PARENT = Object.freeze({ PATH: '/usr/bin:/bin', HOME: '/home/runner' });
const WINDOWS_PARENT = Object.freeze({ Path: 'C:\\Windows\\system32', SYSTEMROOT: 'C:\\Windows' });
const LIBUV_WINDOWS_VARIABLES = [
  'HOMEDRIVE', 'HOMEPATH', 'LOGONSERVER', 'SYSTEMDRIVE', 'TEMP', 'USERDOMAIN', 'USERNAME', 'USERPROFILE', 'WINDIR',
];

/**
 * @param {object} [overrides]
 * @returns {object} options for buildServerEnvironment, for a Linux server by default
 */
function options(overrides = {}) {
  return {
    double: DOUBLE,
    providerVariables: makeCanaries(),
    parentEnvironment: LINUX_PARENT,
    platform: 'linux',
    ...overrides,
  };
}

test('the server environment holds only PATH, PORT, what leads to the double, and the provider variables', () => {
  const providerVariables = makeCanaries();
  const environment = buildServerEnvironment(options({ providerVariables }));
  assert.deepEqual(
    Object.keys(environment).sort(),
    [...Object.keys(providerVariables), 'HTTPS_PROXY', 'HTTP_PROXY', 'NODE_EXTRA_CA_CERTS', 'NODE_USE_ENV_PROXY', 'PATH', 'PORT'].sort(),
  );
  assert.equal(environment.PATH, LINUX_PARENT.PATH);
  assert.equal(environment.PORT, '0');
  assert.equal(environment.HTTP_PROXY, PROXY_URL);
  assert.equal(environment.HTTPS_PROXY, PROXY_URL);
  assert.equal(environment.NODE_USE_ENV_PROXY, '1');
  assert.equal(environment.NODE_EXTRA_CA_CERTS, DOUBLE.certificateFile);
  for (const [name, value] of Object.entries(providerVariables)) {
    assert.equal(environment[name], value);
  }
});

test('on Windows the server environment also holds SystemRoot, read in any letter case', () => {
  const environment = buildServerEnvironment(options({ platform: 'win32', parentEnvironment: WINDOWS_PARENT }));
  assert.equal(environment.PATH, WINDOWS_PARENT.Path);
  assert.equal(environment.SystemRoot, WINDOWS_PARENT.SYSTEMROOT);
});

test('nothing else of the parent environment reaches the server', () => {
  const providerVariables = makeCanaries(['AIRTABLE_API_KEY']);
  const parentEnvironment = {
    ...LINUX_PARENT,
    NODE_OPTIONS: '--require ./anything.js',
    HTTPS_PROXY: 'http://proxy.example:3128',
    https_proxy: 'http://proxy.example:3128',
    NO_PROXY: '*',
    NODE_USE_ENV_PROXY: '0',
    NODE_EXTRA_CA_CERTS: '/etc/ssl/parent.pem',
    AIRTABLE_API_KEY: 'a-real-looking-key',
    AIRTABLE_BASE_ID: 'a-real-looking-base',
  };
  const environment = buildServerEnvironment(options({ providerVariables, parentEnvironment }));
  const names = ['AIRTABLE_API_KEY', 'HTTPS_PROXY', 'HTTP_PROXY', 'NODE_EXTRA_CA_CERTS', 'NODE_USE_ENV_PROXY', 'PATH', 'PORT'];
  assert.deepEqual(Object.keys(environment).sort(), names);
  assert.equal(environment.AIRTABLE_API_KEY, providerVariables.AIRTABLE_API_KEY);
  assert.equal(environment.HTTPS_PROXY, PROXY_URL);
  assert.equal(environment.NODE_USE_ENV_PROXY, '1');
  assert.equal(environment.NODE_EXTRA_CA_CERTS, DOUBLE.certificateFile);
});

test('on Linux a variable named in another letter case is not PATH', () => {
  assert.throws(() => buildServerEnvironment(options({ parentEnvironment: { Path: '/usr/bin' } })), /PATH/);
});

test('the proxy must be a plain http address on 127.0.0.1 with a port', () => {
  const refused = [
    'http://example.com:8080',
    'https://127.0.0.1:8080',
    'http://127.0.0.1',
    'http://127.0.0.1:0',
    'http://127.0.0.1:65536',
    'http://localhost:8080',
    'http://user:secret@127.0.0.1:8080',
    'http://127.0.0.1:8080/path',
    '',
    undefined,
    ['http://127.0.0.1:8080'],
  ];
  for (const url of refused) {
    assert.throws(() => buildServerEnvironment(options({ double: { ...DOUBLE, url } })), /127\.0\.0\.1/, String(url));
  }
});

test('the certificate of the double must be the absolute path of a file', () => {
  for (const certificateFile of [undefined, '', 'certificate.pem', './double/certificate.pem', 7]) {
    assert.throws(() => buildServerEnvironment(options({ double: { ...DOUBLE, certificateFile } })), /absolute path/, String(certificateFile));
  }
});

test('the provider variables must be canary values of provider variables', () => {
  assert.throws(
    () => buildServerEnvironment(options({ providerVariables: { PORT: 'canary_port' } })),
    /not a provider variable/,
  );
  assert.throws(
    () => buildServerEnvironment(options({ providerVariables: { AIRTABLE_API_KEY: 'a-real-looking-key' } })),
    /canary value/,
  );
});

test('a parent environment without PATH, or on Windows without SystemRoot, stops the harness', () => {
  assert.throws(() => buildServerEnvironment(options({ parentEnvironment: { HOME: '/home/runner' } })), /PATH/);
  assert.throws(
    () => buildServerEnvironment(options({ platform: 'win32', parentEnvironment: { PATH: 'C:\\Windows' } })),
    /SystemRoot/,
  );
});

test('the environment check accepts exactly the built names', () => {
  const environment = buildServerEnvironment(options());
  assert.deepEqual(checkEnvironmentNames(Object.keys(environment), environment, 'linux'), []);
});

test('the environment check allows the names Node.js adds for the IPC channel and for the coverage', () => {
  const environment = buildServerEnvironment(options());
  const reported = [...Object.keys(environment), 'NODE_CHANNEL_FD', 'NODE_CHANNEL_SERIALIZATION_MODE', 'NODE_V8_COVERAGE'];
  assert.deepEqual(checkEnvironmentNames(reported, environment, 'linux'), []);
});

test('the environment check allows the variables libuv adds on Windows, and only there', () => {
  const windowsEnvironment = buildServerEnvironment(options({ platform: 'win32', parentEnvironment: WINDOWS_PARENT }));
  const windowsReport = [...Object.keys(windowsEnvironment), ...LIBUV_WINDOWS_VARIABLES];
  assert.deepEqual(checkEnvironmentNames(windowsReport, windowsEnvironment, 'win32'), []);
  const linuxEnvironment = buildServerEnvironment(options());
  assert.deepEqual(checkEnvironmentNames([...Object.keys(linuxEnvironment), 'TEMP'], linuxEnvironment, 'linux'), [
    'unexpected variable TEMP',
  ]);
});

test('on Windows the environment check compares names in any letter case, and elsewhere exactly', () => {
  const environment = buildServerEnvironment(options({ platform: 'win32', parentEnvironment: WINDOWS_PARENT }));
  const reported = Object.keys(environment).map((name) => name.toLowerCase());
  assert.deepEqual(checkEnvironmentNames(reported, environment, 'win32'), []);
  assert.equal(checkEnvironmentNames(reported, environment, 'linux').length, 2 * reported.length);
});

test('the environment check reports every unexpected name, and no value', () => {
  const environment = buildServerEnvironment(options());
  const problems = checkEnvironmentNames([...Object.keys(environment), 'NODE_OPTIONS', 'https_proxy'], environment, 'linux');
  assert.deepEqual(problems, ['unexpected variable NODE_OPTIONS', 'unexpected variable https_proxy']);
});

test('the environment check reports every built name the server did not get', () => {
  const environment = buildServerEnvironment(options());
  const reported = Object.keys(environment).filter((name) => name !== 'HTTPS_PROXY' && name !== 'PORT');
  assert.deepEqual(checkEnvironmentNames(reported, environment, 'linux'), [
    'missing variable HTTPS_PROXY',
    'missing variable PORT',
  ]);
});

test('the environment check refuses reported names that are not a list of strings', () => {
  const environment = buildServerEnvironment(options());
  for (const reported of [undefined, null, 'PATH', [42], { PATH: 'x' }]) {
    assert.throws(() => checkEnvironmentNames(reported, environment, 'linux'), /array of strings/, String(reported));
  }
});

test('a child started with the built environment sees only allowed names on this platform', { timeout: 20000 }, async () => {
  const environment = buildServerEnvironment({ double: DOUBLE, providerVariables: makeCanaries() });
  const workFolder = fs.mkdtempSync(path.join(os.tmpdir(), 'server-environment-'));
  try {
    const child = spawn(process.execPath, ['-e', 'process.send(Object.keys(process.env)); process.disconnect();'], {
      cwd: workFolder,
      env: environment,
      stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
    });
    const [reported] = await Promise.all([
      new Promise((resolve, reject) => {
        child.once('message', resolve);
        child.once('error', reject);
      }),
      new Promise((resolve) => child.once('exit', resolve)),
    ]);
    assert.deepEqual(checkEnvironmentNames(reported, environment), []);
  } finally {
    fs.rmSync(workFolder, { recursive: true, force: true });
  }
});
