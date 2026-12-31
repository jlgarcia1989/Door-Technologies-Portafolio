// Tooling tests of the spec reader (design D5): specs and deltas are read as OpenSpec 2.0.0 reads them,
// and a delta is merged, or refused, as its archive does it. They prove a gate, so they carry no trace
// tag.

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { DeltaError, applyDelta, parseDelta, parseSpec, statedBy } from './openspec-specs.mjs';

const require = createRequire(import.meta.url);
const { CHECKOUT, REFUNDS, mainSpec, requirement, text } = require('../../../test/support/spec-fixtures.cjs');

const SPEC = 'openspec/specs/shop/spec.md';
const DELTA = 'openspec/changes/reshape-shop/specs/shop/spec.md';
const SHOP = parseSpec(mainSpec(CHECKOUT, REFUNDS), SPEC);

/** @typedef {import('./openspec-specs.mjs').Requirement} Requirement */

/**
 * @param {Requirement[]} requirements
 * @returns {[string, string[]][]} each name with the titles of its scenarios
 */
function outlineOf(requirements) {
  return requirements.map(({ name, scenarios }) => [name, scenarios.map(({ title }) => title)]);
}

/**
 * @param {...string} lines the lines of a delta
 * @returns {Requirement[]} the shop after the delta
 */
function shopAfter(...lines) {
  return applyDelta(SHOP, parseDelta(text(...lines), DELTA));
}

test('a main spec gives the requirements of its Requirements section', () => {
  const spec = `${mainSpec(CHECKOUT, REFUNDS)}\n${text('## Notes', '', ...requirement('Wishes', 'The shop SHALL listen.', 'Wishing'))}`;
  const [checkout, refunds, ...others] = parseSpec(spec, SPEC);
  assert.deepEqual(others, []);
  assert.deepEqual(checkout, {
    name: 'Checkout',
    source: SPEC,
    text: 'The shop SHALL take a payment.',
    scenarios: [{ title: 'Paying by card', empty: false }, { title: 'Paying twice', empty: false }],
    raw: CHECKOUT.join('\n').trim(),
  });
  assert.equal(refunds.name, 'Refunds');
  assert.deepEqual(parseSpec(text('# Shop', '', '## Purpose', '', ...CHECKOUT), SPEC), []);
});

test('headings are read as OpenSpec reads them: any case, closing number signs, and any level-4 heading is a scenario', () => {
  const requirements = parseSpec(text(
    '## requirements ##',
    '### requirement:Checkout ###',
    'The shop SHALL take a payment.',
    '#### Scenario: Paying by card ####',
    '- **THEN** it works',
    '#### Scenario: Empty',
    '',
    '#### Edge case',
    '##### Detail',
    '#### scenario: In C#',
    '### Notes',
    'These notes belong to no scenario.',
  ), SPEC);
  assert.deepEqual(requirements.map(({ name, scenarios }) => ({ name, scenarios })), [
    {
      name: 'Checkout',
      scenarios: [
        { title: 'Paying by card', empty: false },
        { title: 'Empty', empty: true },
        { title: 'Edge case', empty: false },
        { title: 'In C#', empty: true },
      ],
    },
  ]);
});

test('headings inside a fenced code block are examples', () => {
  const example = (/** @type {string} */ opening, /** @type {string} */ closing) => outlineOf(parseSpec(text(
    '## Requirements',
    '### Requirement: Checkout',
    opening,
    '### Requirement: In the example',
    '#### Scenario: In the example',
    closing,
    '#### Scenario: Paying',
  ), SPEC));
  const outside = [['Checkout', ['Paying']]];
  const inside = [['Checkout', []], ['In the example', ['In the example', 'Paying']]];
  assert.deepEqual(example('```markdown', '```'), outside);
  assert.deepEqual(example('  ~~~', '~~~~  '), outside);
  assert.deepEqual(example('```npm test```', '```'), [['Checkout', []], ['In the example', ['In the example']]], 'inline code opens nothing');
  assert.deepEqual(example('~~~ a `b`', '~~~'), outside, 'backticks may follow tildes');
  assert.deepEqual(example('', ''), inside);
  const unclosed = [['Checkout', []]];
  assert.deepEqual(example('````', '```'), unclosed, 'a shorter fence closes nothing');
  assert.deepEqual(example('```', '~~~'), unclosed, 'another marker closes nothing');
  assert.deepEqual(example('```', '``` js'), unclosed, 'a fence with text after it closes nothing');
});

test('the text of a requirement is its prose above the first heading, without code blocks and metadata', () => {
  const textFrom = (/** @type {string[]} */ ...lines) => parseSpec(text('## Requirements', '### Requirement: Checkout', ...lines), SPEC)[0].text;
  assert.equal(textFrom('', '  The shop SHALL', 'take a payment.  ', '', 'Always.', '#### Scenario: Paying', 'x'), 'The shop SHALL\ntake a payment.\nAlways.');
  assert.equal(textFrom('**Priority**: high', 'The shop SHALL sell.', '```', 'code', '```', '### Notes', 'more'), 'The shop SHALL sell.');
  assert.equal(textFrom('**Constraint**: The shop SHALL sell.', '**Priority**: high'), '**Constraint**: The shop SHALL sell.\n**Priority**: high');
  assert.equal(textFrom('#### Scenario: Paying', 'x'), '');
  const [unfinished] = parseSpec('## Requirements\n### Requirement: Checkout\nThe shop SHALL sell.', SPEC);
  assert.equal(unfinished.text, 'The shop SHALL sell.', 'the last line of a file may have no line feed');
});

test('the sections of a delta may repeat, in any case, and other sections are not operations', () => {
  const delta = parseDelta(text(
    'Text above the sections.',
    '## added requirements',
    ...requirement('Receipts', 'The shop SHALL send a receipt.', 'Sending a receipt'),
    '## Notes',
    ...requirement('Dreams', 'The shop SHALL dream.', 'Dreaming'),
    '## ADDED Requirements ##',
    ...requirement('Invoices', 'The shop SHALL send an invoice.', 'Sending an invoice'),
  ), DELTA);
  assert.deepEqual(outlineOf(delta.added), [['Receipts', ['Sending a receipt']], ['Invoices', ['Sending an invoice']]]);
  assert.equal(delta.added[0].source, DELTA);
  assert.deepEqual([delta.source, delta.modified, delta.removed, delta.renamed], [DELTA, [], [], []]);
});

test('REMOVED takes headings and bullets, and RENAMED takes pairs with or without a bullet', () => {
  const delta = parseDelta(text(
    '## REMOVED Requirements',
    '### Requirement: Heading ###',
    '**Reason**: gone',
    '- `### Requirement: Hyphen`',
    '  * ### Requirement: Star  ',
    '+ `### Requirement: Plus`',
    '```',
    '### Requirement: In a code block',
    '- `### Requirement: In a code block`',
    '```',
    '## RENAMED Requirements',
    '- FROM: `### Requirement: One`',
    'Because of the law.',
    '- TO: `### Requirement: Two`',
    '```',
    'FROM: ### Requirement: In a code block',
    '```',
    'FROM: ### Requirement: Three',
    '  + TO:### Requirement: Four ##',
  ), DELTA);
  assert.deepEqual(delta.removed, ['Heading', 'Hyphen', 'Star', 'Plus']);
  assert.deepEqual(delta.renamed, [{ from: 'One', to: 'Two' }, { from: 'Three', to: 'Four' }]);
});

test('a delta applies its RENAMED, REMOVED, MODIFIED and ADDED requirements in that order', () => {
  const merged = shopAfter(
    '## ADDED Requirements',
    ...requirement('Checkout', 'The shop SHALL have a till.', 'Opening the till'),
    '## MODIFIED Requirements',
    ...requirement('Payment', 'The shop SHALL take one payment per order.', 'Paying by card', 'Paying twice', 'Paying by transfer'),
    '## REMOVED Requirements',
    '### Requirement: Refunds',
    '## RENAMED Requirements',
    '- FROM: `### Requirement: Checkout`',
    '- TO: `### Requirement: Payment`',
  );
  assert.deepEqual(outlineOf(merged), [
    ['Payment', ['Paying by card', 'Paying twice', 'Paying by transfer']],
    ['Checkout', ['Opening the till']],
  ]);
  assert.equal(merged[0].text, 'The shop SHALL take one payment per order.');
  assert.deepEqual(outlineOf(SHOP), [['Checkout', ['Paying by card', 'Paying twice']], ['Refunds', ['Refunding an order']]], 'the spec stays as it was');
});

test('a renamed requirement keeps everything but its name, and comes from the delta', () => {
  const [checkout, returns] = shopAfter('## RENAMED Requirements', '- FROM: `### Requirement: Refunds`', '- TO: `### Requirement: Returns`');
  assert.deepEqual(checkout, SHOP[0]);
  assert.deepEqual(returns, {
    ...SHOP[1],
    name: 'Returns',
    source: DELTA,
    raw: requirement('Returns', 'The shop SHALL refund an order.', 'Refunding an order').join('\n').trim(),
  });
  const [, again] = applyDelta([checkout, returns], parseDelta(text('## ADDED Requirements', returns.raw), DELTA));
  assert.deepEqual(again, returns, 'the renamed block is the one that a later delta compares');
  const [lower] = shopAfter('## RENAMED Requirements', '- FROM: `### Requirement: Checkout`', '- TO: `### Requirement: checkout`');
  assert.equal(lower.name, 'checkout', 'a rename may change only the case');
});

test('ADDED may take a name that differs only in case from one that the same delta removes or renames', () => {
  const merged = shopAfter(
    '## ADDED Requirements',
    ...requirement('refunds', 'The shop SHALL refund by card.', 'Refunding by card'),
    ...requirement('checkout', 'The shop SHALL have a till.', 'Opening the till'),
    '## REMOVED Requirements',
    '### Requirement: Refunds',
    '## RENAMED Requirements',
    '- FROM: `### Requirement: Checkout`',
    '- TO: `### Requirement: Payment`',
  );
  assert.deepEqual(merged.map(({ name }) => name), ['Payment', 'refunds', 'checkout']);
});

test('a delta that the main specs already hold changes nothing, as OpenSpec archives it', () => {
  const merged = shopAfter(
    '## ADDED Requirements',
    '',
    ...REFUNDS,
    '## MODIFIED Requirements',
    '',
    ...CHECKOUT,
    '## REMOVED Requirements',
    '### Requirement: Gift cards',
    '## RENAMED Requirements',
    '- FROM: `### Requirement: checkout`',
    '- TO: `### Requirement: Checkout`',
    '- FROM: `### Requirement: Returns`',
    '- TO: `### Requirement: Refunds`',
  );
  assert.deepEqual(merged.map(({ raw }) => raw), SHOP.map(({ raw }) => raw));
});

test('a capability without a spec takes ADDED, and ignores REMOVED', () => {
  const delta = parseDelta(text('## ADDED Requirements', ...REFUNDS, '## REMOVED Requirements', '- `### Requirement: Weeds`'), DELTA);
  assert.deepEqual(outlineOf(applyDelta(undefined, delta)), [['Refunds', ['Refunding an order']]]);
});

const REFUSALS = [
  [
    'MODIFIED names a requirement that the spec does not hold',
    ['## MODIFIED Requirements', ...requirement('Ghost', 'The shop SHALL haunt.', 'Haunting')],
    'MODIFIED names Ghost, which the spec does not hold',
  ],
  [
    'MODIFIED names a requirement with another case',
    ['## MODIFIED Requirements', ...requirement('refunds', 'The shop SHALL refund.', 'Refunding an order')],
    'MODIFIED names refunds, which differs from Refunds only in case or spacing',
  ],
  [
    'MODIFIED drops a scenario of the requirement',
    ['## MODIFIED Requirements', ...requirement('Checkout', 'The shop SHALL take a payment.', 'Paying by card')],
    'MODIFIED Checkout drops the scenario Paying twice',
  ],
  [
    'REMOVED names a requirement with another case',
    ['## REMOVED Requirements', '### Requirement: refunds'],
    'REMOVED names refunds, which differs from Refunds only in case or spacing',
  ],
  [
    'RENAMED names a requirement that the spec does not hold',
    ['## RENAMED Requirements', '- FROM: `### Requirement: Ghost`', '- TO: `### Requirement: Spirit`'],
    'RENAMED names Ghost, which the spec does not hold',
  ],
  [
    'RENAMED names a requirement with another case, and its new name is taken',
    ['## RENAMED Requirements', '- FROM: `### Requirement: checkout`', '- TO: `### Requirement: Refunds`'],
    'RENAMED names checkout, which differs from Checkout only in case or spacing',
  ],
  [
    'RENAMED gives a name that the spec holds',
    ['## RENAMED Requirements', '- FROM: `### Requirement: Checkout`', '- TO: `### Requirement: Refunds`'],
    'RENAMED Checkout to Refunds, which the spec already holds',
  ],
  [
    'RENAMED gives the name of a requirement that the same delta removes',
    ['## REMOVED Requirements', '### Requirement: Refunds', '## RENAMED Requirements', '- FROM: `### Requirement: Checkout`', '- TO: `### Requirement: Refunds`'],
    'RENAMED Checkout to Refunds, which the spec already holds',
  ],
  [
    'RENAMED gives a name that differs from another only in its case',
    ['## RENAMED Requirements', '- FROM: `### Requirement: Checkout`', '- TO: `### Requirement: refunds`'],
    'RENAMED names refunds, which differs from Refunds only in case or spacing',
  ],
  [
    'a RENAMED FROM has no TO',
    ['## RENAMED Requirements', '- FROM: `### Requirement: Checkout`', '## Notes', '- TO: `### Requirement: Payment`'],
    'a RENAMED FROM or TO line has no pair',
  ],
  [
    'a RENAMED TO has no FROM',
    ['## RENAMED Requirements', '- TO: `### Requirement: Payment`'],
    'a RENAMED FROM or TO line has no pair',
  ],
  [
    'a RENAMED TO comes before its FROM',
    ['## RENAMED Requirements', '- TO: `### Requirement: Payment`', '- FROM: `### Requirement: Checkout`'],
    'a RENAMED FROM or TO line has no pair',
  ],
  [
    'a second FROM comes before the TO',
    ['## RENAMED Requirements', '- FROM: `### Requirement: Checkout`', '- FROM: `### Requirement: Refunds`', '- TO: `### Requirement: Payment`'],
    'a RENAMED FROM or TO line has no pair',
  ],
  [
    'ADDED names a requirement that the spec holds with another text',
    ['## ADDED Requirements', ...requirement('Checkout', 'The shop SHALL take a payment.', 'Paying by card')],
    'ADDED names Checkout, which the spec already holds',
  ],
  [
    'ADDED names a requirement with another spacing',
    ['## ADDED Requirements', ...requirement('Gift  cards', 'The shop SHALL sell gift cards.', 'Buying'), ...requirement('Gift cards', 'The shop SHALL sell cards.', 'Buying')],
    'ADDED names Gift cards, which differs from Gift  cards only in case or spacing',
  ],
  [
    'the delta holds no operation',
    ['## Notes', 'Nothing yet.', '## ADDED Requirements', '### Notes'],
    'the delta holds no ADDED, MODIFIED, REMOVED or RENAMED requirement',
  ],
];

for (const [name, lines, message] of REFUSALS) {
  test(`a delta is refused when ${name}`, () => {
    assert.throws(() => shopAfter(...lines), (error) => error instanceof DeltaError && error.message === message);
  });
}

test('MODIFIED keeps every copy of a repeated scenario title, as OpenSpec counts them', () => {
  const checkout = (/** @type {string[]} */ ...titles) => requirement('Checkout', 'The shop SHALL take a payment.', ...titles);
  const spec = parseSpec(mainSpec(checkout('Paying', 'Paying')), SPEC);
  const modified = (/** @type {string[]} */ ...titles) => applyDelta(spec, parseDelta(text('## MODIFIED Requirements', ...checkout(...titles)), DELTA));
  assert.deepEqual(outlineOf(modified('Paying', 'Refunding', 'Paying')), [['Checkout', ['Paying', 'Refunding', 'Paying']]]);
  assert.throws(() => modified('Paying', 'Refunding'), { message: 'MODIFIED Checkout drops the scenario Paying' });
});

test('MODIFIED and RENAMED need an existing spec', () => {
  const expected = { name: 'Error', message: 'MODIFIED and RENAMED need an existing spec' };
  const modified = parseDelta(text('## MODIFIED Requirements', ...REFUNDS), DELTA);
  const renamed = parseDelta(text('## RENAMED Requirements', '- FROM: `### Requirement: A`', '- TO: `### Requirement: B`'), DELTA);
  assert.throws(() => applyDelta(undefined, modified), expected);
  assert.throws(() => applyDelta(undefined, renamed), expected);
});

test('a delta states what it changes, adds and renames, even when it cannot be merged', () => {
  const delta = parseDelta(text(
    '## ADDED Requirements',
    ...CHECKOUT,
    '## MODIFIED Requirements',
    ...requirement('Payment', 'The shop SHALL take one payment.', 'Paying'),
    '## REMOVED Requirements',
    '### Requirement: Weeds',
    '## RENAMED Requirements',
    '- FROM: `### Requirement: Till`',
    '- TO: `### Requirement: Payment`',
    '- FROM: `### Requirement: Refunds`',
    '- TO: `### Requirement: Returns`',
    '- FROM: `### Requirement: Ghost`',
    '- TO: `### Requirement: Spirit`',
  ), DELTA);
  const stated = statedBy(SHOP, delta);
  assert.deepEqual(outlineOf(stated), [
    ['Returns', ['Refunding an order']],
    ['Spirit', []],
    ['Payment', ['Paying']],
    ['Checkout', ['Paying by card', 'Paying twice']],
  ]);
  assert.ok(stated.every(({ source }) => source === DELTA));
});
