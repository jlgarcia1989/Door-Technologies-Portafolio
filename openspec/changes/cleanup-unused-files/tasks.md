# Tasks

Steps from [openspec-tasks-mandatory-steps.md](../../../docs/standards/openspec-tasks-mandatory-steps.md). This change has no spec delta (`skip_specs`, design D1), so it has no scenario keys and no red tests. Its checks are the reference searches, the syntax, module-graph, link and lockfile checks, and the endpoint check (design D3), which runs once before the removals and once after them. The check scripts, their inputs (the raw audit reports, the endpoint plan and the line map), their results, and `controls.cjs`, which rebuilds every negative control, stay in this change's `reports/` folder.

## 0. Setup

- [x] 0.1 Branch `fix/cleanup-unused-files` exists and was created before the artifacts. It starts from `feat/bootstrap-spec-toolchain`, not from `main`, because pull request #1 waits for the owner (Migration Plan; task 7.3). Verify: `git branch --show-current`, and `git merge-base --is-ancestor feat/bootstrap-spec-toolchain HEAD` exits 0.
- [x] 0.2 The owner's approval of the plan is recorded: a go-ahead on the Phase 2 queue that names this change (constitution 2.5), given on 2026-12-22 when the owner approved the adoption plan, after asking for unused files to be removed. The owner reviews this plan in its pull request before the merge. Verify: this task and the pull request state the date and how the approval was given.
- [x] 0.3 `openspec/release-scope.json` classifies `cleanup-unused-files` as `in`. Verify: the file parses as JSON, and the entry names the change.
- [x] 0.4 The owner is asked, in the pull request, for Render's build command and start command, whether `NODE_ENV` or another setting leaves out development dependencies, and whether the build installs from the lockfile. Verify: the question is in the pull request; the answer is task 7.1.

## 1. Design review before code (Step 0b)

- [x] 1.1 `software-architect`, `application-security` and `devops-infrastructure` review `design.md`; findings are folded into the artifacts before the first change to code or packages. Verify: `design.md`, section "Review before code", lists the findings and what changed.

## 2. Dependencies

Never `npm audit fix`: it rewrites versions and runs install scripts. Every npm command here that installs passes `--ignore-scripts`.

- [x] 2.1 Run `npm audit` and `npm audit --omit=dev` on the current lockfile, before any package change. Verify: the counts by severity are recorded.
- [x] 2.2 In `package.json`, remove `live-server` and move `jsdom` and `puppeteer` to `devDependencies` with the same ranges; then run `npm install --package-lock-only --ignore-scripts`. Verify, as a gate for 2.3 (design D2): the lockfile comparison script passes, and `npm ls --package-lock-only` and `npm ls --package-lock-only --omit=dev` exit 0.
- [x] 2.3 `npm ci --omit=dev --ignore-scripts` installs only the runtime packages. Verify: `npm ls --omit=dev` lists express, cors, dotenv and axios with no error, and neither jsdom nor puppeteer.
- [x] 2.4 Run both audits again. Verify: the counts are recorded next to those of 2.1; no advisory is new; each remaining advisory is recorded with the change that owns it, and each runtime advisory also with its id and fixed version; the four raw reports are kept in `reports/`.
- [x] 2.5 Update the backend standards (stack table and known gaps), the `devops-infrastructure` agent and the Render open question of the development guide for the moved packages, and record the advisories that remain after 2.4 as known gaps with the changes that own them. Verify: the known-gap row for the runtime dependencies is gone; the stack table and the agent match `package.json`; the new known-gap rows match the audits of 2.4.

## 3. Baseline endpoint check

- [x] 3.1 Run the endpoint check (design D3) on the code before any removal, with the runtime packages of 2.3. Verify: the driver's preconditions hold (dotenv with no path, axios as the server's only outbound client); the positive control counts exactly two connections at the sink (axios over `https://` and `http://`); the run reports `GET` and `HEAD` of `/api/emailjs-config` serving the EmailJS canary values, which proves that the check detects the route; the sink counts no other connection; any other failure is recorded with the change that owns it. After the review of 6.3 changed the driver, the run is repeated with the new driver on a temporary worktree of commit `2d15d41`, whose code precedes every removal.

## 4. Remove the unused route

- [x] 4.1 Remove `GET /api/emailjs-config` from `server.js`, and the path and the `EmailJsConfig` schema from `docs/reference/api-spec.yml`, whose `info.version` becomes 2.0.0 (design D6). Update the route lists in the backend standards and in the `software-architect` and `backend-developer` agents. Verify: `git grep -n "emailjs-config\|EmailJsConfig"` finds only this change's artifacts and the known-gap rows that record the route's history; the OpenAPI check (the `yaml` package of the pinned OpenSpec install) parses the file, with every `$ref` resolved and unique `operationId`s; the endpoint check (6.4) passes.

## 5. Remove unused browser code and files

- [x] 5.1 Delete `js/services/airtableService.js`; remove `EmailService._getHtmlTemplate`, `CONFIG.CV_CONFIG`, and `CONFIG.AIRTABLE.API_KEY` and `BASE_ID`; remove the unused `CONFIG` imports in `cv-print.html` and `js/cv-generator.js`, and `isLocal` with its comment in `cv-print.html`. Replace the header comment of `js/config.js` with an English one (validation rules and placeholders only, never a credential, because every visitor downloads the file), and translate the headers of `js/cv-generator.js` and of the inline module of `cv-print.html`, whose imports change. Verify: `git grep -n "airtableService\|_getHtmlTemplate\|CV_CONFIG\|isLocal"` finds nothing in pages, modules or scripts; `git grep -n "API_KEY\|BASE_ID" -- js cv-print.html` finds nothing (both names stay, correctly, in `server.js` and `scripts/`); a check confirms that every `CONFIG.` read in `js/` and in the pages names a key that `js/config.js` still defines; the syntax and module-graph checks (6.2) pass.
- [x] 5.2 Rename `js/services/emailService.js` to `js/services/email-service.js` with `git mv` (design D5). Update the import in `js/contact.js`, translate that file's header, and update every document that names the old path: `docs/reference/api-spec.yml`, `docs/reference/data-model.md`, the base standards and the `software-architect` agent. Verify: `git grep -n "emailService\.js"` finds only this change's artifacts; `git log --follow` on the new name reaches the file's first commit; the module-graph check (6.2) passes.
- [x] 5.3 Delete `cv-template.html`, `skills-lock.json`, `assets/antigravity_platform_mockup.png`, `assets/securefin_system_mockup.png` and `assets/signature.png`. Verify: `git grep` finds no reference to any of them in pages, modules, stylesheets, scripts, `sitemap.xml` or `robots.txt`.
- [x] 5.4 Remove the console banner from `js/main.js`, with its comment, and translate the comments of the block it sat in. Verify: `git grep -n "console" js/main.js` finds nothing; the syntax check (6.2) passes.
- [x] 5.5 Update the documents that name what 5.1–5.4 removed or changed:
  - the base standards: the naming note, the browser configuration rule and the known gaps;
  - the frontend standards: section 1 (the pages that load the fonts), the browser configuration rule and the known gaps;
  - finding SA-6 of the `software-architect` agent, and a new finding AS-9 of the `application-security` agent for the EmailJS identifiers already disclosed;
  - `README.md`: the local-setup section, rewritten in English and pointing to the development guide, and the project tree, which stops naming `AirtableService`;
  - the development guide: the endpoint-check mode of design D3, to which Step N+2 of the mandatory steps now points;
  - the backend standards' known gaps, three new rows: the generated CV PDF (`fix-cv-generation`), the EmailJS identifiers already disclosed (the owner, then `harden-contact-email`), and the missing regression test for "no route returns provider configuration" (`ci-pipeline` for the test, `harden-contact-email` for the requirement);
  - the frontend standards' known gaps, two new rows: the unused local variables of `js/main.js` (`lint-and-complexity-gates`) and the debugging output of the contact form and the e-mail service (`harden-contact-email`); the Subresource Integrity row hands `harden-contact-email` the deletion of the EmailJS SDK script and its fallback;
  - a short English banner on `DOCUMENTACION.md` and on the Spanish security section of `README.md`, which repeat the defects corrected above;
  - from the review of 6.3: finding AS-10 of the `application-security` agent and a row of the data model, because the CV PDF in `assets/` holds personal data of the owner; finding AS-7, whose EmailJS SDK fallback can never work; and the runtime advisory row of the backend standards.

  Verify: a search for every removed name finds no stale mention outside `openspec/changes/`, the known-gap rows that record history, and the legacy documents out of scope (`DOCUMENTACION.md`, `CHANGELOG.md` and the Spanish sections of `README.md`), whose remaining mentions the pull request lists with their lines; `link-check.cjs` resolves every relative link and heading anchor in the documents this change edits, and fails on any broken one except a pre-existing gap that it lists with its owning change.
- [x] 5.6 Every line reference into `server.js`, `cv-print.html` or `js/cv-generator.js` in the documents and the agents still points at the same code (findings AS-2, AS-3, AS-6, SA-1, SA-2 and SA-4). Verify: a script compares, for each reference, the old lines in the base commit with the new lines in the edited file; all match, and the list is recorded.

## 6. Verification

- [x] 6.1 Existing tests and full suites (Steps N and N+1): no test exists to update. Verify: `git ls-files` finds no test file (`*.test.*`, `*.spec.*`, or a `test`, `tests` or `__tests__` folder); the pull request records that the project has no suite yet (`ci-pipeline`, C2, adds it) instead of a count.
- [x] 6.2 Static gates. ESLint with SonarJS, cognitive complexity, coverage and trace check are not installed yet (C2, C7) and are reported as missing. Run instead: `node --check` on every changed JavaScript file and on the inline module of `cv-print.html`; the module-graph check, which parses every module in `js/` and every inline module of the pages and links the graph without running it, so a missing file or export fails, and a path that git does not track with exactly that letter case fails too; the OpenAPI check; and `controls.cjs`, which rebuilds the negative control of every check script in a temporary folder. Verify: all pass, and every negative control fails as expected; the output is recorded.
- [x] 6.3 Specialist audit of the diff: `software-architect`, `application-security`, `devops-infrastructure`, and `qa-test-architect`, because D1 and D3 replace a test with a scripted check. Verify: findings fixed in this change, or listed with the change that owns them.
- [x] 6.4 Endpoint check (design D3) after the removals. The preconditions hold; the positive control counts two connections; `GET` and `HEAD` of `/api/emailjs-config` return the `index.html` fallback; no response body holds a canary; the sink receives no other connection. Every page, and every local file that a page, a fragment, a stylesheet or a module references, is tracked by git with exactly that letter case and returns 200 with the bytes of the file on disk, which equal its blob in HEAD. That includes the run-time references: `components/header.html`, `components/footer.html`, `cv-print.html` and `index.html`. Each removed file, and the old path of the renamed module, returns the fallback; a missing file fails unless the driver lists it as a pre-existing gap. Verify: the per-URL results are kept in `reports/` and summarized in the pull request, next to the baseline of 3.1.
- [ ] 6.5 UI checks (Step N+3).
  - **Automatable:** no browser suite is installed yet (C2), so this is reported as missing. The pages' markup and modules change only as listed, which 6.2 and 6.4 cover.
  - **Genuinely manual (the owner), before the merge:** the CV PDF, because `cv-print.html` changed. The test-double mode of D3 serves no CV data, and only the owner may use the real data. So the owner either downloads the CV from this branch on a local server they start with their own credentials, and confirms it matches the one from production, or waives the check in the pull request with a date and a reason (constitution, Article 8).

  Verify: the confirmation or the waiver is recorded in the pull request.
- [x] 6.6 Request of 2026-12-25 (design, "Request after apply"): the documents and the records of this change name each security gap and the change that fixes it, and no longer say how it can be abused. Verify:
  - `openspec validate cleanup-unused-files --strict` exits 0;
  - the link check passes over the Markdown files that this request changes, except the pre-existing gaps that it lists;
  - a search for the phrases that told how a gap can be abused finds nothing in the documents of this branch;
  - the diff holds documents only.
- [ ] 6.7 Request of 2026-12-28 (design, "Second request after apply"): delete `assets/Julian_Garcia_CV_Premium.pdf`, and update the documents that describe it. Verify:
  - git tracks no PDF, and no page, fragment, module, stylesheet, `sitemap.xml` or `robots.txt` links the deleted path. Outside the documents, only `js/cv-generator.js` (the name of the download) and `scripts/generate-pdf.js` (the path that it writes) hold the file name;
  - on a local server with both providers replaced, the deleted address answers what an unknown address answers, and the page that the CV button loads, its image and the pages still answer with their own bytes;
  - `openspec validate cleanup-unused-files --strict` exits 0, and the link check passes over the documents that this request changes, except the pre-existing gap that it lists;
  - the diff holds the deletion and documents only.

## 7. Archive readiness

- [ ] 7.1 The owner's answer to 0.4 is recorded in the pull request, in `docs/infra/README.md` and in the development guide's open questions; it confirms that Render's build runs no script of `scripts/` (design, Risks). Verify: the three records match.
- [ ] 7.2 The owner's actions for the EmailJS identifiers already disclosed, in this order (proposal, Impact). All are owner-only actions in EmailJS and Render.
  1. Before the merge: require the private key in the EmailJS account, unless it is already required, which is safe only if Render already holds `EMAILJS_PRIVATE_KEY`; then confirm that the next contact notification still arrives.
  2. After the release, once Render shows that the deploy without the route succeeded: decide whether to regenerate the public key, and update `EMAILJS_PUBLIC_KEY` in Render if so.
  3. Review EmailJS's send history since 2026-04-24, if the account keeps one, for e-mails the site did not send.

  Verify: the pull request records the answer to step 1 before the merge; the known-gap row and finding AS-9 record steps 2 and 3 until they are done; `harden-contact-email` starts only after step 1.
- [x] 7.3 Stacked branch (Migration Plan, plan updates of 2026-12-23): before #1 merges, this pull request targets `main`, and #1's head holds `main`'s tip. Until the guarded merge is pushed, GitHub's "Update branch", "Resolve conflicts" and "Squash and merge" stay unused on this pull request. After #1's squash merge, the branch takes `main` with the guarded merge of the Migration Plan, never a rebase or a force push. Verify:
  - the preconditions and guards A, B and C pass, and their output goes into the verification report, with P, S and `main`'s commit;
  - both patch-id checks of step 6 pass; after a conflict resolved by hand, they pass outside the conflicted paths, and the report shows each conflicted path's two diffs;
  - the push is a fast-forward;
  - `git diff --stat origin/main HEAD` lists only this change's files;
  - when `main` gained nothing before or after the squash, the tree is unchanged, so the checks of section 6 need no re-run. Otherwise they run again.
- [ ] 7.4 Every task above is ticked with its evidence, and the release-scope entry is current. Verify: `openspec status --change cleanup-unused-files` shows every artifact done or skipped, and `openspec validate cleanup-unused-files --strict` exits 0.
- [x] 7.5 The merge rule of `AGENTS.md` (section 8) asks for the CI aggregate green, and no CI exists until `ci-pipeline` (C2), which comes after this change. The owner decides whether the local checks of section 6 stand in for CI until `ci-pipeline` lands, as a dated exception that also covers pull request #1. Verify: the decision is in the pull request, and an approved exception is listed in `AGENTS.md`, section 8, with its date and approver, before the merge.

## Workflow follow-up

- After the merge: archive the change, remove its entry from `openspec/release-scope.json`, and run `openspec validate --specs --strict` locally (no CI runs it yet).
