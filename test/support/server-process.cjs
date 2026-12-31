'use strict';
// Starts and stops the real server.js for the HTTP tests (design D3 of ci-pipeline). The
// preconditions are checked first. The server gets an environment built from scratch and a new
// working folder, so dotenv finds no .env. A preload reports its port and environment names
// over IPC, and ends it with exit code 0 on a stop message or a disconnect, so V8 writes its
// coverage. The harness always waits for the exit before it removes the working folder.

const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { performance } = require('node:perf_hooks');
const { checkServerSources, readServerSources } = require('./preconditions.cjs');
const { buildServerEnvironment, checkEnvironmentNames } = require('./server-environment.cjs');

const PRELOAD = path.join(__dirname, 'server-preload.cjs');
/**
 * Ten times the slowest start, rounded up to a second (design D3). Measured on 2026-12-25 on the
 * development machine (Windows, Node.js 26.15.1), in five full runs of the suite: the slowest took
 * 1,343 ms. The first CI run measures again (task 11.6), and the limit takes the slower platform.
 */
const STARTUP_LIMIT_MS = 14000;
const STOP_LIMIT_MS = 10000;
const ERROR_OUTPUT_LIMIT_BYTES = 64 * 1024;
const ERROR_OUTPUT_LINES = 20;
const HIGHEST_PORT = 65535;
const TIMED_OUT = Symbol('timed out');

/**
 * @typedef {object} RunningServer
 * @property {string} origin http://127.0.0.1:<port>
 * @property {string[]} environmentNames the names the server reported
 * @property {string} workFolder its working folder, removed when it stops
 * @property {number} startMs milliseconds from the spawn to the port report
 * @property {() => string} describeOutput the end of its error output so far, unless it holds a canary value
 * @property {() => Promise<void>} stop sends the stop message and waits for a clean exit
 * @property {() => Promise<void>} stopByDisconnect closes the IPC channel, as when a test process dies, and waits for a clean exit
 */

/**
 * @typedef {object} ServerOptions
 * @property {string} repoRoot the absolute path of the repository whose server.js runs
 * @property {Pick<import('./provider-double.cjs').ProviderDouble, 'url' | 'certificateFile'>} double the test double, to
 *   which the server sends its provider calls
 * @property {Record<string, string>} providerVariables canary values of provider variables
 * @property {number} [startupLimitMs] how long the server may take to report its port
 */

/**
 * Keeps the last part of a stream's output.
 * @param {import('node:stream').Readable} stream
 * @returns {() => string} the output so far
 */
function collectOutput(stream) {
  /** @type {Buffer[]} */
  const chunks = [];
  let size = 0;
  stream.on('data', (chunk) => {
    chunks.push(chunk);
    size += chunk.length;
    while (size > ERROR_OUTPUT_LIMIT_BYTES && chunks.length > 1) {
      size -= /** @type {Buffer} */ (chunks.shift()).length;
    }
  });
  return () => Buffer.concat(chunks).toString('utf8');
}

/**
 * Describes the server's error output for a failure message, unless it holds a canary value.
 * @param {string} text
 * @param {Record<string, string>} providerVariables
 * @returns {string}
 */
function describeErrorOutput(text, providerVariables) {
  if (text.trim() === '') {
    return 'its error output was empty';
  }
  if (Object.values(providerVariables).some((value) => text.includes(value))) {
    return 'its error output holds a canary value, so it is not shown';
  }
  return `its error output ends with:\n${text.trimEnd().split('\n').slice(-ERROR_OUTPUT_LINES).join('\n')}`;
}

/**
 * @param {unknown} message
 * @returns {message is { type: 'listening', port: number, environmentNames: unknown }}
 */
function isListeningReport(message) {
  if (message === null || typeof message !== 'object') {
    return false;
  }
  const report = /** @type {{ type?: unknown, port?: unknown }} */ (message);
  return (
    report.type === 'listening' &&
    typeof report.port === 'number' &&
    Number.isInteger(report.port) &&
    report.port > 0 &&
    report.port <= HIGHEST_PORT
  );
}

/**
 * Waits for the preload's report, the server's exit, or the limit, whichever comes first.
 * @param {import('node:child_process').ChildProcess} child
 * @param {Promise<number | string | null>} ended
 * @param {number} limitMs
 * @returns {Promise<{ port: number, environmentNames: unknown }>}
 */
function waitForReport(child, ended, limitMs) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`the server did not report its port within ${limitMs} ms`)), limitMs);
    child.once('message', (message) => {
      clearTimeout(timer);
      if (isListeningReport(message)) {
        resolve(message);
      } else {
        reject(new Error('the server sent a first message that is not the port report'));
      }
    });
    child.once('error', (error) => {
      clearTimeout(timer);
      reject(error);
    });
    ended.then((ending) => {
      clearTimeout(timer);
      reject(new Error(`the server exited before it reported its port, with ${String(ending)}`));
    });
  });
}

/**
 * Waits for the server to end; past the limit, kills it, waits again and throws.
 * @param {import('node:child_process').ChildProcess} child
 * @param {Promise<number | string | null>} ended
 * @param {number} limitMs
 * @returns {Promise<number | string | null>}
 */
async function waitForEnd(child, ended, limitMs) {
  /** @type {NodeJS.Timeout | undefined} */
  let timer;
  const timedOut = new Promise((resolve) => {
    timer = setTimeout(() => resolve(TIMED_OUT), limitMs);
  });
  const first = await Promise.race([ended, timedOut]);
  clearTimeout(timer);
  if (first !== TIMED_OUT) {
    return /** @type {number | string | null} */ (first);
  }
  child.kill();
  await ended;
  throw new Error(`the server did not stop within ${limitMs} ms, so it was killed`);
}

/**
 * Starts server.js with the harness preload, and waits for its port report.
 * @param {ServerOptions} options
 * @returns {Promise<RunningServer>}
 */
async function startServer({ repoRoot, double, providerVariables, startupLimitMs = STARTUP_LIMIT_MS }) {
  const entry = typeof repoRoot === 'string' && path.isAbsolute(repoRoot) ? path.join(repoRoot, 'server.js') : '';
  if (entry === '' || !fs.existsSync(entry)) {
    throw new Error('the server needs the absolute path of a repository with a server.js');
  }
  const problems = checkServerSources(readServerSources(entry));
  if (problems.length > 0) {
    throw new Error(`server.js breaks the preconditions of the harness:\n${problems.join('\n')}`);
  }
  const environment = buildServerEnvironment({ double, providerVariables });
  const workFolder = fs.mkdtempSync(path.join(os.tmpdir(), 'server-under-test-'));
  const startedAt = performance.now();
  const child = spawn(process.execPath, ['--require', PRELOAD, entry], {
    cwd: workFolder,
    env: environment,
    stdio: ['ignore', 'ignore', 'pipe', 'ipc'],
  });
  const errorStream = /** @type {import('node:stream').Readable} */ (child.stderr);
  const errorOutput = collectOutput(errorStream);
  // Node.js fires no 'close' after the harness disconnects (Node.js 26, probe of 2026-12-22), so
  // the server has ended when it has exited and its error output has closed.
  /** @type {Promise<number | string | null>} */
  const exited = new Promise((resolve) => child.once('exit', (code, signal) => resolve(code ?? signal)));
  const errorOutputClosed = new Promise((resolve) => errorStream.once('close', resolve));
  const ended = Promise.all([exited, errorOutputClosed]).then(([ending]) => ending);

  /**
   * Ends the server, removes its working folder, and gives the error to throw.
   * @param {string} message
   * @returns {Promise<Error>}
   */
  const failStart = async (message) => {
    // A process that never spawned has no exit to wait for.
    if (child.pid !== undefined) {
      if (child.exitCode === null && child.signalCode === null) {
        child.kill();
      }
      await ended;
    }
    fs.rmSync(workFolder, { recursive: true, force: true });
    return Object.assign(new Error(`${message}; ${describeErrorOutput(errorOutput(), providerVariables)}`), { workFolder });
  };

  /** @type {{ port: number, environmentNames: unknown }} */
  let report;
  try {
    report = await waitForReport(child, ended, startupLimitMs);
  } catch (error) {
    throw await failStart(/** @type {Error} */ (error).message);
  }
  const startMs = Math.round(performance.now() - startedAt);
  let environmentProblems;
  try {
    environmentProblems = checkEnvironmentNames(report.environmentNames, environment);
  } catch (error) {
    throw await failStart(/** @type {Error} */ (error).message);
  }
  if (environmentProblems.length > 0) {
    throw await failStart(`the server's environment is not the one the harness built: ${environmentProblems.join(', ')}`);
  }

  /** @type {Promise<void> | undefined} */
  let stopping;
  /**
   * @param {() => void} request how to ask the server to stop
   * @returns {Promise<void>}
   */
  const finish = (request) => {
    stopping ??= (async () => {
      try {
        if (child.connected) {
          request();
        }
        const ending = await waitForEnd(child, ended, STOP_LIMIT_MS);
        if (ending !== 0) {
          throw new Error(
            `the server ended with ${String(ending)}, not 0, so its coverage may be lost; ` +
              describeErrorOutput(errorOutput(), providerVariables),
          );
        }
      } finally {
        fs.rmSync(workFolder, { recursive: true, force: true });
      }
    })();
    return stopping;
  };

  return {
    origin: `http://127.0.0.1:${report.port}`,
    environmentNames: [.../** @type {string[]} */ (report.environmentNames)],
    workFolder,
    startMs,
    describeOutput: () => describeErrorOutput(errorOutput(), providerVariables),
    stop: () => finish(() => child.send({ type: 'stop' })),
    stopByDisconnect: () => finish(() => child.disconnect()),
  };
}

module.exports = { PRELOAD, STARTUP_LIMIT_MS, startServer };
