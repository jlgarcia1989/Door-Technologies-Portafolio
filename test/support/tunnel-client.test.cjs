'use strict';
// Tooling test of the client that the other tests of the harness use (design D3 of ci-pipeline).
// Those tests cover the rest of it.

const test = require('node:test');
const assert = require('node:assert/strict');
const { execFile } = require('node:child_process');
const path = require('node:path');
const { promisify } = require('node:util');
const { startProviderDouble } = require('./provider-double.cjs');
const { environmentOfCommand } = require('./with-environment.cjs');

const TARGET = 'https://positive-control.invalid/';
/** A client whose process stops right after it starts TLS, as it can on a busy machine. */
const SLOW_CLIENT = `'use strict';
const tls = require('node:tls');
const { connect } = tls;
tls.connect = (options) => {
  const connection = connect(options);
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 200);
  return connection;
};
const [client, url, certificateFile] = process.argv.slice(1);
require(client).sendThroughProxy({ url, certificateFile }, { target: '${TARGET}' })
  .then(({ status }) => console.log(status), (error) => console.log(error.message));
`;

test('a request waits for the TLS of its tunnel, so a slow client sends it too', { timeout: 20000 }, async () => {
  const double = await startProviderDouble();
  try {
    const client = path.join(__dirname, 'tunnel-client.cjs');
    const { stdout } = await promisify(execFile)(
      process.execPath,
      ['-e', SLOW_CLIENT, client, double.url, double.certificateFile],
      { env: environmentOfCommand() },
    );
    assert.equal(stdout, '502\n');
    assert.deepEqual(double.refused, [{ reason: 'not a provider endpoint', method: 'GET', target: TARGET }]);
  } finally {
    await double.close();
  }
});
