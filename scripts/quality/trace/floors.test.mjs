// Tooling tests of the rule that the floors registries share (design D4 and D5 of ci-pipeline), with one
// negative control for each part of the standard's registry rules, section 3. They prove a gate, so
// they carry no trace tag.

import test from 'node:test';
import assert from 'node:assert/strict';
import { percentOf, readProjectFloors } from './floors.mjs';

/**
 * @param {string | null} text
 * @returns {ReturnType<typeof readProjectFloors>}
 */
function readShopFloors(text) {
  return readProjectFloors({ name: 'shop-floors.json', text, project: 'shop', measures: ['line', 'branch'] });
}

/**
 * @param {(value: any) => void} [edit]
 * @returns {string} a valid registry after an edit
 */
function floors(edit = () => {}) {
  const value = { version: 1, projects: { shop: { line: 100, branch: 0, basis: 'Measured in the fixture.' } } };
  edit(value);
  return JSON.stringify(value);
}

test('valid floors are whole numbers from 0 to 100, with their basis', () => {
  assert.deepEqual(readShopFloors(floors()), { floors: { line: 100, branch: 0 }, problems: [] });
});

test('each project has its own floors', () => {
  const text = floors((value) => { value.projects = { bakery: { line: 1, branch: 2, basis: 'b' }, ...value.projects }; });
  assert.deepEqual(readShopFloors(text).floors, { line: 100, branch: 0 });
});

const CASES = [
  ['a missing file', null, 'shop-floors.json is missing'],
  ['text that is not JSON', 'not json', 'shop-floors.json is not valid JSON'],
  ['another version', floors((value) => { value.version = 2; }), 'shop-floors.json: version must be 1'],
  ['no projects', floors((value) => { delete value.projects; }), 'shop-floors.json: projects.shop must be an object'],
  ['no entry of the project', floors((value) => { delete value.projects.shop; }), 'shop-floors.json: projects.shop must be an object'],
  ['a fractional floor', floors((value) => { value.projects.shop.line = 99.5; }), 'shop-floors.json: projects.shop.line must be a whole number from 0 to 100'],
  ['a floor written as text', floors((value) => { value.projects.shop.line = '90'; }), 'shop-floors.json: projects.shop.line must be a whole number from 0 to 100'],
  ['a floor over 100', floors((value) => { value.projects.shop.branch = 101; }), 'shop-floors.json: projects.shop.branch must be a whole number from 0 to 100'],
  ['a negative floor', floors((value) => { value.projects.shop.branch = -1; }), 'shop-floors.json: projects.shop.branch must be a whole number from 0 to 100'],
  ['no floor', floors((value) => { delete value.projects.shop.branch; }), 'shop-floors.json: projects.shop.branch must be a whole number from 0 to 100'],
  ['no basis', floors((value) => { value.projects.shop.basis = ''; }), 'shop-floors.json: projects.shop.basis must be a non-empty string'],
];

for (const [name, text, problem] of CASES) {
  test(`floors with ${name} have a problem, and give no floor`, () => {
    assert.deepEqual(readShopFloors(/** @type {string | null} */ (text)), { floors: null, problems: [problem] });
  });
}

test('every problem of the floors is listed', () => {
  const text = floors((value) => { value.projects.shop = {}; });
  assert.deepEqual(readShopFloors(text).problems, [
    'shop-floors.json: projects.shop.line must be a whole number from 0 to 100',
    'shop-floors.json: projects.shop.branch must be a whole number from 0 to 100',
    'shop-floors.json: projects.shop.basis must be a non-empty string',
  ]);
});

test('a percentage is cut to two decimals, never rounded up, and nothing to cover is 100 %', () => {
  assert.equal(percentOf(1, 3), 33.33);
  assert.equal(percentOf(2, 3), 66.66);
  assert.equal(percentOf(99999, 100000), 99.99);
  assert.equal(percentOf(29, 100), 29);
  assert.equal(percentOf(7, 7), 100);
  assert.equal(percentOf(0, 7), 0);
  assert.equal(percentOf(0, 0), 100);
});
