// Tooling tests of the report of the trace check (design D5). They prove a gate, so they carry no trace
// tag.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { writeReports } from './trace-report.mjs';

/** @typedef {import('./trace-report.mjs').TraceReport} TraceReport */

/** @type {TraceReport} */
const REPORT = {
  mode: 'ratchet',
  generatedAt: '2026-12-23T23:59:59.999Z',
  passed: false,
  failures: ['stale tag at test/extra.test.cjs:4: no spec defines shop/gone', 'a problem\nwritten on two lines'],
  totals: {
    requirements: { covered: 2, total: 3, percent: 66.66, floor: 100 },
    scenarios: { covered: 2, total: 3, percent: 66.66, floor: null },
  },
  requirements: [
    {
      key: 'shop/checkout',
      title: 'Checkout',
      source: 'openspec/specs/shop/spec.md',
      covered: true,
      tests: [],
      manual: [],
      scenarios: [
        { key: 'shop/checkout/paying-by-card', title: 'Paying by card', covered: true, tests: ['test/a.test.cjs:4', 'test/b.test.cjs:7'], manual: ['MAN-1'] },
        { key: 'shop/checkout/paying-twice', title: 'Paying twice', covered: true, tests: [], manual: ['MAN|2\nagain'] },
      ],
    },
    {
      key: 'shop/refunds',
      title: 'Refunds',
      source: 'openspec/specs/shop/spec.md',
      covered: false,
      tests: [],
      manual: [],
      scenarios: [{ key: 'shop/refunds/refunding-an-order', title: 'Refunding an order', covered: false, tests: [], manual: [] }],
    },
    { key: 'shop/opening-hours', title: 'Opening hours', source: 'x', covered: true, tests: ['test/hours.test.cjs:1'], manual: [], scenarios: [] },
  ],
  outOfScope: [
    {
      change: 'wish-lists',
      reason: 'It ships after\nthe release.',
      requirements: [
        { key: 'shop/wish-lists', title: 'Wish lists', scenarios: [{ key: 'shop/wish-lists/saving-a-wish', title: 'Saving a wish' }] },
      ],
    },
    { change: 'tidy', reason: 'Later.', requirements: [] },
  ],
};

const MARKDOWN = `# Trace check: fail

Mode: ratchet. Written on 2026-12-23T23:59:59.999Z.

## Failures

- stale tag at test/extra.test.cjs:4: no spec defines shop/gone
- a problem written on two lines

## Coverage

| | Covered | In scope | Percentage | Floor |
|---|---|---|---|---|
| Requirements | 2 | 3 | 66.66 % | 100 % |
| Scenarios | 2 | 3 | 66.66 % | none |

## In scope

| Key | Status | Covered by |
|---|---|---|
| \`shop/checkout\` | covered | all of its scenarios |
| \`shop/checkout/paying-by-card\` | covered | \`test/a.test.cjs:4\`, \`test/b.test.cjs:7\`, manual case MAN-1 |
| \`shop/checkout/paying-twice\` | covered | manual case MAN\\|2 again |
| \`shop/refunds\` | not covered | nothing yet |
| \`shop/refunds/refunding-an-order\` | not covered | nothing yet |
| \`shop/opening-hours\` | covered | \`test/hours.test.cjs:1\` |

## Out of scope, never counted

- \`wish-lists\` (It ships after the release.): \`shop/wish-lists\`, \`shop/wish-lists/saving-a-wish\`
- \`tidy\` (Later.): no requirement
`;

/**
 * @param {import('node:test').TestContext} t
 * @returns {string} a new temporary folder, which the test removes when it ends
 */
function temporaryFolder(t) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'trace-report-'));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  return folder;
}

test('the reports are named by their day in UTC, and the Markdown also goes to the end of the job summary', (t) => {
  const repoRoot = temporaryFolder(t);
  const summaryPath = path.join(repoRoot, 'summary.md');
  fs.writeFileSync(summaryPath, 'before\n');
  const written = writeReports({ repoRoot, report: REPORT, summaryPath });
  assert.deepEqual(written, { markdownPath: 'artifacts/trace/2026-12-23.md', jsonPath: 'artifacts/trace/2026-12-23.json' });
  assert.equal(fs.readFileSync(path.join(repoRoot, written.markdownPath), 'utf8'), MARKDOWN);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(repoRoot, written.jsonPath), 'utf8')), REPORT);
  assert.equal(fs.readFileSync(summaryPath, 'utf8'), `before\n${MARKDOWN}`);
});

test('a second report of the same day replaces the first, and without a job summary nothing else is written', (t) => {
  const repoRoot = temporaryFolder(t);
  writeReports({ repoRoot, report: REPORT });
  const stopped = { ...REPORT, failures: ['release-scope.json is missing'], totals: null, requirements: [], outOfScope: [] };
  const { markdownPath } = writeReports({ repoRoot, report: stopped, summaryPath: '' });
  assert.equal(fs.readFileSync(path.join(repoRoot, markdownPath), 'utf8'), `# Trace check: fail

Mode: ratchet. Written on 2026-12-23T23:59:59.999Z.

## Failures

- release-scope.json is missing

## Coverage

The release scope is invalid, so no coverage is measured.
`);
  assert.deepEqual(fs.readdirSync(repoRoot), ['artifacts']);
  assert.deepEqual(fs.readdirSync(path.join(repoRoot, 'artifacts', 'trace')).sort(), ['2026-12-23.json', '2026-12-23.md']);
});

test('a report that passes has no section for failures', (t) => {
  const repoRoot = temporaryFolder(t);
  const { markdownPath } = writeReports({ repoRoot, report: { ...REPORT, passed: true, failures: [] } });
  const markdown = fs.readFileSync(path.join(repoRoot, markdownPath), 'utf8');
  assert.match(markdown, /^# Trace check: pass$/m);
  assert.doesNotMatch(markdown, /## Failures/);
});
