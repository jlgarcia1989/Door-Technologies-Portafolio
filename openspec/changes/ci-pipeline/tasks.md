# Tasks

Steps from [openspec-tasks-mandatory-steps.md](../../../docs/standards/openspec-tasks-mandatory-steps.md). The product scenarios carry the keys `<capability>/<requirement>/<scenario>`.

Those of `provider-configuration`:

- `no-response-reveals-provider-configuration`:
  - `every-path-answers-without-the-configured-values`
  - `the-former-configuration-route-reveals-nothing`
  - `missing-configuration-answers-without-the-configured-values`
- `provider-configuration-goes-only-to-its-provider`:
  - `reading-a-table`
  - `saving-a-record`
  - `sending-a-contact-message`

Those of `provider-failures`:

- `a-failed-provider-call-is-answered-as-an-error`:
  - `reading-a-table-when-the-answer-breaks`
  - `saving-a-record-when-the-answer-breaks`
  - `sending-a-contact-message-when-the-answer-breaks`
  - `a-provider-gives-no-answer`
  - `a-provider-answers-with-an-error-status`
  - `emailjs-refuses-only-one-of-the-two-e-mails`
  - `a-provider-answers-with-neither-a-success-nor-an-error`
  - `airtable-answers-with-no-json-object`

The harness and the scripts have tooling tests, which prove the gates and carry no tag (design D5). Live tools go under `scripts/` with their tests; evidence goes to this change's `reports/` folder (design D9).

From task 4.1 on, a task that edits code runs only in a session that `AGENTS.md`, section 8, allows for code: a folder where the development guide records, with its date, that SonarQube for IDE is off, or a session that is not connected to the editor (design D14).

## 0. Setup

- [x] 0.1 Branch `feat/ci-pipeline` exists and was created before the artifacts. It starts from `fix/cleanup-unused-files` at `353496d`, not from `main`, because pull requests #1 and #2 wait for the owner (design, Migration Plan). Verify: `git branch --show-current`, and `git merge-base --is-ancestor 353496d HEAD` exits 0.
- [x] 0.2 The owner's approval of the plan is recorded: a go-ahead on the Phase 2 queue that names this change (constitution 2.5), given on 2026-12-22 when the owner approved the adoption plan. The owner reviews this plan in its pull request before the merge. The new CI tools (gitleaks and actionlint, design D11), the four actions of design D6 (`actions/checkout`, `actions/setup-node`, `actions/upload-artifact` and `actions/download-artifact`) and the split of the browser suite (design D1) are listed there for the owner's approval (constitution 5.8). Verify: this task and the pull request state the date and how the approval was given, and the pull request lists the tools and the actions. The plan update to standard 1.3.1 added the actions and reopened this task; the update of the pull request's description on 2026-12-23 lists them (design D14; verification report, 0.2). On 2026-12-24 the owner approved the four actions, gitleaks and actionlint, each at the version that the report names. The split of the browser suite still waits.
- [x] 0.3 `openspec/release-scope.json` classifies `ci-pipeline` as `in`. Verify: the file parses as JSON, and the entry names the change.
- [x] 0.4 The pull request asks the owner:
  1. which Node.js version Render runs and where it comes from (a `NODE_VERSION` variable in Render, or Render's default), whether Render's build runs `npm test`, and approval of `.nvmrc` with that version (design D10);
  2. the name of the browser suite, and its place in the queue, before `secure-airtable-proxy` is planned (design D1);
  3. approval of the future list of critical modules, starting with `server.js` (design D4);
  4. the repository settings (design D11, D12, D14):
     - Dependabot alerts and security updates;
     - secret scanning with push protection;
     - approval for workflows from outside contributors;
     - the strict required check: "Require branches to be up to date before merging" on `ci-required`;
     - "Do not allow bypassing the above settings" (`enforce_admins`), so the protection binds the repository's administrator too;
  5. whether gitleaks and actionlint may be downloaded to the development machine (design D11);
  6. approval of the first audit baseline: each development advisory, owned by `fix-cv-generation`, with an expiry (design D8);
  7. the renewed approval of the manifest, with its two new exceptions, `test` and `coverage-exclusions.json` (design D13).
  - Verify: the seven questions are in the pull request. The answers are task 18.1. The plan update to standard 1.3.1 added the strict check and the bypass setting to question 4 and reopened this task; the update of the pull request's description on 2026-12-23 asks for them (design D14; verification report, 0.4). On 2026-12-24 the owner answered question 6: the 23 entries are accepted until 2027-03-24.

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
- [x] 3.3 Write the tests of the inventory first, then the collector (design D3, "Inventory"). The tests use a fixture repository built in a temporary folder, with:
  - a reference in each form: `href`, `src`, `url()`, `import`;
  - a letter-case mismatch;
  - a missing file;
  - a stale entry in each owned list.
  - Verify: red, then green.

## 4. Trace check (test-first)

- [x] 4.1 Write the tooling tests of the trace check (design D5), see them fail, then implement `scripts/quality/trace/trace-check.mjs`. The tests cover:
  - deltas applied in order: ADDED, MODIFIED, REMOVED and RENAMED;
  - the coverage rule for requirements and scenarios;
  - out-of-scope requirements listed and not counted;
  - one negative control per failure rule.
  - Verify: red, then green.

## 5. The product tests (red, then green)

- [x] 5.1 Write the tests of the three scenarios of "No response reveals provider configuration", each tagged with its key. The requests:
  - every page, and every file the pages reference;
  - `GET` and `POST /api/airtable/<table>`: the double's answer, its error, a refused connection, and the API key missing;
  - `POST /api/send-email`:
    - a valid message: the double's answer, its error, a refused connection;
    - missing fields, no JSON body, a malformed JSON body, a body over the parser's limit, a `from_name` that is not a string;
    - the EmailJS configuration missing;
  - unknown paths, including an unknown `/api/` path;
  - `GET` and `HEAD /api/emailjs-config`.
  - Verify: the trace check (4.1) finds the three tags attached.
- [x] 5.2 Red: run 5.1 on a temporary worktree of `2d15d41`, which `HARNESS_REPO_ROOT` names (design D3). Verify: the first two scenarios fail on `/api/emailjs-config`, which returns the EmailJS canary values, and on no other request. The third holds there too, so its red runs are single mutations of `server.js`, made with those of 5.4 (design D2): a key that is no longer checked, and a refusal that reveals a value. The worktree, and any directory link inside it, are removed afterwards.
- [x] 5.3 Write the tests of the three scenarios of "Provider configuration goes only to its provider", each tagged with its key. Verify: the trace check finds the three tags attached.
- [x] 5.4 Red: on temporary copies of this branch, `reports/http-mutation-check.cjs` applies single mutations to `server.js`, one at a time, among them a wrong Airtable host, no `Authorization` header and no `accessToken`. It does the same with the harness modules that this section adds or changes. Verify: each mutation of `server.js` fails its own scenario, and each one of a module fails the test that guards its rule; the copies are removed afterwards.
- [x] 5.5 Green on this branch. Verify:
  - the six scenarios pass;
  - the double records no refused request;
  - the evidence lists each request's method, path, status, length and body hash, and never an environment value.

## 6. Coverage gates (test-first)

- [x] 6.1 Scope and ratchet (design D4): tooling tests first, seen red; then `scripts/quality/coverage/coverage-scope.json`, with the keys `landing` and `tooling`, the `test:coverage` script, which takes its include globs from the scope, and the ratchet. A guard test checks that the globs of `npm test` equal the scope's test globs, that each one matches at least one file, because `node --test` passes with 0 tests when a glob matches nothing, and that they match every test file. Verify: negative controls fail for a measurement under its floor, for one that beats its floor by a whole point, and for a test glob that matches nothing.
- [x] 6.2 The base commit, diff coverage and unmeasured code: tooling tests first, seen red; then the base module, `scripts/ci/base-commit.mjs` (design D14), then the gates, which take their base from it. Verify:
  - the base module takes `GITHUB_ACTIONS`, `GITHUB_SHA`, `EVENT_NAME`, `PR_BASE_SHA` and `PUSH_BEFORE_SHA` as one object, and no test reads the environment of the machine or the runner;
  - its tests cover a pull request, a push to `main`, a manual dispatch, a local run with and without a named base, a stacked base, and a `HEAD` that is a merge commit with the base as its first parent, also when the event names an older base commit. In CI each of these fails with a message that names the event and the value: an empty or unknown event; a base that is empty, all zeros, not a full commit SHA or missing from the clone; a base with no merge base with `HEAD`; and, on a pull request, a `HEAD` that is not the test merge commit;
  - negative controls fail for changed lines under 90 % or 80 %, a changed line of a module under `js/`, a changed line inside an inline `<script>` of a page or in an event handler, new JavaScript that no scope entry measures, browser code that was removed or became a comment, and a file that moved out of what is measured;
  - blank lines and comments count neither as lines that ran nor as changed lines (design D4);
  - a commit of the base branch that this branch has not merged does not count as a change (design D4);
  - a manual dispatch runs the diff gates from `origin/main`, and on a push to `main` diff coverage reports "not run" (design D4);
  - when no measured line changed, diff coverage reports "not run: no measured changed line" (design D4);
  - the no-report cases report "not run" with their reason, and fail when a measured file changed on any event but a push (design D4).
- [x] 6.3 Exclusion check and critical modules: tooling tests first, seen red; then the gates and the registries:
  - the app's `coverage-exclusions.json` at the root, with `project` set to `landing` and its manifest exception (design D13), and the tooling's `scripts/quality/coverage/tooling-coverage-exclusions.json`, with `project` set to `tooling`, both with no entries. The scope names both (design D4);
  - `critical-modules.json`, empty under `projects.landing`, with its basis.
  - Verify:
    - a negative control for each rule of the standard's registry rules, section 5, and for each rule that design D4 adds: an entry that matches nothing any more, an `attribute` entry, and an ignore comment in any measured file without its entry;
    - a test compares the lines that an ignore comment hides with a real run of Node.js;
    - the line of a valid `branch` entry stays in the ratchet's figures, and neither the changed lines nor the critical modules fail on it;
    - a negative control for a listed module under 100 %, and for a path in the list that the app does not measure;
    - without a report, the critical modules report "not run" with the reason;
    - `project-structure.json` holds the exception `coverage-exclusions.json` with every field, the owner's fields empty.

## 7. Audit gate (test-first)

- [x] 7.1 Write the tooling tests of `scripts/quality/audit/audit-gate.mjs` with recorded `npm audit` output, and no network (design D8). See them fail, then implement the gate and its npm script, `audit:gate`. Write `scripts/quality/audit/audit-baseline.json` with each development advisory, its package and GHSA id, `fix-cv-generation`, an expiry, and the owner's approval pending (task 0.4, question 6). Verify:
  - negative controls fail for:
    - a failing `npm audit`;
    - a runtime advisory;
    - a development advisory not in the baseline;
    - a stale entry, and a stale waiver;
    - an expired entry, and an expired waiver;
    - an entry and a waiver that the owner has not approved;
  - no setting of npm that design D8 lists hides an advisory from the gate;
  - on this repository, the gate fails only on the runtime advisories that task 9.1 fixes, and on the entries that wait for the owner's approval.

## 8. Lockfile and link checks (test-first)

- [x] 8.1 Write the tooling tests of the lockfile check (design D7), see them fail, then implement it in `scripts/quality/lockfile/`. Verify:
  - negative controls fail for:
    - a new version of an unnamed package that no new version asks for, and a new entry that another package reaches;
    - an unnamed package that changes without a new version, or gets another version of a package that it needs;
    - a named package that does not change, and one that the base does not have;
    - a change to the project's own entry beyond the ranges of the named packages;
    - another source, a missing package, and an entry that nobody needs;
    - a wrong development flag;
  - on a copy of the lockfile, the upgrade of task 9.1 passes for its six packages, and the check prints what came with them;
  - the flags that the check derives equal those of npm's own code, on this repository's lockfile and on random ones.
- [x] 8.2 Move the link check of `cleanup-unused-files` to `scripts/quality/docs/`, with its tests (design D9). It becomes an `.mjs` file with `*.test.mjs` tests, as `project-structure.md`, section 7, asks, so the glob of `npm test` runs them. It reads every document, so it needs no base and no list of known gaps. Verify:
  - tests first, then green, and `npm test` counts the new tests;
  - negative controls fail for:
    - a missing file, another letter case, a target outside the repository, and a missing heading;
    - a link without a target, an address that GitHub does not link, and a fragment of a file that is no document;
    - a code fence that never ends, one inside another, and one below an HTML tag without a blank line between them;
    - a document that nobody changed, when the target of its link moves;
  - in the project's documents, it finds the links and the anchors that GitHub's own rendering shows;
  - it passes on this repository, whose `README.md` no longer shows an image that never existed;
  - the frozen copy in that change's `reports/` folder is not edited.
- [x] 8.3 Write the tooling tests of the registry check (design D7), see them fail, then implement it in `scripts/quality/lockfile/registry-check.mjs`. It closes a hole that the audit of the workflow found (task 14.2). The tests feed it recorded answers and a wait of their own, and never call the network. In the same way, the rules that need no base learn the one on ranges (design D7), and `npm-files.mjs` learns the one for a `node_modules` folder (design D8). Verify:
  - negative controls fail for:
    - a package that only the lockfile names, under a version that the base has, and under a new one;
    - one altered entry of a version that has two, whichever of them it is;
    - each field that the check compares, when it changes, comes or goes;
    - a range with a `:` or a `/`, such as the one of an alias, in an entry and in the project's own;
    - a package that bundles others, when its entry does not say so;
    - a version that the registry does not have, a request that takes over ten seconds, and a third try that fails;
    - an answer that is no JSON, one about another package, and one about another version;
    - an entry that breaks a rule that needs no base, before the check asks for anything;
    - a file that git tracks in a `node_modules` folder, at the root and in another folder;
  - the check passes for a request that fails twice and then answers, for each form that design D7 lists, for a version that became deprecated, and for a `funding` in another form;
  - it asks once for a version that the registry does not have, and at most three times for any other, after waits of 10 and 60 seconds. After a version without an answer it asks for nothing more;
  - its output names the package and the field, and holds nothing of what the lockfile or the registry say in it;
  - on this repository's lockfile, against npm's registry, the check finds no difference, and the verification report records how many versions it asked for and how long it took;
  - this repository tracks no `node_modules` folder.

## 9. Runtime upgrades

- [x] 9.1 Upgrade the six runtime packages inside their ranges with `--min-release-age=5`, and raise the lower bound of `axios` (design D7). Every npm command passes `--ignore-scripts`. The fixed `axios` opens a tunnel where 1.15.2 sent a plain request, so the double of 3.2 changes too, test-first: it ends the TLS of each tunnel, with a certificate that it makes (design D3). Verify:
  - the lockfile check of 8.1 passes for the six packages, and `npm ls --package-lock-only` exits with 0, with and without `--omit=dev`;
  - the `engines.node` of every changed entry accepts each version of Node.js that `express`, which production already runs, accepts. Task 18.2 compares them with production's own version, once the owner states it (task 0.4, question 1);
  - `npm audit --omit=dev` reports nothing, and the audit gate passes, or fails only on the entries that wait for the owner's approval (task 0.4, question 6);
  - the new and changed tests of the harness are seen failing first, and a mutation check of the modules that change leaves no mutation alive;
  - `npm test` passes, including the outbound scenarios, and each mutation of `server.js` of 5.4 still makes its scenario fail;
  - the comparison of the server before and after the upgrade (design D7) shows no difference that the report does not explain.
- [x] 9.2 Keep a failed provider call an error (design D7), test-first. The comparison of 9.1 found that the upgrade needs it. First the double learns to cut an answer short (design D3); then the tests of the six scenarios of `provider-failures`, tagged; then `failureStatus` in `server.js`, and the statuses in `docs/reference/api-spec.yml`. The audit of 14.2 added a seventh scenario later, for an answer of Airtable that holds no JSON object, with `airtableData` in `server.js`; its test was red first. The same audit added an eighth, for a contact message of which EmailJS refuses only one e-mail. Verify:
  - the tests of the three broken answers and of the status 399 are red on the upgraded packages before `server.js` changes, and all six are green after;
  - each mutation of the correction fails a test, and so does each mutation of the harness modules that this task adds or changes;
  - the comparison of 9.1 runs again with the corrected server, and no failed provider call answers with a status under 400;
  - the API specification says which status a failed call gets.

## 10. Job selection and verified push (test-first)

- [x] 10.1 Write the tooling tests of `scripts/ci/ci-changes.mjs` and of its modules (design D6), see them fail, then implement them. The API reads are injected, or answered by a server of the test on the same machine, so no test calls GitHub. The tests cover:
  - each class of path that selects the output `landing`, named after the app: the server, the site files, the scripts, the tests, the registries, the package files, the workflow, `.nvmrc` and a path that no rule names; and each class that the rule leaves out;
  - every file of the site's inventory, which must select the job (design D3, D6);
  - a manual dispatch selecting everything (design D14);
  - a base branch that gained a commit after this branch forked: that commit is not a change of this branch, whose base comes from the module of task 6.2 (design D6, D14);
  - a verified push, and each push that is not verified and runs the suites whatever it changed: no merged pull request, a tree that differs, no completed run, a merged head that passed `ci-required` only in a manual dispatch's run (design D6, D14), a later run that did not pass it, and an API error;
  - the outputs that the workflow reads, and a log with neither the name of a changed file nor the token.
  - Verify: red, then green.

## 11. Workflow and repository files

- [x] 11.1 Write `.github/workflows/ci.yml` (design D6). Each action of design D6 is pinned to the commit of its latest stable release that is more than five days old, read through the GitHub API, with its version in a comment, and its licence is read in the licence file at that commit (constitution 5.8). A licence that differs from the plan stops the task, and the owner decides. The verification report records how each SHA was checked against its tag, and each action's licence. Verify:
  - the jobs, permissions, timeouts, concurrency, time zone, Node.js pin and hygiene rules match design D6 and D10, and the app's job and its `changes` output are named `landing`;
  - the aggregate is called `ci-required` in a run of a pull request that targets `main` and in one of a push, and `ci-required (informational)` in any other (design D6);
  - in `changes`, the secret scan and the workflow lint run before the tests of `scripts/ci/` and the selection (design D6);
  - in `landing`, the audit gate and then the registry check of 8.3 run before the installation, and `node` starts the suites, not `npm run` (design D6);
  - every job checks out the event's default commit, which on a pull request is the test merge commit, and none checks out the pull request's head (design D14);
  - the `changes` and `ci-required` jobs check out the full history (`fetch-depth: 0`), and each step that computes a base gets `EVENT_NAME`, `PR_BASE_SHA` and `PUSH_BEFORE_SHA` in its own `env`: the `filter` step, the step `licences`, and the coverage check and the trace check of `ci-required` (design D6, D14);
  - the structure step and the step `licences` each warn and pass while their check is missing, and `ci-required` requires the success of both (`STRUCTURE_OUTCOME`, `LICENCES_OUTCOME`);
  - the skeleton's comments on a SonarQube Cloud analysis job and its scope guard are left out (design D14);
  - the 1.3.1 skeleton's placeholder check, `grep -nE '^[^#]*[^$]\{\{|#[[:space:]]*v\{\{' .github/workflows/ci.yml`, exits 1 and prints nothing; exit 1 is `grep`'s "no match", and an error exits 2.
- [x] 11.2 The OpenSpec CLI step of `ci-required` (design D6): `npm view @fission-ai/openspec@2.0.0 dist.integrity` compared with the integrity that the development guide records, then `npm install --global --ignore-scripts --before=<date> @fission-ai/openspec@2.0.0`, then `openspec validate --all --strict`, with `OPENSPEC_TELEMETRY: "0"`. The date is five days before the day the step is written, never earlier than 2026-11-11, and the development guide records it with the CLI's pin. Verify:
  - the integrity in the workflow equals the guide's, and a different value fails the step;
  - `.github/` holds only `workflows/ci.yml`, `dependabot.yml` and `pull_request_template.md`;
  - in the first CI run (11.6), the step prints `openspec --version` as 2.0.0, and the verification report records the date and the installed tree (`npm ls --global --all`).
- [x] 11.3 Add the gitleaks and actionlint steps and `scripts/quality/secrets/.gitleaks.toml` (design D11), with the versions, release dates, SHA-256 values and signatures confirmed from their releases, each licence read in its licence file (design D11, D14), and the flags that pass the configuration and the ignore file by path confirmed for the pinned version. One POSIX `sh` script in `scripts/ci/` downloads and checks both binaries, test-first. Verify:
  - the script's tests pass, and a negative control with a wrong checksum stops it;
  - each step checks its binary before it runs it, and only the binary is extracted from the archive;
  - in the first CI run (11.6), the script prints the name and SHA-256 of each licence file in each archive, hashed as a stream, and each equals the SHA-256 of the licence file of the tool's repository at the release's tag, read through GitHub's API; where an archive holds no licence file, the repository's file is read. A licence that differs from the plan stops the task, and the owner decides. The verification report records the hashes and the licence of each tool;
  - gitleaks reads the history of the tested commit and of no other branch, runs with `--redact` and `--ignore-gitleaks-allow`, reads its files from `scripts/quality/secrets/`, and prints only the rule and the fingerprint of a finding;
  - before the first run, the rules of the pinned version are applied to the whole history by a script that prints no value, and a secret stops the task until the owner has rotated it. `.gitleaksignore` holds only findings that are no secret, each under its reason;
  - its step gives `--text` to `git log`, with the other options (design D11). The verification report records the probe: `git log -p` hides the lines of a file with a `-diff` line in `.gitattributes`, and those of a file with a zero byte among its first 8,000, and shows both with that option;
  - the pinned version's source confirms that gitleaks also reads a root `.gitleaksignore`, and the step fails when a `.gitleaks.toml` or a `.gitleaksignore` sits at the root;
  - the step of actionlint fails when a `.github/actionlint.yaml` or a `.github/actionlint.yml` exists;
  - no step uploads its report.
- [x] 11.4 Add `.github/dependabot.yml` (design D12). Verify: it parses as YAML, and its ecosystems, schedule, cooldown, groups, ignores and prefixes match design D12.
- [x] 11.5 Add `.github/pull_request_template.md` (design D12). Verify: its sections match the standard's template, with this project's verification lines and the flag of design D6; its static-gates line names the structure check and the analyzer licence check, each with its recorded gap (design D13, D14).
- [x] 11.6 First CI run on this pull request. It needs the owner's answer to question 6 of task 0.4 in the audit baseline, because the audit gate fails on an entry without approval (design D8). Verify:
  - in the run that the pull request's event started, every job passes, the aggregate included. While this pull request is stacked, the aggregate is called `ci-required (informational)` (design D6);
  - the coverage report lists `server.js` with lines hit;
  - actionlint and gitleaks report nothing, or each finding is handled as design D11 says;
  - each run prints how long the server took to start, and the verification report records the slowest. The startup limit is at least ten times that, rounded up to a second (design D3);
  - the floors in `coverage-floors.json`, under `projects.landing`, and in `trace-floors.json` come from this run, on Linux, with the measurement and the platform in `basis`;
  - one manual dispatch of the workflow on this branch selects every job and runs the diff gates from `origin/main` (design D14). It is informational: while this pull request is stacked it may be red, because it also counts the parents' commits. The verification report records its link, its base and its result;
  - the run links are in the verification report.
- [x] 11.7 Negative controls on this pull request, which is mergeable first, because a pull request with a conflict starts no run. Each is a temporary commit that turns `ci-required` red, and a new commit reverts it. Every push waits until the run of the previous push has completed, and nothing else is pushed meanwhile, because a newer commit cancels the run in progress (the skeleton's `cancel-in-progress: true`). The two cases:
  - a test that fails;
  - a licence test that passes, `scripts/quality/licences/check-licences.test.mjs`, and a licence check, `scripts/quality/licences/check-licences.mjs`, that prints the event name and the base commit it received, then exits 1 (design D14). So `ci-required` turns red because of the check, not of a missing or failing test, and the log shows that the step's `env` reaches it.
  - Verify: the verification report records, for each planted run, its link and `ci-required`'s error line, and the link of the run on its revert, which is green. For the first case it also records the `landing` job's conclusion, `failure`, and the failing test's name; for the second, the step's log: the test's pass summary, the printed event name and base commit, and exit 1.

## 12. Existing tests (Step N)

- [x] 12.1 No test existed before this change. Verify: `git ls-files` on `353496d` holds no test file; the verification report records that there was nothing to update.

## 13. Full suites (Step N+1)

- [x] 13.1 Run `npm test` and `npm run test:coverage` locally, one at a time, with nothing else heavy running. Verify: the commands, counts and status are in `reports/YYYY-MM-DD-step-N+1-tests-and-data.md`; no test touched Airtable, EmailJS or `.env`; there is no database state to restore.

## 14. Static quality gates (Step N+1b)

- [x] 14.1 The static gates of Step N+1b, as the mandatory steps word them under standard 1.3.1 (design D14):
  - `node --check` passes on every new or changed script, and actionlint passes in CI;
  - reported as missing, each with its owner: the linters with ESLint's core `complexity` rule and eslint-plugin-regexp, and Biome's cognitive complexity (`lint-and-complexity-gates`); the static security analyzer (`static-security-analysis`, or the change that connects SonarQube Cloud if the owner takes the gate from its security rules), whose part the `application-security` audit of 14.2 holds; the analyzer licence check (`analyzer-licence-check`); and the structure check (`structure-check`). The steps of the last two warn in CI;
  - until each lint tool and the licence check land, the specialist audit of 14.2 checks by hand, in every file the change touches: every function against a cognitive complexity of 15, every regular expression for super-linear backtracking, and each item that the standard's `stack-profiles.md`, section 10.1, gives the licence check;
  - Sonar's downloadable analyzers never run, SonarQube for IDE included, and agents read editor diagnostics only in a folder where the development guide records, with its date, that it is off;
  - SonarQube Cloud's gate and rule check do not apply, because no part of this project is in its scope yet (the development guide's gap table);
  - the coverage gates, the trace check, the audit gate, the registry check, the link check and `bash scripts/link-agent-artifacts.sh --check` pass.
  - Verify: the report lists each gate as passed or missing, with its owner.
- [x] 14.2 Specialist audit of the diff: `software-architect`, `application-security`, `devops-infrastructure` and `qa-test-architect`, with the hand checks of 14.1. Verify: the findings, and the commit that fixed each one, are in `design.md`, section "Review after code".

## 15. Endpoint verification (Step N+2)

- [x] 15.1 This change adds no endpoint, and changes two answers of the existing ones: the status of a failed provider call (9.2), and an answer of Airtable that holds no JSON object, which is a failed call too (14.2). The HTTP suites of 5 and 9.2 are the endpoint check: they start the local server through the harness and request every branch of every route. Verify: the verification report holds the request tables of 5.5 and 9.2, and those of the seventh and eighth scenarios in 14.2.

## 16. UI verification (Step N+3)

- [x] 16.1 Not applicable: no page, module or stylesheet changes. Verify: `git diff --name-only origin/<base>...HEAD`, where `<base>` is the pull request's base branch, lists no `*.html`, `js/` or `css/` path.

## 17. Documentation (Step N+4)

- [x] 17.1 Development guide:
  - tools, with gitleaks and actionlint at their pinned versions and their review schedule, and the OpenSpec CLI's install in CI with its date (design D6);
  - commands: `npm test`, `npm run test:coverage`, the gates, with the registry check of 8.3;
  - the stack profile's statuses;
  - the registries, at the paths of design D13, in place of the lines that say none exists yet and that floors start at 0 (design D4 and D5 set them);
  - "Project structure": 25 exceptions, with `test` and `coverage-exclusions.json` among those that go with `move-site-to-apps-landing`, and the gap table without the rows this change closes: `.github/`, the three registries, the app's `coverage-exclusions.json`, and `.nvmrc` with task 18.2;
  - the stack profile's row of the analyzer licence check, and the section "Sonar's analyzers", say that CI's step `licences` warns until `analyzer-licence-check` lands (design D14);
  - the owner's part of "The guarded merge": before a pull request merges, its head holds `main`'s tip, and the latest `ci-required` of a run that a `pull_request` event started on that head is green, until the strict required check enforces it, or for good if the owner answers "no" to it (design D14, Migration Plan);
  - the list of the branches that read an older tag of the standard no longer names `feat/ci-pipeline`, which took 1.3.1 (design D14);
  - open questions: Render's Node.js version, the local tools, the repository settings.
  - Verify: no row says "Planned: `ci-pipeline`" for a gate this change installs; each moved row names its new owner; the gap table names `ci-pipeline` only in the `.nvmrc` row, until task 18.2 deletes it.
- [x] 17.2 Every document that names the local endpoint check names the HTTP suite and its harness instead (design D9):
  - the development guide: the section "Local endpoint check" becomes "The HTTP suite and its harness", and the limits of the deny rules and the row of `show-spec-working` follow it;
  - `docs/standards/openspec-tasks-mandatory-steps.md`: Step N+2 points to the HTTP suite, with a test for every branch of a changed endpoint;
  - the backend standards: section 7 names the harness and its request helper, in place of `fetch` (design D3), and the known-gap row on the regression test is closed;
  - the base standards, section 9, and the `backend-developer` agent, which told a test to inject a client of its own: the double of the harness answers for both providers (constitution 2.3);
  - `AGENTS.md`, section 8: only the harness starts the server. The pull request shows the owner this change of a rule file;
  - the `qa-test-architect` agent, and the skill `show-spec-working`, whose live demo starts the server with the modules of the harness.
  - Verify: no document tells a later change to run the endpoint-check driver, or to call the server with `fetch`; a demo started as the skill says answers a page, a table and a message, and ends cleanly.
- [x] 17.3 `docs/infra/README.md`: the CI section covers the workflow, its jobs and permissions, the absence of secrets, Dependabot and its monthly alert review, the repository settings, the required check with its strict mode and the setting that keeps an administrator from bypassing it (design D12, D14), and the step `licences`, which warns until `analyzer-licence-check` lands. Under strict mode, each of Dependabot's grouped pull requests goes out of date when the other merges, and needs an update and a new run; "Update branch" is safe there, because those branches start from `main`, and the guarded merge's restriction binds only a stacked child. The monthly review also audits the OpenSpec CLI's tree in a scratch folder (design D6), reads the security advisories of the four actions, and once checks the first Dependabot run's log for `/.github/actions/*` (design D12). The section says how to run a failed guard again (design D6), asks the reviewer to open every file that GitHub shows closed (design D6), and says what to do when a release has a fault: the rollback in Render, the repair, and a revert with the owner's waiver (design, Migration Plan). Production's Node.js version and its source come with the owner's answer (design D10; task 18.1). Verify: the section matches `ci.yml` and `dependabot.yml`.
- [x] 17.4 The documents that say no gate is installed: the quality-gates line of `openspec/config.yaml`, and the "Tests" line of the `software-architect` agent. The `qa-test-architect` and `devops-infrastructure` agents describe the workflow, the gates and the harness. `AGENTS.md`, section 4, and the backend standards, section 8, say where the tests and the gates are; the pull request shows the owner this change of a rule file. The reports go to `artifacts/`, which `.gitignore` already ignores, with the root `/coverage/` (design D13). Verify: each document matches the code at the end of this change; `git check-ignore --no-index` matches each report path and none of the versioned paths of design D13.
- [x] 17.5 Known gaps:
  - the base standards' row "No tests, linter or CI" keeps only the linter, owned by C7;
  - the backend standards' row on the runtime advisories is closed;
  - the backend standards' row on the development advisories points to the audit baseline;
  - the backend standards' rows on the static root and the hard-coded base id name the change that owns them and the future scenario of design D2;
  - the frontend standards gain a row for the browser code that nothing measures, owned by the browser suite.
  - Verify: each row matches the code at the end of this change.
- [x] 17.6 Verify: the link check of 8.2 passes, and so does `scripts/link-agent-artifacts.sh --check`.
- [x] 17.7 Request after apply (2026-12-25): merge `feat/adopt-standard-1-3-1`, and reword the documents of this change that said how an open weakness can be abused (design, "Request after apply"). Verify: the phrase search of the report finds nothing in the documents; the difference with the previous tip holds documents and `.claude/settings.json` only; the suites and the checks of 17.6 pass.
- [x] 17.8 Request after apply (2026-12-28): the findings of the specialists' review of all the code that belong to this change (design, "Request after apply (2026-12-28)"). Verify: the report lists each finding that landed here, with its document; what the documents say about Render was read in its documentation, on the date they give; the difference with the previous commit holds documents only; the suites and the checks of 17.6 pass.
- [x] 17.10 Second request after apply (2026-12-28): the harness accepts only the modules of a closed list (design, that section). Its tests come first. Verify: each source that the review found passing is refused, in a test that failed before; the source of the server passes; the suites, the coverage gates and the trace check pass.
- [x] 17.11 The documents of the same request. Verify: what they say of the repository's settings was read through GitHub's API on the date that they give; no other document says the old thing; the checks of 17.6 pass.
- [x] 17.12 The documents of the last two reviews (design, the same section). The runbook proves with an address of the data, and not with a CV, that a credential no longer works, and says when the branch of a weakness is pushed (review of the code of `secure-airtable-proxy`). The gaps of the data review enter the standards, the data model and the `database-administrator` agent. The development guide names the closed list of 17.10. Verify: no document of the repository names an empty CV as that proof; each new statement was read in the code; the checks of 17.6 pass.
- [x] 17.13 Request after apply (2026-12-31): `ws` 8.23.4 and `js-yaml` 4.3.3 in the lockfile, and their seven entries out of the audit baseline (design, "Request after apply (2026-12-31)"). Verify: `npm run audit:gate` passes with 16 entries; `package.json` does not change; the registry and lockfile checks pass; and the packages that load the two still do.

## 18. Archive readiness (Step N+5)

- [ ] 18.1 The owner's answers to 0.4 are recorded in the pull request, in the development guide and, for the Node.js version and the settings, in `docs/infra/README.md`. With the answer to question 7, the manifest's `approval`, its `rule` and its two new exceptions record the owner's approval. Verify: the records match; the audit baseline holds the owner's approval; `approval.reference` in `project-structure.json` names this pull request.
- [ ] 18.2 With the answer to question 1, add `.nvmrc` with the version production runs. Every setup step reads it with `node-version-file: .nvmrc`, and the inline pin goes (design D10). If that version is not 26.15.1, the suites and the coverage probes run on it first. Verify: `.nvmrc` holds exactly the stated version, which the `engines.node` of every runtime entry of `package-lock.json` accepts; the workflow sets no `node-version:`; `ci-required` is green on the commit that adds it; the development guide's gap table has no `.nvmrc` row.
- [ ] 18.3 Stacked branch (design, Migration Plan): until it is retargeted to `main`, before #5 merges, this pull request targets `feat/adopt-standard-1-3-1`; while #5 is open, each new commit of its branch comes here with a plain merge. The agent retargets it through the API when the owner asks, or the owner does it in GitHub (constitution 6.5). After #5's squash merge, the branch takes `main` through the guarded merge of the development guide, never a rebase or a force push. Verify:
  - before #5 merges, this pull request's base, read back through the API, is `main`;
  - the preconditions, guards A, B and C, and both patch-id checks hold before a normal push;
  - when `main` gained a commit between #5's last update and its squash, guard B's recovery merges S's first parent first and compares against `git merge-tree --write-tree`, as the guide says;
  - after a conflict, both checks hold outside the conflicted paths, and the report shows the two diffs that the guide names for each of them;
  - `git diff --name-only origin/main...HEAD` lists only this change's files;
  - `ci-required` is green again, in the run that a `pull_request` event started on the pushed head; a dispatch's run never counts (design D14);
  - before this pull request merges, `git merge-base --is-ancestor origin/main <head>` exits 0, and the latest `ci-required` of a `pull_request` run on that head is green. If `main` moved, a plain merge of `main` and a new run come first (Migration Plan);
  - the verification report records P, S, `main`, the tip, the preconditions, the guards and the checks.
- [ ] 18.4 After the merge, once `ci-required` has run on `main`: it becomes a required status check on `main`, tied to the GitHub Actions app, after reading the current protection, strict ("Require branches to be up to date before merging") and binding administrators ("Do not allow bypassing the above settings") as the owner answered question 4 of task 0.4 (design D12, D14). Verify: the protection read back through the API names `ci-required`, its `strict` and `enforce_admins` values match the owner's answers, and nothing else in it changed. The run of the merge's push says whether the push was verified and why, and the reason fits the merge (design D6).
- [ ] 18.5 Every task above is ticked with its evidence, and the release-scope entry is current. Verify: `openspec status --change ci-pipeline` shows every artifact done, and `openspec validate ci-pipeline --strict` exits 0.
