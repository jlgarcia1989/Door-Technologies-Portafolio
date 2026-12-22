# Tasks

Steps from [openspec-tasks-mandatory-steps.md](../../../docs/standards/openspec-tasks-mandatory-steps.md). This change has no spec delta (`skip_specs`, design D1), so it has no scenario keys and no red tests; its checks are the reference searches, the syntax and module-graph checks, and the endpoint check (design D3), which runs once before the removals and once after them.

## 0. Setup

- [ ] 0.1 Branch `fix/cleanup-unused-files` exists and was created before the artifacts. It starts from `feat/bootstrap-spec-toolchain`, not from `main`, because pull request #1 waits for the owner; it is rebased onto `main` once #1 is merged. Verify: `git branch --show-current`, and `git merge-base --is-ancestor feat/bootstrap-spec-toolchain HEAD` exits 0.
- [ ] 0.2 The owner's approval of the plan is recorded: a go-ahead on the Phase 2 queue that names this change (constitution 2.5), given on 2026-12-22 when the owner approved the adoption plan, after asking for unused files to be removed. The owner reviews this plan in its pull request before the merge. Verify: this task and the pull request state the date and how the approval was given.
- [ ] 0.3 `openspec/release-scope.json` classifies `cleanup-unused-files` as `in`. Verify: the file parses as JSON, and the entry names the change.

## 1. Design review before code (Step 0b)

- [ ] 1.1 `software-architect`, `application-security` and `devops-infrastructure` review `design.md`; findings are folded into the artifacts before the first change to code or packages. Verify: `design.md`, section "Review before code", lists the findings and what changed.

## 2. Dependencies

- [ ] 2.1 Run `npm audit` and `npm audit --omit=dev` on the current lockfile, before any package change. Verify: the counts by severity are recorded in the pull request.
- [ ] 2.2 In `package.json`, remove `live-server` and move `jsdom` and `puppeteer` to `devDependencies` with the same ranges; then run `npm install --package-lock-only --ignore-scripts`. Verify: the `package-lock.json` diff shows only the removal of `live-server`'s packages and the `dev` flag on the moved packages' trees; every runtime package keeps its locked version.
- [ ] 2.3 `npm ci --omit=dev --ignore-scripts` installs only the runtime packages. Verify: `npm ls --omit=dev` lists express, cors, dotenv and axios with no error, and neither jsdom nor puppeteer.
- [ ] 2.4 Run both audits again. Verify: the counts are recorded next to those of 2.1, and no advisory is new.
- [ ] 2.5 Update the backend standards (stack table and known gaps) and the `devops-infrastructure` agent for the moved packages. Verify: the known-gap row for the runtime dependencies is gone, and the stack table and the agent match `package.json`.

## 3. Baseline endpoint check

- [ ] 3.1 Run the endpoint check (design D3) on the code before any removal, with the runtime packages of 2.3. Verify: it reports `GET /api/emailjs-config` serving the dummy EmailJS values, which proves that the check detects the route; any other failure is recorded in the pull request with the change that owns it.

## 4. Remove the unused route

- [ ] 4.1 Remove `GET /api/emailjs-config` from `server.js`, and the path and the `EmailJsConfig` schema from `docs/reference/api-spec.yml`; update the route lists in the backend standards and the `software-architect` agent. Verify: `git grep -n "emailjs-config\|EmailJsConfig"` finds only this change's artifacts; the OpenAPI file parses with 0 unresolved references; the endpoint check (6.4) passes.

## 5. Remove unused browser code and files

- [ ] 5.1 Delete `js/services/airtableService.js`; remove `EmailService._getHtmlTemplate`, `CONFIG.CV_CONFIG`, and `CONFIG.AIRTABLE.API_KEY` and `BASE_ID`; remove the unused `CONFIG` imports in `cv-print.html` and `js/cv-generator.js`, and `isLocal` in `cv-print.html`. Verify: `git grep` finds no reference to any removed name in pages, modules or scripts; the syntax and module-graph checks (6.2) pass.
- [ ] 5.2 Delete `cv-template.html`, `skills-lock.json`, `assets/antigravity_platform_mockup.png`, `assets/securefin_system_mockup.png` and `assets/signature.png`. Verify: `git grep` finds no reference to any of them in pages, modules, stylesheets, scripts, `sitemap.xml` or `robots.txt`.
- [ ] 5.3 Remove the console banner from `js/main.js`. Verify: `git grep -n "console" js/main.js` finds nothing; the syntax check (6.2) passes.
- [ ] 5.4 Update the documents that name what 5.1–5.3 removed: the base standards (naming note and known gaps), the frontend standards (known gaps), and finding SA-6 of the `software-architect` agent. Add the generated CV PDF to the backend standards' known gaps, owned by `fix-cv-generation`. Verify: `git grep` finds no stale mention outside `openspec/changes/` and the legacy documents listed as out of scope in the proposal.
- [ ] 5.5 Every line reference into `server.js`, `cv-print.html` or `js/cv-generator.js` in the documents and the agents still points at the same code (findings AS-2, AS-3, AS-6, SA-1, SA-2 and SA-4). Verify: a script compares, for each reference, the old lines in the base commit with the new lines in the edited file; all match, and the list is recorded in the pull request.

## 6. Verification

- [ ] 6.1 Full suites: the project has no test suite yet (`ci-pipeline`, C2, adds it). Verify: the pull request records that fact instead of a count.
- [ ] 6.2 Static gates. ESLint with SonarJS, cognitive complexity, coverage and trace check are not installed yet (C2, C7) and are reported as missing. Run instead: `node --check` on every changed JavaScript file and on the inline module of `cv-print.html`, and a module-graph check that every relative `import` in `js/` and in the pages' inline modules names an existing file and an exported name, without running any module. Verify: all pass; the output is recorded.
- [ ] 6.3 Specialist audit of the diff: `software-architect`, `application-security`, `devops-infrastructure`. Verify: findings fixed in this change, or listed with the change that owns them.
- [ ] 6.4 Endpoint check (design D3) after the removals: `GET /api/emailjs-config` returns the `index.html` fallback and none of the dummy values; every page, and every local file that a page, a fragment, a stylesheet or a module references, returns 200 with the bytes of the file on disk; each removed file returns the fallback. Verify: the commands and results are recorded in the pull request, next to the baseline of 3.1.
- [ ] 6.5 UI checks. Automatable: no browser suite is installed yet (C2), reported as missing; the pages' markup and modules change only as listed, covered by 6.2 and 6.4. Genuinely manual (the owner): download the CV once after the merge, or locally with the real credentials, and confirm the PDF looks as before, because `cv-print.html` changed. Verify: the owner's confirmation is recorded in the pull request.

## 7. Archive readiness

- [ ] 7.1 Before the merge, the owner confirms that Render's build command runs no script of `scripts/` (design, Risks). Verify: the answer is recorded in the pull request.
- [ ] 7.2 Every task above is ticked with its evidence, and the release-scope entry is current. Verify: `openspec status --change cleanup-unused-files` shows every artifact done or skipped, and `openspec validate cleanup-unused-files --strict` exits 0.

## Workflow follow-up

- After the merge: archive the change, remove its entry from `openspec/release-scope.json`, and run `openspec validate --specs --strict` locally (no CI runs it yet).
