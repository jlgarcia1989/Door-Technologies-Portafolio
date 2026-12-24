// Tooling tests of the registries of the trace check (design D5), with one negative control for each
// rule of the standard's registry rules, sections 1 to 3. They prove a gate, so they carry no trace tag.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFloors, readManualMarks, readReleaseScope } from './trace-registries.mjs';

const MARKS = 'openspec/manual-uat.json';
const INDEX = 'docs/qa/manual-checklist-index.json';
const KNOWN_KEYS = new Set(['shop/checkout', 'shop/checkout/paying-twice']);

/**
 * @template Value
 * @param {() => Value} make a valid registry
 * @returns {(edit?: (value: Value) => void) => string} its text after an edit
 */
function editor(make) {
  return (edit = () => {}) => {
    const value = make();
    edit(value);
    return JSON.stringify(value);
  };
}

const scope = editor(() => ({
  version: 1,
  approval: { by: 'owner', on: '2026-12-23', reference: 'pull request #3' },
  rule: 'Every active change is classified.',
  changes: /** @type {any} */ ([{ change: 'wish-lists', scope: 'in' }]),
}));

test('a valid release scope gives its changes, in its order', () => {
  const changes = [
    { change: 'wish-lists', scope: 'in', note: 'It ships first.' },
    { change: 'gift-cards', scope: 'out', reason: 'Later.' },
  ];
  const value = scope((registry) => { registry.changes = changes; });
  assert.deepEqual(readReleaseScope(value, ['gift-cards', 'wish-lists']), { changes, problems: [] });
  const empty = scope((registry) => { registry.changes = []; });
  assert.deepEqual(readReleaseScope(empty, []), { changes: [], problems: [] });
});

const SCOPE_CASES = [
  ['a missing file', null, 'release-scope.json is missing'],
  ['text that is not JSON', '{', 'release-scope.json is not valid JSON'],
  ['a value that is no object', '[1]', 'release-scope.json: version must be 1'],
  ['nothing but null', 'null', 'release-scope.json: version must be 1'],
  ['another version', scope((value) => { value.version = 2; }), 'release-scope.json: version must be 1'],
  ['no approval', scope((value) => { delete value.approval; }), 'release-scope.json: approval must be an object'],
  ['an approval that is a list', scope((value) => { value.approval = []; }), 'release-scope.json: approval must be an object'],
  ['an approval without its author', scope((value) => { value.approval.by = ' '; }), 'release-scope.json: approval.by must be a non-empty string'],
  ['an approval without its reference', scope((value) => { delete value.approval.reference; }), 'release-scope.json: approval.reference must be a non-empty string'],
  ['an approval date that is no date', scope((value) => { value.approval.on = '2026-13-40'; }), 'release-scope.json: approval.on must be a date written YYYY-MM-DD'],
  ['an approval date past the end of its month', scope((value) => { value.approval.on = '2026-02-30'; }), 'release-scope.json: approval.on must be a date written YYYY-MM-DD'],
  ['an approval date without its day', scope((value) => { value.approval.on = '2026-12'; }), 'release-scope.json: approval.on must be a date written YYYY-MM-DD'],
  ['an approval date with a time', scope((value) => { value.approval.on = '2026-12-23T10:00'; }), 'release-scope.json: approval.on must be a date written YYYY-MM-DD'],
  ['an approval without its date', scope((value) => { delete value.approval.on; }), 'release-scope.json: approval.on must be a date written YYYY-MM-DD'],
  ['no rule', scope((value) => { value.rule = ''; }), 'release-scope.json: rule must be a non-empty string'],
  ['changes that are not a list', scope((value) => { value.changes = {}; }), 'release-scope.json: changes must be an array'],
  ['an active change left unclassified', scope((value) => { value.changes = []; }), 'release-scope.json: the active change wish-lists is not classified'],
  ['a change classified twice', scope((value) => { value.changes.push({ change: 'wish-lists', scope: 'in' }); }), 'release-scope.json: the change wish-lists is classified twice'],
  ['a scope that is neither in nor out', scope((value) => { value.changes[0].scope = 'maybe'; }), 'release-scope.json: the change wish-lists has the scope maybe; it must be in or out'],
  ['an out-of-scope change without a reason', scope((value) => { value.changes[0].scope = 'out'; }), 'release-scope.json: the change wish-lists is out of scope without a reason'],
  ['an entry for a change that is not active', scope((value) => { value.changes.push({ change: 'ghost', scope: 'in' }); }), 'release-scope.json: the change ghost is not active'],
  ['an entry with an unknown field', scope((value) => { value.changes[0].owner = 'someone'; }), 'release-scope.json: the entry of wish-lists has the unknown field owner'],
  ['an entry without a change name', scope((value) => { value.changes.push({ scope: 'in' }); }), 'release-scope.json: an entry of changes has no change name'],
  ['an entry that is no object', scope((value) => { value.changes.push('wish-lists'); }), 'release-scope.json: an entry of changes has no change name'],
];

for (const [name, text, expected] of SCOPE_CASES) {
  test(`release-scope.json with ${name} has a problem, and gives no change`, () => {
    assert.deepEqual(readReleaseScope(text, ['wish-lists']), { changes: [], problems: [expected] });
  });
}

test('every problem of a release scope is listed', () => {
  const text = scope((value) => {
    value.approval.by = '';
    value.approval.on = '';
    value.rule = '';
    value.changes = [{ change: 'ghost', scope: 'out' }];
  });
  assert.deepEqual(readReleaseScope(text, ['wish-lists']).problems, [
    'release-scope.json: approval.by must be a non-empty string',
    'release-scope.json: approval.on must be a date written YYYY-MM-DD',
    'release-scope.json: rule must be a non-empty string',
    'release-scope.json: the change ghost is not active',
    'release-scope.json: the change ghost is out of scope without a reason',
    'release-scope.json: the active change wish-lists is not classified',
  ]);
});

const marks = editor(() => ({
  version: 1,
  checklistIndex: INDEX,
  rule: 'Manual marks.',
  marks: /** @type {any} */ ([{ key: 'shop/checkout/paying-twice', case: 'MAN-1' }]),
}));
const CHECKLIST = JSON.stringify({ version: 1, cases: [{ id: 'MAN-1' }, { id: 'MAN-2' }] });

/**
 * @param {Record<string, string | null>} files path -> text, or null when it does not exist
 * @returns {ReturnType<typeof readManualMarks>}
 */
function readMarks(files) {
  return readManualMarks({ read: (file) => files[file] ?? null, file: MARKS, knownKeys: KNOWN_KEYS });
}

test('valid manual marks are given, and no mark needs no checklist index', () => {
  const valid = [{ key: 'shop/checkout/paying-twice', case: 'MAN-1' }, { key: 'shop/checkout', case: 'MAN-2' }];
  const text = marks((value) => { value.marks = valid; });
  assert.deepEqual(readMarks({ [MARKS]: text, [INDEX]: CHECKLIST }), { marks: valid, problems: [] });
  assert.deepEqual(readMarks({ [MARKS]: marks((value) => { value.marks = []; }) }), { marks: [], problems: [] });
});

const MARK_CASES = [
  ['a missing file', null, CHECKLIST, 'manual-uat.json is missing'],
  ['text that is not JSON', '[', CHECKLIST, 'manual-uat.json is not valid JSON'],
  ['another version', marks((value) => { value.version = 0; }), CHECKLIST, 'manual-uat.json: version must be 1'],
  ['no checklist index path', marks((value) => { value.checklistIndex = ''; }), CHECKLIST, 'manual-uat.json: checklistIndex must be a non-empty string'],
  ['a checklist index above the repository', marks((value) => { value.checklistIndex = '../index.json'; }), CHECKLIST, 'manual-uat.json: checklistIndex must be a relative path inside the repository'],
  ['a checklist index above it, the Windows way', marks((value) => { value.checklistIndex = 'docs\\..\\..\\index.json'; }), CHECKLIST, 'manual-uat.json: checklistIndex must be a relative path inside the repository'],
  ['a checklist index at an absolute path', marks((value) => { value.checklistIndex = '/index.json'; }), CHECKLIST, 'manual-uat.json: checklistIndex must be a relative path inside the repository'],
  ['a checklist index on a drive', marks((value) => { value.checklistIndex = 'C:/index.json'; }), CHECKLIST, 'manual-uat.json: checklistIndex must be a relative path inside the repository'],
  ['marks that are not a list', marks((value) => { value.marks = 'none'; }), CHECKLIST, 'manual-uat.json: marks must be an array'],
  ['a mark with a malformed key', marks((value) => { value.marks[0].key = 'Shop/Checkout'; }), CHECKLIST, 'manual-uat.json: a mark has the malformed key Shop/Checkout'],
  ['a mark that is no object', marks((value) => { value.marks = [null]; }), CHECKLIST, 'manual-uat.json: a mark has the malformed key undefined'],
  ['a mark without a case', marks((value) => { delete value.marks[0].case; }), CHECKLIST, 'manual-uat.json: the mark shop/checkout/paying-twice has no case'],
  [
    'a key that names no requirement or scenario',
    marks((value) => { value.marks[0].key = 'shop/checkout/paying-in-cash'; }),
    CHECKLIST,
    'manual-uat.json: the mark shop/checkout/paying-in-cash (MAN-1) names no requirement or scenario',
  ],
  [
    'a mark while the checklist index does not exist',
    marks(),
    null,
    `manual-uat.json: the mark shop/checkout/paying-twice (MAN-1) needs the checklist index ${INDEX}, which does not exist`,
  ],
  [
    'a case that the checklist index does not hold',
    marks((value) => { value.marks[0].case = 'MAN-9'; }),
    CHECKLIST,
    'manual-uat.json: the mark shop/checkout/paying-twice (MAN-9) names a case that the checklist index does not hold',
  ],
  ['a checklist index that is not JSON', marks(), '{', `manual-uat.json: the checklist index ${INDEX} is not valid JSON`],
  ['a checklist index that is no object', marks(), 'null', `manual-uat.json: the checklist index ${INDEX} must hold a cases array`],
  ['a checklist index without its list of cases', marks(), '{"version":1}', `manual-uat.json: the checklist index ${INDEX} must hold a cases array`],
  ['a checklist index case without an id', marks(), '{"cases":[{"id":"MAN-1"},{}]}', `manual-uat.json: a case of the checklist index ${INDEX} has no id`],
  ['a checklist index case that is no object', marks(), '{"cases":[null]}', `manual-uat.json: a case of the checklist index ${INDEX} has no id`],
];

for (const [name, text, index, expected] of MARK_CASES) {
  test(`manual-uat.json with ${name} has a problem, and gives no mark`, () => {
    assert.deepEqual(readMarks({ [MARKS]: text, [INDEX]: index }), { marks: [], problems: [expected] });
  });
}

test('an invalid mark leaves the valid ones', () => {
  const valid = { key: 'shop/checkout', case: 'MAN-2' };
  const text = marks((value) => { value.marks = [{ key: 'shop/checkout', case: 'MAN-9' }, valid]; });
  assert.deepEqual(readMarks({ [MARKS]: text, [INDEX]: CHECKLIST }), {
    marks: [valid],
    problems: ['manual-uat.json: the mark shop/checkout (MAN-9) names a case that the checklist index does not hold'],
  });
});

const floors = editor(() => ({
  version: 1,
  projects: { traceability: { requirements: /** @type {unknown} */ (100), scenarios: /** @type {unknown} */ (0), basis: 'Measured in the fixture.' } },
}));

test('valid floors are whole numbers from 0 to 100', () => {
  assert.deepEqual(readFloors(floors()), { floors: { requirements: 100, scenarios: 0 }, problems: [] });
});

const FLOOR_CASES = [
  ['a missing file', null, 'trace-floors.json is missing'],
  ['text that is not JSON', 'not json', 'trace-floors.json is not valid JSON'],
  ['another version', floors((value) => { value.version = 2; }), 'trace-floors.json: version must be 1'],
  ['no projects', floors((value) => { delete value.projects; }), 'trace-floors.json: projects.traceability must be an object'],
  ['no traceability project', floors((value) => { delete value.projects.traceability; }), 'trace-floors.json: projects.traceability must be an object'],
  ['a fractional floor', floors((value) => { value.projects.traceability.requirements = 99.5; }), 'trace-floors.json: projects.traceability.requirements must be a whole number from 0 to 100'],
  ['a floor written as text', floors((value) => { value.projects.traceability.requirements = '90'; }), 'trace-floors.json: projects.traceability.requirements must be a whole number from 0 to 100'],
  ['a floor over 100', floors((value) => { value.projects.traceability.scenarios = 101; }), 'trace-floors.json: projects.traceability.scenarios must be a whole number from 0 to 100'],
  ['a negative floor', floors((value) => { value.projects.traceability.scenarios = -1; }), 'trace-floors.json: projects.traceability.scenarios must be a whole number from 0 to 100'],
  ['no floor', floors((value) => { delete value.projects.traceability.scenarios; }), 'trace-floors.json: projects.traceability.scenarios must be a whole number from 0 to 100'],
  ['no basis', floors((value) => { value.projects.traceability.basis = ''; }), 'trace-floors.json: projects.traceability.basis must be a non-empty string'],
];

for (const [name, text, expected] of FLOOR_CASES) {
  test(`trace-floors.json with ${name} has a problem, and gives no floor`, () => {
    assert.deepEqual(readFloors(text), { floors: null, problems: [expected] });
  });
}
