// Usage: node openapi-check.cjs <yaml-package-dir> <openapi.yml>
// Check of tasks 4.1 and 6.2 of the OpenSpec change cleanup-unused-files. It parses the file with
// the `yaml` package that the pinned OpenSpec install ships (strict mode, duplicate keys refused)
// and passes when every local $ref resolves, every operationId is unique, and every schema under
// components.schemas is referenced, so a removed operation leaves no orphan schema behind.
'use strict';
const fs = require('fs');

const [yamlDir, file] = process.argv.slice(2);
if (!yamlDir || !file) {
  console.error('usage: node openapi-check.cjs <yaml-package-dir> <openapi.yml>');
  process.exit(2);
}
const YAML = require(yamlDir);
const doc = YAML.parse(fs.readFileSync(file, 'utf8'), { strict: true, uniqueKeys: true });
const METHODS = ['get', 'put', 'post', 'delete', 'options', 'head', 'patch', 'trace'];
const problems = [];

/** Every $ref value in the document. */
function collectRefs(node, refs = []) {
  if (Array.isArray(node)) node.forEach((item) => collectRefs(item, refs));
  else if (node && typeof node === 'object') {
    for (const [key, value] of Object.entries(node)) {
      if (key === '$ref') refs.push(value);
      else collectRefs(value, refs);
    }
  }
  return refs;
}

/** Follows a local JSON pointer such as #/components/schemas/Name. */
function resolvePointer(ref) {
  if (!ref.startsWith('#/')) return undefined;
  let cursor = doc;
  for (const raw of ref.slice(2).split('/')) {
    const part = raw.replace(/~1/g, '/').replace(/~0/g, '~');
    cursor = cursor !== null && typeof cursor === 'object' ? cursor[part] : undefined;
  }
  return cursor;
}

const refs = collectRefs(doc);
for (const ref of refs) if (resolvePointer(ref) === undefined) problems.push(`unresolved $ref ${ref}`);

const operations = Object.entries(doc.paths || {}).flatMap(([route, item]) => METHODS
  .filter((method) => item[method])
  .map((method) => ({ route, method, id: item[method].operationId })));
const ids = operations.map((op) => op.id).filter(Boolean);
for (const id of new Set(ids)) if (ids.filter((x) => x === id).length > 1) problems.push(`duplicate operationId ${id}`);
for (const op of operations) if (!op.id) problems.push(`no operationId: ${op.method.toUpperCase()} ${op.route}`);

const schemas = Object.keys((doc.components && doc.components.schemas) || {});
for (const name of schemas) {
  if (!refs.includes(`#/components/schemas/${name}`)) problems.push(`schema never referenced: ${name}`);
}

console.log(`openapi ${doc.openapi}; info.version ${doc.info && doc.info.version}; paths ${Object.keys(doc.paths || {}).length}; operations ${operations.length}; schemas ${schemas.length}; $refs ${refs.length}`);
console.log(`operations: ${operations.map((op) => `${op.method.toUpperCase()} ${op.route}`).join(', ')}`);
console.log(`problems: ${problems.length}`);
for (const p of problems) console.log(`  ${p}`);
process.exit(problems.length ? 1 : 0);
