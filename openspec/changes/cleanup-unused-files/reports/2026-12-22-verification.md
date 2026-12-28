# Verification report: cleanup-unused-files

The evidence for each task of [tasks.md](../tasks.md), in task order. The commands ran on 2026-12-22 in Git Bash on Windows 11, with Node 26.15.1, npm 11.21.3, Git 2.56.1 and OpenSpec 2.0.0. The check scripts sit next to this file, with their inputs: the four raw `npm audit` reports, the endpoint plan, the line map and the list of known link gaps. `controls.cjs` rebuilds the negative control of every script (section 6.2).

Commit ids below are this branch's own. Task 7.3 takes `main` through a merge, so they do not change (design, "Plan update after apply").

## 0. Setup

- **0.1** `git branch --show-current` prints `fix/cleanup-unused-files`, and `git merge-base --is-ancestor feat/bootstrap-spec-toolchain HEAD` exits 0.
- **0.2** The owner approved the adoption plan and its Phase 2 queue, which names this change first, on 2026-12-22, in the session that planned the adoption, after asking for unused files to be removed. Pull request #1 records the plan. The owner reviews this plan in pull request #2 before the merge.
- **0.3** `openspec/release-scope.json` parses as JSON and holds `{ "change": "cleanup-unused-files", "scope": "in" }`.
- **0.4** Pull request #2, section "Questions for the owner", asks for Render's build and start commands, whether `NODE_ENV` or another setting leaves out development dependencies, and whether the build installs from the lockfile. The Render open question of the development guide asks the last two as well since task 2.5. The answer is task 7.1.

## 1. Design review before code

- **1.1** Two reviews ran on 2026-12-22, each in its own session: `application-security`, and `software-architect` together with `devops-infrastructure`. Both read the code and the plan at commit `5b25f66` and changed nothing. Their 15 findings, 5 of them major and none blocking, were checked against the code and folded into the artifacts before any change to code or packages. [design.md](../design.md), section "Review before code", lists each finding and what changed. Facts checked again here before they were written down:
  - The route came with commit `429cfbf` (2026-04-24), which `origin/main` contains.
  - A scan of all 24 commits, with values masked, found no EmailJS service or template id and no key value. The only environment file ever committed is `.env.example`, with empty values.
  - `assets/signature.png` is 36 bytes in git; the working copy has 37 because it was checked out with CRLF before `.gitattributes` existed.
  - The two mockups were inspected: generated illustrations, fictional brands and people, garbled text, no real system.
  - `README.md` (local setup) tells readers to put the Airtable token and the EmailJS identifiers in `js/config.js`.

## 2. Dependencies

No command ran `npm audit fix`, and every install passed `--ignore-scripts`.

- **2.1** Both audits ran on the lockfile of commit `21a17ce`, before any package change. Their counts are in the table of 2.4.
- **2.2** `package.json` no longer lists `live-server`, and lists `jsdom` (`^22.1.0`) and `puppeteer` (`^24.15.0`) under `devDependencies`, with the same ranges. `npm install --package-lock-only --ignore-scripts --no-audit --no-fund` exited 0. The gate passed:
  - `node lockfile-compare.cjs <lockfile of 21a17ce> package-lock.json live-server` exited 0 and reported no problem:
    - 409 entries before and 241 after;
    - none added;
    - 168 removed, exactly the packages that only `live-server` needed;
    - every retained entry kept its `version`, `resolved` and `integrity`, and 149 of them changed only a `dev`, `devOptional` or `optional` flag;
    - the flags match reachability: 92 runtime entries and 149 development-only ones.
  - Controls of the script itself:
    - compared with itself, the old lockfile reports only the 168 entries that only `live-server` needed, as still present, and no flag problem. So the script's reachability agrees with npm's own flags;
    - a copy with a changed `express` version is reported.
  - `npm ls --package-lock-only` and `npm ls --package-lock-only --omit=dev` exit 0. The second lists axios 1.15.2, cors 2.8.6, dotenv 17.4.2 and express 5.2.1.
- **2.3** `npm ci --omit=dev --ignore-scripts --no-audit --no-fund` added 92 packages and exited 0. `npm ls --omit=dev` exited 0 and listed axios@1.15.2, cors@2.8.6, dotenv@17.4.2 and express@5.2.1. `node_modules` holds no `jsdom`, `puppeteer` or `live-server`.
- **2.4** Both audits ran again on the new lockfile. `node audit-compare.cjs <before> <after>` compared each with its run of 2.1 and exited 0: no advisory is new, by package and advisory URL. Its control: run with the reports in reverse order, it reports the advisories that are gone and exits 1. The four raw reports are kept here: `audit-before-all.json` and `audit-before-prod.json` (2.1), `audit-after-all.json` and `audit-after-prod.json` (2.4).

  | Audit | Critical | High | Moderate | Low | Total |
  |---|---|---|---|---|---|
  | `npm audit`, before (2.1) | 2 | 22 | 7 | 1 | 32 |
  | `npm audit`, after | 1 | 16 | 2 | 1 | 20 |
  | `npm audit --omit=dev`, before (2.1) | 1 | 16 | 2 | 1 | 20 |
  | `npm audit --omit=dev`, after | 1 | 4 | 1 | 0 | 6 |

  No longer flagged:
  - in the full audit, the 12 packages of `live-server`'s tree: anymatch, braces, chokidar, decode-uri-component, http-auth, live-server, micromatch, morgan, readdirp, source-map-resolve, uuid and websocket-driver. None is left in the lockfile;
  - in the production audit, the 14 packages that only the scripts load.

  What remains, and the change that owns it. The backend standards record the same split in two known-gap rows (section 9).

  | Packages | Loaded by | Severity | Fix | Owner |
  |---|---|---|---|---|
  | `proxy-addr` | the server (Express) | critical | within the current version ranges | `ci-pipeline` |
  | `axios` (28 advisories: 12 high, 15 moderate, 1 low), `body-parser`, `follow-redirects`, `form-data` | the server | high | within the current version ranges | `ci-pipeline` |
  | `qs` | the server (Express) | moderate | within the current version ranges | `ci-pipeline` |
  | `basic-ftp`, `ip-address`, `js-yaml` and `ws` (high), `semver` (moderate), `@tootallnate/once` (low) | the scripts only | as listed | within the current version ranges | `fix-cv-generation` |
  | `puppeteer`, `puppeteer-core`, `@puppeteer/browsers`, `chromium-bidi`, `extract-zip`, `zod` | the scripts only | high | Puppeteer 26.3.0, a new major version | `fix-cv-generation`; the upgrade is its own planned change |
  | `jsdom`, `parse5` | the scripts only | high | jsdom 31.3.0, a new major version | `fix-cv-generation`; the upgrade is its own planned change |

  Nothing is upgraded in this change: constitution 5.8 lands an upgrade as a reviewed change with green suites, and no suite exists yet. `ci-pipeline`, next in the queue, adds the suites and the audit gate. `fix-cv-generation` owns both scripts and decides whether they stay; no suite covers them.

  The runtime advisories one by one, added after the review of 6.3. "Fixed in" is the first version that clears every advisory of the package; every one of them is within the range that `package.json` or the parent package allows. Whether the server can reach each of them was read from the locked code the same day. That column left this table on 2026-12-25 (task 6.6): it is not published while the advisories are open, that is, until the upgrades of `ci-pipeline` are in production.

  | Package, locked version | Advisories | Fixed in | Advisory ids |
  |---|---|---|---|
  | `axios` 1.15.2 | 12 high, 15 moderate, 1 low | 1.20.0 | GHSA-35jp-ww65-95wh, GHSA-3pq3-5fj3-cg6v, GHSA-42h9-826w-cgv3, GHSA-44g4-m2mj-wpvx, GHSA-4hqw-qxg8-jxx2, GHSA-542g-h47m-68v8, GHSA-654m-c8p4-x5fp, GHSA-777c-7fjr-54vf, GHSA-7q8q-rj6j-mhjq, GHSA-898c-q2cr-xwhg, GHSA-9fr6-4gfg-395g, GHSA-f4gw-2p7v-4548, GHSA-gcfj-64vw-6mp9, GHSA-hcpx-6fm6-wx23, GHSA-hfxv-24rg-xrqf, GHSA-j5f8-grm9-p9fc, GHSA-j8rh-479h-cp32, GHSA-jqh4-m9w3-8hp9, GHSA-m8m8-qj5v-23w3, GHSA-mghh-pgcx-3jjj, GHSA-mmx7-hfxf-jppx, GHSA-mwf2-3pr3-8698, GHSA-p92q-9vqr-4j8v, GHSA-pjwm-pj3p-43mv, GHSA-pmv8-rq9r-6j72, GHSA-vh66-26gq-q6x8, GHSA-x97p-jq2g-jp4f, GHSA-xj6q-8x83-jv6g |
  | `body-parser` 2.2.2 | 1 high, 1 low | 2.4.0 | GHSA-27r3-jxmh-p828, GHSA-v422-hmwv-36x6 |
  | `follow-redirects` 1.16.0 | 3 high | above 1.16.1 | GHSA-8r9p-f939-6h3c, GHSA-mrwp-f3q8-3g9p, GHSA-q3jh-wrc6-jgq8 |
  | `form-data` 4.0.5 | 1 high | 4.0.6 | GHSA-hmw2-7cc7-3qxx |
  | `proxy-addr` 2.0.7 | 1 critical | 2.0.8 | GHSA-jqcg-44mw-7w3h |
  | `qs` 6.15.1 | 4 moderate | above 6.16.0 | GHSA-4mjr-xmp4-gh2g, GHSA-6pq8-jhm2-2vcw, GHSA-q8mj-m7cp-5q26, GHSA-x5fp-wj9c-mxmx |

  So `ci-pipeline` upgrades these packages within their ranges once its suites run, and before any change sets `trust proxy`; its audit gate cannot start green without the upgrades. The backend standards record the same in their known-gap row.
- **2.5** The backend standards' stack table names jsdom and Puppeteer as development dependencies. Their known-gap row for the runtime dependencies is replaced by the two advisory rows of 2.4. The `devops-infrastructure` agent says the same. The Render open question of the development guide now also asks whether the build installs from the lockfile and whether it leaves out development dependencies. The task's text was widened to cover these records before it was ticked.

## 3. Baseline endpoint check

- **3.1** The baseline ran twice. The first run, on commit `5c96203` with the first driver, exited 0 and detected the route. The review of 6.3 then changed the driver (design, "Review after code"), so the baseline ran again with the new driver, and its evidence replaced the first run's. That second run is the one recorded here: `node endpoint-check.cjs <worktree> <work folder> endpoint-plan.json baseline <reports folder>`, on a temporary `git worktree` of commit `2d15d41`, whose code precedes every removal. The worktree's `node_modules` was a junction to the runtime packages of 2.3. The junction and the worktree were removed afterwards, and `git worktree list` shows only the repository. It exited 0. [endpoint-baseline.md](endpoint-baseline.md) lists the 39 requests, and [endpoint-baseline.json](endpoint-baseline.json) holds the same data with the checks, the commit, and the hashes of the plan and the driver.
  - **Preconditions:** met. `server.js` loads dotenv with no path, and axios is its only outbound client.
  - **Positive control:** the sink counted exactly 2 connections, one for each request of the control process (`https://` and `http://` to `positive-control.invalid`), and axios reported `ECONNRESET` for both. So the repository's axios sends both schemes to the proxy that the environment names, and the sink sees them.
  - **The route:** `GET /api/emailjs-config` answered 200, `application/json`, 113 bytes, with the three EmailJS canary values in the body and not the Airtable one. `HEAD` answered the same status, type and length, with no body. So the check detects the route.
  - **No outbound call:** the sink counted no connection while the server ran, and no other response held a canary value.
  - **Served files:** 200 with their own bytes for the 10 pages, the 26 local files that pages, fragments, stylesheets and site files reference, the 5 file names in scripts that git tracks, and the run-time references (`components/header.html`, `components/footer.html`, `cv-print.html`, `index.html`). Every one is tracked by git with that exact letter case, and the bytes of all 35 served files equal their blobs.
  - **Files the change removes or renames:** all 7 are tracked and served.
  - **Pre-existing gaps that the plan lists:**
    - `assets/og-image.png`: eight pages name it in their `og:image` and `twitter:image` meta tags. It is not tracked, so it gets the fallback (`content-and-accessibility-fixes`).
    - `Julian_Garcia_CV_Premium.pdf`: `js/config.js` and `js/cv-generator.js` name it as a download file name for html2pdf, not as a URL.
  - **Cache headers:** `js/contact.js` is served with `Cache-Control: public, max-age=0`, an ETag and a Last-Modified header. This bears on the deploy window of the rename (design, Risks).
  - **Fixed driver bug, first run:** an earlier attempt failed on 7 import specifiers, because the file-name scan resolved them from the site root instead of from their module. That was a bug in the driver, fixed before the first recorded run.

## 4. Remove the unused route

- **4.1** Commit `628c0cd` removes the route from `server.js`, with its two Spanish comments and the blank line after it (13 lines). It also removes the path and the `EmailJsConfig` schema from `docs/reference/api-spec.yml`, whose `info.version` becomes 2.0.0, and the route from the lists in the backend standards and the `software-architect` and `backend-developer` agents.
  - `node --check server.js` exits 0.
  - `node openapi-check.cjs <yaml> docs/reference/api-spec.yml`, with the `yaml` package (2.9.1) of the pinned OpenSpec install, exits 0: OpenAPI 3.1.0, `info.version` 2.0.0, 2 paths, 3 operations (`GET` and `POST /api/airtable/{tableId}`, `POST /api/send-email`), 6 schemas, 12 `$ref`s, every one resolved, every `operationId` present and unique, every schema referenced. On the document before the change it also passes, with 4 operations and 7 schemas.
  - Controls of the script: the old document with the path removed but the schema left fails on "schema never referenced: EmailJsConfig"; a copy with a duplicated `operationId` fails on it.
  - Reference search, after 5.5: `git grep -n "emailjs-config|EmailJsConfig"` outside this change finds three lines that record the route's history: finding AS-9 of the `application-security` agent and two known-gap rows of the backend standards.
  - The endpoint check of 6.4 passes. With it, the task is complete.

## 5. Remove unused browser code and files

- **5.1** `js/services/airtableService.js` is deleted. The following code is removed: `EmailService._getHtmlTemplate` (72 lines, never called); `CONFIG.AIRTABLE.API_KEY`, `BASE_ID` and `CONFIG.CV_CONFIG`; the unused `CONFIG` imports of `js/cv-generator.js` and of the inline module of `cv-print.html`; and `isLocal` with its comment. The header of `js/config.js` now reads "Browser configuration: validation rules and placeholders only. Never put a credential here: every visitor downloads this file." The headers of `js/cv-generator.js` and of the inline module are translated.
  - `git grep -n "airtableService|_getHtmlTemplate|CV_CONFIG|isLocal" -- '*.html' js components css scripts` finds nothing.
  - `git grep -n "API_KEY|BASE_ID" -- js cv-print.html` finds nothing.
  - `node config-reads-check.mjs .` exits 0. It finds 14 reads of `CONFIG`: member chains, destructuring and the `this.config` alias of `EmailService`. They name 10 keys, all defined in `js/config.js`, and every key is read. Its control is a fixture with four bad reads: a member chain, a destructured key, an alias read and an inline page script. It reports all four and exits 1.
  - `node --experimental-vm-modules module-graph-check.mjs .` exits 0: 9 modules (1 inline), 1 classic inline script, 8 import edges, no problem. Before the change it found 10 modules and 11 edges; the difference is the deleted module and the three removed imports.
- **5.2** Commit `210a6c9` renames the module with `git mv`; `git show --stat` reports `rename js/services/{emailService.js => email-service.js} (100%)`, so the content did not change. `js/contact.js` imports the new path, and its header now reads "ContactForm - final, ultra-robust version." The API specification, the data model, the base standards (two paths and the naming note, which now lists only `scrollEffect.js`) and the `software-architect` agent (two paths) name the new path.
  - `git grep -n "emailService.js"` finds nothing outside this change. Inside it, only the plan and the endpoint check name the old path: the proposal, the design, the tasks, the driver's list of removed paths, and the baseline evidence.
  - `git log --follow -- js/services/email-service.js` lists 7 commits, back to `bf1b4f1`, the repository's first commit.
  - The module-graph check exits 0: 9 modules, 8 import edges, among them `js/contact.js -> js/services/email-service.js`, no problem.
- **5.3** `git rm` deletes the five files. Their sizes in git: `cv-template.html` 15,677 bytes, `skills-lock.json` 431, `assets/antigravity_platform_mockup.png` 609,101, `assets/securefin_system_mockup.png` 640,846 and `assets/signature.png` 36. Before the deletion, `git grep -n "cv-template|skills-lock|antigravity_platform_mockup|securefin_system_mockup|signature.png" -- '*.html' js css components scripts sitemap.xml robots.txt` found nothing. `assets/` keeps `Julian_Garcia_CV_Premium.pdf`, `apple-touch-icon.png`, `favicon.png` and `profile.png`.
- **5.4** Lines 25 to 31 of `js/main.js` are removed: a line of spaces, the comment "Log de estado del sistema (Depuración creativa)", `console.group`, three `console.log` calls and `console.groupEnd`. The block's three Spanish comments are translated. `git grep -n "console" js/main.js` finds nothing, and `node --check js/main.js` exits 0.
- **5.5** The documents follow the removals:
  - **Base standards:** the naming note (5.2); the browser configuration rule, where `js/config.js` no longer holds display defaults; the duplicated-rules row, which drops the unused e-mail template and Airtable client; and the unused-code row, which goes.
  - **Frontend standards:** the font line, which drops `cv-template.html`; the browser configuration rule; and the console-banner row, which goes.
  - **Agents:** finding SA-6 of `software-architect` keeps only the two places where the browser calls Airtable, and the scraper. `application-security` gets finding AS-9, the EmailJS identifiers already disclosed, with the owner's actions. The task's text was widened to name AS-9 before it was ticked.
  - **`README.md`:** the local-setup section is rewritten in English and points to the development guide: clone, `npm ci`, `.env` from `.env.example`, `npm start`. The project tree no longer names `AirtableService`.
  - **Development guide:** a new section, "Local endpoint check", describes the mode of design D3. Step N+2 of the mandatory steps now links to it instead of saying that no such mode exists.
  - **Backend standards, three new known-gap rows:** the EmailJS identifiers already disclosed (the owner, then `harden-contact-email`); the missing regression test for "no route returns provider configuration" (`harden-contact-email`); and `assets/Julian_Garcia_CV_Premium.pdf` (`fix-cv-generation`).
  - **Reference search.** A case-insensitive `git grep` for every removed name, outside `openspec/changes/`, finds only these:
    - the history rows: AS-9 and the two new backend rows;
    - `class AirtableService`, the inline class of `cv-print.html`, which this change keeps;
    - the scraper's own `BASE_ID` placeholder;
    - the legacy documents out of scope: `CHANGELOG.md` lines 45 and 321, and `DOCUMENTACION.md` lines 32, 42 and 78. The pull request lists them.
  - **Links:** `node link-check.cjs . 33ab28c link-gaps.json` reads the 19 Markdown files that differ from the base commit, after the review of 6.3, and resolves their 69 relative links with their heading anchors (this report included), against the files git tracks in the exact letter case. It exits 0. The one broken link is the known gap it lists: `assets/og-image.png` in the Spanish header of `README.md`, a file missing before this change (`content-and-accessibility-fixes`). Before the review, an unsaved script had counted 56 links in fewer documents.
  - **From the review of 6.3:** finding AS-10 and a row of the data model for the CV PDF in `assets/`; finding AS-7 and the frontend row about the EmailJS SDK fallback; two new frontend rows (the unused locals of `js/main.js`, the debugging output); the backend rows about the disclosure, the regression test and the runtime advisories; the development guide's section on the endpoint check; and an English banner on `DOCUMENTACION.md` and on the Spanish security section of `README.md`.
- **5.6** The line references into the edited files moved by the removed lines: 13 in `server.js` after line 65, 1 in `cv-generator.js` after line 4, and 1 or 3 in `cv-print.html`. `node line-map.cjs . 33ab28c line-map.json` checks all 25 references in the agents: `application-security` (AS-1, AS-2, AS-3, AS-5, AS-6, AS-8), `database-administrator`, and `software-architect` (SA-1 to SA-4, SA-6, SA-7). For each one, the lines named in the base commit `33ab28c` equal the lines named now, and the old and new texts are in the old and new documents. It exits 0. The moved references:

  | Finding | Before | After |
  |---|---|---|
  | AS-2 | `server.js:162`, `175`, `191` | `server.js:149`, `162`, `178` |
  | AS-3 | `server.js:80-147`; `cv-print.html` lines 205, 212-215, 256-261 | `server.js:67-134`; lines 202, 209-212, 253-258 |
  | AS-6 | `server.js:213-215` | `server.js:200-202` |
  | SA-1 | `server.js:201-204` | `server.js:188-191` |
  | SA-2 | `server.js` `202-203` | `server.js` `189-190` |
  | SA-4 | `cv-print.html:242-245`; `js/cv-generator.js:82-90` | `cv-print.html:239-242`; `js/cv-generator.js:81-89` |

  Control: a mapping with an unmoved range, and one with the old text in the new document, both fail, and the script exits 1.

## 6. Verification

- **6.1** `git ls-files` holds no test file: no `*.test.*` or `*.spec.*` file, and no `test`, `tests` or `__tests__` folder. The project has no suite yet; `ci-pipeline` (C2) adds the runner and the first tests. So there is no count to report, and no test to update.
- **6.2** Static gates.
  - **Not installed yet:** ESLint with SonarJS, cognitive complexity, coverage and the trace check (`ci-pipeline` and `lint-and-complexity-gates`).
  - **Checks run instead, on the final state:**
    - `node --check` exits 0 for the 13 JavaScript files that the change adds or modifies: the five browser modules, `server.js` and the seven check scripts. It also exits 0 for the inline module of `cv-print.html`, extracted to a file (149 lines). Its control: an ES module `.js` file with a syntax error fails with `SyntaxError`.
    - The module-graph check exits 0: 9 modules (1 inline), 1 classic inline script, 8 import edges, every module linked, no problem. Since the review of 6.3 it also compares every import and module script with `git ls-files`, letter case included.
    - The OpenAPI check exits 0, as in 4.1.
    - The configuration-reads check exits 0, as in 5.1.
    - `node line-map.cjs . 33ab28c line-map.json` exits 0, as in 5.6.
    - `node --check` exits 0 for the check scripts added by the review (`endpoint-check.cjs`, `env-proxy-probe.cjs`, `link-check.cjs`, `controls.cjs`) and the changed `module-graph-check.mjs`.
  - **Negative controls:** `node controls.cjs . 33ab28c <yaml>` exits 0. It builds each bad input in a new temporary folder, runs the check, and expects it to fail; all 15 fail as expected, and the temporary folder is removed:
    - `lockfile-compare.cjs`: the base lockfile compared with itself (the 168 entries that only `live-server` needed are still present), and a retained entry with a changed version;
    - `audit-compare.cjs`: the production audits in reverse order;
    - `openapi-check.cjs`: an unreferenced schema, a duplicated `operationId`, and a `$ref` to a missing schema;
    - `config-reads-check.mjs`: four bad reads (member chain, destructuring, alias, inline page script);
    - `module-graph-check.mjs`: a missing export, an untracked file, an import in the wrong letter case, and a missing module script;
    - `line-map.cjs`: a range that did not move, and the old text in the new document;
    - `node --check`: an ES module with a syntax error;
    - `link-check.cjs`: a missing file, a missing heading and a stale known gap;
    - `endpoint-check.cjs`, each stopped before any request or server: an `/api/` path in upper case, a work folder inside the repository, a plan that sets `AIRTABLE_API_KEY`, and a server that loads `.env` from a path and calls `fetch`.
- **6.3** Specialist audit of the diff, on 2026-12-22, on the range `33ab28c..b300297`, in two sessions: `application-security` together with `qa-test-architect`, and `software-architect` together with `devops-infrastructure`. Both read the code, the plan and the evidence, re-ran the checks, and changed nothing. Neither found a blocker, and both found every removal safe. One finding was major and twelve were minor, with notes. Each was checked against the code before it was folded in, and the plan artifacts changed before the scripts and the documents. [design.md](../design.md), section "Review after code", lists every finding and what changed. Facts established while folding them in:
  - **The suggested `NODE_USE_ENV_PROXY=1` was rejected.** `node env-proxy-probe.cjs .` exits 0 and shows, on Node 26.15.1, that without the flag axios reaches the sink for both requests and `fetch` does not, and that with it `fetch` reaches the sink and every axios request fails before it connects, with `ERR_INVALID_ARG_VALUE` (axios's `Host` header does not match the proxy). So the driver keeps the flag unset, and a precondition stops it if `server.js` uses another client.
  - **The working copies were rewritten with LF.** 34 tracked text files had been checked out with CRLF before `.gitattributes` existed. Each was first compared with its blob, CR removed: all 34 equal. Each was then deleted and checked out again; `git ls-files --eol` reports none with CRLF, and `git status` stays clean. So the hashes in the endpoint evidence are those of the committed files, and the driver now checks it: `index.html` is 5,191 bytes, not the 5,291 of the CRLF copy.
  - **The CV PDF in `assets/` holds personal data of the owner.** A scan of its text that masked every digit found it. No value was printed or recorded, and which data it is was told to the owner, not written here (task 6.6). The file's metadata names Microsoft Word, so it is a manual export, not the output of `npm run generate-cv`. Finding AS-10, the backend CV row and the data model record it for the owner.
  - **The runtime advisories** are listed one by one under 2.4.
  - **A denied command:** a command that read the global git configuration was denied. It was not retried in another form. The fixtures of `controls.cjs` were changed so that they need no commit and no global setting.
- **6.4** The after-run also ran again with the new driver, on commit `972c3f5`, the last commit of the review's changes. Its pages, fragments, modules, stylesheets, assets, server and package files are those of `47dc212` (`git diff 47dc212 972c3f5` on them is empty): `node endpoint-check.cjs . <work folder> endpoint-plan.json after <reports folder>`, with the same runtime packages (`npm ls --omit=dev`: axios, cors, dotenv, express). It exited 0. [endpoint-after.md](endpoint-after.md) lists the 40 requests; [endpoint-after.json](endpoint-after.json) holds the same data, the checks, the commit, and the hashes of the plan and the driver, which equal those of 3.1.
  - **Preconditions:** met.
  - **Positive control:** 2 connections at the sink, `ECONNRESET` for both requests.
  - **The route:** `GET /api/emailjs-config` answers 200 with the bytes of `index.html` (5,191 bytes, the same SHA-256 as `/`), and holds no canary value. `HEAD` answers the same status, type and length, with no body.
  - **No outbound call:** the sink counted no connection while the server ran, and none of the 40 responses holds a canary value.
  - **Pages and files:** the 9 pages, the 26 referenced local files, the 4 file names in scripts that git tracks, and the run-time references (`components/header.html`, `components/footer.html`, `cv-print.html`, `index.html`) return 200 with their own bytes, each tracked in the exact letter case; the bytes of all 29 served files equal their blobs. The renamed module, `/js/services/email-service.js`, is one of them.
  - **Removed files:** all 7, the old path of the renamed module included, return the fallback.
  - **Pre-existing gaps:** the same as in 3.1. `assets/og-image.png` is still missing (`content-and-accessibility-fixes`). Only `js/cv-generator.js` still names the html2pdf download file name, because `CONFIG.CV_CONFIG` is gone.
  - **Compared with 3.1:** one page fewer (`cv-template.html`) and one script file name fewer (`cv-template.html` in `CONFIG.CV_CONFIG`). The route moved from the canary values to the fallback.
  - **First run:** before the review, the first driver ran on commit `47dc212` and exited 0 with the same results, apart from the byte counts of the CRLF copies.
- **6.5** The owner waived the manual download of the CV on 2026-12-28, in the chat ("Sí, la acepto"), and took an automatic comparison in its place (constitution, Article 8). The reason: production and this branch give the same file.
  - **How:** Chrome 159.0.8154.113, without a window, opened the home page, pressed the CV button and kept the PDF. The files of each commit came from git, and invented data took the place of the API. Nothing called Airtable.
  - **Result:** `main` (`fab5710`, the version in production) and this branch (`f5b4f8f`) give the same PDF: 2,404,843 bytes, three pages, and the same SHA-256 once the creation date and the id of the file are left out (`650b3397cf21de8e`). A second run of `main` and one of `ci-pipeline` (`8118a2d`) gave that hash too.
  - **Control:** two runs with other invented values gave two other hashes, so the comparison tells different CVs apart.
  - **What it does not show:** the real data, and any other browser.
  - **Found on the way:** the PDF ends with an empty third page, in `main` too. `fix-cv-generation` owns it.
- **6.6** Request of 2026-12-25 (design, "Request after apply"), checked on 2026-12-28 on an exported copy of the branch.
  - **What changed:** findings AS-9 and AS-10, three rows of the backend standards, one row of the data model, and the records of this change. In this report, 2.4 lost one column of its table and two sentences, and 6.3 lost which data the CV PDF holds. The merge of `feat/bootstrap-spec-toolchain` (`3967104`) brought the rule and its other texts.
  - **Specification:** `openspec validate cleanup-unused-files --strict` passes.
  - **Links:** `link-check.cjs` against `33ab28c` reads 21 documents and 83 relative links, and finds no problem beyond the known gap that it lists.
  - **API document:** `openapi-check.cjs` finds no problem.
  - **Search:** the phrases that told how a gap can be abused are in no document of this branch.
  - **Diff:** documents only. No page, script, style, server line or package changed.
- **6.7** Request of 2026-12-28 (design, "Second request after apply"), checked the same day on commit `19df207`.
  - **The file:** git tracks no PDF. No page, fragment, module, stylesheet, `sitemap.xml` or `robots.txt` links the deleted path. Outside the documents, two files hold its name: `js/cv-generator.js`, for the download that it makes in the browser, and `scripts/generate-pdf.js`, for the path that it writes.
  - **On a local server.** The test harness of `ci-pipeline` (commit `5efc9f6`) ran the server of this commit, with a double for both providers:
    - its test "every path answers without the configured values" passes, so every page, and every file that a page references, answers with its own bytes;
    - `GET /assets/Julian_Garcia_CV_Premium.pdf` answers 200 with the 5,191 bytes of `index.html`, as an unknown address does. The same request on a tree that still holds the file answers with its 314,903 bytes, so the check tells both apart;
    - `cv-print.html`, which the CV button loads, `assets/profile.png`, `js/cv-generator.js` and `contacto.html` answer with their own bytes, and the server called no provider.
  - **Specification:** `openspec validate cleanup-unused-files --strict` passes.
  - **Links:** `link-check.cjs` against `33ab28c` reads 83 relative links, and finds no problem beyond the known gap that it lists.
  - **Diff:** the deletion and documents only. No page, script, style, server line or package changed.
  - **The data model** said that `contacto.html` shows only the owner's e-mail. It shows the phone and the address too, and the table now says so.

## 7. Archive readiness

- **7.5** On 2026-12-28 the owner approved in the chat ("sí a todo lo recomendado") that the local checks stand in for the CI aggregate until `ci-pipeline` lands, for pull requests #1, #2, #4 and #5. `AGENTS.md`, section 8, lists the exception with its date. Each merge still needs its own approval.
- **7.3** The guarded merge, on 2026-12-28. The owner merged #1 after its child targeted `main`, and #1's head held `main`'s tip.
  - P is `b5a7e80`, S is `fab5710`, `main` is `fab5710` (S itself), and the tip was `eed7cb0`.
  - Preconditions: S was on `main` (exit 0) and not in the branch (exit 1).
  - Guard A: the branch holds P (exit 0). Guard B: S and P have the same tree, `4bf5000f7c6f`.
  - Step 4 gave the merge commit `da7c36c`. Guard C: its tree is the tip's, `10b1f229bbf0`.
  - Step 6: `main` gained nothing after the squash, so both sides of the first check are empty. Second check: both patch ids are `39108e96e70a`.
  - `main` gained nothing before or after the squash and the tree did not change, so the checks of section 6 need no new run.
