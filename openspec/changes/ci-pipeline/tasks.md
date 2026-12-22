# Tasks

Steps from [openspec-tasks-mandatory-steps.md](../../../docs/standards/openspec-tasks-mandatory-steps.md). The product scenarios are `provider-configuration/no-response-reveals-provider-configuration/every-path-answers-without-the-configured-values` and `provider-configuration/no-response-reveals-provider-configuration/the-former-configuration-route-reveals-nothing`. The harness and the scripts have tooling tests, which prove the gates and carry no tag (design D5). Evidence goes to `reports/` in this change's folder.

## 0. Setup

- [x] 0.1 Branch `feat/ci-pipeline` exists and was created before the artifacts. It starts from `fix/cleanup-unused-files` at `353496d`, not from `main`, because pull requests #1 and #2 wait for the owner (design, Migration Plan). Verify: `git branch --show-current`, and `git merge-base --is-ancestor 353496d HEAD` exits 0.
- [x] 0.2 The owner's approval of the plan is recorded: a go-ahead on the Phase 2 queue that names this change (constitution 2.5), given on 2026-12-22 when the owner approved the adoption plan. The owner reviews this plan in its pull request before the merge. The new CI tools (gitleaks and actionlint, design D11) and the split of the browser suite (design D1) are listed there for the owner's approval. Verify: this task and the pull request state the date and how the approval was given.
- [x] 0.3 `openspec/release-scope.json` classifies `ci-pipeline` as `in`. Verify: the file parses as JSON, and the entry names the change.
- [ ] 0.4 The pull request asks the owner:
  1. which Node.js version Render runs (design D10);
  2. the name and place in the queue of the browser suite (design D1);
  3. approval of the future list of critical modules, starting with `server.js` (design D4);
  4. whether to turn on Dependabot security updates (design D12);
  5. whether gitleaks and actionlint may be downloaded to the development machine (design D11).
  - Verify: the five questions are in the pull request; the answers are task 13.1.

## 1. Design review before code (Step 0b)

- [ ] 1.1 `software-architect`, `devops-infrastructure`, `application-security` and `qa-test-architect` review `design.md`. Their findings are folded into the artifacts before the first test is written. Verify: `design.md`, section "Review before code (Step 0b)", lists each finding and what changed.

## 2. Server harness (test-first)

- [ ] 2.1 Probe the clean stop of design D3. A throwaway script starts `server.js` with the IPC preload and `NODE_V8_COVERAGE`, sends one request, and sends the stop message. Verify: the process exits with code 0, and the coverage report lists `server.js` with the lines of the static middleware hit. The probe is recorded in the verification report and deleted.
- [ ] 2.2 Write the tooling tests of the harness's safeguards, and see them fail. The cases:
  - it refuses each forbidden variable, and a canary outside `^canary_[a-z0-9_]+$`;
  - the precondition check rejects each forbidden pattern, using source texts given to it, never files;
  - the sink refuses and counts every connection;
  - the positive control requires exactly two connections;
  - the working directory is a new temporary folder outside the repository, removed after the stop;
  - the child's environment holds only the allowed names.
  - Verify: the red run is recorded with its counts.
- [ ] 2.3 Implement the harness in `tests/support/` until 2.2 passes. Verify: the run is green with the same counts, and `node --check` passes on every file.
- [ ] 2.4 Write the tests of the inventory helper first, then the helper. Its rules:
  - the pages, fragments, modules, stylesheets and referenced files come from `git ls-files`;
  - a file counts only with exactly the letter case git tracks;
  - a served file passes only when its body equals the file on disk.
  - Verify: red, then green; a fixture repository built in a temporary folder covers the letter-case and missing-file cases.

## 3. The regression test (red, then green)

- [ ] 3.1 Write the HTTP test of both scenarios, each test tagged with its `// spec:` key. The requests:
  - every page, and every file the pages reference;
  - `GET` and `POST /api/airtable/<table>` without the API key;
  - `POST /api/send-email` with missing fields, with a malformed JSON body, and with a body over the parser's limit;
  - unknown paths, including an unknown `/api/` path;
  - `GET` and `HEAD /api/emailjs-config`.
  - Verify: `node --check`; the trace check (4.1) finds both tags attached.
- [ ] 3.2 Red: run the test on a temporary worktree of `2d15d41`, with the runtime packages. Verify: both scenarios fail on `/api/emailjs-config`, which returns the EmailJS canary values; no other failure. The worktree and any directory link inside it are removed afterwards.
- [ ] 3.3 Green on this branch. Verify:
  - both scenarios pass;
  - the sink counts no connection while the server runs;
  - the evidence lists each request's method, path, status, length and body hash, never environment values.

## 4. Gates (each test-first)

- [ ] 4.1 Trace check (design D5): tooling tests first, seen red, then `scripts/qa/trace/trace-check.mjs`.
  - Then `scripts/qa/trace/trace-floors.json`, with its floors from the first run and the measurement in `basis`.
  - Verify: one negative control per failure rule fails as expected; the run on this branch passes at one requirement and two scenarios.
- [ ] 4.2 Coverage gates (design D4): tooling tests first, seen red, then the gates in `scripts/qa/coverage/`.
  - Then the registries: `coverage-floors.json` with floors from the first full run, rounded down, with the measurement in `basis`; `critical-modules.json` empty, with its basis; and `coverage-exclusions.json` for each application, with no entries.
  - Verify: negative controls for the ratchet, the diff coverage, unmeasured code and each exclusion rule fail as expected; the run on this branch passes.
- [ ] 4.3 Audit gate (design D8): tooling tests first, seen red, then `scripts/qa/audit/audit-gate.mjs`.
  - Then `audit-baseline.json`, with each development advisory, its package and `fix-cv-generation`.
  - Verify: negative controls fail for a runtime advisory, a development advisory missing from the baseline and a stale baseline entry; the gate fails before 5.2 and passes after it.
- [ ] 4.4 Job selection and verified push (design D6): tooling tests first, seen red, then `scripts/ci/ci-changes.mjs`.
  - The tests cover each path class, the workflow and package files selecting everything, a verified push, and a push whose tree differs.
  - Its API reads are injected in the tests, so no test calls GitHub.
  - Verify: red, then green.

## 5. Dependencies and scripts

- [ ] 5.1 Add `test` and `test:coverage` to the scripts of `package.json`. No package is added. Verify: `npm test` runs every suite; `npm ls` lists the same packages as before.
- [ ] 5.2 Upgrade the six runtime packages inside their ranges, and raise the lower bound of `axios` (design D7). Every npm command passes `--ignore-scripts`. Verify:
  - the lockfile comparison of `cleanup-unused-files`, run from its folder, shows only the intended packages and their new dependencies;
  - `npm audit --omit=dev` reports nothing;
  - `npm test` passes;
  - the audit gate passes.

## 6. Workflow and repository files

- [ ] 6.1 Write `.github/workflows/ci.yml` (design D6). Each action is pinned to a commit SHA read through the GitHub API, with its version in a comment, and the verification report records how each SHA was checked against its tag. Verify: the jobs, permissions, timeouts, concurrency, time zone and Node.js pin match design D6 and D10.
- [ ] 6.2 Add the gitleaks and actionlint steps (design D11), with versions, licences and SHA-256 hashes confirmed from their releases. Verify: each step checks the hash before it runs the binary, and gitleaks runs with `--redact`.
- [ ] 6.3 Add `.github/dependabot.yml` (design D12). Verify: it parses as YAML, and its schedule, cooldown, groups, ignores and prefixes match the standard's template.
- [ ] 6.4 Add `.github/pull_request_template.md` (design D12). Verify: its sections match the standard's template, with this project's verification lines.
- [ ] 6.5 First CI run on this pull request. Verify:
  - every job passes and `ci-required` is green;
  - actionlint and gitleaks report nothing, or each finding is handled as design D11 says;
  - a temporary commit that makes one test fail turns `ci-required` red, and a new commit reverts it;
  - the run links are in the verification report.

## 7. Existing tests (Step N)

- [ ] 7.1 No test existed before this change. Verify: `git ls-files` on `353496d` holds no test file; the verification report records that there was nothing to update.

## 8. Full suites (Step N+1)

- [ ] 8.1 Run `npm test` and `npm run test:coverage` locally, one at a time, with nothing else heavy running. Verify: the commands, counts and status are in `reports/YYYY-MM-DD-step-N+1-tests-and-data.md`; no test touched Airtable, EmailJS or `.env`; there is no database state to restore.

## 9. Static quality gates (Step N+1b)

- [ ] 9.1 `node --check` passes on every new or changed script; actionlint passes in CI.
  - ESLint, SonarJS and cognitive complexity are reported as missing, owned by `lint-and-complexity-gates`.
  - The coverage gates and the trace check pass.
  - Verify: the report lists each gate as passed or missing.
- [ ] 9.2 Specialist audit of the diff: `software-architect`, `application-security`, `devops-infrastructure` and `qa-test-architect`. Verify: the findings, and the commit that fixed each one, are in `design.md`, section "Review after code".

## 10. Endpoint verification (Step N+2)

- [ ] 10.1 This change changes no endpoint. The HTTP suite of 3.3 is the endpoint check: it starts the local server through the harness and requests every branch that answers before calling a provider. Verify: the verification report holds the suite's request table from 3.3.

## 11. UI verification (Step N+3)

- [ ] 11.1 Not applicable: no page, module or stylesheet changes. Verify: `git diff --name-only 353496d` lists no `*.html`, `js/` or `css/` path.

## 12. Documentation (Step N+4)

- [ ] 12.1 Development guide:
  - tools, with gitleaks and actionlint at their pinned versions;
  - commands (`npm test`, `npm run test:coverage`, the gates);
  - the stack profile's statuses;
  - the registries;
  - the section "Local endpoint check" replaced by the HTTP suite and its harness (design D9);
  - open questions: Render's Node.js version and the local tools.
  - Verify: no row says "Planned: `ci-pipeline`" for a gate this change installs, and the moved rows name their new owner.
- [ ] 12.2 Step N+2 of `docs/standards/openspec-tasks-mandatory-steps.md` points to the HTTP suite. Verify: no document tells a later change to run the endpoint-check driver.
- [ ] 12.3 `docs/infra/README.md`: the CI section covers the workflow, its jobs and permissions, the absence of secrets, Dependabot, and the required check. Verify: the section matches `ci.yml` and `dependabot.yml`.
- [ ] 12.4 Known gaps:
  - the base standards' row "No tests, linter or CI" keeps only the linter, owned by C7;
  - the backend standards' rows on the regression test and on the runtime advisories are closed, and the row on development advisories points to the audit baseline;
  - the frontend standards gain a row for the browser modules and inline scripts that nothing measures, owned by the browser suite.
  - Verify: each row matches the code at the end of this change.
- [ ] 12.5 The `qa-test-architect` and `devops-infrastructure` agents describe the workflow, the gates and the harness. `.gitignore` ignores `qa-artifacts/` and the coverage output. Verify: `link-check.cjs` of `cleanup-unused-files`, run from its folder with this change's gap file, reports no broken link; `scripts/link-agent-artifacts.sh --check` passes.

## 13. Archive readiness (Step N+5)

- [ ] 13.1 The owner's answers to 0.4 are recorded in the pull request, in the development guide and, for D10, in `docs/infra/README.md`. Verify: the records match.
- [ ] 13.2 Stacked branch (design, Migration Plan): before #2 merges, this pull request targets `main`; after #2's squash merge, the branch is rebased onto `origin/main` and pushed with `--force-with-lease=feat/ci-pipeline:<sha>`. Verify: `git log origin/main..HEAD` lists only this change's commits; the suites and gates pass again; the verification report maps each old commit id to its new one.
- [ ] 13.3 After the merge, once `ci-required` has run on `main`: it becomes a required status check on `main` (decision 6 of 2026-12-22). Verify: the branch protection read back through the API names `ci-required`.
- [ ] 13.4 Every task above is ticked with its evidence, and the release-scope entry is current. Verify: `openspec status --change ci-pipeline` shows every artifact done, and `openspec validate ci-pipeline --strict` exits 0.
