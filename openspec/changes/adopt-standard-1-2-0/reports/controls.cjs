// Usage: node controls.cjs <repository root> <base ref> <work folder outside the repository>
// The controls of the check scripts of the OpenSpec change adopt-standard-1-2-0 (task 6.2). Each
// control builds an input in a new fixture repository inside <work folder>, runs one check script of
// this folder on it, and expects a given exit code and output line. Most inputs are bad, because a
// check that passes a bad input proves nothing; a few are good, to show that the check is not stuck.
// This script fails when any control behaves otherwise.
// <base ref> is the commit this change started its work from (48dcef0); its .claude/settings.json and
// its hook are the previous versions. The fixtures are made with git init, git add, git write-tree and
// git update-index only: no commit. Nothing here starts the server, sends a request or writes inside
// the repository, and the fixtures are deleted at the end.
'use strict';
const { execFileSync, spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const [repoArg, baseRef, workArg] = process.argv.slice(2);
if (!repoArg || !baseRef || !workArg) {
  console.error('usage: node controls.cjs <repository root> <base ref> <work folder outside the repository>');
  process.exit(2);
}
const repo = path.resolve(repoArg);
const work = path.resolve(workArg);
/**
 * @param {string} target an absolute path, which may not exist yet
 * @returns {string} its real path: the nearest existing ancestor resolved, links and letter case
 *   included, joined with the parts that do not exist yet
 */
const realPath = (target) => {
  const missing = [];
  let current = target;
  while (!fs.existsSync(current) && path.dirname(current) !== current) {
    missing.unshift(path.basename(current));
    current = path.dirname(current);
  }
  return path.join(fs.realpathSync.native(current), ...missing);
};
// The guard runs before anything is created. path.relative compares Windows paths without regard to
// letter case, and the real paths resolve links, so no spelling of a folder inside the repository passes.
const relativeToRepo = path.relative(realPath(repo), realPath(work));
const outside = relativeToRepo === '..' || relativeToRepo.startsWith(`..${path.sep}`) || path.isAbsolute(relativeToRepo);
if (!outside) {
  console.error('the work folder must be outside the repository');
  process.exit(2);
}
fs.mkdirSync(work, { recursive: true });
const root = fs.mkdtempSync(path.join(work, 'adopt-controls-'));
const EMPTY_TREE = '4b825dc642cb6eb9a060e54bf8d69288fbee4904';
// Every git process started from here, the check scripts' included, ignores the machine's global
// ignore file (the path below does not exist) and starts no file-system monitor, so the results do
// not depend on the machine's git configuration and no process outlives this script.
process.env.GIT_CONFIG_COUNT = '2';
process.env.GIT_CONFIG_KEY_0 = 'core.excludesFile';
process.env.GIT_CONFIG_VALUE_0 = path.join(root, 'no-global-ignore-file');
process.env.GIT_CONFIG_KEY_1 = 'core.fsmonitor';
process.env.GIT_CONFIG_VALUE_1 = 'false';

/** @param {string} cwd @param {string[]} args @param {string} [input] @returns {string} */
const git = (cwd, args, input) => execFileSync('git', args, {
  cwd, encoding: 'utf8', input, maxBuffer: 1 << 26, stdio: ['pipe', 'pipe', 'pipe'],
});
/** @param {string} file @param {string | Buffer} data */
const write = (file, data) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, data);
};
let fixtures = 0;
/** @param {Record<string, string | Buffer>} files @returns {string} a new repository with the files staged */
const fixture = (files) => {
  fixtures += 1;
  const dir = path.join(root, `f${fixtures}`);
  for (const [file, data] of Object.entries(files)) write(path.join(dir, file), data);
  git(dir, ['init', '-q']);
  git(dir, ['-c', 'core.autocrlf=false', 'add', '--all', '--force', '--', '.']);
  return dir;
};
/** @param {string} dir @param {string} file @param {string | Buffer} data */
const stage = (dir, file, data) => {
  write(path.join(dir, file), data);
  git(dir, ['-c', 'core.autocrlf=false', 'add', '--force', '--', file]);
};
/** @param {string} dir @param {string} file */
const unstage = (dir, file) => git(dir, ['rm', '-q', '--cached', '--', file]);

/** @type {{ name: string, ok: boolean, detail: string }[]} */
const results = [];
/**
 * Runs one check script of this folder and compares its exit code and output.
 * @param {string} name @param {string} script @param {string[]} args
 * @param {number} exit the expected exit code @param {RegExp} pattern a line the output must hold
 */
const control = (name, script, args, exit, pattern) => {
  const run = spawnSync(process.execPath, [path.join(__dirname, script), ...args], { cwd: repo, encoding: 'utf8' });
  const output = `${run.stdout ?? ''}${run.stderr ?? ''}`;
  const ok = run.status === exit && pattern.test(output);
  results.push({ name, ok, detail: ok ? '' : `expected exit ${exit} and ${pattern}, got exit ${run.status}` });
};

try {
  // settings-check.cjs (task 3.1): the previous version comes from a tree object of the fixture.
  const previous = git(repo, ['show', `${baseRef}:.claude/settings.json`]);
  const current = fs.readFileSync(path.join(repo, '.claude', 'settings.json'), 'utf8');
  const settingsDir = fixture({ '.claude/settings.json': previous });
  const baseTree = git(settingsDir, ['write-tree']).trim();
  const settingsFile = path.join(settingsDir, '.claude', 'settings.json');
  /** @param {(lists: { deny: string[], ask: string[] }) => void} edit @returns {string} */
  const edited = (edit) => {
    const parsed = JSON.parse(current);
    edit(parsed.permissions);
    return `${JSON.stringify(parsed, null, 2)}\n`;
  };
  /** @param {string[]} list @param {string[]} rules @returns {string[]} */
  const without = (list, rules) => list.filter((rule) => !rules.includes(rule));
  // Each input is staged, because the check also requires the working tree to equal the index.
  const settings = (name, text, exit, pattern, ref = baseTree) => {
    stage(settingsDir, '.claude/settings.json', text);
    control(`settings: ${name}`, 'settings-check.cjs', [settingsDir, '--base', ref], exit, pattern);
  };
  settings('the current file passes', current, 0, /settings-check: 9 checks, 0 failed; deny 223, ask 3/);
  settings('the base it compared with is printed', current, 0, new RegExp(`note base ${baseTree} is ${baseTree}`));
  settings('a file that is not JSON', current.slice(0, 100), 1, /FAIL parse:/);
  stage(settingsDir, '.claude/settings.json', current);
  write(settingsFile, `${current}\n`);
  control('settings: a working tree that differs from the index', 'settings-check.cjs', [settingsDir, '--base', baseTree],
    1, /FAIL working tree equals the index: \.claude\/settings\.json differs from the index/);
  control('settings: no --base', 'settings-check.cjs', [settingsDir], 2, /usage: node settings-check\.cjs <repository root> --base <ref>/);
  control('settings: a base that names nothing', 'settings-check.cjs', [settingsDir, '--base', 'no-such-ref'], 2, /--base no-such-ref names no object/);
  settings('a template rule missing', edited((p) => { p.deny = without(p.deny, ['Bash(git push * --mirror)', 'PowerShell(git push * --mirror)']); }),
    1, /FAIL template rules: deny lacks Bash\(git push \* --mirror\)/);
  settings('a template ask rule missing', edited((p) => { p.ask = without(p.ask, ['Edit(.specify/memory/constitution.md)']); }),
    1, /FAIL template rules: ask lacks Edit\(\.specify\/memory\/constitution\.md\)/);
  settings('a previous rule missing', edited((p) => { p.deny = without(p.deny, ['Bash(git clean *)', 'PowerShell(git clean *)']); }),
    1, /FAIL previous rules kept \([0-9a-f]+\): deny lacks Bash\(git clean \*\)/);
  settings('a PowerShell twin missing', edited((p) => { p.deny = without(p.deny, ['PowerShell(npm run dev)']); }),
    1, /FAIL PowerShell twins: deny: Bash\(npm run dev\) has no PowerShell twin/);
  settings('a repeated rule', edited((p) => { p.deny.push('Read(.env)'); }), 1, /FAIL no repeated rule: deny repeats Read\(\.env\)/);
  settings('the .env.example exception before its pattern', edited((p) => {
    const a = p.deny.indexOf('Read(.env.*)');
    const b = p.deny.indexOf('Read(!.env.example)');
    [p.deny[a], p.deny[b]] = [p.deny[b], p.deny[a]];
  }), 1, /FAIL Read\(!\.env\.example\) after Read\(\.env\.\*\)/);
  settings('a project rule missing', edited((p) => { p.deny = without(p.deny, ['Edit(.door-standard/**)']); }),
    1, /FAIL project rules of design D4: deny lacks Edit\(\.door-standard\/\*\*\)/);
  settings('a rule of the review of task 6.4 missing', edited((p) => { p.deny = without(p.deny, ['PowerShell(Select-String *.env)']); }),
    1, /FAIL project rules of design D4: deny lacks PowerShell\(Select-String \*\.env\)/);
  settings('one rule too many', edited((p) => { p.deny.push('Read(extra.txt)'); }), 1, /FAIL counts \(223 deny, 3 ask\): deny holds 224, expected 223/);
  settings('a malformed rule', edited((p) => { p.deny[p.deny.indexOf('Read(.env)')] = 'Read .env'; }),
    1, /FAIL parse and shape: malformed deny rule "Read \.env"/);
  settings('a base without the file', current, 1, /FAIL previous rules kept \(4b825dc[0-9a-f]+\): cannot read/, EMPTY_TREE);
  const copy = path.join(repo, '.door-standard', 'templates', 'claude-settings.json');
  const fixtureCopy = path.join(settingsDir, '.door-standard', 'templates', 'claude-settings.json');
  if (fs.existsSync(copy)) {
    const bytes = fs.readFileSync(copy);
    write(fixtureCopy, bytes);
    settings('the standard\'s copy is read when its hash is the tag\'s', current, 0, /note the standard's copy was read: its blob hash is the tag's/);
    write(fixtureCopy, Buffer.concat([bytes, Buffer.from(' ')]));
    settings('a changed copy of the standard is not read', current, 0, /note the standard's copy was not read: its blob hash [0-9a-f]{40} is not the tag's/);
  } else {
    results.push({ name: 'settings: the standard\'s copy (skipped: no local copy)', ok: true, detail: '' });
  }

  // text-files-check.cjs (task 3.3).
  const textDir = fixture({
    '.gitattributes': '*.png binary\n',
    '.gitignore': 'ignored.txt\n',
    'a.txt': 'ok\n',
    'empty.txt': '',
    'bin.dat': Buffer.from([0, 1, 2]),
    'img.png': 'PNG',
  });
  write(path.join(textDir, 'ignored.txt'), 'an ignored file without a final newline');
  const textFile = path.join(textDir, 'a.txt');
  const text = (name, exit, pattern) => control(`text files: ${name}`, 'text-files-check.cjs', [textDir], exit, pattern);
  text('binary, empty and ignored files pass', 0, /6 files, 4 text, 2 binary, 0 skipped; problems: 0/);
  stage(textDir, 'a.txt', 'ok');
  text('a missing final newline', 1, /FAIL a\.txt: no final newline/);
  stage(textDir, 'a.txt', 'ok\r\n');
  text('a CR byte', 1, /FAIL a\.txt: has a CR byte/);
  stage(textDir, 'a.txt', 'ok\n');
  const untracked = path.join(textDir, 'new.md');
  write(untracked, 'x');
  text('an untracked file that no rule ignores', 1, /FAIL new\.md: no final newline/);
  fs.rmSync(untracked);
  write(textFile, 'ok\nchanged\n');
  text('a tracked file whose working tree differs from the index', 1, /FAIL a\.txt: the working tree differs from the index/);

  // structure-inventory.cjs (task 2.1): a fixture of empty files at the paths of the index.
  const indexPaths = git(repo, ['ls-files', '-z']).split('\0').filter(Boolean);
  const manifestText = git(repo, ['show', ':project-structure.json']);
  /** @param {string} dir @param {(manifest: any) => void} edit */
  const editManifest = (dir, edit) => {
    const manifest = JSON.parse(manifestText);
    edit(manifest);
    stage(dir, 'project-structure.json', `${JSON.stringify(manifest, null, 2)}\n`);
  };
  const inventory = (name, prepare, exit, pattern, final = false) => {
    const dir = fixture(Object.fromEntries(indexPaths.map((file) => [file, file === 'project-structure.json' ? manifestText : ''])));
    prepare(dir);
    control(`inventory: ${name}`, 'structure-inventory.cjs', final ? [dir, '--final'] : [dir], exit, pattern);
  };
  const robots = (manifest) => manifest.exceptions.find((exception) => exception.path === 'robots.txt');
  inventory('the index as it is passes, with --final', () => {}, 0, /problems: 0/, true);
  inventory('an unclassified root entry', (dir) => stage(dir, 'notes.txt', ''), 1, /root entry not classified: notes\.txt/);
  inventory('an unclassified entry of a fixed folder', (dir) => stage(dir, 'scripts/tool.sh', ''), 1, /fixed-folder entry not classified: scripts\/tool\.sh/);
  inventory('an exception whose path is not tracked', (dir) => unstage(dir, 'robots.txt'), 1, /exception path is not tracked: robots\.txt/);
  inventory('an exception without its change', (dir) => editManifest(dir, (m) => { delete robots(m).change; }), 1, /exception robots\.txt: field change missing/);
  inventory('an exception with an empty reason', (dir) => editManifest(dir, (m) => { robots(m).reason = ''; }), 1, /exception robots\.txt: field reason is empty/);
  inventory('an exception whose rule is not a section', (dir) => editManifest(dir, (m) => { robots(m).rule = 'sec 2'; }), 1, /exception robots\.txt: rule is not a section: sec 2/);
  inventory('the expected failures name item 12', () => {}, 0, /item 12: 23 exceptions have empty approval fields/);
  inventory('approval fields that disagree', (dir) => editManifest(dir, (m) => { m.approval.by = 'owner'; }), 1, /the approval's fields disagree: 1 of 3 filled/);
  inventory('an approval that the exceptions lack', (dir) => editManifest(dir, (m) => {
    m.approval = { by: 'owner', on: '2026-12-24', reference: 'pull request' };
  }), 1, /exception robots\.txt: source does not match the manifest's approval state/);
  inventory('an approval date that is not ISO', (dir) => editManifest(dir, (m) => {
    m.approval = { by: 'owner', on: '24/12/2026', reference: 'pull request' };
  }), 1, /approval\.on is not an ISO date: 24\/12\/2026/);
  inventory('a manifest value other than design D3\'s', (dir) => editManifest(dir, (m) => { m.origin = 'new'; }), 1, /origin is not inherited: new/);
  inventory('an app field other than design D3\'s', (dir) => editManifest(dir, (m) => { m.apps[0].layout = 'standard'; }), 1, /app landing: layout is not legacy: standard/);
  inventory('a conditional root entry that the manifest does not allow', (dir) => stage(dir, '.cursor/rules.md', ''),
    1, /root entry not allowed by the manifest: \.cursor \(only when cursor is in agentTools\)/);
  inventory('an unclassified entry of infra', (dir) => stage(dir, 'infra/notes.txt', ''), 1, /fixed-folder entry not classified: infra\/notes\.txt/);
  inventory('a repeated exception', (dir) => editManifest(dir, (m) => { m.exceptions.push({ ...robots(m) }); }), 1, /an exception path repeats/);
  inventory('packages that are not empty', (dir) => editManifest(dir, (m) => { m.packages = [{ name: 'x' }]; }), 1, /packages is not empty/);
  inventory('mappings that are not empty', (dir) => editManifest(dir, (m) => { m.mappings = { 'scripts/dev': 'scripts' }; }), 1, /mappings is not empty/);
  inventory('another version of the standard', (dir) => editManifest(dir, (m) => { m.standard = '1.1.0'; }), 1, /standard is not 1\.2\.0: 1\.1\.0/);
  inventory('a nested .claude folder', (dir) => stage(dir, 'docs/.claude/settings.json', ''), 1, /nested \.claude\/ folder: docs\/\.claude\/settings\.json/);
  inventory('a tracked symbolic link', (dir) => {
    const blob = git(dir, ['hash-object', '-w', '--stdin'], 'target').trim();
    git(dir, ['update-index', '--add', '--cacheinfo', `120000,${blob},docs/standards/link-entry`]);
  }, 1, /tracked symbolic link: docs\/standards\/link-entry/);
  inventory('a mandatory entry missing from every list', (dir) => unstage(dir, 'LICENSE'), 1, /mandatory entry missing, and in no list: LICENSE/);
  inventory('a gap-table entry that exists now', (dir) => stage(dir, '.nvmrc', ''), 1, /gap-table entry is present now; update the table: \.nvmrc/);
  inventory('--final without an entry of this change', (dir) => unstage(dir, '.editorconfig'), 1, /missing although this change adds it: \.editorconfig/, true);

  // hook-cases.cjs (task 3.2).
  const previousHook = path.join(root, 'pre-push-previous');
  write(previousHook, git(repo, ['show', `${baseRef}:scripts/git-hooks/pre-push`]));
  const openHook = path.join(root, 'pre-push-open');
  write(openHook, '#!/bin/sh\nexit 0\n');
  control('hook: the repository\'s hook passes', 'hook-cases.cjs', [path.join(repo, 'scripts', 'git-hooks', 'pre-push')], 0, /hook-cases: 6 pushes, 0 failed/);
  control('hook: the previous hook, which prints no warning', 'hook-cases.cjs', [previousHook], 1, /hook-cases: 6 pushes, 2 failed/);
  control('hook: a hook that blocks nothing', 'hook-cases.cjs', [openHook], 1, /hook-cases: 6 pushes, 5 failed/);
  // The template without its deletion case: only the branch deletion may fail (review of task 6.4).
  const deletionCase = [
    '  # A branch deletion pushes an all-zero SHA and no commit: nothing to check.',
    '  case "$local_sha" in',
    '    *[!0]*) ;;',
    '    *) continue ;;',
    '  esac',
    '',
  ].join('\n');
  const hookText = fs.readFileSync(path.join(repo, 'scripts', 'git-hooks', 'pre-push'), 'utf8');
  const noDeletionCaseName = 'hook: the template without its deletion case';
  if (hookText.includes(deletionCase)) {
    const noDeletionHook = path.join(root, 'pre-push-no-deletion-case');
    write(noDeletionHook, hookText.replace(deletionCase, ''));
    control(noDeletionCaseName, 'hook-cases.cjs', [noDeletionHook], 1, /hook-cases: 6 pushes, 1 failed/);
  } else {
    results.push({ name: noDeletionCaseName, ok: false, detail: 'the hook holds no deletion case to remove' });
  }
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}

console.log('| Control | Result |\n|---|---|');
for (const { name, ok, detail } of results) console.log(`| ${name} | ${ok ? 'ok' : `FAIL: ${detail}`} |`);
const failed = results.filter((result) => !result.ok).length;
console.log(`controls: ${results.length}, failed: ${failed}; fixture folder removed: ${!fs.existsSync(root)}`);
process.exit(failed === 0 ? 0 : 1);
