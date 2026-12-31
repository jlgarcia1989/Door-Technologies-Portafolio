'use strict';
// The texts that the tests of the trace check share: the specs, the registries and the tagged tests of
// a small shop. Every tag here is built at run time, so that no line of this file is a tag itself.

/** The paths of the shop's files in its repository. */
const FILES = Object.freeze({
  spec: 'openspec/specs/shop/spec.md',
  scope: 'openspec/release-scope.json',
  marks: 'openspec/manual-uat.json',
  checklistIndex: 'docs/qa/manual-checklist-index.json',
  floors: 'scripts/quality/trace/trace-floors.json',
  tests: 'test/shop.test.cjs',
});

/**
 * @param {...string} lines
 * @returns {string} the lines as the text of a file
 */
function text(...lines) {
  return `${lines.join('\n')}\n`;
}

/**
 * A requirement block, with a WHEN and a THEN under each scenario.
 * @param {string} name
 * @param {string} body
 * @param {...string} scenarios
 * @returns {string[]} its lines
 */
function requirement(name, body, ...scenarios) {
  const scenarioLines = scenarios.flatMap((scenario) => [
    `#### Scenario: ${scenario}`,
    '',
    `- **WHEN** ${scenario.toLowerCase()} happens`,
    '- **THEN** the shop answers',
    '',
  ]);
  return [`### Requirement: ${name}`, '', body, '', ...scenarioLines];
}

/**
 * @param {...string[]} blocks requirement blocks
 * @returns {string} a main spec that holds them
 */
function mainSpec(...blocks) {
  return text('# Shop', '', '## Purpose', '', 'The shop sells things.', '', '## Requirements', '', ...blocks.flat());
}

const CHECKOUT = Object.freeze(requirement('Checkout', 'The shop SHALL take a payment.', 'Paying by card', 'Paying twice'));
const REFUNDS = Object.freeze(requirement('Refunds', 'The shop SHALL refund an order.', 'Refunding an order'));

/**
 * A test file whose tests each carry one key, on the line before the call: the first key is on
 * line 4, and each next one three lines lower.
 * @param {...string} keys
 * @returns {string}
 */
function taggedTests(...keys) {
  const tests = keys.flatMap((key) => [`// spec: ${key}`, `test('proves ${key}', () => {});`, '']);
  return text("'use strict';", "const test = require('node:test');", '', ...tests);
}

/**
 * @param {object[]} [changes]
 * @returns {string} a valid release scope
 */
function releaseScope(changes = []) {
  const approval = { by: 'owner', on: '2026-12-23', reference: 'pull request #3' };
  return JSON.stringify({ version: 1, approval, rule: 'Every active change is classified.', changes }, null, 2);
}

/**
 * @param {object[]} [marks]
 * @returns {string} a manual-acceptance registry
 */
function manualUat(marks = []) {
  return JSON.stringify({ version: 1, checklistIndex: FILES.checklistIndex, rule: 'Manual marks.', marks }, null, 2);
}

/**
 * @param {number} requirements
 * @param {number} scenarios
 * @returns {string}
 */
function traceFloors(requirements, scenarios) {
  return JSON.stringify({ version: 1, projects: { traceability: { requirements, scenarios, basis: 'Measured in the fixture.' } } });
}

/**
 * The files of a repository whose specs, registries and tags pass the trace check, with the given files
 * added, replaced or, when null, left out.
 * @param {Record<string, string | null>} [changes]
 * @returns {Record<string, string>}
 */
function tracedShop(changes = {}) {
  /** @type {Record<string, string | null>} */
  const files = {
    [FILES.spec]: mainSpec(CHECKOUT, REFUNDS),
    [FILES.scope]: releaseScope(),
    [FILES.marks]: manualUat(),
    [FILES.floors]: traceFloors(100, 100),
    [FILES.tests]: taggedTests('shop/checkout/paying-by-card', 'shop/checkout/paying-twice', 'shop/refunds/refunding-an-order'),
    ...changes,
  };
  return /** @type {Record<string, string>} */ (Object.fromEntries(Object.entries(files).filter(([, value]) => value !== null)));
}

module.exports = {
  FILES, text, requirement, mainSpec, CHECKOUT, REFUNDS, taggedTests, releaseScope, manualUat, traceFloors, tracedShop,
};
