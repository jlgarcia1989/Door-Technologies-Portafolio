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
- [x] 0.4 The pull request asks the owner:
  1. which Node.js version Render runs and where it comes from (a `NODE_VERSION` variable in Render, or Render's default), whether Render's build runs `npm test`, and approval of `.nvmrc` with that version (design D10);
  2. the name of the browser suite, and its place in the queue, before `secure-airtable-proxy` is planned (design D1);
  3. approval of the future list of critical modules, starting with `server.js` (design D4);
  4. the repository security settings (design D11, D12):
     - Dependabot alerts and security updates;
     - secret scanning with push protection;
     - approval for workflows from outside contributors;
  5. whether gitleaks and actionlint may be downloaded to the development machine (design D11);
  6. approval of the first audit baseline: each development advisory, owned by `fix-cv-generation`, with an expiry (design D8);
  7. the renewed approval of the manifest, with its two new exceptions, `test` and `coverage-exclusions.json` (design D13).
  - Verify: the seven questions are in the pull request. The answers are task 18.1.

## 1. Design review before code (Step 0b)

- [x] 1.1 `software-architect`, `devops-infrastructure`, `application-security` and `qa-test-architect` reviewed `design.md` at `66da634`. Their findings were checked in the code and folded into the artifacts before any test was written. Verify: `design.md`, section "Review before code (Step 0b)", lists each finding and what changed.

## 2. Test command

- [x] 2.1 Add `test` to the scripts of `package.json`, with explicit globs for the test files (`tests/**/*.test.cjs` and `scripts/**/*.test.mjs`), before any test exists, so every red and green run uses the command CI uses. No package is added. `test:coverage` comes with the coverage scope (task 6.1), so that its include globs have one source. Verify: `npm test` runs and reports no test; `npm ls --omit=dev` lists the same packages as before. Found on the way: a glob that matches nothing passes with 0 tests, so task 6.1 adds a guard. Found in task 3.2: a test that fails while a server runs leaves the IPC channel open, and the test process never ends. `--test-force-exit` ends it when its tests are done, which also disconnects every server, and the preload stops it cleanly. The probe of 2026-12-22 showed a run with an open handle end in 1 s with the flag, and still running after 8 s without it. `test:coverage` (task 6.1) takes the same flag, and the same `--require ./tests/support/loads-guard.cjs`, which gives every test process the loads guard (design D3). Task 2.2 moves these paths to `test/`.
- [x] 2.2 Move the tests to the paths of standard 1.2.0 before the next task (design D13). The plan update of 2026-12-23 added this task, after 3.2:
  - `git mv tests test`, so the 21 files keep their history;
  - in `package.json`, the `test` script's glob becomes `test/**/*.test.cjs`, and its preload `./test/support/loads-guard.cjs`;
  - every other consumer of an old path follows; today `git grep` finds two, in `loads-guard.test.cjs`: `tests` and `scripts/qa`, which becomes `scripts/quality`;
  - `project-structure.json` gains the exception `test`, and its `rule` says that the approval waits for this pull request too (design D13).
  - The evidence in `reports/`, `mutation-check.cjs` included, keeps the old path.
  - Verify:
    - `npm test` passes with the counts of the last run before the move, 110 of 110;
    - `git grep -n -e 'tests/' -e "'tests'" -e 'scripts/qa' -e "'qa'" -- . ':!openspec/changes' ':!.agents'` prints nothing; inside `openspec/changes`, only records name the old paths;
    - `git status` lists the 21 files as renames;
    - `project-structure.json` parses, and the exception `test` holds every field, with the owner's fields empty;
    - `git check-ignore --no-index` matches no file under `test/`.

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
- [x] 3.2 Implement the harness in `tests/support/` (`test/support/` after task 2.2) until 3.1 passes. Set the startup limit from the measured starts (design D3). Verify: the run is green with the same counts; the measurement and the limit are in the verification report.
- [ ] 3.3 Write the tests of the inventory first, then the collector (design D3, "Inventory"). The tests use a fixture repository built in a temporary folder, with:
  - a reference in each form: `href`, `src`, `url()`, `import`;
  - a letter-case mismatch;
  - a missing file;
  - a stale entry in each owned list.
  - Verify: red, then green.

## 4. Trace check (test-first)

- [ ] 4.1 Write the tooling tests of the trace check (design D5), see them fail, then implement `scripts/quality/trace/trace-check.mjs`. The tests cover:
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

- [ ] 6.1 Scope and ratchet (design D4): tooling tests first, seen red; then `scripts/quality/coverage/coverage-scope.json`, with the keys `landing` and `tooling`, the `test:coverage` script, which takes its include globs from the scope, and the ratchet. A guard test checks that the globs of `npm test` equal the scope's test globs and that each one matches at least one file, because `node --test` passes with 0 tests when a glob matches nothing. Verify: negative controls fail for a measurement under its floor, for one that beats its floor by a whole point, and for a test glob that matches nothing.
- [ ] 6.2 Diff coverage and unmeasured code: tooling tests first, seen red; then the gates. Verify: negative controls fail for changed lines under 90 % or 80 %, a changed line of a module under `js/`, a changed line inside an inline `<script>` of a page, and new JavaScript that no scope entry measures. A commit of the base branch that this branch has not merged does not count as a change (design D4). The no-report cases report "not run" with their reason.
- [ ] 6.3 Exclusion check and critical modules: tooling tests first, seen red; then the gates and the registries:
  - the app's `coverage-exclusions.json` at the root, with `project` set to `landing` and its manifest exception (design D13), and the tooling's `scripts/quality/coverage/tooling-coverage-exclusions.json`, with `project` set to `tooling`, both with no entries;
  - `critical-modules.json`, empty under `projects.landing`, with its basis.
  - Verify: a negative control for each rule of the standard's registry rules, section 5, and one for a listed module under 100 %; `project-structure.json` holds the exception `coverage-exclusions.json` with every field, the owner's fields empty.

## 7. Audit gate (test-first)

- [ ] 7.1 Write the tooling tests of `scripts/quality/audit/audit-gate.mjs` with recorded `npm audit` output, and no network (design D8). See them fail, then implement the gate. Write `scripts/quality/audit/audit-baseline.json` with each development advisory, its package and GHSA id, `fix-cv-generation`, and the owner's approval pending (task 0.4, question 6). Verify: negative controls fail for:
  - a failing `npm audit`;
  - a runtime advisory;
  - a development advisory not in the baseline;
  - a stale entry;
  - an expired entry.

## 8. Lockfile and link checks (test-first)

- [ ] 8.1 Write the tooling tests of the lockfile check (design D7), see them fail, then implement it in `scripts/quality/lockfile/`. Verify: negative controls fail for a change to an unnamed package, a new entry reachable from another package, and a wrong development flag.
- [ ] 8.2 Move the link check of `cleanup-unused-files` to `scripts/quality/docs/`, with its tests and its known-gap file (design D9). It becomes an `.mjs` file with `*.test.mjs` tests, as `project-structure.md`, section 7, asks, so the glob of `npm test` runs them. Verify: tests first, then green; `npm test` counts the new tests; the frozen copy in that change's `reports/` folder is not edited.

## 9. Runtime upgrades

- [ ] 9.1 Upgrade the six runtime packages inside their ranges with `--min-release-age=5`, and raise the lower bound of `axios` (design D7). Every npm command passes `--ignore-scripts`. Verify:
  - the lockfile check of 8.1 passes for the six packages;
  - the `engines.node` of every changed entry accepts the version production runs (task 0.4, question 1);
  - `npm audit --omit=dev` reports nothing, and the audit gate passes;
  - `npm test` passes, including the outbound scenarios.

## 10. Job selection and verified push (test-first)

- [ ] 10.1 Write the tooling tests of `scripts/ci/ci-changes.mjs` (design D6), see them fail, then implement it. Its API reads are injected, so no test calls GitHub. The tests cover:
  - each path class, including the site files and the registries, and the output `landing`, named after the app;
  - the workflow, the package files and `.nvmrc` selecting everything;
  - a base branch that gained a commit after this branch forked: that commit is not a change of this branch (design D6);
  - a verified push, a push whose tree differs, and an API error, which runs the suites.
  - Verify: red, then green.

## 11. Workflow and repository files

- [ ] 11.1 Write `.github/workflows/ci.yml` (design D6). Each action is pinned to a commit SHA read through the GitHub API, with its version in a comment; the verification report records how each SHA was checked against its tag. Verify:
  - the jobs, permissions, timeouts, concurrency, time zone, Node.js pin and hygiene rules match design D6 and D10, and the app's job and its `changes` output are named `landing`;
  - the structure step warns and passes while the structure check is missing, and `ci-required` requires its success;
  - the skeleton's placeholder check, `grep -nE '^[^#]*[^$]\{\{' .github/workflows/ci.yml`, prints nothing.
- [ ] 11.2 The OpenSpec CLI step of `ci-required` (design D6): `npm view @fission-ai/openspec@2.0.0 dist.integrity` compared with the integrity that the development guide records, then `npm install --global --ignore-scripts --before=<date> @fission-ai/openspec@2.0.0`, then `openspec validate --all --strict`, with `OPENSPEC_TELEMETRY: "0"`. The date is five days before the day the step is written, never earlier than 2026-11-11, and the development guide records it with the CLI's pin. Verify:
  - the integrity in the workflow equals the guide's, and a different value fails the step;
  - `.github/` holds only `workflows/ci.yml`, `dependabot.yml` and `pull_request_template.md`;
  - in the first CI run (11.6), the step prints `openspec --version` as 2.0.0, and the verification report records the date and the installed tree (`npm ls --global --all`).
- [ ] 11.3 Add the gitleaks and actionlint steps and `scripts/quality/secrets/.gitleaks.toml` (design D11), with the versions, licences, release dates, SHA-256 values and signatures confirmed from their releases, and the flags that pass the configuration and the ignore file by path confirmed for the pinned version. One POSIX `sh` script in `scripts/ci/` downloads and checks both binaries, test-first. Verify:
  - the script's tests pass, and a negative control with a wrong checksum stops it;
  - each step checks its binary before it runs it, and only the binary leaves the archive;
  - gitleaks runs with `--redact` and reads its files from `scripts/quality/secrets/`;
  - the pinned version's source confirms that gitleaks also reads a root `.gitleaksignore`, and the step fails when a `.gitleaks.toml` or a `.gitleaksignore` sits at the root;
  - no step uploads its report.
- [ ] 11.4 Add `.github/dependabot.yml` (design D12). Verify: it parses as YAML, and its ecosystems, schedule, cooldown, groups, ignores and prefixes match design D12.
- [ ] 11.5 Add `.github/pull_request_template.md` (design D12). Verify: its sections match the standard's template, with this project's verification lines and the flag of design D6; its static-gates line names the structure check's recorded gap (design D13).
- [ ] 11.6 First CI run on this pull request. Verify:
  - every job passes, and `ci-required` is green;
  - the coverage report lists `server.js` with lines hit;
  - actionlint and gitleaks report nothing, or each finding is handled as design D11 says;
  - the floors in `coverage-floors.json`, under `projects.landing`, and in `trace-floors.json` come from this run, on Linux, with the measurement and the platform in `basis`;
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

- [ ] 16.1 Not applicable: no page, module or stylesheet changes. Verify: `git diff --name-only origin/<base>...HEAD`, where `<base>` is the pull request's base branch, lists no `*.html`, `js/` or `css/` path.

## 17. Documentation (Step N+4)

- [ ] 17.1 Development guide:
  - tools, with gitleaks and actionlint at their pinned versions and their review schedule, and the OpenSpec CLI's install in CI with its date (design D6);
  - commands: `npm test`, `npm run test:coverage`, the gates;
  - the stack profile's statuses;
  - the registries, at the paths of design D13, in place of the lines that say none exists yet and that floors start at 0 (design D4 and D5 set them);
  - the section "Local endpoint check" replaced by the HTTP suite and its harness (design D9);
  - "Project structure": 25 exceptions, with `test` and `coverage-exclusions.json` among those that go with `move-site-to-apps-landing`, and the gap table without the rows this change closes: `.github/`, the three registries, the app's `coverage-exclusions.json`, and `.nvmrc` with task 18.2;
  - open questions: Render's Node.js version, the local tools, the repository settings.
  - Verify: no row says "Planned: `ci-pipeline`" for a gate this change installs; each moved row names its new owner; the gap table names `ci-pipeline` only in the `.nvmrc` row, until task 18.2 deletes it.
- [ ] 17.2 Step N+2 of `docs/standards/openspec-tasks-mandatory-steps.md` points to the HTTP suite. Verify: no document tells a later change to run the endpoint-check driver.
- [ ] 17.3 `docs/infra/README.md`: the CI section covers the workflow, its jobs and permissions, the absence of secrets, Dependabot and its monthly alert review, the repository settings, and the required check. The monthly review also audits the OpenSpec CLI's tree in a scratch folder (design D6), and once checks the first Dependabot run's log for `/.github/actions/*` (design D12). The section records production's Node.js version and its source (design D10). Verify: the section matches `ci.yml` and `dependabot.yml`.
- [ ] 17.4 The documents that say no gate is installed: the quality-gates line of `openspec/config.yaml`, and the "Tests" line of the `software-architect` agent. The `qa-test-architect` and `devops-infrastructure` agents describe the workflow, the gates and the harness. The reports go to `artifacts/`, which `.gitignore` already ignores, with the root `/coverage/` (design D13). Verify: each document matches the code at the end of this change; `git check-ignore --no-index` matches each report path and none of the versioned paths of design D13.
- [ ] 17.5 Known gaps:
  - the base standards' row "No tests, linter or CI" keeps only the linter, owned by C7;
  - the backend standards' rows on the regression test and on the runtime advisories are closed;
  - the backend standards' row on the development advisories points to the audit baseline;
  - the backend standards' rows on the static root and the hard-coded base id add `GET /server.js` and the future scenario of design D2;
  - the frontend standards gain a row for the browser code that nothing measures, owned by the browser suite.
  - Verify: each row matches the code at the end of this change.
- [ ] 17.6 Verify: the link check of 8.2 reports no broken link in the changed documents, and `scripts/link-agent-artifacts.sh --check` passes.

## 18. Archive readiness (Step N+5)

- [ ] 18.1 The owner's answers to 0.4 are recorded in the pull request, in the development guide and, for the Node.js version and the settings, in `docs/infra/README.md`. With the answer to question 7, the manifest's `approval`, its `rule` and its two new exceptions record the owner's approval. Verify: the records match; the audit baseline holds the owner's approval; `approval.reference` in `project-structure.json` names this pull request.
- [ ] 18.2 With the answer to question 1, add `.nvmrc` with the version production runs. Every setup step reads it with `node-version-file: .nvmrc`, and the inline pin goes (design D10). If that version is not 26.15.1, the suites and the coverage probes run on it first. Verify: `.nvmrc` holds exactly the stated version; the workflow sets no `node-version:`; `ci-required` is green on the commit that adds it; the development guide's gap table has no `.nvmrc` row.
- [ ] 18.3 Stacked branch (design, Migration Plan): until #4 merges, this pull request targets `feat/adopt-standard-1-2-0`, and each new commit of that branch comes here with a plain merge. After #4's squash merge, the branch takes `main` through the guarded merge of the development guide, never a rebase or a force push, and the pull request targets `main`. Verify:
  - the preconditions, guards A, B and C, and both patch-id checks hold before a normal push;
  - when `main` gained a commit between #4's last update and its squash, guard B's recovery merges S's first parent first and compares against `git merge-tree --write-tree`, as the guide says;
  - after a conflict, both checks hold outside the conflicted paths, and the report shows the two diffs that the guide names for each of them;
  - `git diff --name-only origin/main...HEAD` lists only this change's files;
  - `ci-required` is green again;
  - the verification report records P, S, `main`, the tip, the preconditions, the guards and the checks.
- [ ] 18.4 After the merge, once `ci-required` has run on `main`: it becomes a required status check on `main`, tied to the GitHub Actions app, after reading the current protection (design D12). Verify: the protection read back through the API names `ci-required`, and nothing else in it changed.
- [ ] 18.5 Every task above is ticked with its evidence, and the release-scope entry is current. Verify: `openspec status --change ci-pipeline` shows every artifact done, and `openspec validate ci-pipeline --strict` exits 0.
