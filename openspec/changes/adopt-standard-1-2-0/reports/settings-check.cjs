// Usage: node settings-check.cjs <repository root> --base <ref>
// Evidence for tasks 3.1 and 6.2 of the OpenSpec change adopt-standard-1-2-0 (design D4). It checks
// .claude/settings.json of <repository root>:
// - the file parses, and its deny and ask lists hold well-formed rules;
// - the working tree's file equals the index's, so the file checked is the one a commit would hold;
// - every deny and ask rule of the 1.2.0 template is present. The template's lists are written
//   below. When the standard's copy is present and its git blob hash is the tag's, the lists must
//   equal the copy's; a copy with any other hash is never read (AGENTS.md, section 8);
// - every rule of the previous version (git show <ref>:.claude/settings.json) stays. <ref> is
//   required, and the object it names is printed;
// - every Bash rule has its PowerShell twin in the same list;
// - no rule repeats in a list;
// - Read(!.env.example) comes after Read(.env.*), as in the template;
// - the project rules of design D4 are present;
// - the counts are 223 deny rules and 3 ask rules.
// It exits 1 on any failure and 2 on a usage error.
'use strict';
const { execFileSync } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const USAGE = 'usage: node settings-check.cjs <repository root> --base <ref>';
const args = process.argv.slice(2);
const repoArg = args[0] !== undefined && !args[0].startsWith('--') ? args[0] : undefined;
const baseFlag = args.indexOf('--base');
const baseRef = baseFlag === -1 ? undefined : args[baseFlag + 1];
if (repoArg === undefined || baseRef === undefined || baseRef.startsWith('--')) {
  console.error(USAGE);
  process.exit(2);
}
const repo = path.resolve(repoArg);
const SETTINGS = '.claude/settings.json';

/** @param {string[]} gitArgs @returns {Buffer} the raw output of git, run in the repository */
const gitBytes = (gitArgs) => execFileSync('git', gitArgs, { cwd: repo, stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 26 });

let base;
try {
  base = gitBytes(['rev-parse', '--verify', '--quiet', `${baseRef}^{object}`]).toString('utf8').trim();
} catch {
  console.error(`settings-check: --base ${baseRef} names no object in ${repo}`);
  console.error(USAGE);
  process.exit(2);
}

// The standard's templates/claude-settings.json at tag v1.2.0 (commit f5a986be), in its order.
const TEMPLATE_BLOB = 'e70bc02d093c579fbf0fde0ef5a88d4177b264b8';
const TEMPLATE = {
  deny: [
    'Bash(git push * main)', 'Bash(git push * main *)', 'Bash(git push *:main)', 'Bash(git push *:main *)',
    'Bash(git push *refs/heads/main)', 'Bash(git push *refs/heads/main *)',
    'Bash(git push --force *)', 'Bash(git push * --force)', 'Bash(git push * --force *)',
    'Bash(git push -f *)', 'Bash(git push * -f)', 'Bash(git push * -f *)',
    'Bash(git push --force-with-lease *)', 'Bash(git push * --force-with-lease)',
    'Bash(git push * --force-with-lease *)', 'Bash(git push --force-with-lease=*)',
    'Bash(git push * --force-with-lease=*)', 'Bash(git push * +*)',
    'Bash(git push --mirror *)', 'Bash(git push * --mirror)', 'Bash(git push * --mirror *)',
    'Bash(git push --no-verify *)', 'Bash(git push * --no-verify)', 'Bash(git push * --no-verify *)',
    'Bash(git commit --no-verify *)', 'Bash(git commit * --no-verify)', 'Bash(git commit * --no-verify *)',
    'Bash(git commit -n *)',
    'Read(.env)', 'Read(.env.*)', 'Read(!.env.example)',
    'Read(//**/*.jks)', 'Read(//**/*.keystore)', 'Read(//**/*.p12)', 'Read(//**/*.pfx)',
    'Read(//**/*.p8)', 'Read(//**/*.mobileprovision)',
    'Edit(.agents/skills/**)', 'Edit(.claude/skills/speckit-*/**)',
  ],
  ask: ['Bash(gh pr merge *)', 'Edit(.specify/memory/constitution.md)'],
};

// Design D4: the project's own rules. A command listed here is denied in Bash and in PowerShell.
const SERVER_STARTS = [
  'npm start', 'npm start *', 'npm run start', 'npm run start *',
  'npm run dev', 'npm run dev *', 'node server.js', 'node server.js *',
  // The review of task 6.4: the usual variants.
  'npm restart', 'npm restart *', 'npm run-script *', 'npm * start', 'npm * start *',
  'npm * dev', 'npm * dev *', 'node *server.js', 'node *server.js *', 'node server', 'node server *',
];
const GROUPED_FORCE = [
  'git push -fu *', 'git push * -fu', 'git push * -fu *',
  'git push -uf *', 'git push * -uf', 'git push * -uf *',
];
const DEPLOYED_SITE_API = ['*juliangarcia-portfolio.com/api*', '*onrender.com/api*'];
const KEY_EXTENSIONS = ['jks', 'keystore', 'p12', 'pfx', 'p8', 'mobileprovision'];
const ENV_FILES = ['*.env', '*.env *', '*.env.local*', '*.env.development*', '*.env.production*'];
/** @param {string[]} commands @returns {string[]} each command's Bash rule and its PowerShell twin */
const inBothShells = (commands) => commands.flatMap((command) => [`Bash(${command})`, `PowerShell(${command})`]);
const PROJECT = {
  deny: [
    'Edit(.door-standard/**)',
    'Edit(**/.agents/skills/**)',
    'WebFetch(domain:juliangarcia-portfolio.com)', 'WebFetch(domain:*.juliangarcia-portfolio.com)',
    'WebFetch(domain:*.onrender.com)',
    ...inBothShells(SERVER_STARTS),
    ...inBothShells(GROUPED_FORCE),
    ...inBothShells(DEPLOYED_SITE_API),
    ...KEY_EXTENSIONS.map((extension) => `PowerShell(Get-Content *.${extension}*)`),
    ...KEY_EXTENSIONS.map((extension) => `PowerShell(Select-String *.${extension}*)`),
    ...ENV_FILES.map((pattern) => `PowerShell(Select-String ${pattern})`),
  ],
  ask: ['PowerShell(gh pr merge *)'],
};
const COUNTS = { deny: 223, ask: 3 };
const RULE_SHAPE = /^[A-Za-z]+\(.+\)$/;
const LISTS = /** @type {const} */ (['deny', 'ask']);

/** @type {{ name: string, problems: string[] }[]} */
const results = [];
const notes = [`base ${baseRef} is ${base}`];
/** @param {string} name @param {() => string[]} run */
const check = (name, run) => results.push({ name, problems: run() });

/** @param {Buffer} bytes @returns {string} the git blob hash of the bytes */
const blobHash = (bytes) =>
  crypto.createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');

/** @param {unknown} permissions @returns {{ deny: string[], ask: string[] }} */
const listsOf = (permissions) => {
  const source = permissions !== null && typeof permissions === 'object' ? permissions : {};
  const pick = (/** @type {string} */ key) => (Array.isArray(source[key]) ? source[key] : []);
  return { deny: pick('deny'), ask: pick('ask') };
};

/** @param {string[]} expected @param {string[]} actual @param {string} label @returns {string[]} */
const missingFrom = (expected, actual, label) =>
  expected.filter((rule) => !actual.includes(rule)).map((rule) => `${label} lacks ${rule}`);

let fileBytes;
let settings;
try {
  fileBytes = fs.readFileSync(path.join(repo, ...SETTINGS.split('/')));
  settings = JSON.parse(fileBytes.toString('utf8'));
} catch (error) {
  console.log(`FAIL parse: ${error.message}`);
  process.exit(1);
}
if (settings === null || typeof settings !== 'object' || Array.isArray(settings)) {
  console.log('FAIL parse: the file does not hold a JSON object');
  process.exit(1);
}
const current = listsOf(settings.permissions);

check('parse and shape', () => {
  const problems = [];
  const permissions = settings.permissions;
  if (permissions === null || typeof permissions !== 'object') return ['permissions is not an object'];
  for (const list of LISTS) {
    if (!Array.isArray(permissions[list])) problems.push(`permissions.${list} is not a list`);
    else for (const rule of permissions[list]) {
      if (typeof rule !== 'string' || !RULE_SHAPE.test(rule)) problems.push(`malformed ${list} rule ${JSON.stringify(rule)}`);
    }
  }
  return problems;
});

check('working tree equals the index', () => {
  let indexed;
  try {
    indexed = gitBytes(['cat-file', 'blob', `:${SETTINGS}`]);
  } catch {
    return [`${SETTINGS} is not in the index`];
  }
  return indexed.equals(fileBytes) ? [] : [`${SETTINGS} differs from the index`];
});

check('template rules', () => {
  const problems = [];
  const copyPath = path.join(repo, '.door-standard', 'templates', 'claude-settings.json');
  if (!fs.existsSync(copyPath)) {
    notes.push('the standard\'s copy is absent; the template lists written in this script were used');
  } else {
    const bytes = fs.readFileSync(copyPath);
    const hash = blobHash(bytes);
    if (hash !== TEMPLATE_BLOB) {
      notes.push(`the standard's copy was not read: its blob hash ${hash} is not the tag's ${TEMPLATE_BLOB}`);
    } else {
      const copy = listsOf(JSON.parse(bytes.toString('utf8')).permissions);
      for (const list of LISTS) {
        if (JSON.stringify(copy[list]) !== JSON.stringify(TEMPLATE[list])) {
          problems.push(`the ${list} list written in this script differs from the tag's template`);
        }
      }
      notes.push(`the standard's copy was read: its blob hash is the tag's (${TEMPLATE_BLOB})`);
    }
  }
  for (const list of LISTS) problems.push(...missingFrom(TEMPLATE[list], current[list], list));
  return problems;
});

check(`previous rules kept (${base})`, () => {
  let previous;
  try {
    previous = listsOf(JSON.parse(gitBytes(['show', `${base}:${SETTINGS}`]).toString('utf8')).permissions);
  } catch (error) {
    return [`cannot read ${base}:${SETTINGS} (${String(error.message).split('\n')[0]})`];
  }
  return LISTS.flatMap((list) => missingFrom(previous[list], current[list], list));
});

check('PowerShell twins', () => LISTS.flatMap((list) => current[list]
  .map((rule) => /^Bash\((.*)\)$/.exec(rule))
  .filter((match) => match !== null && !current[list].includes(`PowerShell(${match[1]})`))
  .map((match) => `${list}: ${match[0]} has no PowerShell twin`)));

check('no repeated rule', () => LISTS.flatMap((list) => current[list]
  .filter((rule, index) => current[list].indexOf(rule) !== index)
  .map((rule) => `${list} repeats ${rule}`)));

check('Read(!.env.example) after Read(.env.*)', () => {
  const pattern = current.deny.indexOf('Read(.env.*)');
  const exception = current.deny.indexOf('Read(!.env.example)');
  return pattern !== -1 && exception > pattern ? [] : [`positions ${pattern} and ${exception}`];
});

check('project rules of design D4', () => LISTS.flatMap((list) => missingFrom(PROJECT[list], current[list], list)));

check(`counts (${COUNTS.deny} deny, ${COUNTS.ask} ask)`, () => LISTS
  .filter((list) => current[list].length !== COUNTS[list])
  .map((list) => `${list} holds ${current[list].length}, expected ${COUNTS[list]}`));

for (const note of notes) console.log(`note ${note}`);
for (const { name, problems } of results) {
  if (problems.length === 0) console.log(`ok   ${name}`);
  for (const problem of problems) console.log(`FAIL ${name}: ${problem}`);
}
const failed = results.filter((result) => result.problems.length > 0).length;
console.log(`settings-check: ${results.length} checks, ${failed} failed; deny ${current.deny.length}, ask ${current.ask.length}`);
process.exit(failed === 0 ? 0 : 1);
