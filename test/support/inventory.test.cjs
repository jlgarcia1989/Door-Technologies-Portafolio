'use strict';
// Tooling tests of the inventory (design D3, "Inventory"): the collector of the files that the
// pages reference, ported from the endpoint check of cleanup-unused-files. Each test builds a
// small git repository in a temporary folder, because the collector reads only what git tracks.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { collectInventory } = require('./inventory.cjs');
const { makeRepository: makeFixtureRepository } = require('./fixture-repository.cjs');
const { SITE_ORIGIN } = require('./request-helper.cjs');
const { withEnvironment } = require('./with-environment.cjs');

const NO_OWNED = Object.freeze({ knownMissing: {}, notUrls: {}, runtimeReferences: {} });
const CASE_NOTE = ", and Render's file system is case-sensitive";

/**
 * @param {import('node:test').TestContext} t
 * @param {Record<string, string>} files repository path -> text
 * @returns {string} the root of a fixture repository that holds the files
 */
const makeRepository = (t, files) => makeFixtureRepository(t, files, 'inventory-');

/** @returns {Record<string, string>} a small site with one reference in each form */
function baseSite() {
  return {
    'index.html': [
      '<!DOCTYPE html>',
      `<link rel="canonical" href="${SITE_ORIGIN}/index.html">`,
      '<link rel="stylesheet" href="css/site.css?v=2">',
      '<a href="about.html#team">About</a>',
      '<img src="assets/logo.png" alt="">',
      '<script type="module" src="js/main.js"></script>',
      '',
    ].join('\n'),
    'about.html': '<!DOCTYPE html>\n<p>About</p>\n',
    'components/header.html': '<a href="index.html">Home</a>\n',
    'css/site.css': "@import 'parts.css';\nbody { background: url('../assets/bg.png'); }\n",
    'css/parts.css': 'p { margin: 0; }\n',
    'js/main.js': "import { greet } from './util.js';\nfetch('components/header.html');\ngreet();\n",
    'js/util.js': 'export function greet() {}\n',
    'assets/logo.png': 'not really a picture',
    'assets/bg.png': 'not really a picture',
  };
}

/** The inventory of baseSite(), every path with its file and sources. */
const BASE_SITE_FILES = [
  { sitePath: '/', file: 'index.html', sources: ['the site root'] },
  { sitePath: '/about.html', file: 'about.html', sources: ['a page of the site', 'index.html (href)'] },
  { sitePath: '/assets/bg.png', file: 'assets/bg.png', sources: ['css/site.css (url)'] },
  { sitePath: '/assets/logo.png', file: 'assets/logo.png', sources: ['index.html (src)'] },
  { sitePath: '/components/header.html', file: 'components/header.html', sources: ['js/main.js (script string)'] },
  { sitePath: '/css/parts.css', file: 'css/parts.css', sources: ['css/site.css (@import)'] },
  { sitePath: '/css/site.css', file: 'css/site.css', sources: ['index.html (href)'] },
  {
    sitePath: '/index.html',
    file: 'index.html',
    sources: ['a page of the site', 'components/header.html (href)', 'index.html (href)'],
  },
  { sitePath: '/js/main.js', file: 'js/main.js', sources: ['index.html (src)'] },
  { sitePath: '/js/util.js', file: 'js/util.js', sources: ['js/main.js (import)'] },
];

/**
 * @param {{ files: { sitePath: string, sources: string[] }[] }} inventory
 * @returns {Record<string, string[]>} site path -> its sources
 */
function sourcesBySitePath(inventory) {
  return Object.fromEntries(inventory.files.map((entry) => [entry.sitePath, entry.sources]));
}

test('the inventory lists every page and every file that a reference in each form names', (t) => {
  const inventory = collectInventory({ repoRoot: makeRepository(t, baseSite()), owned: NO_OWNED });
  assert.deepEqual(inventory.problems, []);
  assert.deepEqual(inventory.files, BASE_SITE_FILES);
  assert.deepEqual(inventory.knownMissing, []);
  assert.deepEqual(inventory.notUrls, []);
  assert.deepEqual(inventory.dynamic, []);
});

test('a page also names files in srcset, content, poster, data-src, inline styles and inline scripts', (t) => {
  const files = baseSite();
  files['about.html'] = [
    '<img srcset="assets/a.png 1x, assets/b.png 2x," alt="">',
    `<meta property="og:image" content="${SITE_ORIGIN}/assets/og.png">`,
    `<meta property="og:url" content="${SITE_ORIGIN}/about.html">`,
    '<meta name="description" content="Plain words, not a file">',
    `<link rel="alternate" href="${SITE_ORIGIN}">`,
    '<video poster="assets/poster.png"></video>',
    '<img data-src="assets/lazy.png" alt="">',
    '<IMG SRC="assets/upper.png" ALT="">',
    '<img src="assets/my%20photo.png" alt="">',
    '<div style="background: url(assets/inline.png)"></div>',
    "<script type=\"module\">import './js/inline.js'; const guide = 'docs/guide.pdf';</script>",
    '',
  ].join('\n');
  for (const file of [
    'assets/a.png',
    'assets/b.png',
    'assets/og.png',
    'assets/poster.png',
    'assets/lazy.png',
    'assets/upper.png',
    'assets/my photo.png',
    'assets/inline.png',
    'js/inline.js',
    'docs/guide.pdf',
  ]) {
    files[file] = 'content';
  }
  const inventory = collectInventory({ repoRoot: makeRepository(t, files), owned: NO_OWNED });
  assert.deepEqual(inventory.problems, []);
  const sources = sourcesBySitePath(inventory);
  assert.deepEqual(sources['/'], ['about.html (href)', 'the site root']);
  assert.deepEqual(sources['/assets/upper.png'], ['about.html (src)']);
  assert.deepEqual(sources['/assets/my photo.png'], ['about.html (src)']);
  assert.deepEqual(sources['/assets/a.png'], ['about.html (srcset)']);
  assert.deepEqual(sources['/assets/b.png'], ['about.html (srcset)']);
  assert.deepEqual(sources['/assets/og.png'], ['about.html (content)']);
  assert.deepEqual(sources['/about.html'], ['a page of the site', 'about.html (content)', 'index.html (href)']);
  assert.deepEqual(sources['/assets/poster.png'], ['about.html (poster)']);
  assert.deepEqual(sources['/assets/lazy.png'], ['about.html (data-src)']);
  assert.deepEqual(sources['/assets/inline.png'], ['about.html (url)']);
  assert.deepEqual(sources['/js/inline.js'], ['about.html (inline import)']);
  assert.deepEqual(sources['/docs/guide.pdf'], ['about.html (inline script string)']);
});

test('a stylesheet and an inline style name a file with quotes or without them, whatever the spaces', (t) => {
  const files = baseSite();
  files['css/parts.css'] = [
    'a { background: url(../assets/bare.png); }',
    'b { background: URL( ../assets/bare-spaced.png ); }',
    'c { background: url( "../assets/double.png" ); }',
    "d { background: url(\n  '  ../assets/single.png '\n); }",
    '@IMPORT "more.css"; @import url("url.css");',
    "e { background: url('../assets/nothing-1.png); }",
    'f { background: url("../assets/nothing-2.png\'); }',
    'g { background: url() url( ) url(""); }',
    '',
  ].join('\n');
  files['about.html'] = '<div style="background: url( assets/bare-inline.png ), url(\'assets/single-inline.png\')"></div>\n';
  const named = {
    'assets/bare.png': 'css/parts.css (url)',
    'assets/bare-spaced.png': 'css/parts.css (url)',
    'assets/double.png': 'css/parts.css (url)',
    'assets/single.png': 'css/parts.css (url)',
    'css/more.css': 'css/parts.css (@import)',
    'css/url.css': 'css/parts.css (url)',
    'assets/bare-inline.png': 'about.html (url)',
    'assets/single-inline.png': 'about.html (url)',
  };
  for (const file of Object.keys(named)) {
    files[file] = 'content';
  }
  const inventory = collectInventory({ repoRoot: makeRepository(t, files), owned: NO_OWNED });
  assert.deepEqual(inventory.problems, []);
  const sources = sourcesBySitePath(inventory);
  for (const [file, source] of Object.entries(named)) {
    assert.deepEqual(sources[`/${file}`], [source], file);
  }
});

test('outside URLs, look-alike origins, other schemes and fragments name no file', (t) => {
  const files = baseSite();
  files['about.html'] = [
    '<a href="https://example.org/page.html">x</a>',
    `<a href="${SITE_ORIGIN}.example.org/page.html">x</a>`,
    '<script src="//cdn.example.org/lib.js"></script>',
    '<img src="\\\\cdn.example.org\\logo.png" alt="">',
    '<a href="mailto:someone@example.org">x</a>',
    '<a href="tel:+5700000000">x</a>',
    '<a href="#top">x</a>',
    '<a href="javascript:void(0)">x</a>',
    '<img src="data:image/png;base64,AAAA" alt="">',
    '<img src="blob:https://example.org/1" alt="">',
    "<script>const api = 'https://example.org/data.json'; const item = `https://example.org/${id}.json`;</script>",
    '',
  ].join('\n');
  const inventory = collectInventory({ repoRoot: makeRepository(t, files), owned: NO_OWNED });
  assert.deepEqual(inventory.problems, []);
  assert.deepEqual(inventory.files, BASE_SITE_FILES);
  assert.deepEqual(inventory.dynamic, []);
});

test('the sitemap and the crawler rules are files of the site, and name its pages', (t) => {
  const files = baseSite();
  files['sitemap.xml'] = `<urlset><url><loc>${SITE_ORIGIN}/about.html</loc></url></urlset>\n`;
  files['robots.txt'] = `User-agent: *\nSitemap: ${SITE_ORIGIN}/sitemap.xml\n`;
  const inventory = collectInventory({ repoRoot: makeRepository(t, files), owned: NO_OWNED });
  assert.deepEqual(inventory.problems, []);
  const sources = sourcesBySitePath(inventory);
  assert.deepEqual(sources['/robots.txt'], ['a root file of the site']);
  assert.deepEqual(sources['/sitemap.xml'], ['a root file of the site', 'robots.txt (Sitemap)']);
  assert.deepEqual(sources['/about.html'], ['a page of the site', 'index.html (href)', 'sitemap.xml (loc)']);
});

test('fragments and file names in scripts resolve against the site root, imports against their module', (t) => {
  const files = baseSite();
  files['components/footer.html'] = '<a href="about.html">About</a>\n';
  files['js/services/mail.js'] = "import { greet } from '../util.js';\nconst page = 'about.html?from=mail';\n";
  const inventory = collectInventory({ repoRoot: makeRepository(t, files), owned: NO_OWNED });
  assert.deepEqual(inventory.problems, []);
  const sources = sourcesBySitePath(inventory);
  assert.deepEqual(sources['/about.html'], [
    'a page of the site',
    'components/footer.html (href)',
    'index.html (href)',
    'js/services/mail.js (script string)',
  ]);
  assert.deepEqual(sources['/js/util.js'], ['js/main.js (import)', 'js/services/mail.js (import)']);
});

test('a reference counts only with the letter case that git tracks', (t) => {
  const files = baseSite();
  files['index.html'] = files['index.html'].replace('assets/logo.png', 'assets/Logo.png');
  const inventory = collectInventory({ repoRoot: makeRepository(t, files), owned: NO_OWNED });
  assert.deepEqual(inventory.problems, [
    `reference not tracked: /assets/Logo.png <- index.html (src); git tracks it only as assets/logo.png${CASE_NOTE}`,
  ]);
  assert.equal(sourcesBySitePath(inventory)['/assets/Logo.png'], undefined);
});

test('a reference to a file that git does not track fails, even when the file is on disk', (t) => {
  const files = baseSite();
  files['index.html'] += '<img src="assets/missing.png" alt="">\n<img src="assets/untracked.png" alt="">\n';
  files['css/site.css'] += "p { background: url('../assets/missing.png'); }\n";
  const repoRoot = makeRepository(t, files);
  fs.writeFileSync(path.join(repoRoot, 'assets', 'untracked.png'), 'on disk, never added');
  fs.writeFileSync(path.join(repoRoot, 'draft.html'), '<img src="assets/nowhere.png" alt="">\n');
  const inventory = collectInventory({ repoRoot, owned: NO_OWNED });
  assert.deepEqual(inventory.problems, [
    'reference not tracked: /assets/missing.png <- css/site.css (url); index.html (src)',
    'reference not tracked: /assets/untracked.png <- index.html (src)',
  ]);
  assert.deepEqual(inventory.files, BASE_SITE_FILES);
});

test('a known missing file passes, recorded with its owner, and is not requested', (t) => {
  const files = baseSite();
  files['index.html'] += '<img src="assets/z-missing.png" alt="">\n<img src="assets/missing.png" alt="">\n';
  const owned = {
    ...NO_OWNED,
    knownMissing: { '/assets/missing.png': 'content-and-accessibility-fixes', '/assets/z-missing.png': 'another-change' },
  };
  const inventory = collectInventory({ repoRoot: makeRepository(t, files), owned });
  assert.deepEqual(inventory.problems, []);
  assert.deepEqual(inventory.knownMissing, [
    { sitePath: '/assets/missing.png', owner: 'content-and-accessibility-fixes', sources: ['index.html (src)'] },
    { sitePath: '/assets/z-missing.png', owner: 'another-change', sources: ['index.html (src)'] },
  ]);
  assert.equal(sourcesBySitePath(inventory)['/assets/missing.png'], undefined);
});

test('a knownMissing entry goes stale once nothing references it, or once git tracks it', (t) => {
  const owned = { ...NO_OWNED, knownMissing: { '/assets/gone.png': 'owner-a', '/assets/logo.png': 'owner-b' } };
  const inventory = collectInventory({ repoRoot: makeRepository(t, baseSite()), owned });
  assert.deepEqual(inventory.problems, [
    'stale knownMissing entry /assets/gone.png (owner-a): nothing references it any more',
    'stale knownMissing entry /assets/logo.png (owner-b): git tracks it now',
  ]);
});

test('a file name in a script that git does not track fails, unless notUrls says why it is no URL', (t) => {
  const files = baseSite();
  files['js/main.js'] += "const again = 'report.PDF';\nconst download = 'Report.pdf';\n";
  files['report.pdf'] = 'tracked in lower case';
  const repoRoot = makeRepository(t, files);
  assert.deepEqual(collectInventory({ repoRoot, owned: NO_OWNED }).problems, [
    'script file name not tracked: /Report.pdf <- js/main.js (script string); git tracks it only as report.pdf' + CASE_NOTE,
    'script file name not tracked: /report.PDF <- js/main.js (script string); git tracks it only as report.pdf' + CASE_NOTE,
  ]);
  const owned = {
    ...NO_OWNED,
    notUrls: { '/Report.pdf': 'a download file name for html2pdf', '/report.PDF': 'another download file name' },
  };
  const inventory = collectInventory({ repoRoot, owned });
  assert.deepEqual(inventory.problems, []);
  assert.deepEqual(inventory.notUrls, [
    { sitePath: '/Report.pdf', owner: 'a download file name for html2pdf', sources: ['js/main.js (script string)'] },
    { sitePath: '/report.PDF', owner: 'another download file name', sources: ['js/main.js (script string)'] },
  ]);
});

test('a notUrls entry goes stale once no script names it, or once git tracks it', (t) => {
  const files = baseSite();
  files['js/main.js'] += "const download = 'Report.pdf';\n";
  files['Report.pdf'] = 'now tracked';
  const owned = { ...NO_OWNED, notUrls: { '/Old.pdf': 'reason-a', '/Report.pdf': 'reason-b' } };
  const inventory = collectInventory({ repoRoot: makeRepository(t, files), owned });
  assert.deepEqual(inventory.problems, [
    'stale notUrls entry /Old.pdf (reason-a): no script names it any more',
    'stale notUrls entry /Report.pdf (reason-b): git tracks it now',
  ]);
  assert.deepEqual(sourcesBySitePath(inventory)['/Report.pdf'], ['js/main.js (script string)']);
});

test('a run-time reference that the scan cannot see is requested, and its template is recorded', (t) => {
  const files = baseSite();
  files['js/main.js'] += 'const zone = `${zone}/zone.html`;\nconst late = `${base}/late.html`;\nconst again = `${base}/late.html`;\n';
  files['components/late.html'] = '<p>Late</p>\n';
  const owned = { ...NO_OWNED, runtimeReferences: { '/components/late.html': 'ci-pipeline' } };
  const inventory = collectInventory({ repoRoot: makeRepository(t, files), owned });
  assert.deepEqual(inventory.problems, []);
  assert.deepEqual(sourcesBySitePath(inventory)['/components/late.html'], ['a run-time reference, owned by ci-pipeline']);
  assert.deepEqual(inventory.dynamic, [
    'js/main.js (script string): ${base}/late.html',
    'js/main.js (script string): ${zone}/zone.html',
  ]);
});

test('a run-time reference fails unless git tracks it with that letter case, and goes stale once the inventory requests it', (t) => {
  const owned = {
    ...NO_OWNED,
    runtimeReferences: {
      '/about.html': 'owner-a',
      '/components/Header.html': 'owner-b',
      '/components/none.html': 'owner-c',
      '/js/util.js': 'owner-d',
    },
  };
  const inventory = collectInventory({ repoRoot: makeRepository(t, baseSite()), owned });
  assert.deepEqual(inventory.problems, [
    `run-time reference not tracked: /components/Header.html (owner-b); git tracks it only as components/header.html${CASE_NOTE}`,
    'run-time reference not tracked: /components/none.html (owner-c)',
    'stale runtimeReferences entry /about.html (owner-a): the inventory already requests it',
    'stale runtimeReferences entry /js/util.js (owner-d): the inventory already requests it',
  ]);
});

test('a reference that cannot be read fails, and names its source', (t) => {
  const files = baseSite();
  files['index.html'] += '<img src="assets/%E0%A4%A.png" alt="">\n<img src="assets/%E0%A4%A.png" alt="">\n';
  const inventory = collectInventory({ repoRoot: makeRepository(t, files), owned: NO_OWNED });
  assert.deepEqual(inventory.problems, ['cannot read the reference assets/%E0%A4%A.png <- index.html (src)']);
});

test('a site without a tracked index.html fails, because / would have nothing to serve', (t) => {
  const inventory = collectInventory({ repoRoot: makeRepository(t, { 'about.html': '<p>About</p>\n' }), owned: NO_OWNED });
  assert.deepEqual(inventory.problems, ['index.html is not tracked, so / has nothing to serve']);
  assert.deepEqual(inventory.files, [{ sitePath: '/about.html', file: 'about.html', sources: ['a page of the site'] }]);
});

test('the inventory is that of the given root, also when the environment names another repository, as in a hook', async (t) => {
  const repoRoot = makeRepository(t, baseSite());
  const gitFolder = path.join(makeRepository(t, { 'index.html': '<p>Another site</p>\n' }), '.git');
  await withEnvironment({ GIT_DIR: gitFolder, GIT_INDEX_FILE: path.join(gitFolder, 'index') }, () => {
    assert.deepEqual(collectInventory({ repoRoot, owned: NO_OWNED }).files, BASE_SITE_FILES);
  });
});

test('the collector refuses a root that is not the top level of a git work tree', (t) => {
  assert.throws(() => collectInventory({ repoRoot: 'relative/folder', owned: NO_OWNED }), /absolute path/);
  const repoRoot = makeRepository(t, baseSite());
  assert.throws(() => collectInventory({ repoRoot: path.join(repoRoot, 'css'), owned: NO_OWNED }), /is not the top level of a git work tree/);
  const emptyFolder = fs.mkdtempSync(path.join(os.tmpdir(), 'not-a-repository-'));
  t.after(() => fs.rmSync(emptyFolder, { recursive: true, force: true }));
  // A folder above the temporary folder could be a work tree on some machine, so either refusal holds.
  assert.throws(() => collectInventory({ repoRoot: emptyFolder, owned: NO_OWNED }), /is not a git work tree|is not the top level/);
});

test('the collector refuses owned lists that are missing, unknown or malformed', (t) => {
  const repoRoot = makeRepository(t, baseSite());
  /** @type {[unknown, RegExp][]} */
  const cases = [
    [undefined, /the owned lists must be an object/],
    [[], /the owned lists must be an object/],
    [{ knownMissing: {}, notUrls: {} }, /runtimeReferences must be an object/],
    [{ ...NO_OWNED, extra: {} }, /unknown owned list extra/],
    [{ ...NO_OWNED, knownMissing: [] }, /knownMissing must be an object/],
    [{ ...NO_OWNED, knownMissing: null }, /knownMissing must be an object/],
    [{ ...NO_OWNED, notUrls: { 'Report.pdf': 'reason' } }, /notUrls: Report\.pdf is not a site path/],
    [{ ...NO_OWNED, runtimeReferences: { '/late.html': ' ' } }, /runtimeReferences: \/late\.html needs its owner/],
    [{ ...NO_OWNED, runtimeReferences: { '/late.html': 7 } }, /runtimeReferences: \/late\.html needs its owner/],
  ];
  for (const [owned, pattern] of cases) {
    assert.throws(() => collectInventory({ repoRoot, owned: /** @type {any} */ (owned) }), pattern, String(pattern));
  }
});
