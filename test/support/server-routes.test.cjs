'use strict';
// Tooling tests of the routes that the source of the server defines (design D3 of ci-pipeline,
// "Routes").

const test = require('node:test');
const assert = require('node:assert/strict');
const { routesOf } = require('./server-routes.cjs');

/** @param {string[]} texts @returns {string[]} */
const routes = (...texts) => routesOf(texts.map((text, index) => ({ path: `file-${index}.js`, text })));

test('each route is listed with its method and its path, in the order of the sources', () => {
  assert.deepEqual(
    routes(
      "app.get('/api/a/:id', async (req, res) => {});\napp.post(\"/api/a/:id\", handler);\n",
      "router.delete(`/b`, handler);\nrouter\n  .patch( '/c' , check, handler);\napp.all('/d', handler);\n",
    ),
    ['GET /api/a/:id', 'POST /api/a/:id', 'DELETE /b', 'PATCH /c', 'ALL /d'],
  );
});

test('a path that is no plain text is listed as it is written', () => {
  assert.deepEqual(
    routes("app.get(['/a', '/b'], handler);\napp.get(PREFIX + '/c', handler);\napp.get(`/${name}`, handler);\napp.get(join('/d', 'e'), handler);\n"),
    ["GET ['/a', '/b']", "GET PREFIX + '/c'", 'GET `/${name}`', "GET join('/d', 'e')"],
  );
});

test('a comma or a bracket inside a text does not end the path', () => {
  assert.deepEqual(
    routes("app.get('/a,b', handler);\napp.get(')/\\'(', handler);\napp.get(\"it's\" + '[', handler);\n"),
    ['GET /a,b', "GET ')/\\'('", "GET \"it's\" + '['"],
  );
});

test('app.route is listed, and so is a middleware with a path of its own', () => {
  assert.deepEqual(
    routes("app.route('/a').get(handler);\napp.use('/b', router);\napp.use(first, second);\n"),
    ['ROUTE /a', 'USE /b', 'USE first'],
  );
});

test('a middleware for every path, a setting, and the calls of axios are no routes', () => {
  assert.deepEqual(
    routes("app.use(cors());\napp.use(express.json({ limit: '1mb', strict: true }));\napp.use((req, res) => { res.send('x'); });\n" +
      "app.get('env');\napp.get(\n  'env',\n);\nawait axios.get(url, { headers });\naxios . post(url, body, options);\nawait Promise.all([a, b]);\n"),
    [],
  );
});

test('a call of another client is listed, because nothing tells it from a route', () => {
  assert.deepEqual(routes("client.get(url, options);\nmyaxios.get('/a', handler);\nthis.axios.get('/b', handler);\n"), [
    'GET url', 'GET /a', 'GET /b',
  ]);
});

test('a call that never ends is an error, and names its file', () => {
  assert.throws(() => routes('', "app.get('/a'"), /file-1\.js: cannot read the first argument of \.get\(/);
  for (const text of ["app.get('/a, handler);", "app.get('/a, handler);\n', handler);", 'app.get(], handler);', 'app.get((], handler);']) {
    assert.throws(() => routes(text), /file-0\.js: cannot read the first argument of \.get\(/, text);
  }
});
