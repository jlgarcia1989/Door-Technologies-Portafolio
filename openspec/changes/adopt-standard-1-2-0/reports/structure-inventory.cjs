// Usage: node structure-inventory.cjs <repository root> [--final]
// Evidence for tasks 2.1 and 6.2 of the OpenSpec change adopt-standard-1-2-0. It is not the
// structure check of the standard's project-structure.md, section 10, which the change
// structure-check writes. It classifies what the index tracks against the manifest and the
// 1.2.0 lists of project-structure.md (sections 2, 6, 7, 8 and 9) and configuration.md (sections
// 3 and 13):
// - the manifest's fields (section 9.1), the values that design D3 proposes, and each exception's
//   seven fields;
// - the approval: the manifest's three fields and each exception's three fields are all empty until
//   the owner approves (task 7.3), and all filled afterwards, with ISO dates;
// - every tracked root entry: a standard root entry or an excepted path, never anything else,
//   because the app sits at the repository root (design D3). A conditional entry of section 2 counts
//   as standard only when the manifest meets its condition;
// - every tracked top-level entry of the fixed folders;
// - a nested .claude/ folder and a tracked symbolic link, which items 8 and 10 forbid;
// - the mandatory entries that are missing: each must be a row of the gap table (design D12),
//   or an entry that a later task of this change adds, which --final requires to be present;
// - the failures that a check written to the text would report today, each a row of the gap
//   table, printed for the record and not counted as problems.
// It reads only the index (git ls-files, git show :<path>) and exits 1 on any problem.
'use strict';
const { execFileSync } = require('child_process');
const path = require('path');

const repo = path.resolve(process.argv[2] || '.');
const finalRun = process.argv.includes('--final');
/** @param {string[]} args @returns {string} */
const git = (args) => execFileSync('git', args, { cwd: repo, encoding: 'utf8', maxBuffer: 1 << 26 });
const stage = git(['ls-files', '-s', '-z']).split('\0').filter(Boolean);
const tracked = stage.map((line) => line.slice(line.indexOf('\t') + 1));
const trackedSet = new Set(tracked);
/** @param {string} p @returns {boolean} */
const isTracked = (p) => trackedSet.has(p) || tracked.some((f) => f.startsWith(`${p}/`));
const manifest = JSON.parse(git(['show', ':project-structure.json']));
/** @param {unknown} value @returns {boolean} */
const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const apps = Array.isArray(manifest.apps) ? manifest.apps : [];
const packages = Array.isArray(manifest.packages) ? manifest.packages : [];
const mappings = isObject(manifest.mappings) ? manifest.mappings : {};
const exceptions = Array.isArray(manifest.exceptions) ? manifest.exceptions : [];
const approval = isObject(manifest.approval) ? manifest.approval : {};
const agentTools = Array.isArray(manifest.agentTools) ? manifest.agentTools : [];

// project-structure.md, section 2 (1.2.0): the entries a root may hold without a condition that
// the manifest decides. infra/ exists "when the product has them", which no field records.
const ROOT_ENTRIES = [
  'infra', 'scripts', 'docs', 'openspec', 'ai-specs', '.github', '.agents', '.claude', 'AGENTS.md',
  'CLAUDE.md', 'README.md', 'CHANGELOG.md', 'LICENSE', 'project-structure.json', '.editorconfig',
  '.gitattributes', '.gitignore', '.nvmrc',
];
// Section 2's conditional entries, each with the condition that the manifest decides.
const QA_ROLES = ['api', 'mobile', 'web', 'admin', 'landing'];
const CONDITIONAL_ROOT = {
  apps: { allowed: apps.some((app) => String(app.path).startsWith('apps/')), when: 'an app has its path under apps/' },
  packages: { allowed: packages.length > 0, when: 'the manifest declares a package' },
  qa: { allowed: apps.some((app) => QA_ROLES.includes(app.role)), when: 'an app has the role api, mobile, web, admin or landing' },
  '.cursor': { allowed: agentTools.includes('cursor'), when: 'cursor is in agentTools' },
  '.specify': { allowed: manifest.specWorkflow === 'phase-a', when: 'specWorkflow is phase-a' },
  specs: { allowed: manifest.specWorkflow === 'phase-a', when: 'specWorkflow is phase-a' },
  'global.json': { allowed: apps.some((app) => app.stack === 'dotnet'), when: 'an app has the stack dotnet' },
  'GEMINI.md': { allowed: agentTools.includes('gemini'), when: 'gemini is in agentTools' },
};
// project-structure.md sections 6, 7 and 8, configuration.md sections 3 and 13: top-level entries.
const FIXED_FOLDERS = {
  infra: ['compose', 'deploy'],
  scripts: ['ci', 'git-hooks', 'quality', 'db', 'env', 'dev', 'agent-hooks'],
  docs: ['README.md', 'constitution.md', 'standards', 'reference', 'infra', 'architecture', 'product', 'security', 'legal', 'qa'],
  openspec: ['config.yaml', 'specs', 'changes', 'release-scope.json', 'manual-uat.json'],
  'ai-specs': ['agents', 'skills'],
  '.agents': ['skills'],
  '.claude': ['settings.json'],
  '.github': ['workflows', 'actions', 'dependabot.yml', 'pull_request_template.md'],
};
const MANDATORY = [
  'AGENTS.md', 'CLAUDE.md', 'README.md', 'CHANGELOG.md', 'LICENSE', 'project-structure.json',
  '.editorconfig', '.gitattributes', '.gitignore', '.nvmrc', 'scripts', 'docs', 'openspec', 'ai-specs',
  '.github', '.agents', '.claude',
  ...(CONDITIONAL_ROOT.qa.allowed ? ['qa'] : []),
  'docs/README.md', 'docs/constitution.md', 'docs/infra/README.md',
  'docs/standards/base-standards.md', 'docs/standards/documentation-standards.md',
  'docs/standards/openspec-tasks-mandatory-steps.md', 'docs/standards/development-guide.md',
  'scripts/git-hooks/pre-push', '.claude/settings.json', 'openspec/config.yaml',
  'openspec/release-scope.json', 'openspec/manual-uat.json',
  'scripts/quality/trace/trace-floors.json', 'scripts/quality/coverage/coverage-floors.json',
  'scripts/quality/coverage/critical-modules.json', 'coverage-exclusions.json',
];
// Design D12: the mandatory entries that a later change adds.
const GAP_TABLE = {
  '.nvmrc': 'ci-pipeline, once the owner states production\'s Node.js version',
  qa: 'the browser suite (pull request #3, question 2)',
  '.github': 'ci-pipeline: the workflow, Dependabot and the pull-request template',
  'scripts/quality/trace/trace-floors.json': 'ci-pipeline (registries)',
  'scripts/quality/coverage/coverage-floors.json': 'ci-pipeline (registries)',
  'scripts/quality/coverage/critical-modules.json': 'ci-pipeline (registries)',
  'coverage-exclusions.json': 'ci-pipeline: the app\'s exclusion registry, at the app\'s root',
};
// Mandatory entries that a later task of this change adds; --final requires them.
const IN_THIS_CHANGE = {
  '.editorconfig': 'task 3.3',
  'docs/README.md': 'task 5.1',
};
// Design D3: the values this change proposes for the manifest and its one app.
const EXPECTED = { version: 1, standard: '1.2.0', product: 'DoorPortafolio', origin: 'inherited', specWorkflow: 'openspec-only' };
const EXPECTED_AGENT_TOOLS = ['claude'];
const EXPECTED_APP = { name: 'landing', role: 'landing', stack: 'node', path: '.', layout: 'legacy' };
const EXPECTED_SOURCE_ROOTS = ['.'];
const MANIFEST_FIELDS = ['version', 'standard', 'product', 'origin', 'specWorkflow', 'agentTools',
  'approval', 'rule', 'apps', 'packages', 'mappings', 'exceptions'];
const EXCEPTION_FIELDS = ['path', 'rule', 'reason', 'source', 'approvedBy', 'approvedOn', 'change'];
const APPROVAL_FIELDS = ['source', 'approvedBy', 'approvedOn'];
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const problems = [];
console.log(`tracked files: ${tracked.length}`);

// The manifest (section 9.1) and the values of design D3.
for (const field of MANIFEST_FIELDS) {
  if (!(field in manifest)) problems.push(`manifest field missing: ${field}`);
}
for (const [field, value] of Object.entries(EXPECTED)) {
  if (manifest[field] !== value) problems.push(`${field} is not ${value}: ${manifest[field]}`);
}
if (JSON.stringify(agentTools) !== JSON.stringify(EXPECTED_AGENT_TOOLS)) {
  problems.push(`agentTools is not ${JSON.stringify(EXPECTED_AGENT_TOOLS)}: ${JSON.stringify(manifest.agentTools)}`);
}
if (apps.length !== 1) problems.push(`apps holds ${apps.length} apps, expected 1`);
for (const app of apps) {
  for (const [field, value] of Object.entries(EXPECTED_APP)) {
    if (app[field] !== value) problems.push(`app ${app.name}: ${field} is not ${value}: ${app[field]}`);
  }
  if (JSON.stringify(app.sourceRoots) !== JSON.stringify(EXPECTED_SOURCE_ROOTS)) {
    problems.push(`app ${app.name}: sourceRoots is not ${JSON.stringify(EXPECTED_SOURCE_ROOTS)}: ${JSON.stringify(app.sourceRoots)}`);
  }
}
if (packages.length !== 0) problems.push('packages is not empty');
if (Object.keys(mappings).length !== 0) problems.push('mappings is not empty');

// The approval (section 9.1): all three fields empty until task 7.3, all filled afterwards.
const APPROVAL_KEYS = ['by', 'on', 'reference'];
for (const field of APPROVAL_KEYS) {
  if (typeof approval[field] !== 'string') problems.push(`approval.${field} is not a string`);
}
const filled = APPROVAL_KEYS.filter((field) => typeof approval[field] === 'string' && approval[field] !== '').length;
if (filled !== 0 && filled !== APPROVAL_KEYS.length) {
  problems.push(`the approval's fields disagree: ${filled} of ${APPROVAL_KEYS.length} filled`);
}
const approved = filled === APPROVAL_KEYS.length;
if (approved && !ISO_DATE.test(approval.on)) problems.push(`approval.on is not an ISO date: ${approval.on}`);

for (const exception of exceptions) {
  for (const field of EXCEPTION_FIELDS) {
    if (typeof exception[field] !== 'string') problems.push(`exception ${exception.path}: field ${field} missing`);
  }
  for (const field of ['path', 'rule', 'reason', 'change']) {
    if (exception[field] === '') problems.push(`exception ${exception.path}: field ${field} is empty`);
  }
  if (!/^section \d+(\.\d+)?$/.test(exception.rule)) problems.push(`exception ${exception.path}: rule is not a section: ${exception.rule}`);
  // Until the owner approves (task 7.3), the approval fields are empty; afterwards, all are filled.
  for (const field of APPROVAL_FIELDS) {
    if ((exception[field] !== '') !== approved) problems.push(`exception ${exception.path}: ${field} does not match the manifest's approval state`);
  }
  if (approved && !ISO_DATE.test(exception.approvedOn)) problems.push(`exception ${exception.path}: approvedOn is not an ISO date`);
  if (!isTracked(exception.path)) problems.push(`exception path is not tracked: ${exception.path}`);
}
const paths = exceptions.map((e) => e.path);
if (new Set(paths).size !== paths.length) problems.push('an exception path repeats');
console.log(`exceptions: ${paths.length}; approval: ${approved ? 'given' : 'pending (empty fields)'}`);

// The root (section 2).
const excepted = new Set(paths);
/** @param {string} entry @returns {string} */
const exceptionClass = (entry) => `exception (${exceptions.find((e) => e.path === entry).change})`;
console.log('\n| Root entry | Class |\n|---|---|');
const rootEntries = [...new Set(tracked.map((f) => f.split('/')[0]))].sort();
for (const entry of rootEntries) {
  const condition = CONDITIONAL_ROOT[entry];
  let kind = 'UNCLASSIFIED';
  if (ROOT_ENTRIES.includes(entry)) kind = 'standard root entry';
  else if (condition !== undefined && condition.allowed) kind = `standard root entry (${condition.when})`;
  else if (excepted.has(entry)) kind = exceptionClass(entry);
  if (kind === 'UNCLASSIFIED') {
    problems.push(condition === undefined
      ? `root entry not classified: ${entry}`
      : `root entry not allowed by the manifest: ${entry} (only when ${condition.when})`);
  }
  console.log(`| \`${entry}\` | ${kind} |`);
}

// The fixed folders (item 8).
console.log('\n| Fixed folder entry | Class |\n|---|---|');
for (const [folder, allowed] of Object.entries(FIXED_FOLDERS)) {
  const entries = [...new Set(tracked.filter((f) => f.startsWith(`${folder}/`)).map((f) => f.split('/')[1]))].sort();
  for (const entry of entries) {
    const full = `${folder}/${entry}`;
    let kind = 'UNCLASSIFIED';
    if (allowed.includes(entry)) kind = 'allowed';
    else if (excepted.has(full)) kind = exceptionClass(full);
    if (kind === 'UNCLASSIFIED') problems.push(`fixed-folder entry not classified: ${full}`);
    console.log(`| \`${full}\` | ${kind} |`);
  }
}
const nestedClaude = tracked.filter((f) => f.includes('/.claude/'));
for (const f of nestedClaude) problems.push(`nested .claude/ folder: ${f}`);
const links = stage.filter((line) => line.startsWith('120000 '));
for (const line of links) problems.push(`tracked symbolic link: ${line.slice(line.indexOf('\t') + 1)}`);
console.log(`\nnested .claude/ paths: ${nestedClaude.length}; tracked symbolic links: ${links.length}`);

// Missing mandatory entries (sections 2 and 8).
console.log('\n| Missing mandatory entry | Where it comes from |\n|---|---|');
for (const entry of MANDATORY) {
  if (isTracked(entry)) {
    if (GAP_TABLE[entry] !== undefined) problems.push(`gap-table entry is present now; update the table: ${entry}`);
    continue;
  }
  let source = GAP_TABLE[entry];
  if (source === undefined && IN_THIS_CHANGE[entry] !== undefined) {
    source = `this change, ${IN_THIS_CHANGE[entry]}`;
    if (finalRun) problems.push(`missing although this change adds it: ${entry}`);
  }
  if (source === undefined) problems.push(`mandatory entry missing, and in no list: ${entry}`);
  console.log(`| \`${entry}\` | ${source === undefined ? 'NONE: defect' : source} |`);
}

// What a check written to the text would report today: rows of the gap table, for the record.
console.log('\nExpected failures of a check written to the text (design D12; not counted):');
if (!approved) {
  console.log('  item 1: the approval is incomplete (task 7.3)');
  const unapproved = exceptions.filter((exception) => APPROVAL_FIELDS.some((field) => exception[field] === '')).length;
  console.log(`  item 12: ${unapproved} exceptions have empty approval fields (task 7.3)`);
}
for (const app of apps) {
  if (app.stack === 'node' && !(app.sourceRoots ?? []).every((root) => root === 'src')) {
    console.log(`  item 1: app ${app.name}: sourceRoots ${JSON.stringify(app.sourceRoots)} is not the node row's form, src (stack-row amendment)`);
  }
  const tsconfig = app.path === '.' ? 'tsconfig.json' : `${app.path}/tsconfig.json`;
  if (app.stack === 'node' && !isTracked(tsconfig)) {
    console.log(`  item 4: app ${app.name}: no ${tsconfig}, which the node row lists (stack-row amendment)`);
  }
}

console.log(`\nproblems: ${problems.length}`);
for (const problem of problems) console.log(`  ${problem}`);
process.exit(problems.length === 0 ? 0 : 1);
