# Tasks

Steps from [openspec-tasks-mandatory-steps.md](../../../docs/standards/openspec-tasks-mandatory-steps.md). The product scenarios carry the keys `provider-configuration/<requirement>/<scenario>`:

- `no-response-reveals-provider-configuration`:
  - `every-path-answers-without-the-configured-values`
  - `the-former-configuration-route-reveals-nothing`
  - `missing-configuration-answers-without-the-configured-values`
- `provider-configuration-goes-only-to-its-provider`:
  - `reading-a-table`
  - `saving-a-record`
  - `sending-a-contact-message`

The harness and the scripts have tooling tests, which prove the gates and carry no tag (design D5). Live tools go under `scripts/` with their tests; evidence goes to this change's `reports/` folder (design D9).

## 0. Setup

- [x] 0.1 Branch `feat/ci-pipeline` exists and was created before the artifacts. It starts from `fix/cleanup-unused-files` at `353496d`, not from `main`, because pull requests #1 and #2 wait for the owner (design, Migration Plan). Verify: `git branch --show-current`, and `git merge-base --is-ancestor 353496d HEAD` exits 0.
- [x] 0.2 The owner's approval of the plan is recorded: a go-ahead on the Phase 2 queue that names this change (constitution 2.5), given on 2026-12-22 when the owner approved the adoption plan. The owner reviews this plan in its pull request before the merge. The new CI tools (gitleaks and actionlint, design D11) and the split of the browser suite (design D1) are listed there for the owner's approval. Verify: this task and the pull request state the date and how the approval was given.
- [x] 0.3 `openspec/release-scope.json` classifies `ci-pipeline` as `in`. Verify: the file parses as JSON, and the entry names the change.
- [ ] 0.4 The pull request asks the owner:
  1. which Node.js version Render runs, and whether Render's build runs `npm test` (design D10);
  2. the name of the browser suite, and its place in the queue, before `secure-airtable-proxy` is planned (design D1);
  3. approval of the future list of critical modules, starting with `server.js` (design D4);
  4. the repository security settings (design D11, D12):
     - Dependabot alerts and security updates;
     - secret scanning with push protection;
     - approval for workflows from outside contributors;
  5. whether gitleaks and actionlint may be downloaded to the development machine (design D11);
  6. approval of the first audit baseline: each development advisory, owned by `fix-cv-generation`, with an expiry (design D8).
  - Verify: the six questions are in the pull request. The answers are task 18.1.

## 1. Design review before code (Step 0b)

- [x] 1.1 `software-architect`, `devops-infrastructure`, `application-security` and `qa-test-architect` reviewed `design.md` at `66da634`. Their findings were checked in the code and folded into the artifacts before any test was written. Verify: `design.md`, section "Review before code (Step 0b)", lists each finding and what changed.

## 2. Test command

- [x] 2.1 Add `test` to the scripts of `package.json`, with explicit globs for the test files (`tests/**/*.test.cjs` and `scripts/**/*.test.mjs`), before any test exists, so every red and green run uses the command CI uses. No package is added. `test:coverage` comes with the coverage scope (task 6.1), so that its include globs have one source. Verify: `npm test` runs and reports no test; `npm ls --omit=dev` lists the same packages as before. Found on the way: a glob that matches nothing passes with 0 tests, so task 6.1 adds a guard. Found in task 3.2: a test that fails while a server runs leaves the IPC channel open, and the test process never ends. `--test-force-exit` ends it when its tests are done, which also disconnects every server, and the preload stops it cleanly. The probe of 2026-12-22 showed a run with an open handle end in 1 s with the flag, and still running after 8 s without it. `test:coverage` (task 6.1) takes the same flag, and the same `--require ./tests/support/loads-guard.cjs`, which gives every test process the loads guard (design D3).

## 3. Server harness (test-first)

- [x] 3.1 Write the tooling tests of the harness (design D3) and see them fail. One or more cases for each of these:
  - **environment:** only the seven provider variables, values generated for the run that match the pattern, and beyond the built names only the two IPC names Node.js adds and, on Windows, the variables libuv adds (design D3);
  - **preconditions:** each forbidden pattern, including assignments to `axios.defaults`, in `server.js` and in a local module it loads, given as source texts;
  - **test double:** it answers only the two provider endpoints, refuses and records every other request and `CONNECT`, and can refuse the provider calls;
  - **positive control:** it requires exactly two records;
  - **request helper:** it maps the site origin to local paths, refuses foreign origins (including protocol-relative and backslash forms) and undeclared `/api/` paths in any letter case, follows no redirect, stops when `NODE_USE_ENV_PROXY` is set, and never prints a body;
  - **scan:** it fails on a canary in a header and on one in a body;
  - **process:** the port is reported over IPC, the server stops on a message and on a disconnect, its coverage is written, and the harness waits for its exit (the probes of 2026-12-22, kept as tests). The working directory is new and removed;
  - **loads:** no test file, harness module or gate script loads `dotenv`, `server.js` or a CV script.
  - Verify: the red run is recorded with its counts.
  - Progress: written one part at a time, each part's tests first and then its implementation (task 3.2). A mutation check on a scratch copy breaks one rule at a time and expects a failing test.
    - Canary values, preconditions and scan: red, three test files failing on the missing modules; green, 30 tests; mutations caught, 14 of 14.
    - Environment: red, one test file failing on the missing module; green, 17 tests, including a real child on Windows; mutations caught, 13 of 13. The probe found the variables libuv adds on Windows, and design D3 now lists them.
    - Test double: red, one test file failing on the missing module; green, 15 tests; mutations caught, 22 of 22. A self-review added two tests after the implementation, for upgrade and malformed requests, and made the double build its address from the address it really bound; the mutation check shows that both tests fail without their code.
    - Positive control: red, one test file failing on the missing module; green, 10 tests, which run the repository's axios and stubs of it in fake repositories; mutations caught, 12 of 12. A self-review found that the scratch copy of the mutation check had no packages, so the real-axios test would have failed for every mutant: the copy now reaches the repository's packages through a junction, removed on its own before the copy.
    - Request helper: red, one test file failing on the missing module; green, 15 tests; mutations caught, 20 of 20. The mutant without a time limit was caught by the test's own timeout, but its open socket kept the test process alive: the workflow's jobs need a time limit (task 11.1).
    - Process: red, one test file failing on the missing module; green, 15 tests; mutations caught, 21 of 21, among them the server preload's. Found on the way: after the harness disconnects, Node.js 26 fires `exit` but never `close`, so the harness waits for the exit and the end of the error output (probe of 2026-12-22); and the preload unrefs its IPC channel, so a server that ends on its own reports its own exit code. The startup limit is 4,000 ms: ten starts on the development machine, the slowest 386 ms; the first CI run measures again (task 11.6). A self-review added tests for the working folder (a fake repository with its own `.env`, which dotenv must not find), a first message that is not the port report, and the time a failed start takes.
    - Loads guard: red, one test file failing on the missing module; green, 8 tests in two files; mutations caught, 9 of 9. A scan of the source text would fail on the tests themselves, so the guard is a resolve hook that `npm test` gives every test process with `--require` (design D3). A self-review found that the guard's tests passed without the flag, because their file loads the guard to test it: two tests moved to a file that never loads it, and which fails without the flag.
    - The final mutation run caught 111 of 111, with a passing baseline run of each test file, in a work folder that holds every tracked file. It replaced the counts of the earlier runs: the self-review of the check found that a test stopped by its own timeout counts as cancelled, not failed, and that the earlier work folder lacked the pages.
    - The evidence of every part, the probes and the startup measurement are in the [verification report](reports/2026-12-22-verification.md), section 3.
- [x] 3.2 Implement the harness in `tests/support/` until 3.1 passes. Set the startup limit from the measured starts (design D3). Verify: the run is green with the same counts; the measurement and the limit are in the verification report.
- [ ] 3.3 Write the tests of the inventory first, then the collector (design D3, "Inventory"). The tests use a fixture repository built in a temporary folder, with:
  - a reference in each form: `href`, `src`, `url()`, `import`;
  - a letter-case mismatch;
  - a missing file;
  - a stale entry in each owned list.
  - Verify: red, then green.

## 4. Trace check (test-first)

- [ ] 4.1 Write the tooling tests of the trace check (design D5), see them fail, then implement `scripts/qa/trace/trace-check.mjs`. The tests cover:
  - deltas applied in order: ADDED, MODIFIED, REMOVED and RENAMED;
  - the coverage rule for requirements and scenarios;
  - out-of-scope requirements listed and not counted;
  - one negative control per failure rule.
  - Verify: red, then green.

## 5. The product tests (red, then green)

- [ ] 5.1 Write the tests of the three scenarios of "No response reveals provider configuration", each tagged with its key. The requests:
  - every page, and every file the pages reference;
  - `GET` and `POST /api/airtable/<table>`: the double's answer, its error, a refused connection, and the API key missing;
  - `POST /api/send-email`:
    - a valid message: the double's answer, its error, a refused connection;
    - missing fields, no JSON body, a malformed JSON body, a body over the parser's limit, a `from_name` that is not a string;
    - the EmailJS configuration missing;
  - unknown paths, including an unknown `/api/` path;
  - `GET` and `HEAD /api/emailjs-config`.
  - Verify: the trace check (4.1) finds the three tags attached.
- [ ] 5.2 Red: run 5.1 on a temporary worktree of `2d15d41`, through the harness's repository-root parameter. Verify: the scenarios fail on `/api/emailjs-config`, which returns the EmailJS canary values, and on no other request. The worktree, and any directory link inside it, are removed afterwards.
- [ ] 5.3 Write the tests of the three scenarios of "Provider configuration goes only to its provider", each tagged with its key. Verify: the trace check finds the three tags attached.
- [ ] 5.4 Red: on a temporary worktree of this branch, apply three single mutations to `server.js`, one at a time: a wrong Airtable host, no `Authorization` header, no `accessToken`. Verify: each mutation fails its own scenario; the worktree is removed afterwards.
- [ ] 5.5 Green on this branch. Verify:
  - the six scenarios pass;
  - the double records no refused request;
  - the evidence lists each request's method, path, status, length and body hash, and never an environment value.

## 6. Coverage gates (test-first)

- [ ] 6.1 Scope and ratchet (design D4): tooling tests first, seen red; then `scripts/qa/coverage/coverage-scope.json`, the `test:coverage` script, which takes its include globs from the scope, and the ratchet. A guard test checks that the globs of `npm test` equal the scope's test globs and that each one matches at least one file, because `node --test` passes with 0 tests when a glob matches nothing. Verify: negative controls fail for a measurement under its floor, for one that beats its floor by a whole point, and for a test glob that matches nothing.
- [ ] 6.2 Diff coverage and unmeasured code: tooling tests first, seen red; then the gates. Verify: negative controls fail for changed lines under 90 % or 80 %, a changed line of a module under `js/`, a changed line inside an inline `<script>` of a page, and new JavaScript outside every application. The no-report cases report "not run" with their reason.
- [ ] 6.3 Exclusion check and critical modules: tooling tests first, seen red; then the gates and the registries:
  - `coverage-exclusions.json` at the root and in `scripts/`, with no entries;
  - `critical-modules.json`, empty, with its basis.
  - Verify: a negative control for each rule of the standard's registry rules, section 5, and one for a listed module under 100 %.

## 7. Audit gate (test-first)

- [ ] 7.1 Write the tooling tests of `scripts/qa/audit/audit-gate.mjs` with recorded `npm audit` output, and no network (design D8). See them fail, then implement the gate. Write `audit-baseline.json` with each development advisory, its package and GHSA id, `fix-cv-generation`, and the owner's approval pending (task 0.4, question 6). Verify: negative controls fail for:
  - a failing `npm audit`;
  - a runtime advisory;
  - a development advisory not in the baseline;
  - a stale entry;
  - an expired entry.

## 8. Lockfile and link checks (test-first)

- [ ] 8.1 Write the tooling tests of the lockfile check (design D7), see them fail, then implement it in `scripts/qa/lockfile/`. Verify: negative controls fail for a change to an unnamed package, a new entry reachable from another package, and a wrong development flag.
- [ ] 8.2 Move the link check of `cleanup-unused-files` to `scripts/qa/docs/`, with its tests and its known-gap file (design D9). Verify: tests first, then green; the frozen copy in that change's `reports/` folder is not edited.

## 9. Runtime upgrades

- [ ] 9.1 Upgrade the six runtime packages inside their ranges with `--min-release-age=5`, and raise the lower bound of `axios` (design D7). Every npm command passes `--ignore-scripts`. Verify:
  - the lockfile check of 8.1 passes for the six packages;
  - the `engines.node` of every changed entry accepts the version production runs (task 0.4, question 1);
  - `npm audit --omit=dev` reports nothing, and the audit gate passes;
  - `npm test` passes, including the outbound scenarios.

## 10. Job selection and verified push (test-first)

- [ ] 10.1 Write the tooling tests of `scripts/ci/ci-changes.mjs` (design D6), see them fail, then implement it. Its API reads are injected, so no test calls GitHub. The tests cover:
  - each path class, including the site files and the registries;
  - the workflow, package files and tool lockfile selecting everything;
  - a verified push, a push whose tree differs, and an API error, which runs the suites.
  - Verify: red, then green.

## 11. Workflow and repository files

- [ ] 11.1 Write `.github/workflows/ci.yml` (design D6). Each action is pinned to a commit SHA read through the GitHub API, with its version in a comment; the verification report records how each SHA was checked against its tag. Verify: the jobs, permissions, timeouts, concurrency, time zone, Node.js pin and hygiene rules match design D6 and D10.
- [ ] 11.2 Add `.github/tools/openspec/` with `package.json` and its lockfile, pinning `@fission-ai/openspec` 2.0.0 with the integrity recorded in the development guide. Verify: `npm ci --ignore-scripts` in that folder installs it, and `openspec --version` prints 2.0.0.
- [ ] 11.3 Add the gitleaks and actionlint steps and `.gitleaks.toml` (design D11), with the versions, licences, release dates, SHA-256 values and signatures confirmed from their releases. Verify: each step checks the binary before it runs it; gitleaks runs with `--redact`, and no step uploads its report.
- [ ] 11.4 Add `.github/dependabot.yml` (design D12). Verify: it parses as YAML, and its ecosystems, schedule, cooldown, groups, ignores and prefixes match design D12.
- [ ] 11.5 Add `.github/pull_request_template.md` (design D12). Verify: its sections match the standard's template, with this project's verification lines and the flag of design D6.
- [ ] 11.6 First CI run on this pull request. Verify:
  - every job passes, and `ci-required` is green;
  - the coverage report lists `server.js` with lines hit;
  - actionlint and gitleaks report nothing, or each finding is handled as design D11 says;
  - the floors in `coverage-floors.json` and `trace-floors.json` come from this run, on Linux, with the measurement and the platform in `basis`;
  - the run links are in the verification report.
- [ ] 11.7 A temporary commit that makes one test fail turns `ci-required` red, and a new commit reverts it. Verify: both run links are in the verification report.

## 12. Existing tests (Step N)

- [ ] 12.1 No test existed before this change. Verify: `git ls-files` on `353496d` holds no test file; the verification report records that there was nothing to update.

## 13. Full suites (Step N+1)

- [ ] 13.1 Run `npm test` and `npm run test:coverage` locally, one at a time, with nothing else heavy running. Verify: the commands, counts and status are in `reports/YYYY-MM-DD-step-N+1-tests-and-data.md`; no test touched Airtable, EmailJS or `.env`; there is no database state to restore.

## 14. Static quality gates (Step N+1b)

- [ ] 14.1 `node --check` passes on every new or changed script, and actionlint passes in CI.
  - ESLint, SonarJS and cognitive complexity are reported as missing, owned by `lint-and-complexity-gates`.
  - The coverage gates, the trace check, the audit gate and the link check pass.
  - Verify: the report lists each gate as passed or missing.
- [ ] 14.2 Specialist audit of the diff: `software-architect`, `application-security`, `devops-infrastructure` and `qa-test-architect`. Verify: the findings, and the commit that fixed each one, are in `design.md`, section "Review after code".

## 15. Endpoint verification (Step N+2)

- [ ] 15.1 This change changes no endpoint. The HTTP suite of section 5 is the endpoint check: it starts the local server through the harness and requests every branch of every route. Verify: the verification report holds the request table of 5.5.

## 16. UI verification (Step N+3)

- [ ] 16.1 Not applicable: no page, module or stylesheet changes. Verify: `git diff --name-only 353496d` lists no `*.html`, `js/` or `css/` path.

## 17. Documentation (Step N+4)

- [ ] 17.1 Development guide:
  - tools, with gitleaks and actionlint at their pinned versions and their review schedule;
  - commands: `npm test`, `npm run test:coverage`, the gates;
  - the stack profile's statuses;
  - the registries;
  - the section "Local endpoint check" replaced by the HTTP suite and its harness (design D9);
  - open questions: Render's Node.js version, the local tools, the repository settings.
  - Verify: no row says "Planned: `ci-pipeline`" for a gate this change installs, and each moved row names its new owner.
- [ ] 17.2 Step N+2 of `docs/standards/openspec-tasks-mandatory-steps.md` points to the HTTP suite. Verify: no document tells a later change to run the endpoint-check driver.
- [ ] 17.3 `docs/infra/README.md`: the CI section covers the workflow, its jobs and permissions, the absence of secrets, Dependabot and its monthly alert review, the repository settings, and the required check. Verify: the section matches `ci.yml` and `dependabot.yml`.
- [ ] 17.4 The documents that say no gate is installed: the quality-gates line of `openspec/config.yaml`, and the "Tests" line of the `software-architect` agent. The `qa-test-architect` and `devops-infrastructure` agents describe the workflow, the gates and the harness. `.gitignore` ignores `qa-artifacts/` and the coverage output. Verify: each document matches the code at the end of this change.
- [ ] 17.5 Known gaps:
  - the base standards' row "No tests, linter or CI" keeps only the linter, owned by C7;
  - the backend standards' rows on the regression test and on the runtime advisories are closed;
  - the backend standards' row on the development advisories points to the audit baseline;
  - the backend standards' rows on the static root and the hard-coded base id add `GET /server.js` and the future scenario of design D2;
  - the frontend standards gain a row for the browser code that nothing measures, owned by the browser suite.
  - Verify: each row matches the code at the end of this change.
- [ ] 17.6 Verify: the link check of 8.2 reports no broken link in the changed documents, and `scripts/link-agent-artifacts.sh --check` passes.

## 18. Archive readiness (Step N+5)

- [ ] 18.1 The owner's answers to 0.4 are recorded in the pull request, in the development guide and, for the Node.js version and the settings, in `docs/infra/README.md`. Verify: the records match, and the audit baseline holds the owner's approval.
- [ ] 18.2 Stacked branch (design, Migration Plan): before #2 merges, this pull request targets `main`; after #2's squash merge, the branch is rebased onto `origin/main` and pushed with `--force-with-lease=feat/ci-pipeline:<sha>`. Verify: `git log origin/main..HEAD` lists only this change's commits; `ci-required` is green again; the verification report maps each old commit id to its new one.
- [ ] 18.3 After the merge, once `ci-required` has run on `main`: it becomes a required status check on `main`, tied to the GitHub Actions app, after reading the current protection (design D12). Verify: the protection read back through the API names `ci-required`, and nothing else in it changed.
- [ ] 18.4 Every task above is ticked with its evidence, and the release-scope entry is current. Verify: `openspec status --change ci-pipeline` shows every artifact done, and `openspec validate ci-pipeline --strict` exits 0.
