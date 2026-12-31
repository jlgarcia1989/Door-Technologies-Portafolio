// Usage: node openspec-parity-check.mjs <repository root> <folder of the OpenSpec 2.0.0 package> [seed] [cases]
// The parity check of task 4.1 of ci-pipeline: the trace check reads and merges as OpenSpec 2.0.0 does.
// It writes random main specs and deltas, and compares the trace check's reader with OpenSpec's own
// functions:
// - reading, in memory: the same requirements, texts, scenarios and operations, also when a code block
//   never closes;
// - merging, in a new temporary folder that it removes at the end: what OpenSpec archives, the reader
//   merges into the same requirements, in the same order. What OpenSpec refuses, the reader refuses too,
//   unless the refusal is about the form of the delta or of the main spec, which must then be an error of
//   `openspec validate --strict`. A second delta follows on every merged result.
// Two limits of the merged texts: blank lines never repeat, because archive collapses them, and every
// code block closes, because in the archived file an open one hides the requirements after it.
// The same seed gives the same cases. It exits with 0 when both agree in every case and every kind of
// outcome came up, 1 when not, and 2 when it cannot run. Frozen evidence: no later change runs it.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { pathToFileURL } from 'node:url';

const READINGS_PER_CASE = 20;
const MOST_DIFFERENCES = 3;
const OUTCOMES = ['merged', 'ADDED refused', 'MODIFIED refused', 'REMOVED refused', 'RENAMED refused', 'new spec refused', 'form refused'];

const [repoRoot, packageFolder, seedText = '1', casesText = '1000'] = process.argv.slice(2);
if (!repoRoot || !packageFolder) {
  console.error('usage: node openspec-parity-check.mjs <repository root> <folder of the OpenSpec 2.0.0 package> [seed] [cases]');
  process.exit(2);
}
const { version } = JSON.parse(fs.readFileSync(path.join(packageFolder, 'package.json'), 'utf8'));
if (version !== '2.0.0') {
  console.error(`this check compares with OpenSpec 2.0.0, not ${version}`);
  process.exit(2);
}
/** @param {...string} parts */
const load = (...parts) => import(pathToFileURL(path.resolve(...parts)).href);
const openspec = path.join(packageFolder, 'dist', 'core');
const trace = path.join(repoRoot, 'scripts', 'quality', 'trace');
const { buildUpdatedSpec, findSpecUpdates } = await load(openspec, 'specs-apply.js');
const { extractRequirementsSection, parseDeltaSpec, parseScenarioBlocks } = await load(openspec, 'parsers', 'requirement-blocks.js');
const { countScenarios, extractRequirementBody } = await load(openspec, 'parsers', 'requirement-text.js');
const { findMainSpecStructureIssues } = await load(openspec, 'parsers', 'spec-structure.js');
const { Validator } = await load(openspec, 'validation', 'validator.js');
const { DeltaError, applyDelta, parseDelta, parseSpec } = await load(trace, 'openspec-specs.mjs');

// --- Random numbers

let state = Number(seedText) >>> 0;
/** @returns {number} the next number of a mulberry32 sequence, from 0 up to 1 */
function random() {
  state = (state + 0x6d2b79f5) >>> 0;
  let mixed = Math.imul(state ^ (state >>> 15), state | 1);
  mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
  return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
}
/** @param {number} probability */
const chance = (probability) => random() < probability;
/** @template Item @param {Item[]} items @returns {Item} */
const pick = (items) => items[Math.floor(random() * items.length)];
/** @template Item @param {number} most @param {() => Item} make @returns {Item[]} */
const upTo = (most, make) => Array.from({ length: Math.floor(random() * (most + 1)) }, make);
/** @template Item @param {number} most @param {() => Item} make @returns {Item[]} rarely none */
const mostOftenSome = (most, make) => (chance(0.97) ? [make(), ...upTo(most - 1, make)] : []);
/** @template Item @param {Item[]} items @returns {Item[]} */
const shuffle = (items) => items
  .map((item) => ({ item, place: random() }))
  .sort((a, b) => a.place - b.place)
  .map(({ item }) => item);

// --- Random texts

const NAMES = [
  'Checkout', 'checkout', 'Refunds', 'Gift cards', 'Gift  cards', 'Payment', 'Returns', 'In C#', 'In C', 'Use `git`', '¿Qué?',
  'Stock', 'Shipping', 'Taxes', 'Invoices', 'Opening hours',
];
const TITLES = ['Paying', 'Paying twice', 'paying', 'Refunding', 'In C#', 'Edge: case'];
const PROSE = [
  'The shop SHALL work.', 'It MUST answer.  ', '  An indented line', '**Priority**: high', '**Reason**: the law',
  '- **WHEN** a buyer pays', '- **THEN** it works', '| a | b |', '<!-- a comment -->',
];
const STRAY = ['### Notes', '##### Detail', '# Title', '####No space', '```npm test```'];
const OPEN_FENCES = ['~~~', '```', '````', '  ~~~ text'];
const FENCES = [['```markdown', '```'], ['~~~', '~~~~'], ['  ```', '```  '], ['```` md', '````']];
const CODE = ['### Requirement: In the code', '#### Scenario: In the code', '## ADDED Requirements', 'plain code', '- FROM: `### Requirement: In the code`'];

/** @typedef {{ name: string, titles: string[], raw: string }} Target a requirement that a delta may change */

/**
 * Makes the random texts.
 * @param {string[]} strays the lines that rarely stand on their own in a body
 */
function textsWith(strays) {
  /** @returns {string[]} some lines of a body, without two blank lines in a row */
  const body = () => upTo(4, () => {
    if (chance(0.08)) {
      return [pick(strays)];
    }
    if (chance(0.12)) {
      const [opening, closing] = pick(FENCES);
      return [opening, ...upTo(3, () => pick(CODE)), closing];
    }
    return [pick(PROSE), ...(chance(0.4) ? [''] : [])];
  }).flat();

  /** @param {string} title */
  const scenario = (title) => [
    pick([`#### Scenario: ${title}`, `#### Scenario: ${title}`, `#### ${title}`, `####  scenario:${title} ####`, `#### Scenario: ${title}  `]),
    ...(chance(0.9) ? ['- **WHEN** it happens', '- **THEN** it works', ...body()] : []),
  ];

  /** @param {string} name @param {string[]} titles */
  const block = (name, titles) => [
    pick([`### Requirement: ${name}`, `### Requirement: ${name}`, `### Requirement: ${name} ###`, `###  requirement:${name}`, `###Requirement: ${name}  `]),
    ...(chance(0.95) ? ['The shop SHALL work.'] : []),
    ...body(),
    ...titles.flatMap(scenario),
  ];

  /** @returns {string} a main spec, most often without a repeated name */
  const spec = () => {
    const names = upTo(5, () => pick(NAMES));
    const kept = chance(0.98) ? [...new Set(names)] : names;
    return [
      '# Shop Specification', '', '## Purpose', 'The shop sells things to people, and it does so on every day of the week.', '',
      pick(['## Requirements', '## Requirements', '## requirements ##']),
      ...(chance(0.1) ? ['Some words before the first requirement.'] : []),
      ...kept.flatMap((name) => block(name, upTo(3, () => pick(TITLES)))),
      ...(chance(0.1) ? ['## Notes', 'More text.'] : []), '',
    ].join('\n');
  };

  /** @param {Target[]} current @returns {string} a delta that most often fits the current requirements */
  const delta = (current) => {
    const targets = shuffle(current);
    const free = shuffle(NAMES.filter((name) => !current.some((target) => target.name === name)));
    /** @param {string} name @returns {string} the name, rarely with a typing mistake in its case or spacing */
    const typed = (name) => (chance(0.05) ? pick([name.toLowerCase(), name.toUpperCase(), name.replace(' ', '  ')]) : name);
    /** @returns {Target} */
    const known = () => {
      const target = (chance(0.92) ? targets.pop() : undefined) ?? { name: pick(NAMES), titles: [], raw: '' };
      return { ...target, name: typed(target.name) };
    };
    const fresh = () => (chance(0.88) ? free.pop() : undefined) ?? pick(NAMES);
    const operations = {
      ADDED: () => {
        const twin = chance(0.15) ? known().raw : '';
        return twin === '' ? block(fresh(), upTo(2, () => pick(TITLES))) : twin.split('\n');
      },
      MODIFIED: () => {
        const { name, titles } = known();
        return block(name, chance(0.9) ? [...titles, ...upTo(1, () => pick(TITLES))] : titles.slice(1));
      },
      REMOVED: () => {
        const { name } = known();
        return [
          pick([`### Requirement: ${name}`, `- \`### Requirement: ${name}\``, `  * ### Requirement: ${name}`, `+ \`### Requirement: ${name} ##\``]),
          ...(chance(0.3) ? ['**Reason**: gone'] : []),
        ];
      },
      RENAMED: () => {
        const [from, to] = chance(0.9) ? [known().name, fresh()] : [fresh(), known().name];
        const pair = [
          pick([`- FROM: \`### Requirement: ${from}\``, `FROM: ### Requirement: ${from}`]),
          pick([`- TO: \`### Requirement: ${to}\``, `  * TO:### Requirement: ${to} #`]),
        ];
        return chance(0.97) ? pair : pick([pair.slice(1), pair.slice(0, 1), pair.toReversed()]);
      },
    };
    const sections = mostOftenSome(3, () => {
      if (chance(0.04)) {
        return [pick(['## Notes', '## DEPRECATED Requirements', '## Requirements', '## ADDED  Requirements']), ...block(fresh(), ['Paying'])];
      }
      const operation = pick(/** @type {(keyof typeof operations)[]} */ (Object.keys(operations)));
      return [
        pick([`## ${operation} Requirements`, `## ${operation} Requirements`, `## ${operation.toLowerCase()} requirements ##`]),
        ...mostOftenSome(2, operations[operation]).flat(),
      ];
    });
    return `${sections.flat().join('\n')}\n`;
  };

  return { spec, delta };
}

// --- Both readers, in one shape

/** @typedef {{ name: string, text: string, scenarios: { title: string, empty: boolean }[], raw: string }} Requirement */

/** @param {{ name: string, raw: string }} block @returns {Requirement} */
const readBlock = ({ name, raw }) => ({
  name,
  text: extractRequirementBody(raw.split('\n').slice(1)),
  scenarios: parseScenarioBlocks(raw).map((scenario) => ({ title: scenario.name, empty: countScenarios(scenario.raw.split('\n')) === 0 })),
  raw,
});

/** @param {string} text @returns {Requirement[]} */
const readTheirs = (text) => extractRequirementsSection(text).bodyBlocks.map(readBlock);

/** @param {(Requirement & { source: string })[]} requirements @returns {Requirement[]} */
const inOneShape = (requirements) => requirements.map(({ name, text, scenarios, raw }) => ({ name, text, scenarios, raw }));

/** @param {string} text @returns {object | null} the operations as OpenSpec reads them, or null for a delta it refuses to read */
function readTheirDelta(text) {
  const { renamed, removed, modified, added, unpairedRenames } = parseDeltaSpec(text);
  return unpairedRenames.length > 0 || renamed.length + removed.length + modified.length + added.length === 0
    ? null
    : { renamed, removed, modified: modified.map(readBlock), added: added.map(readBlock) };
}

/**
 * @template Result
 * @param {() => Result} run
 * @returns {Result | null} null when the trace check's reader refuses the delta
 */
function unlessRefused(run) {
  try {
    return run();
  } catch (error) {
    if (!(error instanceof DeltaError)) {
      throw error;
    }
    return null;
  }
}

/** @param {string} text @returns {object | null} */
const readOurDelta = (text) => unlessRefused(() => {
  const { renamed, removed, modified, added } = parseDelta(text, 'delta');
  return { renamed, removed, modified: inOneShape(modified), added: inOneShape(added) };
});

/** @param {Requirement[]} requirements @returns {Target[]} */
const targetsOf = (requirements) => requirements.map(({ name, scenarios, raw }) => ({ name, titles: scenarios.map(({ title }) => title), raw }));

// --- The comparison

/** @type {{ kind: string, spec: string, delta: string, ours: unknown, theirs: unknown }[]} */
const differences = [];
/** @type {Map<string, number>} */
const outcomes = new Map(OUTCOMES.map((outcome) => [outcome, 0]));

/** Reads one random main spec and one random delta with both readers. */
function compareReading() {
  const texts = textsWith([...STRAY, ...OPEN_FENCES]);
  const spec = texts.spec();
  const [ours, theirs] = [inOneShape(parseSpec(spec, 'spec')), readTheirs(spec)];
  if (!isDeepStrictEqual(ours, theirs)) {
    differences.push({ kind: 'a main spec reads otherwise', spec, delta: '', ours, theirs });
  }
  const delta = texts.delta(targetsOf(ours));
  const [ourDelta, theirDelta] = [readOurDelta(delta), readTheirDelta(delta)];
  if (!isDeepStrictEqual(ourDelta, theirDelta)) {
    differences.push({ kind: 'a delta reads otherwise', spec: '', delta, ours: ourDelta, theirs: theirDelta });
  }
}

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'openspec-parity-'));
const specsFolder = path.join(work, 'openspec', 'specs');
const changeFolder = path.join(work, 'openspec', 'changes', 'random');
const specFile = path.join(specsFolder, 'shop', 'spec.md');
const deltaFile = path.join(changeFolder, 'specs', 'shop', 'spec.md');

/** @param {string} file @param {string} text */
function write(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
}

/** @returns {Promise<{ rebuilt: string, refusal: null } | { rebuilt: null, refusal: string }>} */
async function mergeTheirs() {
  const [update] = await findSpecUpdates(changeFolder, specsFolder);
  try {
    const { rebuilt } = await buildUpdatedSpec(update, 'random', { silent: true });
    return { rebuilt, refusal: null };
  } catch (error) {
    return { rebuilt: null, refusal: /** @type {Error} */ (error).message };
  }
}

/** @param {string} refusal OpenSpec's message @returns {string} */
function outcomeOf(refusal) {
  const operation = /(ADDED|MODIFIED|REMOVED|RENAMED) failed/.exec(refusal)?.[1];
  if (operation !== undefined) {
    return `${operation} refused`;
  }
  return refusal.includes('target spec does not exist') ? 'new spec refused' : 'form refused';
}

/** @param {string} spec @returns {Promise<boolean>} whether `openspec validate --strict` fails on the form */
async function failsValidation(spec) {
  const { issues } = await new Validator(true).validateChangeDeltaSpecs(changeFolder, { mainSpecsDir: specsFolder });
  return issues.some((/** @type {{ level: string }} */ { level }) => level === 'ERROR') || findMainSpecStructureIssues(spec).length > 0;
}

/**
 * Merges one delta with both, and compares the results.
 * @param {string | null} spec the main spec on disk, or null when the capability is new
 * @param {string} delta
 * @returns {Promise<string | null>} the merged spec, when both merged alike
 */
async function compareMerge(spec, delta) {
  write(deltaFile, delta);
  const theirs = await mergeTheirs();
  const current = spec === null ? undefined : parseSpec(spec, 'spec');
  const merged = unlessRefused(() => applyDelta(current, parseDelta(delta, 'delta')));
  const ours = merged === null ? 'refused' : inOneShape(merged);
  const outcome = theirs.rebuilt === null ? outcomeOf(theirs.refusal) : 'merged';
  outcomes.set(outcome, (outcomes.get(outcome) ?? 0) + 1);
  const isAlike = theirs.rebuilt === null
    ? merged === null || (outcome === 'form refused' && await failsValidation(spec ?? ''))
    : isDeepStrictEqual(ours, readTheirs(theirs.rebuilt));
  if (!isAlike) {
    const result = theirs.rebuilt === null ? theirs.refusal : readTheirs(theirs.rebuilt);
    differences.push({ kind: 'a merge ends otherwise', spec: spec ?? '', delta, ours, theirs: result });
    return null;
  }
  return theirs.rebuilt;
}

/** Merges two random deltas, one after the other, into a random main spec or a new one. */
async function compareMerging() {
  const texts = textsWith(STRAY);
  /** @type {string | null} */
  let spec = chance(0.1) ? null : texts.spec();
  fs.rmSync(specsFolder, { recursive: true, force: true });
  for (let step = 0; step < 2; step += 1) {
    if (spec !== null) {
      write(specFile, spec);
    }
    const merged = await compareMerge(spec, texts.delta(spec === null ? [] : targetsOf(readTheirs(spec))));
    if (merged === null) {
      return;
    }
    spec = merged;
  }
}

const cases = Number(casesText);
try {
  for (let index = 0; index < cases && differences.length < MOST_DIFFERENCES; index += 1) {
    for (let reading = 0; reading < READINGS_PER_CASE; reading += 1) {
      compareReading();
    }
    await compareMerging();
  }
} finally {
  fs.rmSync(work, { recursive: true, force: true });
}
const missing = [...outcomes].filter(([, count]) => count === 0).map(([outcome]) => outcome);
console.log(`seed ${seedText}, ${cases} cases: ${cases * READINGS_PER_CASE} readings; merges: ${[...outcomes].map(([outcome, count]) => `${outcome} ${count}`).join(', ')}; differences: ${differences.length}`);
if (missing.length > 0) {
  console.log(`never came up: ${missing.join(', ')}`);
}
for (const { kind, spec, delta, ours, theirs } of differences.slice(0, MOST_DIFFERENCES)) {
  console.log(`--- ${kind}\n--- spec\n${spec}\n--- delta\n${delta}\n--- ours\n${JSON.stringify(ours, null, 1)}\n--- OpenSpec's\n${JSON.stringify(theirs, null, 1)}`);
}
process.exitCode = differences.length === 0 && missing.length === 0 ? 0 : 1;
