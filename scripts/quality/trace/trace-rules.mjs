// The rules of the trace check, in the ratchet mode of the standard's registry rules (section 4; design
// D5 of ci-pipeline). They bind every requirement and scenario in scope to the tests that carry its key
// and to its manual marks, and fail on a tag or a registry that cannot be trusted, on a coverage under its
// floor and on a floor under the one of the base.

import { percentOf } from './floors.mjs';
import { DeltaError, applyDelta, parseDelta, parseSpec, statedBy } from './openspec-specs.mjs';
import { findIdleTests, findTags, isTestFile } from './spec-tags.mjs';
import { slugify } from './trace-keys.mjs';
import { readManualMarks, readReleaseScope, readTraceFloors } from './trace-registries.mjs';

const SPECS_FOLDER = 'openspec/specs';
const CHANGES_FOLDER = 'openspec/changes';
const SCOPE_FILE = 'openspec/release-scope.json';
const MARKS_FILE = 'openspec/manual-uat.json';
const FLOORS_FILE = 'scripts/quality/trace/trace-floors.json';
const SPEC_NAME = '/spec.md';
const REQUIREMENT_TEXT_LIMIT = 500;
/** The tests of the tools: the gates, the scripts of CI and the harness. */
const TOOLING = /^(?:scripts|test\/support)\//;

/** @typedef {import('./openspec-specs.mjs').Requirement} Requirement */
/** @typedef {import('./trace-registries.mjs').ManualMark} ManualMark */
/** @typedef {import('./trace-registries.mjs').ScopeEntry} ScopeEntry */
/** @typedef {import('./trace-report.mjs').OutOfScopeChange} OutOfScopeChange */
/** @typedef {import('./trace-report.mjs').Total} Total */
/** @typedef {import('./trace-report.mjs').TracedRequirement} TracedRequirement */
/** @typedef {import('./trace-report.mjs').TracedScenario} TracedScenario */
/** @typedef {import('./trace-report.mjs').TraceReport} TraceReport */
/** @typedef {import('./trace-repository.mjs').Repository} Repository */

/**
 * @typedef {object} KeyedRequirement
 * @property {string} key
 * @property {string} title
 * @property {string} source
 * @property {{ key: string, title: string }[]} scenarios
 */

/** @typedef {{ key: string, at: string }} TestTag a tag that covers its key, and its `file:line` */

/**
 * @param {string[]} files
 * @returns {string[]} the changes that OpenSpec takes as active: every folder but the archive and the
 *   hidden ones
 */
function activeChanges(files) {
  const names = files
    .filter((file) => file.startsWith(`${CHANGES_FOLDER}/`))
    .map((file) => file.slice(CHANGES_FOLDER.length + 1).split('/'))
    .filter((parts) => parts.length > 1 && parts[0] !== 'archive' && !parts[0].startsWith('.'))
    .map(([change]) => change);
  return [...new Set(names)];
}

/**
 * Lists the spec files of a specs folder with their capabilities.
 * @param {string[]} files
 * @param {string} folder
 * @param {string[]} problems gets one line for each nested capability folder
 * @returns {{ file: string, capability: string }[]}
 */
function specFiles(files, folder, problems) {
  const specs = files
    .filter((file) => file.startsWith(`${folder}/`) && file.endsWith(SPEC_NAME))
    .map((file) => ({ file, capability: file.slice(folder.length + 1, -SPEC_NAME.length) }))
    // OpenSpec skips hidden folders, and a spec.md outside a capability folder.
    .filter(({ capability }) => capability !== '' && !capability.split('/').some((part) => part.startsWith('.')));
  const nested = specs.filter(({ capability }) => capability.includes('/'));
  problems.push(...nested.map(({ file }) => `${file}: nested capability folders are not supported`));
  return specs.filter((spec) => !nested.includes(spec));
}

/**
 * Takes one step with each delta of a change. A delta that OpenSpec would refuse is a problem, and its
 * step gives nothing.
 * @template Result
 * @param {Repository} repository
 * @param {string} change
 * @param {string[]} problems
 * @param {(capability: string, delta: import('./openspec-specs.mjs').Delta) => Result} step
 * @returns {Result[]}
 */
function forEachDelta(repository, change, problems, step) {
  const deltas = specFiles(repository.files, `${CHANGES_FOLDER}/${change}/specs`, problems);
  return deltas.flatMap(({ file, capability }) => {
    try {
      return [step(capability, parseDelta(/** @type {string} */ (repository.read(file)), file))];
    } catch (error) {
      if (!(error instanceof DeltaError)) {
        throw error;
      }
      problems.push(`change ${change}, capability ${capability}: ${error.message}`);
      return [];
    }
  });
}

/**
 * Gives every requirement and scenario of a capability its key. What cannot have a key of its own is a
 * problem, and is left out, and so is a scenario with nothing under it, which OpenSpec does not count. A
 * requirement whose text is too long is a problem too.
 * @param {string} capability
 * @param {Requirement[]} requirements
 * @param {{ taken: Set<string>, problems: string[] }} context the keys already given, and the problems
 * @returns {KeyedRequirement[]}
 */
function withKeys(capability, requirements, { taken, problems }) {
  /**
   * @param {'requirement' | 'scenario'} kind
   * @param {string} parent
   * @param {string} title
   * @returns {string | null}
   */
  const keyFor = (kind, parent, title) => {
    const slug = slugify(title);
    const key = `${parent}/${slug}`;
    if (slug === '') {
      problems.push(`capability ${capability}: the ${kind} "${title}" has no letter or digit for its key`);
      return null;
    }
    if (taken.has(key)) {
      problems.push(`capability ${capability}: two ${kind}s share the key ${key}`);
      return null;
    }
    taken.add(key);
    return key;
  };
  return requirements.flatMap(({ name, source, text, scenarios }) => {
    const key = keyFor('requirement', slugify(capability), name);
    if (key === null) {
      return [];
    }
    if (text.length > REQUIREMENT_TEXT_LIMIT) {
      problems.push(`requirement ${key}: its text is ${text.length} characters, over the limit of ${REQUIREMENT_TEXT_LIMIT}`);
    }
    problems.push(...scenarios.filter(({ empty }) => empty)
      .map(({ title }) => `capability ${capability}: the scenario "${title}" of ${key} has nothing under it`));
    const keyed = scenarios
      .filter(({ empty }) => !empty)
      .map(({ title }) => ({ key: keyFor('scenario', key, title), title }))
      .filter((scenario) => scenario.key !== null);
    return [{ key, title: name, source, scenarios: /** @type {{ key: string, title: string }[]} */ (keyed) }];
  });
}

/**
 * Reads the main specs, applies the deltas of the changes in scope in the order of the release scope,
 * and lists what the other changes state.
 * @param {Repository} repository
 * @param {ScopeEntry[]} changes
 * @returns {{ inScope: KeyedRequirement[], outOfScope: OutOfScopeChange[], problems: string[] }}
 */
function readSpecs(repository, changes) {
  /** @type {string[]} */
  const problems = [];
  /** @type {Map<string, Requirement[]>} */
  const specs = new Map();
  for (const { file, capability } of specFiles(repository.files, SPECS_FOLDER, problems)) {
    specs.set(capability, parseSpec(/** @type {string} */ (repository.read(file)), file));
  }
  for (const { change } of changes.filter(({ scope }) => scope === 'in')) {
    forEachDelta(repository, change, problems, (capability, delta) => {
      specs.set(capability, applyDelta(specs.get(capability), delta));
    });
  }
  const outOfScope = changes.filter(({ scope }) => scope === 'out').map(({ change, reason }) => {
    const taken = /** @type {Set<string>} */ (new Set());
    const stated = forEachDelta(repository, change, problems, (capability, delta) => (
      withKeys(capability, statedBy(specs.get(capability) ?? [], delta), { taken, problems })));
    const requirements = stated.flat().map(({ key, title, scenarios }) => ({ key, title, scenarios }));
    return { change, reason: /** @type {string} */ (reason), requirements };
  });
  const context = { taken: /** @type {Set<string>} */ (new Set()), problems };
  const inScope = [...specs].flatMap(([capability, requirements]) => withKeys(capability, requirements, context));
  // No two keys are equal, so the order never depends on the order of the files.
  inScope.sort((a, b) => (a.key < b.key ? -1 : 1));
  return { inScope, outOfScope, problems };
}

/**
 * @param {import('./spec-tags.mjs').Tag} tag
 * @param {string} at its `file:line`
 * @param {Set<string>} knownKeys
 * @returns {string | null}
 */
function tagProblem({ key, written, attached }, at, knownKeys) {
  if (TOOLING.test(at)) {
    return `misplaced tag at ${at}: the tests of scripts/ and test/support/ prove the tools, not the product`;
  }
  if (key === null) {
    return `malformed tag at ${at}: "${written}"`;
  }
  if (!attached) {
    return `detached tag at ${at}: ${key} is not on the line before a test, it, describe or suite call, nor at the top of the file`;
  }
  return knownKeys.has(key) ? null : `stale tag at ${at}: no spec defines ${key}`;
}

/**
 * @param {Repository} repository
 * @param {Set<string>} knownKeys every key that a spec or an active change defines
 * @returns {{ tags: TestTag[], problems: string[] }} the valid tags only
 */
function readTags(repository, knownKeys) {
  /** @type {TestTag[]} */
  const tags = [];
  /** @type {string[]} */
  const problems = [];
  for (const file of repository.files.filter(isTestFile)) {
    const text = /** @type {string} */ (repository.read(file));
    const found = findTags(text);
    if (found.length > 0) {
      problems.push(...findIdleTests(text)
        .map((line) => `${file}:${line}: a test that is skipped, to do or without a function proves nothing, and this file has a tag`));
    }
    for (const tag of found) {
      const at = `${file}:${tag.line}`;
      const problem = tagProblem(tag, at, knownKeys);
      if (problem === null) {
        tags.push({ key: /** @type {string} */ (tag.key), at });
      } else {
        problems.push(problem);
      }
    }
  }
  return { tags, problems };
}

/**
 * Binds the requirements to what covers them. A scenario needs a tag or a mark with its own key. A
 * requirement needs one too, or all of its scenarios covered.
 * @param {KeyedRequirement[]} requirements
 * @param {TestTag[]} tags
 * @param {ManualMark[]} marks
 * @returns {TracedRequirement[]}
 */
function traceRequirements(requirements, tags, marks) {
  /**
   * @param {{ key: string, title: string }} entry
   * @returns {TracedScenario}
   */
  const trace = ({ key, title }) => {
    const tests = tags.filter((tag) => tag.key === key).map(({ at }) => at);
    const manual = marks.filter((mark) => mark.key === key).map((mark) => mark.case);
    return { key, title, covered: tests.length + manual.length > 0, tests, manual };
  };
  return requirements.map((requirement) => {
    const own = trace(requirement);
    const scenarios = requirement.scenarios.map(trace);
    const areAllCovered = scenarios.length > 0 && scenarios.every(({ covered }) => covered);
    return { ...own, covered: own.covered || areAllCovered, source: requirement.source, scenarios };
  });
}

/**
 * @param {{ covered: boolean }[]} entries
 * @param {number | null} floor
 * @returns {Total}
 */
function totalOf(entries, floor) {
  const covered = entries.filter((entry) => entry.covered).length;
  const total = entries.length;
  return { covered, total, percent: percentOf(covered, total), floor };
}

/**
 * @param {string} name
 * @param {Total} total
 * @returns {string[]}
 */
function floorProblems(name, { covered, total, percent, floor }) {
  return floor === null || percent >= floor
    ? []
    : [`${name} covered: ${percent} % (${covered} of ${total}), under the floor of ${floor} %`];
}

/**
 * Traces a repository.
 * @param {Repository} repository
 * @param {object} context
 * @param {Date} context.now the time of the report
 * @param {(file: string) => string | null} context.readBase gives the text that a file has in the base, or null
 *   when the base does not hold it
 * @returns {TraceReport} it passed when it lists no failure
 */
export function checkTrace(repository, { now, readBase }) {
  /** @param {Pick<TraceReport, 'failures' | 'totals' | 'requirements' | 'outOfScope'>} found @returns {TraceReport} */
  const conclude = (found) => ({ mode: 'ratchet', generatedAt: now.toISOString(), passed: found.failures.length === 0, ...found });
  const scope = readReleaseScope(repository.read(SCOPE_FILE), activeChanges(repository.files));
  if (scope.problems.length > 0) {
    // No coverage can be trusted without a valid scope.
    return conclude({ failures: scope.problems, totals: null, requirements: [], outOfScope: [] });
  }
  const { inScope, outOfScope, problems: specProblems } = readSpecs(repository, scope.changes);
  const defined = [...inScope, ...outOfScope.flatMap(({ requirements }) => requirements)];
  const knownKeys = new Set(defined.flatMap(({ key, scenarios }) => [key, ...scenarios.map((scenario) => scenario.key)]));
  const { tags, problems: tagProblems } = readTags(repository, knownKeys);
  const { marks, problems: markProblems } = readManualMarks({ read: repository.read, file: MARKS_FILE, knownKeys });
  const { floors, problems: floorFileProblems } = readTraceFloors(repository.read(FLOORS_FILE), readBase(FLOORS_FILE));
  const requirements = traceRequirements(inScope, tags, marks);
  const totals = {
    requirements: totalOf(requirements, floors?.requirements ?? null),
    scenarios: totalOf(requirements.flatMap(({ scenarios }) => scenarios), floors?.scenarios ?? null),
  };
  const failures = [
    ...specProblems,
    ...tagProblems,
    ...markProblems,
    ...floorFileProblems,
    ...floorProblems('requirements', totals.requirements),
    ...floorProblems('scenarios', totals.scenarios),
  ];
  return conclude({ failures, totals, requirements, outOfScope });
}
