// The rules of the audit gate (design D8 of ci-pipeline). The registry has one list for each kind of advisory:
// waivers for the runtime ones, and the baseline for the development ones. Each list accepts exactly the
// advisories of its kind that npm reports today, and each of its entries still holds and has the owner's
// approval.

import { readBaseline } from './audit-baseline.mjs';
import { labelOf, readAuditReport } from './audit-report.mjs';

/** @typedef {import('./audit-baseline.mjs').Accepted} Accepted */
/** @typedef {import('./audit-report.mjs').Advisory} Advisory */
/** @typedef {import('../trace/command-line.mjs').GateResult} GateResult */

/** How the results name each kind of advisory, an entry of its list, and an advisory outside the list. */
const RUNTIME = { kind: 'runtime', entry: 'waiver', entries: 'waivers', unlisted: 'has no waiver' };
const DEVELOPMENT = {
  kind: 'development', entry: 'baseline entry', entries: 'baseline entries', unlisted: 'is not in the baseline',
};

/**
 * @param {Accepted} accepted
 * @param {object} context
 * @param {typeof RUNTIME} context.words
 * @param {Set<string>} context.reported the advisories of the kind of the list that npm reports
 * @param {string} context.today
 * @returns {string[]} why the entry does not hold
 */
function entryFailures(accepted, { words, reported, today }) {
  const label = labelOf(accepted);
  const told = `the ${words.entry} of ${label}`;
  /** @type {[isRight: boolean, failure: string][]} */
  const rules = [
    [reported.has(label), `${told} matches no ${words.kind} advisory any more: remove it`],
    [today <= accepted.expires, `${told} (${accepted.change}) expired after ${accepted.expires}`],
    [accepted.isApproved, `${told} waits for the owner's approval`],
  ];
  return rules.filter(([isRight]) => !isRight).map(([, failure]) => failure);
}

/**
 * @param {typeof RUNTIME} words
 * @param {object} found
 * @param {Advisory[]} found.advisories of one kind, as npm reports them
 * @param {Accepted[]} found.list the entries that accept them
 * @param {string} found.today
 * @returns {GateResult}
 */
function judgeKind(words, { advisories, list, today }) {
  const reported = new Set(advisories.map(labelOf));
  const listed = new Set(list.map(labelOf));
  const packages = new Set(advisories.map((advisory) => advisory.package));
  return {
    notes: [`${words.kind} advisories: ${advisories.length}, packages: ${packages.size}, ${words.entries}: ${list.length}`],
    failures: [
      ...advisories.filter((advisory) => !listed.has(labelOf(advisory)))
        .map((advisory) => `the ${words.kind} advisory ${labelOf(advisory)} (${advisory.severity}) ${words.unlisted}`),
      ...list.flatMap((accepted) => entryFailures(accepted, { words, reported, today })),
    ],
  };
}

/**
 * @param {object} input
 * @param {string} input.all what npm printed for every package
 * @param {string} input.runtime what npm printed without the development packages
 * @param {string | null} input.baseline the text of audit-baseline.json, or null when it does not exist
 * @param {string} input.today written YYYY-MM-DD
 * @returns {GateResult}
 */
export function checkAudit({ all, runtime, baseline, today }) {
  const everyPackage = readAuditReport(all);
  const runtimePackages = readAuditReport(runtime);
  const { development, waivers, problems } = readBaseline(baseline);
  const unusable = [
    ...everyPackage.problems.map((problem) => `npm audit failed for all packages: ${problem}`),
    ...runtimePackages.problems.map((problem) => `npm audit failed for the runtime packages: ${problem}`),
    ...problems,
  ];
  if (unusable.length > 0) {
    return { notes: [], failures: unusable };
  }
  // An advisory that reaches the runtime is a runtime one, whatever else it reaches.
  const atRuntime = new Set(runtimePackages.advisories.map(labelOf));
  const forDevelopment = everyPackage.advisories.filter((advisory) => !atRuntime.has(labelOf(advisory)));
  const results = [
    judgeKind(RUNTIME, { advisories: runtimePackages.advisories, list: waivers, today }),
    judgeKind(DEVELOPMENT, { advisories: forDevelopment, list: development, today }),
  ];
  return { notes: results.flatMap(({ notes }) => notes), failures: results.flatMap(({ failures }) => failures) };
}
