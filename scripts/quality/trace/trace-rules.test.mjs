// Tooling tests of the rules of the trace check (design D5): what the files of a repository give
// together, with one negative control for each failure rule of the ratchet mode. The repository lives in
// memory. The readers of specs, tags and registries have their own tests next to them. These tests prove a
// gate, so they carry no trace tag, and every tag below sits inside a quoted string, so that no line of
// this file is a tag itself.

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { checkTrace } from './trace-rules.mjs';

const require = createRequire(import.meta.url);
const {
  FILES, text, requirement, mainSpec, CHECKOUT, REFUNDS, taggedTests, releaseScope, manualUat, traceFloors, tracedShop,
} = require('../../../test/support/spec-fixtures.cjs');

const DETACHED = 'is not on the line before a test, it, describe or suite call, nor at the top of the file';

/** @typedef {import('./trace-report.mjs').TraceReport} TraceReport */

/**
 * @param {Record<string, string | null>} [changes] what differs from a repository that passes
 * @param {Record<string, string>} [base] the files of the base
 * @returns {TraceReport}
 */
function check(changes, base = {}) {
  const files = tracedShop(changes);
  const repository = { files: Object.keys(files).sort(), read: (/** @type {string} */ file) => files[file] ?? null };
  return checkTrace(repository, { now: new Date('2026-12-23T15:04:05.000Z'), readBase: (file) => base[file] ?? null });
}

/**
 * The files of an active change.
 * @param {string} name
 * @param {Record<string, string>} [specs] capability -> delta text
 * @returns {Record<string, string>}
 */
function change(name, specs = {}) {
  const deltas = Object.entries(specs).map(([capability, delta]) => [`openspec/changes/${name}/specs/${capability}/spec.md`, delta]);
  return { [`openspec/changes/${name}/proposal.md`]: text(`# ${name}`), ...Object.fromEntries(deltas) };
}

/**
 * @param {TraceReport} report
 * @returns {Record<string, string[] | false>} each key -> its tests and manual cases; false when it
 *   is not covered
 */
function coverageOf({ requirements }) {
  const entries = requirements.flatMap((entry) => [entry, ...entry.scenarios]);
  return Object.fromEntries(entries.map(({ key, covered, tests, manual }) => [key, covered && [...tests, ...manual]]));
}

test('a spec whose every scenario is tagged passes, and the report names the tag that covers each key', () => {
  const scenario = (/** @type {string} */ key, /** @type {string} */ title, /** @type {number} */ line) => (
    { key, title, covered: true, tests: [`${FILES.tests}:${line}`], manual: [] });
  assert.deepEqual(check(), {
    mode: 'ratchet',
    generatedAt: '2026-12-23T15:04:05.000Z',
    passed: true,
    failures: [],
    totals: {
      requirements: { covered: 2, total: 2, percent: 100, floor: 100 },
      scenarios: { covered: 3, total: 3, percent: 100, floor: 100 },
    },
    requirements: [
      {
        key: 'shop/checkout',
        title: 'Checkout',
        source: FILES.spec,
        covered: true,
        tests: [],
        manual: [],
        scenarios: [
          scenario('shop/checkout/paying-by-card', 'Paying by card', 4),
          scenario('shop/checkout/paying-twice', 'Paying twice', 7),
        ],
      },
      {
        key: 'shop/refunds',
        title: 'Refunds',
        source: FILES.spec,
        covered: true,
        tests: [],
        manual: [],
        scenarios: [scenario('shop/refunds/refunding-an-order', 'Refunding an order', 10)],
      },
    ],
    outOfScope: [],
  });
});

test('a requirement is covered by its own key or by all of its scenarios, and a scenario only by its own key', () => {
  const hours = ['### Requirement: Opening hours', '', 'The shop SHALL open at nine.', ''];
  const report = check({
    [FILES.spec]: mainSpec(CHECKOUT, REFUNDS, hours, requirement('Receipts', 'The shop SHALL send a receipt.', 'Sending a receipt')),
    [FILES.floors]: traceFloors(0, 0),
    [FILES.tests]: taggedTests('shop/refunds', 'shop/checkout/paying-by-card', 'shop/receipts/sending-a-receipt'),
  });
  assert.deepEqual(report.failures, []);
  assert.deepEqual(coverageOf(report), {
    'shop/checkout': false,
    'shop/checkout/paying-by-card': [`${FILES.tests}:7`],
    'shop/checkout/paying-twice': false,
    'shop/opening-hours': false,
    'shop/receipts': [],
    'shop/receipts/sending-a-receipt': [`${FILES.tests}:10`],
    'shop/refunds': [`${FILES.tests}:4`],
    'shop/refunds/refunding-an-order': false,
  });
  assert.deepEqual(report.totals, {
    requirements: { covered: 2, total: 4, percent: 50, floor: 0 },
    scenarios: { covered: 2, total: 4, percent: 50, floor: 0 },
  });
});

test('several tags, a tag at the top of a file and a valid manual mark cover their keys', () => {
  const report = check({
    [FILES.tests]: taggedTests('shop/checkout/paying-by-card'),
    'test/a.test.mjs': text('// spec: shop/refunds/refunding-an-order', "import test from 'node:test';", '// spec: shop/checkout/paying-by-card', "test('a', () => {});"),
    [FILES.marks]: manualUat([{ key: 'shop/checkout/paying-twice', case: 'MAN-1' }]),
    [FILES.checklistIndex]: JSON.stringify({ cases: [{ id: 'MAN-1' }] }),
  });
  assert.deepEqual(report.failures, []);
  assert.deepEqual(coverageOf(report), {
    'shop/checkout': [],
    'shop/checkout/paying-by-card': ['test/a.test.mjs:3', `${FILES.tests}:4`],
    'shop/checkout/paying-twice': ['MAN-1'],
    'shop/refunds': [],
    'shop/refunds/refunding-an-order': ['test/a.test.mjs:1'],
  });
});

test('only .test.js, .test.cjs and .test.mjs files are read for tags', () => {
  const report = check({
    [FILES.tests]: null,
    'test/card.test.js': taggedTests('shop/checkout/paying-by-card'),
    'apps/shop/test/scripts/twice.test.mjs': taggedTests('shop/checkout/paying-twice'),
    'test/refunds.test.cjs': taggedTests('shop/refunds/refunding-an-order'),
    'test/support/helper.cjs': taggedTests('shop/gone'),
    'docs/test.md': taggedTests('shop/gone'),
  });
  assert.deepEqual(report.failures, []);
});

test('the deltas of the changes in scope apply in the order of release-scope.json, and may open a capability', () => {
  const giftCards = (/** @type {string} */ operation, /** @type {string[]} */ ...scenarios) => (
    text(`## ${operation} Requirements`, '', ...requirement('Gift cards', 'The shop SHALL sell gift cards.', ...scenarios)));
  const files = {
    ...change('add-gift-cards', { gifts: giftCards('ADDED', 'Buying a gift card') }),
    ...change('redeem-gift-cards', { gifts: giftCards('MODIFIED', 'Buying a gift card', 'Redeeming a gift card') }),
    [FILES.floors]: traceFloors(0, 0),
  };
  const add = { change: 'add-gift-cards', scope: 'in' };
  const redeem = { change: 'redeem-gift-cards', scope: 'in' };
  const inOrder = check({ ...files, [FILES.scope]: releaseScope([add, redeem]) });
  assert.deepEqual(inOrder.failures, []);
  assert.deepEqual(inOrder.requirements.map(({ key, source, scenarios }) => [key, source, scenarios.length]), [
    ['gifts/gift-cards', 'openspec/changes/redeem-gift-cards/specs/gifts/spec.md', 2],
    ['shop/checkout', FILES.spec, 2],
    ['shop/refunds', FILES.spec, 1],
  ]);
  const reversed = check({ ...files, [FILES.scope]: releaseScope([redeem, add]) });
  assert.deepEqual(reversed.failures, ['change redeem-gift-cards, capability gifts: MODIFIED and RENAMED need an existing spec']);
  assert.deepEqual(reversed.requirements[0].scenarios.map(({ key }) => key), ['gifts/gift-cards/buying-a-gift-card']);
});

test('a renamed or removed requirement leaves the tags of its old keys stale', () => {
  const report = check({
    ...change('reshape-shop', {
      shop: text(
        '## REMOVED Requirements',
        '### Requirement: Refunds',
        '## RENAMED Requirements',
        '- FROM: `### Requirement: Checkout`',
        '- TO: `### Requirement: Payment`',
      ),
    }),
    [FILES.scope]: releaseScope([{ change: 'reshape-shop', scope: 'in' }]),
    [FILES.floors]: traceFloors(0, 0),
  });
  assert.deepEqual(report.failures, [
    `stale tag at ${FILES.tests}:4: no spec defines shop/checkout/paying-by-card`,
    `stale tag at ${FILES.tests}:7: no spec defines shop/checkout/paying-twice`,
    `stale tag at ${FILES.tests}:10: no spec defines shop/refunds/refunding-an-order`,
  ]);
  assert.deepEqual(Object.keys(coverageOf(report)), ['shop/payment', 'shop/payment/paying-by-card', 'shop/payment/paying-twice']);
});

test('the requirements of an out-of-scope change are listed, their keys are known, and they are never counted', () => {
  const report = check({
    ...change('wish-lists', {
      shop: text(
        '## ADDED Requirements',
        ...requirement('Wish lists', 'The shop SHALL keep wish lists.', 'Saving a wish'),
        '## RENAMED Requirements',
        '- FROM: `### Requirement: Refunds`',
        '- TO: `### Requirement: Returns`',
      ),
    }),
    ...change('no-specs'),
    [FILES.scope]: releaseScope([
      { change: 'wish-lists', scope: 'out', reason: 'It ships after the release.' },
      { change: 'no-specs', scope: 'out', reason: 'Later.' },
    ]),
    'test/wishes.test.cjs': taggedTests('shop/wish-lists', 'shop/wish-lists/saving-a-wish', 'shop/returns/refunding-an-order'),
  });
  assert.deepEqual(report.failures, []);
  assert.deepEqual(report.totals, {
    requirements: { covered: 2, total: 2, percent: 100, floor: 100 },
    scenarios: { covered: 3, total: 3, percent: 100, floor: 100 },
  });
  assert.deepEqual(report.requirements.map(({ key }) => key), ['shop/checkout', 'shop/refunds']);
  assert.deepEqual(report.outOfScope, [
    {
      change: 'wish-lists',
      reason: 'It ships after the release.',
      requirements: [
        { key: 'shop/returns', title: 'Returns', scenarios: [{ key: 'shop/returns/refunding-an-order', title: 'Refunding an order' }] },
        { key: 'shop/wish-lists', title: 'Wish lists', scenarios: [{ key: 'shop/wish-lists/saving-a-wish', title: 'Saving a wish' }] },
      ],
    },
    { change: 'no-specs', reason: 'Later.', requirements: [] },
  ]);
});

test('a malformed, a detached and a stale tag each fail, and cover nothing', () => {
  const report = check({
    [FILES.floors]: traceFloors(0, 0),
    [FILES.tests]: text(
      "const test = require('node:test');",
      '//spec: shop/checkout/paying-twice',
      "test('a', () => {});",
      '// spec: shop/checkout/paying-by-card',
      '',
      "test('b', () => {});",
      '// spec: shop/checkout/paying-in-cash',
      "test('c', () => {});",
    ),
    'test/garden.test.mjs': taggedTests('garden/watering'),
  });
  assert.equal(report.passed, false);
  assert.deepEqual(report.failures, [
    'stale tag at test/garden.test.mjs:4: no spec defines garden/watering',
    `malformed tag at ${FILES.tests}:2: "//spec: shop/checkout/paying-twice"`,
    `detached tag at ${FILES.tests}:4: shop/checkout/paying-by-card ${DETACHED}`,
    `stale tag at ${FILES.tests}:7: no spec defines shop/checkout/paying-in-cash`,
  ]);
  assert.equal(report.totals?.requirements.covered, 0);
  assert.equal(report.totals?.scenarios.covered, 0);
});

test('a tag in a test of the tools fails, and covers nothing', () => {
  const report = check({
    [FILES.floors]: traceFloors(0, 0),
    [FILES.tests]: null,
    'scripts/quality/shop.test.mjs': taggedTests('shop/checkout/paying-by-card'),
    'test/support/double.test.cjs': taggedTests('shop/refunds', 'shop/gone'),
  });
  const reason = 'the tests of scripts/ and test/support/ prove the tools, not the product';
  assert.deepEqual(report.failures, [
    `misplaced tag at scripts/quality/shop.test.mjs:4: ${reason}`,
    `misplaced tag at test/support/double.test.cjs:4: ${reason}`,
    `misplaced tag at test/support/double.test.cjs:7: ${reason}`,
  ]);
  assert.equal(report.totals?.requirements.covered, 0);
  assert.equal(report.totals?.scenarios.covered, 0);
});

test('a file with a tag and a test that proves nothing fails', () => {
  const skipped = "test.skip('later', () => {});";
  const report = check({
    [FILES.tests]: `${taggedTests('shop/checkout/paying-by-card', 'shop/checkout/paying-twice', 'shop/refunds/refunding-an-order')}${skipped}\n`,
    'test/untagged.test.cjs': text(skipped),
    'test/support/double.test.cjs': text(skipped),
  });
  assert.deepEqual(report.failures, [`${FILES.tests}:13: a test that is skipped, to do or without a function proves nothing, and this file has a tag`]);
});

test('an invalid release scope fails and stops the run', () => {
  const report = check({
    ...change('wish-lists'),
    ...change('.hidden'),
    ...change('archive/2026-01-01-old'),
    'openspec/changes/README.md': text('# Changes'),
    [FILES.tests]: taggedTests('shop/gone'),
    [FILES.floors]: null,
  });
  assert.equal(report.passed, false);
  assert.deepEqual(report.failures, ['release-scope.json: the active change wish-lists is not classified']);
  assert.deepEqual([report.totals, report.requirements, report.outOfScope], [null, [], []]);
});

test('an invalid manual mark fails, and covers nothing', () => {
  const report = check({
    [FILES.floors]: traceFloors(0, 0),
    [FILES.tests]: taggedTests('shop/checkout/paying-by-card'),
    [FILES.marks]: manualUat([{ key: 'shop/checkout/paying-twice', case: 'MAN-9' }]),
    [FILES.checklistIndex]: JSON.stringify({ cases: [{ id: 'MAN-1' }] }),
  });
  assert.equal(report.passed, false);
  assert.deepEqual(report.failures, ['manual-uat.json: the mark shop/checkout/paying-twice (MAN-9) names a case that the checklist index does not hold']);
  assert.equal(coverageOf(report)['shop/checkout/paying-twice'], false);
});

test('a requirement whose text is over 500 characters fails, in the main specs and in every active change', () => {
  const exactly500 = `The shop SHALL ${'a'.repeat(485)}`;
  const modified = (/** @type {string} */ name, /** @type {string} */ body, /** @type {string} */ scenario) => (
    text('## MODIFIED Requirements', ...requirement(name, body, scenario)));
  const report = check({
    [FILES.spec]: mainSpec(
      requirement('Checkout', exactly500, 'Paying by card', 'Paying twice'),
      REFUNDS,
      requirement('Gift cards', `${'c'.repeat(250)}\n${'d'.repeat(250)}`, 'Buying a gift card'),
      requirement('Wrapping', 'The shop SHALL wrap gifts.', `A ${'e'.repeat(600)}`),
    ),
    ...change('long-refunds', { shop: modified('Refunds', `${exactly500}!`, 'Refunding an order') }),
    ...change('long-wrapping', { shop: modified('Wrapping', `${exactly500}!!`, 'Wrapping a gift') }),
    [FILES.scope]: releaseScope([{ change: 'long-refunds', scope: 'in' }, { change: 'long-wrapping', scope: 'out', reason: 'Later.' }]),
    [FILES.floors]: traceFloors(0, 0),
  });
  assert.deepEqual(report.failures, [
    'requirement shop/wrapping: its text is 502 characters, over the limit of 500',
    'requirement shop/refunds: its text is 501 characters, over the limit of 500',
    'requirement shop/gift-cards: its text is 501 characters, over the limit of 500',
  ]);
});

test('a percentage under its floor fails, one at its floor passes, and no percentage is rounded up', () => {
  const tags = { [FILES.tests]: taggedTests('shop/checkout/paying-by-card', 'shop/refunds/refunding-an-order') };
  assert.deepEqual(check({ ...tags, [FILES.floors]: traceFloors(50, 66) }).failures, []);
  assert.deepEqual(check({ ...tags, [FILES.floors]: traceFloors(51, 67) }).failures, [
    'requirements covered: 50 % (1 of 2), under the floor of 51 %',
    'scenarios covered: 66.66 % (2 of 3), under the floor of 67 %',
  ]);
});

test('a floor under the one of the base fails, whatever the percentages are', () => {
  const base = { [FILES.floors]: traceFloors(90, 100) };
  assert.deepEqual(check({ [FILES.floors]: traceFloors(91, 100) }, base).failures, []);
  const report = check({ [FILES.floors]: traceFloors(89, 100) }, base);
  assert.equal(report.passed, false);
  assert.deepEqual(report.failures, [
    'trace-floors.json: projects.traceability.requirements went down from 90 to 89. A floor never goes down: only the owner waives one',
  ]);
});

test('without valid floors the check fails, and compares no percentage', () => {
  const report = check({ [FILES.floors]: null, [FILES.tests]: null });
  assert.equal(report.passed, false);
  assert.deepEqual(report.failures, ['trace-floors.json is missing']);
  assert.deepEqual(report.totals, {
    requirements: { covered: 0, total: 2, percent: 0, floor: null },
    scenarios: { covered: 0, total: 3, percent: 0, floor: null },
  });
});

test('with no requirement in scope there is nothing to cover, and the check passes', () => {
  const report = check({ [FILES.spec]: null, [FILES.tests]: null });
  assert.deepEqual(report.failures, []);
  const nothing = { covered: 0, total: 0, percent: 100, floor: 100 };
  assert.deepEqual(report.totals, { requirements: nothing, scenarios: nothing });
});

test('a delta that OpenSpec would refuse fails in scope and out of it, and the rest is still traced', () => {
  const refused = text('## ADDED Requirements', ...requirement('Checkout', 'The shop SHALL change.', 'Paying'));
  const report = check({
    ...change('clash', { garden: text('## ADDED Requirements', ...requirement('Watering', 'The garden SHALL get water.', 'Watering daily')), shop: refused }),
    ...change('empty', { shop: text('## Notes') }),
    ...change('later', { shop: refused }),
    [FILES.scope]: releaseScope([
      { change: 'later', scope: 'out', reason: 'It cannot be merged yet, and that is no failure.' },
      { change: 'empty', scope: 'out', reason: 'It says nothing.' },
      { change: 'clash', scope: 'in' },
    ]),
    'test/garden.test.cjs': taggedTests('garden/watering/watering-daily'),
  });
  assert.deepEqual(report.failures, [
    'change clash, capability shop: ADDED names Checkout, which the spec already holds',
    'change empty, capability shop: the delta holds no ADDED, MODIFIED, REMOVED or RENAMED requirement',
  ]);
  assert.deepEqual(report.requirements.map(({ key }) => key), ['garden/watering', 'shop/checkout', 'shop/refunds']);
  assert.deepEqual(report.outOfScope.map(({ requirements }) => requirements.map(({ key }) => key)), [['shop/checkout'], []]);
});

test('every part of a key is a slug', () => {
  const report = check({
    [FILES.spec]: null,
    'openspec/specs/Gift_Cards/spec.md': mainSpec(requirement('Buying & redeeming', 'The shop SHALL sell gift cards.', '¡Buying one!')),
    [FILES.tests]: taggedTests('gift-cards/buying-redeeming/buying-one'),
  });
  assert.deepEqual(report.failures, []);
  assert.deepEqual(Object.keys(coverageOf(report)), ['gift-cards/buying-redeeming', 'gift-cards/buying-redeeming/buying-one']);
});

test('a scenario with nothing under it fails, in scope and out of it, and is no scenario', () => {
  const draft = requirement('Gift cards', 'The shop SHALL sell gift cards.');
  const report = check({
    [FILES.spec]: mainSpec([...CHECKOUT, '#### Scenario: To be written', '', '### Notes', 'Some.', ''], REFUNDS),
    ...change('gifts', { shop: text('## ADDED Requirements', ...draft, '#### Scenario: Buying one') }),
    [FILES.scope]: releaseScope([{ change: 'gifts', scope: 'out', reason: 'Later.' }]),
  });
  assert.deepEqual(report.failures, [
    'capability shop: the scenario "Buying one" of shop/gift-cards has nothing under it',
    'capability shop: the scenario "To be written" of shop/checkout has nothing under it',
  ]);
  assert.deepEqual(report.totals?.scenarios.total, 3);
});

test('a title without a key of its own fails, and so does a nested capability folder', () => {
  const report = check({
    [FILES.spec]: mainSpec(
      requirement('Checkout', 'The shop SHALL take a payment.', 'Paying by card', 'Paying by card!', 'Paying twice', '...'),
      REFUNDS,
      requirement('Checkout!', 'The shop SHALL check out.', 'Leaving'),
      requirement('¿?', 'The shop SHALL ask.', 'Asking'),
    ),
    'openspec/specs/shop/extra/spec.md': mainSpec(requirement('Extra', 'The shop SHALL do more.', 'Doing more')),
    'openspec/specs/.draft/spec.md': mainSpec(requirement('Draft', 'The shop SHALL wait.', 'Waiting')),
    'openspec/specs/spec.md': mainSpec(requirement('Lost', 'The shop SHALL lose.', 'Losing')),
    ...change('nested', { 'shop/inner': text('## ADDED Requirements', ...requirement('Inner', 'The shop SHALL nest.', 'Nesting')) }),
    [FILES.scope]: releaseScope([{ change: 'nested', scope: 'in' }]),
  });
  assert.deepEqual(report.failures, [
    'openspec/specs/shop/extra/spec.md: nested capability folders are not supported',
    'openspec/changes/nested/specs/shop/inner/spec.md: nested capability folders are not supported',
    'capability shop: two scenarios share the key shop/checkout/paying-by-card',
    'capability shop: the scenario "..." has no letter or digit for its key',
    'capability shop: two requirements share the key shop/checkout',
    'capability shop: the requirement "¿?" has no letter or digit for its key',
  ]);
  assert.deepEqual(Object.keys(coverageOf(report)), [
    'shop/checkout',
    'shop/checkout/paying-by-card',
    'shop/checkout/paying-twice',
    'shop/refunds',
    'shop/refunds/refunding-an-order',
  ]);
});
