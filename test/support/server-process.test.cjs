'use strict';
// Tooling tests of the server process (design D3 of ci-pipeline): the probes of 2026-12-22,
// kept as tests. Fake servers in temporary repositories drive the failure cases.

const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { makeCanaries } = require('./canaries.cjs');
const { makeFolder } = require('./fixture-repository.cjs');
const { startProviderDouble } = require('./provider-double.cjs');
const { createRequester } = require('./request-helper.cjs');
const { PRELOAD, startServer } = require('./server-process.cjs');
const { makeTestCertificate } = require('./test-certificate.cjs');
const { withEnvironment } = require('./with-environment.cjs');

const REPO_ROOT = path.resolve(__dirname, '..', '..');
/**
 * Where no double listens: these servers call no provider. Its certificate is a real one, because
 * Node.js prints a warning about a certificate file that it cannot read.
 */
const UNUSED_DOUBLE = Object.freeze({
  url: 'http://127.0.0.1:9',
  certificateFile: path.join(
    makeFolder(test, { 'certificate.pem': makeTestCertificate(['unused.invalid']).certificate }, 'unused-double-'),
    'certificate.pem',
  ),
});
/** The name by which a fake server loads Express, as the real one does. */
const EXPRESS = 'express';
/** The package that a fake repository has by that name: the Express of this repository. */
const EXPRESS_PACKAGE = `module.exports = require(${JSON.stringify(path.join(REPO_ROOT, 'node_modules', 'express'))});\n`;
const LIMITS = { timeout: 60000 };

/**
 * Runs a test body with a fake repository whose server.js has the given source.
 * @param {string} serverSource
 * @param {(repoRoot: string) => Promise<void>} body
 * @param {string} [expressSource] what its server loads as Express
 * @returns {Promise<void>}
 */
async function withFakeRepository(serverSource, body, expressSource = EXPRESS_PACKAGE) {
  const repoRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'fake-server-'));
  fs.writeFileSync(path.join(repoRoot, 'server.js'), serverSource);
  fs.mkdirSync(path.join(repoRoot, 'node_modules', 'express'), { recursive: true });
  fs.writeFileSync(path.join(repoRoot, 'node_modules', 'express', 'index.js'), expressSource);
  try {
    await body(repoRoot);
  } finally {
    fs.rmSync(repoRoot, { recursive: true, force: true });
  }
}

/**
 * Expects a start to fail with the given message, and its working folder to be gone.
 * @param {Promise<unknown>} start
 * @param {RegExp} message
 * @returns {Promise<Error & { workFolder?: string }>}
 */
async function expectFailedStart(start, message) {
  /** @type {(Error & { workFolder?: string }) | undefined} */
  let failure;
  await assert.rejects(start, (error) => {
    failure = /** @type {Error & { workFolder?: string }} */ (error);
    return true;
  });
  assert.ok(failure);
  assert.match(failure.message, message);
  if (failure.workFolder !== undefined) {
    assert.equal(fs.existsSync(failure.workFolder), false, 'the working folder is removed');
  }
  return failure;
}

test('the server reports its port over IPC, serves the site, and stops cleanly on a stop message', LIMITS, async (t) => {
  const double = await startProviderDouble();
  try {
    const server = await startServer({ repoRoot: REPO_ROOT, double, providerVariables: makeCanaries() });
    try {
      assert.match(server.origin, /^http:\/\/127\.0\.0\.1:[1-9]\d*$/);
      assert.equal(fs.existsSync(server.workFolder), true);
      assert.ok(Number.isInteger(server.startMs) && server.startMs >= 0);
      // What the start limit is measured with, on each platform.
      t.diagnostic(`the server took ${server.startMs} ms to report its port`);
      const response = await createRequester({ serverOrigin: server.origin }).send('/index.html');
      assert.equal(response.status, 200);
      assert.deepEqual(response.body, fs.readFileSync(path.join(REPO_ROOT, 'index.html')));
    } finally {
      await server.stop();
    }
    assert.equal(fs.existsSync(server.workFolder), false);
    assert.deepEqual(double.refused, []);
    assert.deepEqual(double.calls, []);
  } finally {
    await double.close();
  }
});

test('the server stops cleanly when the harness disconnects, as when a test process dies', LIMITS, async () => {
  const server = await startServer({ repoRoot: REPO_ROOT, double: UNUSED_DOUBLE, providerVariables: makeCanaries() });
  await server.stopByDisconnect();
  assert.equal(fs.existsSync(server.workFolder), false);
});

test('stopping twice waits for the same stop', LIMITS, async () => {
  const server = await startServer({ repoRoot: REPO_ROOT, double: UNUSED_DOUBLE, providerVariables: makeCanaries() });
  await Promise.all([server.stop(), server.stop(), server.stopByDisconnect()]);
  assert.equal(fs.existsSync(server.workFolder), false);
});

test('the server writes its coverage on a clean stop, in the folder where the run collects it', LIMITS, async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'server-coverage-'));
  try {
    // Node.js gives NODE_V8_COVERAGE to every child process, so the harness adds nothing.
    const server = await withEnvironment({ NODE_V8_COVERAGE: folder }, () =>
      startServer({ repoRoot: REPO_ROOT, double: UNUSED_DOUBLE, providerVariables: makeCanaries() }));
    await server.stop();
    const scripts = fs
      .readdirSync(folder)
      .filter((file) => file.endsWith('.json'))
      .flatMap((file) => JSON.parse(fs.readFileSync(path.join(folder, file), 'utf8')).result)
      .map((script) => script.url);
    assert.ok(scripts.some((url) => /[\\/]server\.js$/.test(url)), 'server.js is in the coverage');
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
});

test('the server reports the names of the environment the harness built', LIMITS, async () => {
  const providerVariables = makeCanaries();
  const server = await startServer({ repoRoot: REPO_ROOT, double: UNUSED_DOUBLE, providerVariables });
  try {
    for (const name of ['PATH', 'PORT', 'HTTP_PROXY', 'HTTPS_PROXY', ...Object.keys(providerVariables)]) {
      assert.ok(server.environmentNames.includes(name), name);
    }
  } finally {
    await server.stop();
  }
});

test('the server listens only on this machine, whatever address it asks for', LIMITS, async (t) => {
  // server.js names no address, so in production it listens on all of them.
  for (const listenArguments of ['', ', ready', ", '0.0.0.0'", ", '::', ready"]) {
    await t.test(`listen(PORT${listenArguments})`, () => withFakeRepository(
      `const app = require(${JSON.stringify(EXPRESS)})();\n` +
        "let state = '';\nfunction ready() {\n  state = ', ready';\n}\n" +
        `const server = app.listen(process.env.PORT${listenArguments});\n` +
        'app.use((request, response) => response.send(server.address().address + state));\n',
      async (repoRoot) => {
        const server = await startServer({ repoRoot, double: UNUSED_DOUBLE, providerVariables: makeCanaries() });
        try {
          const { body } = await createRequester({ serverOrigin: server.origin }).send('/');
          assert.equal(String(body), listenArguments.includes('ready') ? '127.0.0.1, ready' : '127.0.0.1');
        } finally {
          await server.stop();
        }
      },
    ));
  }
});

test('an unexpected environment name stops the server and fails the start', LIMITS, () =>
  withFakeRepository(
    `process.env.UNEXPECTED_NAME = 'x';\nrequire(${JSON.stringify(EXPRESS)})().listen(process.env.PORT);\n`,
    async (repoRoot) => {
      await expectFailedStart(
        startServer({ repoRoot, double: UNUSED_DOUBLE, providerVariables: makeCanaries() }),
        /unexpected variable UNEXPECTED_NAME/,
      );
    },
  ));

test('a server that exits before it reports its port fails the start with its exit code', LIMITS, () =>
  withFakeRepository('process.exitCode = 3;\n', async (repoRoot) => {
    await expectFailedStart(
      startServer({ repoRoot, double: UNUSED_DOUBLE, providerVariables: makeCanaries() }),
      /exited before it reported its port, with 3/,
    );
  }));

test('a server that never reports its port fails the start at the limit, and is stopped', LIMITS, () =>
  withFakeRepository('setInterval(() => {}, 1000);\n', async (repoRoot) => {
    const startedAt = Date.now();
    await expectFailedStart(
      startServer({ repoRoot, double: UNUSED_DOUBLE, providerVariables: makeCanaries(), startupLimitMs: 500 }),
      /did not report its port within 500 ms/,
    );
    assert.ok(Date.now() - startedAt < 5000, 'the start fails at its limit, not later');
  }));

test('a first message that is not the port report fails the start', LIMITS, () =>
  withFakeRepository(
    "process.send({ type: 'hello', port: 1234, environmentNames: [] });\nsetInterval(() => {}, 1000);\n",
    async (repoRoot) => {
      await expectFailedStart(
        startServer({ repoRoot, double: UNUSED_DOUBLE, providerVariables: makeCanaries() }),
        /not the port report/,
      );
    },
  ));

test('the server runs in its new working folder, so dotenv finds no .env', LIMITS, () =>
  withFakeRepository(
    `require('dotenv').config();\nrequire(${JSON.stringify(EXPRESS)})().listen(process.env.PORT);\n`,
    async (repoRoot) => {
      fs.writeFileSync(path.join(repoRoot, '.env'), 'FROM_THE_REPOSITORY_ENV_FILE=1\n');
      fs.cpSync(path.join(REPO_ROOT, 'node_modules', 'dotenv'), path.join(repoRoot, 'node_modules', 'dotenv'), {
        recursive: true,
      });
      const server = await startServer({ repoRoot, double: UNUSED_DOUBLE, providerVariables: makeCanaries() });
      try {
        assert.equal(server.environmentNames.includes('FROM_THE_REPOSITORY_ENV_FILE'), false);
        assert.notEqual(path.resolve(server.workFolder), path.resolve(repoRoot));
      } finally {
        await server.stop();
      }
    },
  ));

test('a server that breaks a precondition is never started', LIMITS, () =>
  withFakeRepository(
    "require('express');\nrequire('node:https');\n",
    async (repoRoot) => {
      await expectFailedStart(
        startServer({ repoRoot, double: UNUSED_DOUBLE, providerVariables: makeCanaries() }),
        /preconditions[\s\S]*server\.js: line 2: loads 'node:https'/,
      );
      assert.equal(fs.existsSync(path.join(repoRoot, 'started.txt')), false);
    },
    // A server that starts loads this first, and it leaves a file.
    "require('node:fs').writeFileSync(require('node:path').join(__dirname, '../../started.txt'), 'yes');\n",
  ));

test('the error output of a failed start is shown only when it holds no canary value', LIMITS, async () => {
  await withFakeRepository("console.error('plain failure');\nprocess.exitCode = 4;\n", async (repoRoot) => {
    await expectFailedStart(
      startServer({ repoRoot, double: UNUSED_DOUBLE, providerVariables: makeCanaries() }),
      /with 4; its error output ends with:\nplain failure/,
    );
  });
  const providerVariables = makeCanaries(['AIRTABLE_API_KEY']);
  await withFakeRepository("console.error('key ' + process.env.AIRTABLE_API_KEY);\nprocess.exitCode = 4;\n", async (repoRoot) => {
    const failure = await expectFailedStart(
      startServer({ repoRoot, double: UNUSED_DOUBLE, providerVariables }),
      /holds a canary value, so it is not shown/,
    );
    assert.equal(failure.message.includes(providerVariables.AIRTABLE_API_KEY), false);
  });
});

test('a server that ends with an error after it started fails its stop', LIMITS, () =>
  withFakeRepository(
    `const app = require(${JSON.stringify(EXPRESS)})();\napp.get('/end', () => process.exit(5));\napp.listen(process.env.PORT);\n`,
    async (repoRoot) => {
      const server = await startServer({ repoRoot, double: UNUSED_DOUBLE, providerVariables: makeCanaries() });
      await assert.rejects(createRequester({ serverOrigin: server.origin }).send('/end'));
      await assert.rejects(server.stop(), /ended with 5/);
      assert.equal(fs.existsSync(server.workFolder), false);
    },
  ));

test('a start needs the absolute path of a repository with a server.js', LIMITS, async () => {
  const emptyFolder = fs.mkdtempSync(path.join(os.tmpdir(), 'not-a-repository-'));
  const relativeRoot = path.relative(process.cwd(), REPO_ROOT) || '.';
  try {
    for (const repoRoot of [relativeRoot, emptyFolder, undefined]) {
      await assert.rejects(
        startServer({ repoRoot: /** @type {any} */ (repoRoot), double: UNUSED_DOUBLE, providerVariables: makeCanaries() }),
        /absolute path of a repository with a server\.js/,
        String(repoRoot),
      );
    }
  } finally {
    fs.rmSync(emptyFolder, { recursive: true, force: true });
  }
});

test('the preload refuses to run without an IPC channel', LIMITS, () => {
  const run = spawnSync(process.execPath, ['--require', PRELOAD, '-e', '0'], { encoding: 'utf8' });
  assert.notEqual(run.status, 0);
  assert.match(run.stderr, /needs an IPC channel/);
});
