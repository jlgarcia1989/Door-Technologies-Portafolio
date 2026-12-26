// Usage: node env-proxy-probe.cjs <repoRoot>
// Probe behind the preconditions of design D3 (endpoint-check.cjs) of the OpenSpec change
// cleanup-unused-files. It sends one request to https://positive-control.invalid/ and one to
// http://positive-control.invalid/ through the repository's axios and through Node's fetch, in a
// child process whose proxy variables point at a local sink, once without NODE_USE_ENV_PROXY and
// once with NODE_USE_ENV_PROXY=1, and reports what reached the sink.
// It exits 0 when the observations match what the driver relies on:
// - without the flag, axios reaches the sink for both requests, and fetch does not;
// - with the flag, fetch reaches the sink for both requests, and axios does not.
// Exit 1 means the behavior changed (another Node or axios version), so the driver's
// preconditions must be reviewed. fetch without the flag sends a DNS query for the reserved name
// positive-control.invalid, which never resolves; nothing else leaves the machine.
'use strict';
const net = require('net');
const path = require('path');
const { spawn } = require('child_process');

const [repoArg] = process.argv.slice(2);
if (!repoArg) {
  console.error('usage: node env-proxy-probe.cjs <repoRoot>');
  process.exit(2);
}
const packageJson = path.join(path.resolve(repoArg), 'package.json');
const URLS = ['https://positive-control.invalid/', 'http://positive-control.invalid/'];
// Runs in the child process: argv[1] is the repository's package.json, argv[2] the client, argv[3] the URLs.
const CHILD = `'use strict';
const client = process.argv[2];
const axios = require('module').createRequire(process.argv[1])('axios');
(async () => {
  const outcomes = [];
  for (const url of JSON.parse(process.argv[3])) {
    try {
      if (client === 'axios') await axios.get(url, { timeout: 5000 });
      else await fetch(url, { signal: AbortSignal.timeout(5000) });
      outcomes.push('response');
    } catch (error) {
      outcomes.push(error.code || (error.cause && (error.cause.code || error.cause.name)) || error.name);
    }
  }
  process.stdout.write(JSON.stringify(outcomes));
})();`;

/** Runs one client in a child process and returns its outcomes and the sink's count. */
function run(sink, proxy, client, flag) {
  return new Promise((resolve) => {
    sink.count = 0;
    const env = { SystemRoot: process.env.SystemRoot, PATH: process.env.PATH, HTTPS_PROXY: proxy, HTTP_PROXY: proxy };
    if (flag) env.NODE_USE_ENV_PROXY = '1';
    const child = spawn(process.execPath, ['-e', CHILD, packageJson, client, JSON.stringify(URLS)], { env, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    let out = '';
    child.stdout.on('data', (d) => { out += d; });
    child.on('exit', () => setTimeout(() => resolve({ outcomes: out ? JSON.parse(out) : ['no output'], connections: sink.count }), 300));
  });
}

const sink = net.createServer((socket) => { sink.count += 1; socket.destroy(); });
sink.count = 0;
sink.listen(0, '127.0.0.1', async () => {
  const proxy = `http://127.0.0.1:${sink.address().port}`;
  const expected = [
    { client: 'axios', flag: false, connections: 2 },
    { client: 'fetch', flag: false, connections: 0 },
    { client: 'fetch', flag: true, connections: 2 },
    { client: 'axios', flag: true, connections: 0 },
  ];
  let mismatches = 0;
  for (const want of expected) {
    const got = await run(sink, proxy, want.client, want.flag);
    const ok = got.connections === want.connections;
    if (!ok) mismatches += 1;
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${want.client}, NODE_USE_ENV_PROXY ${want.flag ? '1' : 'unset'}: sink connections ${got.connections} (expected ${want.connections}); outcomes ${got.outcomes.join(', ')}`);
  }
  sink.close();
  console.log(`node ${process.version}; mismatches: ${mismatches}`);
  process.exit(mismatches ? 1 : 0);
});
