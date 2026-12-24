// Tooling tests of the reader of `npm audit --json` (design D8 of ci-pipeline). The folder recorded/ holds
// what npm 11.21.3 printed on 2026-12-24 for a sample project, which has minimist 1.2.5 at runtime, and
// mkdirp 0.5.1 for development, which brings minimist 0.0.8: for every package (all.json), without the
// development ones (runtime.json), and after the fix (clean.json). In registry-refused.json no registry
// answered, and in no-lockfile.json the project had no lockfile. They prove a gate, so they carry no trace tag.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { isAdvisoryId, readAuditReport } from './audit-report.mjs';

/**
 * @param {string} name of a file of recorded/
 * @returns {string} what npm printed
 */
function recorded(name) {
  return fs.readFileSync(new URL(`./recorded/${name}`, import.meta.url), 'utf8');
}

/**
 * @param {(vulnerabilities: Record<string, any>, report: Record<string, any>) => void} edit
 * @returns {string} the recorded report of every package after the edit
 */
function edited(edit) {
  const report = JSON.parse(recorded('all.json'));
  edit(report.vulnerabilities, report);
  return JSON.stringify(report);
}

const MODERATE = { package: 'minimist', advisory: 'GHSA-vh95-rmgr-6w4m', severity: 'moderate' };
const CRITICAL = { package: 'minimist', advisory: 'GHSA-xvch-5gv4-984h', severity: 'critical' };

test('each advisory counts once for its package, and a package that only depends on it adds none', () => {
  assert.deepEqual(readAuditReport(recorded('all.json')), { advisories: [MODERATE, CRITICAL], problems: [] });
});

test('the report without the development packages holds the runtime advisories only', () => {
  assert.deepEqual(readAuditReport(recorded('runtime.json')), { advisories: [CRITICAL], problems: [] });
});

test('a clean report has no advisory and no problem', () => {
  assert.deepEqual(readAuditReport(recorded('clean.json')), { advisories: [], problems: [] });
});

test('one advisory counts for each package it names, and an entry can hold advisories and names', () => {
  const text = edited((vulnerabilities) => {
    vulnerabilities.mkdirp.via.push({ ...vulnerabilities.minimist.via[0], name: 'mkdirp' });
  });
  assert.deepEqual(readAuditReport(text).advisories, [MODERATE, CRITICAL, { ...MODERATE, package: 'mkdirp' }]);
});

const NO_REPORT = 'its output is no audit report of version 2';
const UNREADABLE = [
  ['no output', '', 'its output is not JSON'],
  ['an output that ends too early', recorded('all.json').slice(0, 400), 'its output is not JSON'],
  ['the error of a registry that does not answer', recorded('registry-refused.json'), NO_REPORT],
  ['the error of a project without a lockfile', recorded('no-lockfile.json'), NO_REPORT],
  ['nothing but null', 'null', NO_REPORT],
  ['a list', '[]', NO_REPORT],
  ['another version', edited((_, report) => { report.auditReportVersion = 3; }), NO_REPORT],
  ['a report without its vulnerabilities', edited((_, report) => { delete report.vulnerabilities; }), NO_REPORT],
  ['a list of vulnerabilities', edited((_, report) => { report.vulnerabilities = []; }), NO_REPORT],
  ['an entry that is no object', edited((vulnerabilities) => { vulnerabilities.mkdirp = null; }), 'its entry of mkdirp leads to no advisory'],
  ['an entry without causes', edited((vulnerabilities) => { delete vulnerabilities.mkdirp.via; }), 'its entry of mkdirp leads to no advisory'],
  ['an entry whose causes are no list', edited((vulnerabilities) => { vulnerabilities.mkdirp.via = 'minimist'; }), 'its entry of mkdirp leads to no advisory'],
  ['an entry with an empty list of causes', edited((vulnerabilities) => { vulnerabilities.mkdirp.via = []; }), 'its entry of mkdirp leads to no advisory'],
  ['an entry that names a package without an entry', edited((vulnerabilities) => { vulnerabilities.mkdirp.via = ['minimatch']; }), 'its entry of mkdirp leads to no advisory'],
  ['an advisory without a package', edited((vulnerabilities) => { vulnerabilities.minimist.via[0].name = ''; }), 'its entry of minimist holds an advisory without its package, GHSA id or severity'],
  ['an advisory without its page', edited((vulnerabilities) => { delete vulnerabilities.minimist.via[0].url; }), 'its entry of minimist holds an advisory without its package, GHSA id or severity'],
  ['an advisory with another page', edited((vulnerabilities) => { vulnerabilities.minimist.via[0].url = 'https://github.com/advisories/GHSA-vh95-rmgr-6w4m/more'; }), 'its entry of minimist holds an advisory without its package, GHSA id or severity'],
  ['an advisory on the page of another site', edited((vulnerabilities) => { vulnerabilities.minimist.via[0].url = 'https://gitlab.com/advisories/GHSA-vh95-rmgr-6w4m'; }), 'its entry of minimist holds an advisory without its package, GHSA id or severity'],
  ['an advisory with an unknown severity', edited((vulnerabilities) => { vulnerabilities.minimist.via[0].severity = 'none'; }), 'its entry of minimist holds an advisory without its package, GHSA id or severity'],
  ['a cause that is neither a name nor an advisory', edited((vulnerabilities) => { vulnerabilities.minimist.via[0] = 7; }), 'its entry of minimist holds an advisory without its package, GHSA id or severity'],
  ['a cause that is null', edited((vulnerabilities) => { vulnerabilities.minimist.via[0] = null; }), 'its entry of minimist holds an advisory without its package, GHSA id or severity'],
];

for (const [name, text, problem] of UNREADABLE) {
  test(`${name} is a problem, and gives no advisory`, () => {
    assert.deepEqual(readAuditReport(text), { advisories: [], problems: [problem] });
  });
}

test('a GHSA id has three groups of four of its characters, and nothing around them', () => {
  assert.equal(isAdvisoryId('GHSA-vh95-rmgr-6w4m'), true);
  const others = ['GHSA-vh95-rmgr', 'GHSA-vh95-rmgr-6w4m-6w4m', 'GHSA-vh95-rmgr-6w4a', 'ghsa-vh95-rmgr-6w4m', 'a GHSA-vh95-rmgr-6w4m', 'CVE-2020-7598', '', null];
  assert.deepEqual(others.map(isAdvisoryId), others.map(() => false));
});

test('packages that only lead to each other lead to no advisory, and each one is named', () => {
  const text = edited((vulnerabilities) => {
    vulnerabilities.mkdirp.via = ['rimraf'];
    vulnerabilities.rimraf = { name: 'rimraf', via: ['mkdirp'] };
  });
  assert.deepEqual(readAuditReport(text).problems, ['its entry of mkdirp leads to no advisory', 'its entry of rimraf leads to no advisory']);
});

test('a package can lead to its advisory through others, in any order', () => {
  const text = edited((vulnerabilities) => {
    vulnerabilities.shop = { name: 'shop', via: ['mkdirp'] };
    const { shop, mkdirp, minimist } = vulnerabilities;
    for (const name of ['shop', 'mkdirp', 'minimist']) {
      delete vulnerabilities[name];
    }
    Object.assign(vulnerabilities, { shop, mkdirp, minimist });
  });
  assert.deepEqual(readAuditReport(text), { advisories: [MODERATE, CRITICAL], problems: [] });
});
