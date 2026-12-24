'use strict';
// The tunnels of the provider double (design D3 of ci-pipeline). A client that honors the proxy
// variables asks the double for a CONNECT tunnel to a host, and starts TLS inside it. This
// module ends that TLS itself, and gives the decrypted connection back to the double's HTTP
// server, which reads its requests like any other. It never connects to anything.

const tls = require('node:tls');

const HTTPS_PORT = 443;
const ESTABLISHED = 'HTTP/1.1 200 Connection Established\r\n\r\n';
// A status, and not only a closed connection: axios's own proxy code never settles without one.
const REFUSED = 'HTTP/1.1 502 Bad Gateway\r\nConnection: close\r\nContent-Length: 0\r\n\r\n';

/** @typedef {import('node:stream').Duplex} Connection */

/**
 * @typedef {object} TunnelOptions
 * @property {readonly string[]} hosts the hosts to which a client may open a tunnel, at port 443
 * @property {string} key the private key of the certificate, as a PEM text
 * @property {string} certificate a certificate for the hosts, as a PEM text
 * @property {(reason: string, target: string) => void} onRefusal gets each tunnel that carried no request
 */

/**
 * @typedef {object} Tunnels
 * @property {(connection: Connection) => string | undefined} hostOf the host of the tunnel that a request's
 *   connection belongs to, if it belongs to one
 * @property {() => void} close ends every tunnel, so that the server can close
 */

/**
 * Makes an HTTP server accept tunnels to the given hosts, and answer the requests inside them.
 * @param {import('node:http').Server} server
 * @param {TunnelOptions} options
 * @returns {Tunnels}
 */
function acceptTunnels(server, { hosts, key, certificate, onRefusal }) {
  /** @type {WeakMap<Connection, string>} a decrypted connection -> the host of its tunnel */
  const tunnelHosts = new WeakMap();
  /** @type {Connection[]} the connections that asked for a tunnel, which the HTTP server no longer closes itself */
  const connections = [];

  /**
   * @param {string} host
   * @returns {tls.Server} the other end of every tunnel to the host, which never listens
   */
  const makeEnd = (host) => {
    const end = tls.createServer({ key, cert: certificate }, (connection) => {
      tunnelHosts.set(connection, host);
      server.emit('connection', connection);
    });
    end.on('tlsClientError', (error) => {
      // A client that only drops its connection, as a server does when it stops, sent nothing.
      if (error.code !== 'ECONNRESET') {
        onRefusal('no TLS in the tunnel', `${host}:${HTTPS_PORT}`);
      }
    });
    return end;
  };
  const ends = new Map(hosts.map((host) => [`${host}:${HTTPS_PORT}`, makeEnd(host)]));

  server.on('connect', (request, connection, firstBytes) => {
    const target = request.url ?? '';
    const end = ends.get(target);
    connections.push(connection);
    // The server no longer listens to this connection, and an error that nobody hears ends the process.
    connection.on('error', () => {});
    if (end === undefined) {
      onRefusal('tunnel to another host', target);
      connection.end(REFUSED);
      return;
    }
    connection.write(ESTABLISHED);
    connection.unshift(firstBytes);
    end.emit('connection', connection);
  });

  return {
    hostOf: (connection) => tunnelHosts.get(connection),
    close() {
      for (const connection of connections) {
        connection.destroy();
      }
    },
  };
}

module.exports = { acceptTunnels };
