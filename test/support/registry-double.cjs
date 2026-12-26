'use strict';
// Stands in for npm's registry in a command under test, which loads this file before its own (design D7 of
// ci-pipeline). It replaces fetch, so the command reaches no network. REGISTRY_ANSWERS names a file with the
// answer of each address, and any other address gets the status 404. Each request adds its address to the file that
// REGISTRY_REQUESTS names.

const fs = require('node:fs');

const { REGISTRY_ANSWERS = '', REGISTRY_REQUESTS = '' } = process.env;
/** @type {Record<string, unknown>} */
const answers = JSON.parse(fs.readFileSync(REGISTRY_ANSWERS, 'utf8'));

globalThis.fetch = async (address) => {
  fs.appendFileSync(REGISTRY_REQUESTS, `${address}\n`);
  const answer = answers[String(address)];
  return answer === undefined ? Response.json('Not Found', { status: 404 }) : Response.json(answer);
};
