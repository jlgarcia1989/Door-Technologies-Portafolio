// Tooling tests of the rule that the floors registries share (design D4 and D5 of ci-pipeline), with one
// negative control for each part of the standard's registry rules, section 3. They prove a gate, so
// they carry no trace tag.

import test from 'node:test';
import assert from 'node:assert/strict';
import { percentOf, readFloors } from './floors.mjs';

/**
 * @param {string | null} text
 * @param {string | null} [baseText]
 * @param {string[]} [projects]
 * @returns {ReturnType<typeof readFloors>}
 */
function readShopFloors(text, baseText = null, projects = ['shop']) {
  return readFloors({ name: 'shop-floors.json', text, baseText, projects, measures: ['line', 'branch'] });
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
  assert.deepEqual(readShopFloors(floors()), { floors: new Map([['shop', { line: 100, branch: 0 }]]), problems: [] });
});

test('each project has its own floors, and one that no gate holds to them is a problem', () => {
  const text = floors((value) => { value.projects = { bakery: { line: 1, branch: 2, basis: 'b' }, ...value.projects }; });
  assert.deepEqual(readShopFloors(text, null, ['shop', 'bakery']), {
    floors: new Map([['shop', { line: 100, branch: 0 }], ['bakery', { line: 1, branch: 2 }]]), problems: [],
  });
  assert.deepEqual(readShopFloors(text), {
    floors: new Map(), problems: ['shop-floors.json: no gate reads projects.bakery, so it must go'],
  });
});

/**
 * @param {number} line
 * @param {number} branch
 * @returns {string}
 */
const floorsAt = (line, branch) => floors((value) => { Object.assign(value.projects.shop, { line, branch }); });

test('a floor may rise from the one of the base, or stay', () => {
  for (const [line, branch] of [[50, 40], [51, 40], [50, 100]]) {
    assert.deepEqual(readShopFloors(floorsAt(line, branch), floorsAt(50, 40)), { floors: new Map([['shop', { line, branch }]]), problems: [] });
  }
});

test('a floor that went down from the one of the base is a problem, and so is each other one', () => {
  const down = 'A floor never goes down: only the owner waives one';
  assert.deepEqual(readShopFloors(floorsAt(50, 39), floorsAt(50, 40)), {
    floors: new Map(), problems: [`shop-floors.json: projects.shop.branch went down from 40 to 39. ${down}`],
  });
  assert.deepEqual(readShopFloors(floorsAt(0, 0), floorsAt(100, 1)).problems, [
    `shop-floors.json: projects.shop.line went down from 100 to 0. ${down}`,
    `shop-floors.json: projects.shop.branch went down from 1 to 0. ${down}`,
  ]);
});

test('a project that the base does not know starts with its floors, and the others are still compared', () => {
  const text = floors((value) => { value.projects = { bakery: { line: 1, branch: 2, basis: 'b' }, shop: { ...value.projects.shop, line: 99 } }; });
  assert.deepEqual(readShopFloors(text, floors(), ['bakery', 'shop']).problems, [
    'shop-floors.json: projects.shop.line went down from 100 to 99. A floor never goes down: only the owner waives one',
  ]);
});

test('a base without floors, without those of the project, or that cannot be read, compares nothing', () => {
  const ofAnother = floors((value) => { value.projects = { bakery: { line: 100, branch: 100, basis: 'b' } }; });
  for (const baseText of [null, '{', ofAnother]) {
    assert.deepEqual(readShopFloors(floorsAt(1, 1), baseText).problems, []);
  }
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
    assert.deepEqual(readShopFloors(/** @type {string | null} */ (text)), { floors: new Map(), problems: [problem] });
  });
}

test('every problem of the floors is listed, and those of an unusable file only once', () => {
  const text = floors((value) => { value.projects.shop = {}; });
  assert.deepEqual(readShopFloors(text, null, ['shop', 'bakery']).problems, [
    'shop-floors.json: projects.shop.line must be a whole number from 0 to 100',
    'shop-floors.json: projects.shop.branch must be a whole number from 0 to 100',
    'shop-floors.json: projects.shop.basis must be a non-empty string',
    'shop-floors.json: projects.bakery must be an object',
  ]);
  assert.deepEqual(readShopFloors(null, null, ['shop', 'bakery']).problems, ['shop-floors.json is missing']);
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
