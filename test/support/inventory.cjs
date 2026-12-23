'use strict';
// The inventory of design D3 of ci-pipeline: the files that the site's pages, fragments,
// modules and stylesheets reference, which the HTTP tests request one by one. Ported from the
// reference collector of the endpoint check of cleanup-unused-files. It reads only what git
// tracks, and a file counts only with exactly the letter case that git tracks, because Render
// runs Linux. Owned lists cover what is not a plain file reference. Each entry names its owner,
// and fails when it goes stale.

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { SITE_ORIGIN } = require('./request-helper.cjs');

const OWNED_LIST_NAMES = ['knownMissing', 'notUrls', 'runtimeReferences'];
const FILE_EXTENSION = /\.(?:html|png|jpe?g|svg|webp|gif|ico|pdf|css|js|mjs|json|xml|txt|woff2?)$/i;
// Any scheme, such as https:, mailto:, tel:, javascript:, data: or blob:.
const SCHEME = /^[a-z][a-z0-9+.-]*:/i;
const HTML_ATTRIBUTE = /\b(href|src|content|poster|data-src)\s*=\s*(["'])(.*?)\2/gis;
const SRCSET = /\bsrcset\s*=\s*(["'])(.*?)\1/gis;
const CSS_URL = /url\(\s*(['"]?)([^'")]+)\1\s*\)/gi;
const CSS_REFERENCE = /url\(\s*(['"]?)([^'")]+)\1\s*\)|@import\s+(['"])([^'"]+)\3/gi;
const INLINE_SCRIPT = /<script\b[^>]*>([\s\S]*?)<\/script>/gi;
const IMPORT_SPECIFIER = /\bfrom\s*['"]([^'"]+)['"]|\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)|^\s*import\s*['"]([^'"]+)['"]/gm;
const SCRIPT_STRING = /(['"`])([^'"`\s]+?)\1/g;
const ROOT_FILES = [
  { file: 'sitemap.xml', pattern: /<loc>\s*([^<\s]+)\s*<\/loc>/gi, kind: 'loc' },
  { file: 'robots.txt', pattern: /^Sitemap:\s*(\S+)/gim, kind: 'Sitemap' },
];
const GIT_BUFFER_BYTES = 64 * 1024 * 1024;
const CASE_NOTE = ", and Render's file system is case-sensitive";
const OUTSIDE = Object.freeze({ kind: 'outside' });
const UNREADABLE = Object.freeze({ kind: 'unreadable' });

/**
 * @typedef {Record<string, string>} OwnedList site path -> its owner: the change that owns the
 *   entry, or why the entry is there
 */

/**
 * @typedef {object} OwnedLists
 * @property {OwnedList} knownMissing referenced files that are known to be missing
 * @property {OwnedList} notUrls file names in scripts that are not URLs, such as a download name
 * @property {OwnedList} runtimeReferences files that scripts request by names built at run time
 */

/**
 * @typedef {object} InventoryFile
 * @property {string} sitePath the path to request, such as /css/site.css
 * @property {string} file the tracked file whose bytes the response must hold
 * @property {string[]} sources why the path is requested, such as "index.html (href)"
 */

/**
 * @typedef {object} OwnedFinding
 * @property {string} sitePath
 * @property {string} owner
 * @property {string[]} sources where the scan found it
 */

/**
 * @typedef {object} Inventory
 * @property {InventoryFile[]} files every path to request, in code-unit order
 * @property {OwnedFinding[]} knownMissing the missing files that knownMissing owns
 * @property {OwnedFinding[]} notUrls the file names in scripts that notUrls owns
 * @property {string[]} dynamic the references built from templates, for the record
 * @property {string[]} problems one line per failure; empty when the inventory holds
 */

/**
 * @typedef {object} Scan
 * @property {Map<string, Set<string>>} references from attributes, styles, imports and root files
 * @property {Map<string, Set<string>>} scriptStrings from file names written in scripts
 * @property {Set<string>} dynamic
 * @property {Set<string>} unreadable
 */

/**
 * @typedef {{ kind: 'outside' } | { kind: 'unreadable' } | { kind: 'dynamic', template: string }
 *   | { kind: 'local', sitePath: string }} Resolution
 */

/**
 * Compares by code unit, so that no order depends on the locale.
 * @param {string} a
 * @param {string} b
 * @returns {number}
 */
function byCodeUnit(a, b) {
  if (a < b) {
    return -1;
  }
  return a > b ? 1 : 0;
}

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Validates the owned lists at the boundary.
 * @param {unknown} owned
 * @returns {OwnedLists}
 */
function validateOwnedLists(owned) {
  if (!isPlainObject(owned)) {
    throw new Error('the owned lists must be an object with knownMissing, notUrls and runtimeReferences');
  }
  for (const name of Object.keys(owned)) {
    if (!OWNED_LIST_NAMES.includes(name)) {
      throw new Error(`unknown owned list ${name}`);
    }
  }
  for (const name of OWNED_LIST_NAMES) {
    const list = owned[name];
    if (!isPlainObject(list)) {
      throw new Error(`${name} must be an object of site paths and their owners`);
    }
    for (const [sitePath, owner] of Object.entries(list)) {
      if (!sitePath.startsWith('/')) {
        throw new Error(`${name}: ${sitePath} is not a site path, which starts with /`);
      }
      if (typeof owner !== 'string' || owner.trim() === '') {
        throw new Error(`${name}: ${sitePath} needs its owner`);
      }
    }
  }
  return /** @type {OwnedLists} */ (owned);
}

/**
 * Lists the files that git tracks, by exact path, after checking that the root is the top
 * level of a work tree.
 * @param {string} repoRoot an absolute path
 * @returns {Set<string>}
 */
function trackedFiles(repoRoot) {
  let toTopLevel;
  try {
    toTopLevel = execFileSync('git', ['rev-parse', '--show-cdup'], { cwd: repoRoot, encoding: 'utf8', stdio: 'pipe' });
  } catch {
    throw new Error(`${repoRoot} is not a git work tree`);
  }
  if (toTopLevel.trim() !== '') {
    throw new Error(`${repoRoot} is not the top level of a git work tree`);
  }
  const listing = execFileSync('git', ['ls-files', '-z'], {
    cwd: repoRoot,
    encoding: 'utf8',
    stdio: 'pipe',
    maxBuffer: GIT_BUFFER_BYTES,
  });
  return new Set(listing.split('\0').filter((file) => file !== ''));
}

/**
 * @param {string} reference
 * @returns {string | null} the part after the site's own origin, or null for any other origin
 */
function afterSiteOrigin(reference) {
  if (!reference.startsWith(SITE_ORIGIN)) {
    return null;
  }
  const rest = reference.slice(SITE_ORIGIN.length);
  if (rest === '') {
    return '/';
  }
  return /^[/?#]/.test(rest) ? rest : null;
}

/**
 * Resolves a reference against the folder of the file that holds it.
 * @param {string} reference
 * @param {string} basePath a site folder, such as / or /js/
 * @returns {Resolution}
 */
function resolveReference(reference, basePath) {
  const written = reference.trim();
  if (written === '' || written.startsWith('#')) {
    return OUTSIDE;
  }
  const local = afterSiteOrigin(written);
  // Another origin is outside even when it holds a template, so it never reaches dynamic.
  if (local === null && SCHEME.test(written)) {
    return OUTSIDE;
  }
  const value = local ?? written;
  if (value.includes('${')) {
    return { kind: 'dynamic', template: written };
  }
  let url;
  try {
    url = new URL(value, `http://local${basePath}`);
  } catch {
    return UNREADABLE;
  }
  if (url.host !== 'local') {
    return OUTSIDE;
  }
  try {
    return { kind: 'local', sitePath: decodeURIComponent(url.pathname) };
  } catch {
    return UNREADABLE;
  }
}

/**
 * Adds a source to a site path of a map.
 * @param {Map<string, Set<string>>} map
 * @param {string} sitePath
 * @param {string} source
 */
function addSource(map, sitePath, source) {
  const sources = map.get(sitePath) ?? new Set();
  sources.add(source);
  map.set(sitePath, sources);
}

/**
 * Records one reference of the scan.
 * @param {Scan} scan
 * @param {'references' | 'scriptStrings'} target
 * @param {string} reference
 * @param {string} basePath
 * @param {string} source
 */
function record(scan, target, reference, basePath, source) {
  const resolution = resolveReference(reference, basePath);
  if (resolution.kind === 'local') {
    addSource(scan[target], resolution.sitePath, source);
  } else if (resolution.kind === 'dynamic') {
    scan.dynamic.add(`${source}: ${resolution.template}`);
  } else if (resolution.kind === 'unreadable') {
    scan.unreadable.add(`cannot read the reference ${reference.trim()} <- ${source}`);
  }
}

/**
 * Scans a script. Import specifiers resolve against their module. A file name in a script
 * resolves against the page that runs it, and every page sits at the site root.
 * @param {Scan} scan
 * @param {string} code
 * @param {string} file
 * @param {string} moduleBase
 * @param {string} kindPrefix '' for a module, 'inline ' for a script inside a page
 */
function scanScript(scan, code, file, moduleBase, kindPrefix) {
  for (const match of code.matchAll(IMPORT_SPECIFIER)) {
    record(scan, 'references', match[1] ?? match[2] ?? match[3], moduleBase, `${file} (${kindPrefix}import)`);
  }
  // An import specifier resolves against its module, so the scan of file names leaves it out.
  for (const [, , value] of code.replace(IMPORT_SPECIFIER, '').matchAll(SCRIPT_STRING)) {
    if (FILE_EXTENSION.test(value.split(/[?#]/)[0])) {
      record(scan, 'scriptStrings', value, '/', `${file} (${kindPrefix}script string)`);
    }
  }
}

/**
 * Scans a page or a fragment. Fragments are injected into the root pages, so every reference
 * resolves against the site root.
 * @param {Scan} scan
 * @param {string} html
 * @param {string} file
 */
function scanHtml(scan, html, file) {
  for (const [, attribute, , value] of html.matchAll(HTML_ATTRIBUTE)) {
    const name = attribute.toLowerCase();
    // A content attribute names a file only when it is a URL of the site or a file name.
    if (name === 'content' && afterSiteOrigin(value.trim()) === null && !FILE_EXTENSION.test(value.trim())) {
      continue;
    }
    record(scan, 'references', value, '/', `${file} (${name})`);
  }
  for (const [, , candidates] of html.matchAll(SRCSET)) {
    for (const candidate of candidates.split(',')) {
      record(scan, 'references', candidate.trim().split(/\s+/)[0], '/', `${file} (srcset)`);
    }
  }
  for (const [, , value] of html.matchAll(CSS_URL)) {
    record(scan, 'references', value, '/', `${file} (url)`);
  }
  for (const [, code] of html.matchAll(INLINE_SCRIPT)) {
    if (code.trim() !== '') {
      scanScript(scan, code, file, '/', 'inline ');
    }
  }
}

/**
 * @param {string} file
 * @returns {string} the site folder of a tracked file, such as /js/services/
 */
function folderOf(file) {
  return `/${file.slice(0, file.lastIndexOf('/') + 1)}`;
}

/**
 * @param {string} file
 * @returns {boolean} whether the file is a page at the site root
 */
function isPage(file) {
  return !file.includes('/') && file.endsWith('.html');
}

/**
 * Scans every tracked page, fragment, module, stylesheet and root file of the site.
 * @param {string} repoRoot
 * @param {string[]} files the tracked files, in code-unit order
 * @returns {Scan}
 */
function scanSite(repoRoot, files) {
  /** @type {Scan} */
  const scan = { references: new Map(), scriptStrings: new Map(), dynamic: new Set(), unreadable: new Set() };
  /** @param {string} file */
  const read = (file) => fs.readFileSync(path.join(repoRoot, file), 'utf8');
  for (const file of files.filter((name) => isPage(name) || /^components\/[^/]+\.html$/.test(name))) {
    scanHtml(scan, read(file), file);
  }
  for (const file of files.filter((name) => name.startsWith('js/') && name.endsWith('.js'))) {
    scanScript(scan, read(file), file, folderOf(file), '');
  }
  for (const file of files.filter((name) => name.startsWith('css/') && name.endsWith('.css'))) {
    for (const match of read(file).matchAll(CSS_REFERENCE)) {
      const isImport = match[4] !== undefined;
      record(scan, 'references', isImport ? match[4] : match[2], folderOf(file), `${file} (${isImport ? '@import' : 'url'})`);
    }
  }
  for (const { file, pattern, kind } of ROOT_FILES.filter((rootFile) => files.includes(rootFile.file))) {
    addSource(scan.references, `/${file}`, 'a root file of the site');
    for (const [, location] of read(file).matchAll(pattern)) {
      record(scan, 'references', location, '/', `${file} (${kind})`);
    }
  }
  return scan;
}

/**
 * Judges the scan against the tracked files and the owned lists.
 * @param {Scan} scan
 * @param {Set<string>} tracked
 * @param {OwnedLists} owned
 * @returns {Inventory}
 */
function judge(scan, tracked, owned) {
  /** @type {Map<string, { file: string, sources: Set<string> }>} */
  const files = new Map();
  const problems = new Set(scan.unreadable);
  /** @type {{ knownMissing: OwnedFinding[], notUrls: OwnedFinding[] }} */
  const findings = { knownMissing: [], notUrls: [] };
  const trackedByLowerCase = new Map([...tracked].map((file) => [file.toLowerCase(), file]));
  /** @param {string} sitePath */
  const fileOf = (sitePath) => (sitePath === '/' ? 'index.html' : sitePath.slice(1));
  /** @param {string} sitePath */
  const isTracked = (sitePath) => tracked.has(fileOf(sitePath));
  /** @param {string} sitePath an untracked path, so a match in another letter case differs from it */
  const caseNote = (sitePath) => {
    const near = trackedByLowerCase.get(fileOf(sitePath).toLowerCase());
    return near === undefined ? '' : `; git tracks it only as ${near}${CASE_NOTE}`;
  };
  /**
   * @param {string} sitePath
   * @param {Iterable<string>} sources
   */
  const request = (sitePath, sources) => {
    const entry = files.get(sitePath) ?? { file: fileOf(sitePath), sources: new Set() };
    for (const source of sources) {
      entry.sources.add(source);
    }
    files.set(sitePath, entry);
  };

  for (const page of [...tracked].filter(isPage)) {
    request(`/${page}`, ['a page of the site']);
  }
  if (tracked.has('index.html')) {
    request('/', ['the site root']);
  } else {
    problems.add('index.html is not tracked, so / has nothing to serve');
  }

  /** @type {[Map<string, Set<string>>, 'knownMissing' | 'notUrls', string, string][]} */
  const plainKinds = [
    [scan.references, 'knownMissing', 'reference not tracked', 'nothing references it any more'],
    [scan.scriptStrings, 'notUrls', 'script file name not tracked', 'no script names it any more'],
  ];
  for (const [found, listName, untracked, unused] of plainKinds) {
    for (const [sitePath, sources] of found) {
      const sorted = [...sources].sort(byCodeUnit);
      if (isTracked(sitePath)) {
        request(sitePath, sorted);
      } else if (Object.hasOwn(owned[listName], sitePath)) {
        findings[listName].push({ sitePath, owner: owned[listName][sitePath], sources: sorted });
      } else {
        problems.add(`${untracked}: ${sitePath} <- ${sorted.join('; ')}${caseNote(sitePath)}`);
      }
    }
    for (const [sitePath, owner] of Object.entries(owned[listName])) {
      if (isTracked(sitePath)) {
        problems.add(`stale ${listName} entry ${sitePath} (${owner}): git tracks it now`);
      } else if (!found.has(sitePath)) {
        problems.add(`stale ${listName} entry ${sitePath} (${owner}): ${unused}`);
      }
    }
  }

  // A run-time reference is judged last, so that it is stale once anything else requests it.
  for (const [sitePath, owner] of Object.entries(owned.runtimeReferences)) {
    if (!isTracked(sitePath)) {
      problems.add(`run-time reference not tracked: ${sitePath} (${owner})${caseNote(sitePath)}`);
    } else if (files.has(sitePath)) {
      problems.add(`stale runtimeReferences entry ${sitePath} (${owner}): the inventory already requests it`);
    } else {
      request(sitePath, [`a run-time reference, owned by ${owner}`]);
    }
  }

  /** @param {OwnedFinding} a @param {OwnedFinding} b */
  const bySitePath = (a, b) => byCodeUnit(a.sitePath, b.sitePath);
  return {
    files: [...files.entries()]
      .sort(([a], [b]) => byCodeUnit(a, b))
      .map(([sitePath, entry]) => ({ sitePath, file: entry.file, sources: [...entry.sources].sort(byCodeUnit) })),
    knownMissing: findings.knownMissing.sort(bySitePath),
    notUrls: findings.notUrls.sort(bySitePath),
    dynamic: [...scan.dynamic].sort(byCodeUnit),
    problems: [...problems].sort(byCodeUnit),
  };
}

/**
 * Collects the inventory of a repository's site.
 * @param {{ repoRoot: string, owned: OwnedLists }} options repoRoot: the absolute path of the
 *   top level of a git work tree; owned: the owned lists
 * @returns {Inventory}
 */
function collectInventory({ repoRoot, owned } = /** @type {any} */ ({})) {
  if (typeof repoRoot !== 'string' || !path.isAbsolute(repoRoot)) {
    throw new Error('the repository root must be an absolute path');
  }
  const lists = validateOwnedLists(owned);
  const tracked = trackedFiles(repoRoot);
  return judge(scanSite(repoRoot, [...tracked].sort(byCodeUnit)), tracked, lists);
}

module.exports = { collectInventory };
