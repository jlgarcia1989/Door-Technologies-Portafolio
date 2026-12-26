'use strict';
// Loaded into the server under test with --require (design D3 of ci-pipeline). It keeps the server
// on 127.0.0.1, and reports over IPC the port it really bound and the names of its environment,
// never the values. It ends the server with exit code 0 on a stop message or when the harness
// disconnects, so V8 writes the coverage. It adds no route and changes no response. It goes away
// when the server itself takes its address, reports its port and handles SIGTERM.

const http = require('node:http');

if (typeof process.send !== 'function' || process.channel === undefined) {
  throw new Error('the server preload needs an IPC channel: start the server through the harness');
}

const originalListen = http.Server.prototype.listen;
let reported = false;

/**
 * Calls the original listen on 127.0.0.1, and reports the first port a server binds. Production listens on every
 * address. During a test that would show the files of the work tree to the network of the machine.
 * @this {http.Server}
 * @param {unknown} port
 * @param {...unknown} rest a callback, and an address, which it leaves out
 * @returns {http.Server}
 */
http.Server.prototype.listen = function listenAndReport(port, ...rest) {
  this.once('listening', () => {
    const address = this.address();
    if (reported || address === null || typeof address === 'string') {
      return;
    }
    reported = true;
    process.send({ type: 'listening', port: address.port, environmentNames: Object.keys(process.env) });
  });
  return originalListen.call(this, { port, host: '127.0.0.1' }, ...rest.filter((argument) => typeof argument === 'function'));
};

process.on('message', (message) => {
  if (message !== null && typeof message === 'object' && message.type === 'stop') {
    process.exit(0);
  }
});
process.on('disconnect', () => process.exit(0));
// The channel must not keep alive a server that ends on its own: the harness reports its exit code.
process.channel.unref();
