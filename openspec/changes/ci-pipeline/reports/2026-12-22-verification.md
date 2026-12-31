# Verification report: ci-pipeline

The evidence for each task of [tasks.md](../tasks.md) done so far, in task order. The commands ran on 2026-12-22, except where a task gives another date, in Git Bash on Windows 11, with Node.js 26.15.1, npm 11.21.3, Git 2.56.1 and OpenSpec 2.0.0. The checks that wrote the evidence sit next to this file: `mutation-check.cjs` and `inventory-mutation-check.cjs` of section 3, `trace-mutation-check.cjs` and `openspec-parity-check.mjs` of section 4, and `http-mutation-check.cjs` of section 5.

## 0. Setup

- **0.1** `git branch --show-current` prints `feat/ci-pipeline`, and `git merge-base --is-ancestor 353496d HEAD` exits 0.
- **0.2** The owner approved the Phase 2 queue, which names this change second, on 2026-12-22, in the session that planned the adoption. Pull request #3 states the date and how the approval was given, and lists gitleaks, actionlint and the split of the browser suite for the owner's approval.
  - The plan update to standard 1.3.1 (`7a29c16`) added the workflow's four actions and reopened the task (design D14). Later on 2026-12-23, the body of pull request #3 was updated again through the REST API. First the live body was read, and it equaled the last body sent, so no other edit was overwritten. The update and its read-back answered HTTP 200, and the body read back equals the body sent. Its approval paragraph lists the four actions, `actions/checkout`, `actions/setup-node`, `actions/upload-artifact` and `actions/download-artifact`, beside gitleaks, actionlint and the split of the browser suite.
  - On 2026-12-24 the owner approved six dependencies, in the chat ("Si, apruebo las dependencias y los 23 avisos"). The question named each one with its version: actions/checkout 7.0.1, actions/setup-node 7.2.0, actions/upload-artifact 7.0.2, actions/download-artifact 8.0.2, gitleaks 8.30.1 and actionlint 1.7.12. The split of the browser suite still waits.
- **0.3** `openspec/release-scope.json` parses as JSON and holds `{ "change": "ci-pipeline", "scope": "in" }`.
- **0.4** On 2026-12-23, the body of pull request #3 was updated through the REST API and read back: HTTP 200 both times, and the body read back equals the body sent. It holds the seven questions of the task, in its order. Their answers are task 18.1.
  - The plan update to standard 1.3.1 (`7a29c16`) added two settings to question 4 and reopened the task (design D14). The second update of the body that day, recorded under 0.2, asks for both: "Require branches to be up to date before merging" and "Do not allow bypassing the above settings" (`enforce_admins`), so question 4 now asks for six settings. The seven questions keep their order, and the body's permalinks point at `7a29c16`.
  - The same answer of 2026-12-24 accepts the 23 entries of the audit baseline until 2027-03-24 (question 6), and `audit-baseline.json` records it in each one. The other six questions wait.

## 1. Design review before code

- **1.1** The reviews read `design.md` at `66da634` and changed nothing. Commit `10300df` folded their findings into the artifacts, before the first test (commit `0cf3d55`). [design.md](../design.md), section "Review before code (Step 0b)", lists each finding and what changed.

## 2. Test command

- **2.1** Before any test existed, `npm test` reported `tests 0` and exited 0, and `npm ls --omit=dev --depth=0` listed `axios@1.15.2`, `cors@2.8.6`, `dotenv@17.4.2` and `express@5.2.1`, as before. Task 3.2 added two flags to the script, `--test-force-exit` and `--require ./tests/support/loads-guard.cjs` (design D3). No package was added.
- **2.2** On 2026-12-23, `git mv tests test` moved the 21 files, and `git status` lists them as renames. Only the loads guard's test changed besides its path: its allowed URLs name `test/` and `scripts/quality/`.
  - `npm test` ran before and after the move: 110 tests, 110 passed, 0 failed, 0 cancelled, 0 skipped, both times, with the same test names. The test that fails without the `--require` flag passed, so the new path of the preload loads.
  - The search of the task prints nothing outside `openspec/changes` and `.agents`. Inside `openspec/changes`, the old paths appear only in records: the mapping tables and review rows of both designs, tasks 2.1, 2.2 and 3.2, and the evidence in `reports/`, this report and `mutation-check.cjs` included.
  - `project-structure.json` parses and holds 24 exceptions, in order, each with its seven fields. The exception `test` has the rule `section 2`, the change `move-site-to-apps-landing`, and empty `source`, `approvedBy` and `approvedOn`. Its `rule` says that the approval waits for this pull request too. Every exception's path exists.
  - `git check-ignore --no-index` matches none of the 21 files.
  - The development guide still counts 23 exceptions; task 17.1 sets the final count.

## 3. Server harness

### 3.1 and 3.2: one part at a time, test-first

Each part's test file was written and run first, then its module. Each red run failed only on the missing module. The first three parts were written together.

| Part | Test file in `tests/support/` | Red | Green | Mutations caught |
|---|---|---|---|---|
| Canary values | `canaries.test.cjs` | missing module | 9 tests | 3 of 3 |
| Preconditions | `preconditions.test.cjs` | missing module | 12 tests | 8 of 8 |
| Scan | `scan.test.cjs` | missing module | 9 tests | 3 of 3 |
| Environment | `server-environment.test.cjs` | missing module | 17 tests | 13 of 13 |
| Test double | `provider-double.test.cjs` | missing module | 15 tests | 22 of 22 |
| Positive control | `positive-control.test.cjs` | missing module | 10 tests | 12 of 12 |
| Request helper | `request-helper.test.cjs` | missing module | 15 tests | 20 of 20 |
| Server process and preload | `server-process.test.cjs` | missing module | 15 tests | 21 of 21 |
| Loads guard | `loads-guard.test.cjs`, `loads-guard-active.test.cjs` | missing module | 8 tests | 9 of 9 |

`npm test` ran the whole suite after each part. Its last run: 110 tests, 110 passed, 0 failed, 0 cancelled, in about 6 s. `npm ls --omit=dev --depth=0` still lists `axios@1.15.2`, `cors@2.8.6`, `dotenv@17.4.2` and `express@5.2.1`.

### Mutation check

`node mutation-check.cjs <repository root> <work folder> [module prefix]`:

- copies every file git tracks into the work folder, so never `.env` and no link, and refreshes `tests/support/` from the working copy before each run;
- reaches the repository's packages through a junction, which it unlinks on its own, even when a run fails, before it removes the folder;
- runs each test file once without a mutation, and stops if that baseline does not pass;
- applies one literal mutation at a time to one module, and runs that module's test file with the flags of `npm test`;
- counts a mutant as caught when its run does not pass. The exit code decides: it covers failed tests, a test stopped by its own timeout, which `node:test` counts as cancelled and not as failed, and a run still going at 120 s;
- removes the harness's temporary folders that a mutant left behind.

The final full run, at 06:12: the 10 baselines passed, and 111 of 111 mutations were caught, 3 of them by a test stopped at its own timeout or by a run with no end. It took about 6 minutes, and removed the 19 temporary folders that mutants had left.

These mutants are left out, because no test can tell them from the code:

- `stopping ??=` written as `=`: a second stop sends one more request and waits for the same end;
- the `child.connected` guard before a stop request: on a closed channel, `send` only emits an error event;
- the preload's `reported` flag: `server.js` listens once;
- `closeAllConnections` in the double: since Node.js 19, `close` also closes idle connections;
- `report.port > 0`: the preload reports only ports the system bound.

### Probes

Each probe ran from the session's scratch folder, and none of them is kept.

- **Environment names:** a child started with an environment built from scratch and an IPC channel saw, on Windows, nine more names that libuv copies from the parent (`HOMEDRIVE`, `HOMEPATH`, `LOGONSERVER`, `SYSTEMDRIVE`, `TEMP`, `USERDOMAIN`, `USERNAME`, `USERPROFILE`, `WINDIR`), and not the two IPC names, which Node.js removes. Design D3 now allows exactly those names.
- **Disconnect:** after `child.disconnect()`, `exit` fired after 73 ms, and `close` had not fired at 4,000 ms. The error output closed with its data complete. The harness waits for the exit and the end of the error output.
- **Unref'd channel:** a child whose IPC channel is unref'd still saw the disconnect, and exited 7 ms after it (9 ms without the unref).
- **Force exit:** a test file that leaves an interval open ended in 1 s with `--test-force-exit`, and was still running at an 8 s cut without it.
- **Junction:** unlinking a junction, and removing the folder that holds one with `fs.rmSync`, both kept the files of its target.

### Startup limit

Ten starts of `server.js` through the harness on the development machine (Windows 11, Node.js 26.15.1), from the spawn to the port report: 370, 362, 341, 337, 327, 328, 328, 386, 328 and 333 ms. Ten times the slowest, 386 ms, rounded up to a second: `STARTUP_LIMIT_MS` is 4,000 ms. The first CI run measures again (task 11.6).

### Found by self-review, and fixed

- The double built its address from a constant, so the test of its address could not fail. It now builds it from the address it bound, and refuses to start on any other.
- The work folder of the mutation check had no packages, so the test of the repository's axios would have failed for every mutant. The junction fixed it; each mutant of the positive control now fails 1 to 3 tests.
- Tests added where a mutant survived or a case had no test: upgrade and malformed requests to the double; a positive-control client that ends with an error after both requests, and one that also makes a provider call; a double that already holds a provider call; a first message that is not the port report; the time a failed start takes; the working folder, with a fake repository whose own `.env` dotenv must not find; a port over 65535; relative paths that exist.
- The guard's tests passed without `--require`, because their file loads the guard to test it. Two tests moved to `loads-guard-active.test.cjs`, which never loads it, and which fails 2 of 2 without the flag.
- The first full run of the mutation check reported one survivor: the request helper without a time limit. Its run did fail, with exit code 1, but `node:test` counts a test stopped by its own timeout as cancelled, and the check read only the count of failed tests. The check now decides by the exit code, after a baseline run of each test file. Run alone, that mutant shows exit 1, fail 0, cancelled 1.
- The new baseline run then showed that `server-process.test.cjs` failed in the work folder with no mutation: the folder held no pages, and one test requests `/index.html` and reads it. So in the earlier runs, every mutant of the process module and the preload had one test failing for the wrong reason. The work folder now holds every tracked file, and the counts above come from the final run, where every baseline passes.

### Leftovers

The mutation runs, and one test stopped at its limit before the fix of the disconnect, left 20 temporary folders, made between 05:34 and 05:44. They were removed. No process of the harness was left running: no `node` process had the preload, the work folder or a fake repository in its command line. The green suite leaves no folder.

### Checks before the commit

- `node --check` passes on each new script, and every new or changed file has LF line endings only.
- The link check of `cleanup-unused-files`, run from its frozen copy against `353496d`: 6 changed documents, 4 relative links, 0 problems. It ran with an empty known-gap file. That change's file lists one gap, in `README.md`, which this change does not touch, so the check would report it as stale.
- `openspec validate ci-pipeline --strict` is valid, and `openspec validate --all --strict` passes 2 of 2.

### 3.3: the inventory, test-first

On 2026-12-23, `test/support/inventory.test.cjs` was written and run first, and it failed only on the missing module. Then `test/support/inventory.cjs`: 17 tests, 17 passed.

- **Fixture:** each test builds a git repository in a new temporary folder, which `t.after` removes. Together, the tests hold:
  - a reference in each form of the task: `href`, `src`, `url()` and `import`;
  - the other forms of the ported collector: `srcset`, `content`, `poster`, `data-src`, `@import`, inline styles and scripts, file names in scripts, the sitemap's `<loc>` and the crawler rules' `Sitemap:`;
  - a letter-case mismatch, a missing file, a file on disk that git does not track, and a stale entry in each owned list.
- **What it returns:** `collectInventory({ repoRoot, owned })` returns:
  - the files to request, each with its site path, its file and its sources;
  - the known missing files and the strings that are not URLs, each with its owner;
  - the templates of the run-time references, and the problems.
  - Each list is sorted by code unit, so a run reads the same on every machine. Like the modules of tasks 3.1 and 3.2, it takes the repository root as an absolute path.
- **Run-time references:** an entry fails when git does not track its path with that letter case. It goes stale once the inventory requests the path anyway, because the owned lists cover only what is not a plain file reference (design D3). The endpoint check of `cleanup-unused-files` listed four:
  - the scan finds `/components/header.html` and `/components/footer.html` as file names in `js/component-loader.js`;
  - it finds `/cv-print.html` and `/index.html` as pages;
  - so this repository's list is empty.
- **Mutation check:** `inventory-mutation-check.cjs` creates a new work folder outside the repository. It copies into it the inventory, its tests and the support modules they load.
  - It runs the tests once without a mutation. Then it applies each of 63 literal mutations to `inventory.cjs`, one at a time; each text must occur exactly once.
  - A mutant is caught when its run exits with a code other than 0, with a failed or cancelled test.
  - The final run, at 17:45: the baseline passed 17 of 17, and 63 of 63 mutations were caught, in 254 s. The work folder was removed.
  - Task 14.1 split the inventory into smaller functions, and the script follows it (section 14).
- **Parity with the endpoint check of `cleanup-unused-files`:** run on this repository with that check's owned lists, the collector lists 30 files and no problem. The check's evidence, `endpoint-after.json`, ran at `972c3f5` and requested 39 paths with GET:
  - 30 of them are exactly the collector's 30 files.
  - The other 9 are the route `/api/emailjs-config`, the known missing `/assets/og-image.png`, and the 7 files that `cleanup-unused-files` deleted. The check requested those 7 to prove they were gone: each answered the `index.html` fallback, with the SHA-256 of `/index.html`.
  - The known missing file has the same 8 sources, and the string that is not a URL has the same source. Neither run found a template.
  - No page, fragment, module, stylesheet, sitemap or crawler file changed since `972c3f5`. The files that did (`.editorconfig`, `.gitignore`, `AGENTS.md`, `README.md`, `package.json` and `project-structure.json`) are neither scanned nor referenced.
  - The probes ran from the session's scratch folder, and none of them is kept.
- **Suite:** `npm test`: 127 tests, 127 passed, 0 failed, 0 cancelled, 0 skipped, in about 5 s. The 110 earlier tests keep the names they had after task 2.2, and the 17 new ones are the inventory's.
- **Leftovers:** no `inventory-` folder remains, and each work folder was removed.
  - The system's temporary folder held the same entries before and after the suite and the guard tests.
  - During the mutation run, one empty file named after a GUID appeared there. Ten files of that kind were already there from earlier in the day, and nothing in the tests creates one, so it was left in place.
- **Found by self-review, and fixed:**
  - The first green run passed every test at once, so the tests became stricter before the mutation check. They now cover: whole comparisons of the base site's files, an outside template that must stay out of the run-time list, the bare origin, upper-case attributes, `%20` decoding, a query in a script string, and orders where the insertion order differs from the sorted order.
  - Both mutation checks removed the folder named as their work folder before they started, without checking it. A wrong second argument, such as `.` or the repository's parent folder, would have deleted that folder.
    - Both now refuse a folder that exists, one inside the repository and one that holds it, and create the work folder themselves. The new check also removes it when it stops early.
    - Run against a fake repository in the scratch folder, each refusal left the existing folders and their files in place. A failing baseline removed the work folder and exited with code 2.
  - `mutation-check.cjs`, of tasks 3.1 and 3.2, changed only in that guard. Its mutations and its counting are unchanged, and it still names `tests/support/`, so it still describes the run recorded above.
- **Editor diagnostics:** after edits to `test/support/inventory.cjs` and to both mutation checks, diagnostics of SonarQube for IDE reached the agent again, as the development guide records under gap 26. Nothing was changed for them.
- **Checks before the commit:**
  - `node --check` passes on the four scripts.
  - Each new or changed file has LF line endings only, no tab and no trailing space, and `git check-ignore --no-index` matches none of them.
  - `openspec validate ci-pipeline --strict` is valid, and `openspec validate --all --strict` passes 3 of 3.

## 4. Trace check

### 4.1: the trace check, test-first

The commands ran on 2026-12-24, except where a line gives another date.

- **Red:** 87 tests, all in one file, came before any code. Their runs on 2026-12-23 at 18:12 and on 2026-12-24 at 11:11 failed only because `trace-check.mjs` did not exist.
- **Green:** 87 of 87 passed with the first version of the code. The code was then split into the modules of design D5, and each module got its own tests.
- **Tests and mutations**, with the final code:

| Module | Tests | Mutations caught |
|---|---|---|
| `openspec-specs.mjs` | 30 | 60 of 60 |
| `trace-registries.mjs` | 60 | 37 of 37 |
| `trace-rules.mjs` | 17 | 41 of 41 |
| `spec-tags.mjs` | 6 | 20 of 20 |
| `trace-report.mjs` | 3 | 14 of 14 |
| `trace-repository.mjs` | 3 | 12 of 12 |
| `trace-check.mjs` | 3 | 8 of 8 |
| `trace-keys.mjs` | 2 | 10 of 10 |
| **Total** | **124** | **202 of 202** |

- **The points of the task:**
  - Deltas in order: one delta applies its RENAMED, REMOVED, MODIFIED and ADDED requirements in that order, and the changes in scope apply in the order of `release-scope.json`. A renamed or removed requirement leaves the tags of its old keys stale.
  - Coverage: a requirement is covered by its own key or by all of its scenarios, and a scenario only by its own key.
  - Out of scope: the requirements are listed, their keys are known, and they are never counted.
  - Negative controls, one or more for each failure rule of design D5:
    - a malformed, a detached and a stale tag;
    - the invalid forms of `release-scope.json`, `manual-uat.json` and `trace-floors.json`;
    - the merges that OpenSpec refuses, a title without a key of its own, and a nested capability folder;
    - a text of 501 characters, where one of 500 passes;
    - a percentage under its floor, where one at its floor passes.
- **Mutation check:** `trace-mutation-check.cjs` applies 202 literal mutations to the eight modules, one at a time, in copies of the code outside the repository.
  - Each text must occur exactly once in its module, and each mutated module must still parse. So a mutant fails because of a test, not because it cannot load.
  - The final run took 35 s, with up to six copies at work. Every baseline passed, the tests of the module itself caught each mutation, and the work folder was removed.
  - Its own refusals were tried too. A work folder that exists, that is inside the repository or that holds it exits with 2 and changes nothing. A mutation that survives exits with 1.
- **Parity with OpenSpec 2.0.0:** `openspec-parity-check.mjs` writes random specs and deltas, and compares the result of `openspec-specs.mjs` with the functions of the installed OpenSpec package.
  - Eight runs, seeds 1 to 8 with 1,000 cases each, found no difference in 160,000 readings and 11,570 merges.
  - OpenSpec merged 5,383 deltas, and the reader merged each into the same requirements.
  - OpenSpec refused 3,731 merges, and the reader refused them too: 223 for ADDED, 1,345 for MODIFIED, 175 for REMOVED, 1,620 for RENAMED, and 368 for a capability without a spec.
  - The other 2,456 break the form of a delta or of a spec, which design D5 leaves to `openspec validate`. For each, OpenSpec's strict validator reported an error, or the reader refused it too.
- **This repository:** `node scripts/quality/trace/trace-check.mjs` exits with 1. It finds 0 of 2 requirements and 0 of 6 scenarios covered, and its only failure is that `trace-floors.json` is missing. The tags come with tasks 5.1 and 5.3, and the floors with the first run of the workflow (task 11.6).
- **Shared test support:** `test/support/fixture-repository.cjs` builds the small git repositories of the fixtures. It is the builder of task 3.3, moved out of the inventory's tests, with 4 tests of its own. `test/support/spec-fixtures.cjs` holds the texts of the specs and registries.
  - `inventory-mutation-check.cjs` now copies the shared builder too. It ran again with its mutations split into six parts at the same time, in 136 s: every baseline passed 17 of 17, and 63 of 63 mutations were caught.
- **Found by the checks and by self-review, and fixed.** Each fix of behavior started with a test seen red:
  - OpenSpec counts repeated scenario titles, so it refuses a MODIFIED requirement that keeps only one of two equal titles. The reader compared the titles as a set, and accepted it. The parity check found this.
  - The first mutation run left nine mutations alive, and took 194 s. Nine rules got the tests they lacked. The split between the repository and the rules lets most tests run in memory: the suite of the trace check went from 6.7 s to 1.7 s.
  - The limit of 500 characters applied only to the requirements in scope. It now applies to every active change, as the standard's registry rules ask.
  - The fixtures ran git with the environment of the test process. Git gives its hooks variables that name their repository, such as `GIT_DIR`. With `GIT_DIR` set, a fixture replaced the index of the repository it named, or marked that repository as bare, as a probe on throwaway repositories showed. The builder now drops git's variables. Ten mutations of the builder were each caught.
- **The first suite against the final code:** in a scratch copy, 84 of its 87 tests pass. The other three fail on intended changes: two on the wording that refuses a relative root, and one on the order of two failures. One of the first two also covers a guard on the date of the report, which is gone because only the command line gives that date.
- **Suite:** `npm test`: 255 tests, 255 passed, 0 failed, 0 cancelled, 0 skipped, in about 6 s: the 127 earlier tests, the 124 of the trace check and the 4 of the fixture builder.
- **Editor diagnostics:** none of SonarQube for IDE arrived since the owner confirmed, on 2026-12-24, that it is off in this folder. The development guide records that confirmation.
- **Leftovers:** no temporary folder of the tests, the parity check or the probes remains. `artifacts/trace/`, which git ignores, holds the report of the run on this repository.
- **Checks before the commit:**
  - `node --check` passes on each new or changed script.
  - Each new or changed file has LF line endings only, no tab and no trailing space, and `git check-ignore --no-index` matches none of them.
  - `openspec validate ci-pipeline --strict` is valid, and `openspec validate --all --strict` passes 4 of 4.

## 5. The product tests

The commands ran on 2026-12-24.

- **Tests:** `test/provider-configuration.test.cjs` holds one test for each of the six scenarios, tagged with its key (tasks 5.1 and 5.3).
- **Harness:** each test drives a site of `test/support/site-under-test.cjs`, the module that joins the parts of section 3 (design D3).
  - Its tooling tests came first, and their red run failed only on the missing module. There are 10 now.
  - `test/support/with-environment.cjs`, which changes the environment of a tooling test while it runs, was written the same way. It has 2 tests.
- **Tags:** the trace check covers 2 of 2 requirements and 6 of 6 scenarios. Its only failure is that `trace-floors.json` is missing. The floors come with the first run of the workflow (task 11.6).

### 5.2: red on `2d15d41`

The three tests of task 5.1 ran on a temporary worktree of `2d15d41`, which `HARNESS_REPO_ROOT` named. Two failed and one passed:

- "Every path" sent 60 requests: the 59 of this branch, and `/cv-template.html`, which that commit still had. "Former route" sent 2.
  - Both failed on `GET /api/emailjs-config` and on no other request. Its body held the values of `EMAILJS_SERVICE_ID`, `EMAILJS_TEMPLATE_ID` and `EMAILJS_PUBLIC_KEY`.
- "Missing configuration" passed, as design D2 says. Its red runs are four mutations of the next section.
- Neither the output nor the list of requests holds a canary value.
- The link to the packages was removed first, and then the worktree.

### 5.4: red on single mutations

`http-mutation-check.cjs` applied 62 mutations, one at a time, in copies of the repository outside it. The baselines passed, and 62 of 62 were caught, in 55 s. The copies and their work folder were removed.

The 25 mutations of `server.js`, by the scenario that must fail:

| Scenario | Mutations |
|---|---|
| Every path | the former configuration route is back; every response has the base id in a header; an e-mail error answers with the request; a failed read answers with its address; a failed save answers with its headers; a sent message answers with its payload; the site is not served |
| Former route | the former configuration route is back |
| Missing configuration | a read without the API key goes on; a message without the public key goes on; a refusal reveals the base id; a refusal reveals the service id |
| Reading a table | a wrong Airtable host; no `Authorization` header; another table; the configured base is ignored; an EmailJS value goes to Airtable |
| Saving a record | a wrong Airtable host; no `Authorization` header; the body of the client is lost |
| Contact message | no `accessToken` in the notification; no `accessToken` in the confirmation; the confirmation has the template of the notification; a wrong EmailJS endpoint; no confirmation; an Airtable value goes to EmailJS |

The other 37 are of the harness modules that this section added or changed:

| Module in `test/support/` | Tests | Mutations caught |
|---|---|---|
| `site-under-test.cjs` | 10 | 27 of 27 |
| `fixture-repository.cjs` | 4 | 5 of 5 |
| `with-environment.cjs` | 2 | 4 of 4 |
| `server-environment.cjs`, its changed rule | 15 | 1 of 1 |

### 5.5: green on this branch

- The six tests pass. They passed too in 24 more runs, four at a time.
- The double refused no request, and the harness fails a test when it refuses one. This line first said that the mutations with a wrong host or endpoint show that check at work. They do not: they fail on the status of the response, with the check or without it. What only the check catches is an extra call whose failure the server hides, and the audit of `qa-test-architect` saw it do so (14.2).
- The run listed 68 requests, and none of them holds a canary value. The tables give the first 12 characters of each SHA-256.
- Each of the 30 files answered 200 with the bytes of the file on disk:

| File | Bytes | SHA-256 | File | Bytes | SHA-256 |
|---|---|---|---|---|---|
| `/` | 5191 | `f06acac70601` | `/filosofia.html` | 3979 | `f8f26e534221` |
| `/assets/apple-touch-icon.png` | 85708 | `001f7b37641d` | `/habilidades.html` | 6495 | `a3630026a6e6` |
| `/assets/favicon.png` | 85708 | `001f7b37641d` | `/index.html` | 5191 | `f06acac70601` |
| `/assets/profile.png` | 2217961 | `57f03b826613` | `/js/component-loader.js` | 2147 | `94e1468d026e` |
| `/certificaciones.html` | 5973 | `fb4cfd71127a` | `/js/config.js` | 577 | `21e6059ba692` |
| `/components/footer.html` | 2356 | `71f9d1724ef9` | `/js/contact.js` | 5992 | `ce1c64566617` |
| `/components/header.html` | 1060 | `6ce561ac7fba` | `/js/cv-generator.js` | 4122 | `190d49e32ec6` |
| `/contacto.html` | 8283 | `28b1a2fd4488` | `/js/main.js` | 868 | `6c129d0c3eea` |
| `/css/base.css` | 1407 | `35275cbc9ea7` | `/js/navigation.js` | 2398 | `86afb5b89f73` |
| `/css/components.css` | 5988 | `0f3bcc76467a` | `/js/scrollEffect.js` | 2385 | `8465db59c170` |
| `/css/layout.css` | 3686 | `68144a3d376b` | `/js/services/email-service.js` | 2541 | `591f06e1bbde` |
| `/css/sections.css` | 7722 | `c22b9a175bf6` | `/proyectos.html` | 23568 | `7bc2cfc02953` |
| `/css/variables.css` | 793 | `e3fdbae8f7d5` | `/robots.txt` | 140 | `065399f3e508` |
| `/cv-print.html` | 14039 | `13afbfdd5ff4` | `/sitemap.xml` | 1274 | `323202d45509` |
| `/experiencia.html` | 21461 | `54bb54ab2225` | `/sobre-mi.html` | 6177 | `ac4803e1c1eb` |

- The other 38 requests:

| Scenario | Request | Case | Status | Bytes | SHA-256 |
|---|---|---|---|---|---|
| Every path | `GET /assets/og-image.png` | a file that is known to be missing: the home page | 200 | 5191 | `f06acac70601` |
|  | `GET /no-such-page` | an unknown page: the home page | 200 | 5191 | `f06acac70601` |
|  | `POST /no-such-page` | an unknown page: the home page | 200 | 5191 | `f06acac70601` |
|  | `GET /api/unknown` | an unknown API path: the home page | 200 | 5191 | `f06acac70601` |
|  | `GET /api/emailjs-config` | the former configuration route: the home page | 200 | 5191 | `f06acac70601` |
|  | `DELETE /api/airtable/Profile` | a method that the route does not take: the home page | 200 | 5191 | `f06acac70601` |
|  | `GET /css` | a folder without its final slash: a redirect | 301 | 153 | `82568e5f4732` |
|  | `OPTIONS /api/send-email` | a preflight request of a browser | 204 | 0 | no body |
|  | `POST /api/airtable/Contact%20Form%20Submissions` | a malformed JSON body | 400 | 1193 | `51530b9a8b5f` |
|  | `POST /api/send-email` | a malformed JSON body | 400 | 1193 | `51530b9a8b5f` |
|  | `POST /api/send-email` | no name | 400 | 36 | `42263f9a93d8` |
|  | `POST /api/send-email` | no e-mail address | 400 | 36 | `42263f9a93d8` |
|  | `POST /api/send-email` | no message | 400 | 36 | `42263f9a93d8` |
|  | `POST /api/airtable/Contact%20Form%20Submissions` | a body over the limit of the JSON parser | 413 | 1380 | `35d908680c35` |
|  | `POST /api/send-email` | a body over the limit of the JSON parser | 413 | 1380 | `35d908680c35` |
|  | `POST /api/send-email` | no body | 500 | 84 | `5ec1721c6cf3` |
|  | `POST /api/send-email` | a name that is not a string | 500 | 45 | `762efd528f8d` |
|  | `GET /api/airtable/Profile` | the answer of the provider | 200 | 99 | `e3298f0ac712` |
|  | `HEAD /api/airtable/Profile` | the answer of the provider | 200 | 0 | no body |
|  | `POST /api/airtable/Contact%20Form%20Submissions` | the answer of the provider | 200 | 99 | `e3298f0ac712` |
|  | `POST /api/send-email` | the answer of the provider | 200 | 56 | `92a363739c3c` |
|  | `GET /api/airtable/Profile` | the error of the provider | 429 | 46 | `d3ceab910d40` |
|  | `HEAD /api/airtable/Profile` | the error of the provider | 429 | 0 | no body |
|  | `POST /api/airtable/Contact%20Form%20Submissions` | the error of the provider | 429 | 43 | `b337de98a333` |
|  | `POST /api/send-email` | the error of the provider | 429 | 29 | `e542bd804314` |
|  | `GET /api/airtable/Profile` | a refused connection | 500 | 46 | `d3ceab910d40` |
|  | `HEAD /api/airtable/Profile` | a refused connection | 500 | 0 | no body |
|  | `POST /api/airtable/Contact%20Form%20Submissions` | a refused connection | 500 | 43 | `b337de98a333` |
|  | `POST /api/send-email` | a refused connection | 500 | 26 | `4d1d7df9658f` |
| Former route | `GET /api/emailjs-config` | the former configuration route: the home page | 200 | 5191 | `f06acac70601` |
|  | `HEAD /api/emailjs-config` | the former configuration route: the home page | 200 | 0 | no body |
| Missing configuration | `GET /api/airtable/Profile` | no API key of Airtable, no public key of EmailJS | 500 | 58 | `447236359cb3` |
|  | `HEAD /api/airtable/Profile` | no API key of Airtable, no public key of EmailJS | 500 | 0 | no body |
|  | `POST /api/airtable/Contact%20Form%20Submissions` | no API key of Airtable, no public key of EmailJS | 500 | 58 | `447236359cb3` |
|  | `POST /api/send-email` | no API key of Airtable, no public key of EmailJS | 500 | 54 | `4a342ea70f52` |
| Reading a table | `GET /api/airtable/Profile` | the records of the provider | 200 | 99 | `e3298f0ac712` |
| Saving a record | `POST /api/airtable/Contact%20Form%20Submissions` | the answer of the provider | 200 | 99 | `e3298f0ac712` |
| Contact message | `POST /api/send-email` | the answers of the provider to both e-mails | 200 | 56 | `92a363739c3c` |

- The bodies of 400 with 1193 bytes and of 413 are Express's error pages. They hold paths of the machine, so another one gives another hash (backend standards, section 9).
- One run measured the coverage of these tests and of the harness's tests of the server, and collected it from the server's own process: 100 % of the lines and functions of `server.js`, and 88.89 % of its branches.
  - By the code, the branches left are optional values: the default port, the fallback of the Airtable base id in both routes, the fallback of the auto-reply template, and a phone in the message. None of them is an outcome that a scenario names.

### Found by the checks and by self-review, and fixed

- The first mutation run caught 62 of 63. The survivor was the line that passed the coverage folder to the server, because Node.js gives `NODE_V8_COVERAGE` to every child process by itself.
  - The line is gone, and so is the option of the server's start, which only its own tests still used. The check of the server's environment now allows the name that Node.js adds, and the test of that rule was seen red first.
- The cleanup test of the fixture builder counted folders in the system's temporary folder, so a folder of another run made it fail. It now uses a temporary folder of its own. With a foreign folder present, it failed before the fix and passes after it.
- That first run also left 20 folders in the temporary folder, because a mutation can skip a cleanup. Each run of the check now has a temporary folder inside the work folder.
- Node.js skips the cleanups of a test that follow a failed one. So a site registers one cleanup, which ends the server and the double first and judges afterwards.

### Checks before the commit

- `npm test`: 271 tests, 271 passed, 0 failed, 0 cancelled, 0 skipped, in about 9 s: 255 before this section, 18 new ones, and 2 fewer for the option that went away.
- `node --check` passes on each new or changed script.
- Each new or changed file has LF line endings only, no tab and no trailing space, and `git check-ignore --no-index` matches none of them.
- `openspec validate ci-pipeline --strict` is valid, and `openspec validate --all --strict` passes 4 of 4.
- No temporary folder of the tests or of the checks remains. No diagnostic of SonarQube for IDE arrived.

## 6. Coverage gates

### 6.1: scope, run and ratchet

Done on 2026-12-24. Each part's test file was written and run first, and each red run failed only on the module, or the export, that did not exist yet.

| Part | Module | Tests | Mutations caught |
|---|---|---|---|
| What both checks share | `trace/registry-file.mjs` | 9 | 6 of 6 |
| | `trace/floors.mjs` | 15 | 9 of 9 |
| | `trace/command-line.mjs` | 4 | 6 of 6 |
| The trace check, where it changed | `trace/spec-tags.mjs`, `trace-rules.mjs`, `trace-registries.mjs`, `trace-check.mjs` | 76 | 11 of 11 |
| The report | `coverage/lcov.mjs` | 17 | 14 of 14 |
| The scope | `coverage/coverage-scope.mjs`, `coverage-scope.json` | 30 | 26 of 26 |
| The command of the suites | `coverage/test-command.mjs`, `package.json` | 3 | 9 of 9 |
| The coverage run | `coverage/run-coverage.mjs` | 5 | 6 of 6 |
| The ratchet | `coverage/coverage-ratchet.mjs` | 4 | 9 of 9 |
| The rules and the command line | `coverage/coverage-rules.mjs`, `coverage-check.mjs` | 14 | 20 of 20 |

- `reports/coverage-mutation-check.cjs` ran the 116 mutations in 33 s, on temporary copies that it removed: exit 0. `reports/mutation-engine.cjs` holds the part that the checks of the next sections share.
- The trace check lost no rule. Its shared code moved to the three modules of the first rows, and its own tests passed before and after the move. The tests of the floors moved with their rule.

#### Probes

On two small projects in the session's scratch folder, with Node.js 26.15.1 on Windows:

- With include globs alone, the report leaves out every file under `test/`. With the scope's tests and fixtures as exclude globs, it holds the harness.
- A file that no test loads appears with each line at 0 hits and with no branch. Its code never runs: a script that ends the process with an error code was listed, and the run passed.
- The lines that an ignore comment hides have no record of their own, and the totals count them as covered. Their branches keep a record with 0 hits, and the totals count them as covered too.
- The paths use the separator of the system.

#### Measurement

`npm run test:coverage`, run twice, passed every test in about 13 s (the suite alone takes about 11 s) and gave the same figures for the app both times:

| Project | Lines | Branches |
|---|---|---|
| `landing` | 53.36 % (214 of 401) | 88.88 % (40 of 45) |
| `tooling` | 99.3 % (3741 of 3767) | 97.17 % (1065 of 1096) |

`server.js` has 100 % of its lines and 88.88 % of its branches. The two CV scripts, which no test may load, have the 187 lines that did not run.

#### Negative controls

A script judged the real report in a copy of the repository, with its own floors file:

| Case | Result |
|---|---|
| No floors file, as today | Fails: `coverage-floors.json is missing` |
| Floors of 53 and 88 | Passes |
| A line floor of 54 | Fails: under the floor |
| A branch floor of 87 | Fails: a whole point over the floor, and it names the new value |
| A tests glob that matches nothing | Fails: names the glob, and each test file that no run would include |

- The coverage run stops too when a tests glob matches nothing, with exit code 1 and before any test runs (`run-coverage.test.mjs`).
- After two files were edited, the check refused the earlier report, because their number of lines no longer matched.
- The floors file comes with the first full run in CI (task 11.6). Until then, the coverage check fails on its absence, as the trace check does.

#### Found by the checks and by self-review, and fixed

- A test that ended the test runner from outside left an empty folder in the system's temporary folder. The run under test now ends itself as soon as it starts, and leaves nothing.
- A mutation that breaks the run left such folders too, so the engine gives the tests a temporary folder inside its work folder.
- A test file outside the globs would never run, and the trace check would still count its tags. The scope's rules now fail on it, and task 6.1 says so.

#### Checks before the commit

- `npm test`: 362 tests, 362 passed, 0 failed, 0 cancelled, 0 skipped. There were 271 before; 102 are new, and 11 tests of the floors, now in the shared module, went away from the trace check.
- The trace check covers 2 of 2 requirements and 6 of 6 scenarios, and still fails only on the missing `trace-floors.json`.
- The 33 changed or new files, this report included, have LF line endings only, one final newline, no byte-order mark, no tab, no trailing space, no provider id and no prefixed rule key. Each script parses, and `git check-ignore --no-index` matches none of them.
- `openspec validate ci-pipeline --strict` is valid, and `openspec validate --all --strict` passes 4 of 4. `link-agent-artifacts.sh --check` finds 34 links and 0 problems.
- No diagnostic of SonarQube for IDE arrived.

### 6.2: base commit, diff coverage and unmeasured code

Done on 2026-12-24, on top of 6.1 (`6870d68`). Each part's tests were written first, seen red and then green.

| Part | Module | Tests |
|---|---|---|
| The base commit | `scripts/ci/base-commit.mjs` | 30 |
| What the checks share | `trace/git-command.mjs` | 4 |
| | `trace/command-line.mjs`, with `input-error.mjs` | 7 |
| | `trace/trace-repository.mjs` | 4 |
| The scope, with its evidence and the files that nothing measures | `coverage/coverage-scope.mjs`, `coverage-scope.json` | 34 |
| The changed lines | `coverage/changed-lines.mjs` | 3 |
| The lines that hold code | `coverage/code-lines.mjs` | 21 |
| The report, compared with the files | `coverage/code-coverage.mjs` | 7 |
| What the gates count, and how they name lines | `coverage/measurement.mjs`, `line-locations.mjs` | 5 |
| The gates | `coverage/coverage-ratchet.mjs` | 4 |
| | `coverage/diff-coverage.mjs` | 4 |
| | `coverage/unmeasured-code.mjs` | 10 |
| The rules and the command line | `coverage/coverage-rules.mjs`, `coverage-check.mjs` | 19 |
| Commits in the repositories of the tests | `test/support/fixture-repository.cjs` | 8 |

- Every module that this task adds has 100 % of its lines and branches. The lines and branches that did not run were there before.
- **The mutation check did not run on these modules.** A permission check refused the command that was to extend its list, and gave no reason. So `reports/coverage-mutation-check.cjs` stays as evidence of commit `6870d68` only, and it no longer matches the modules that changed since. Whether to extend it is the owner's decision.

#### Probes

- **The event's base can be old.** In 12 open pull requests of a public repository (`nodejs/node`), read through GitHub's API, the first parent of the test merge commit was the event's base commit in 5, and 6 to 298 commits ahead of it in 7. The second parent was always the pull request's head. So the base is that first parent (design D14).
- `git diff-index` ignores the user's settings that change what `git diff` writes: prefixes, context, renames, colors and external programs. With `--text`, it also shows a file that `.gitattributes` marks with `-diff`.
- The rule that finds the lines with code agrees with the tokens of the parser that Node.js bundles in 448 files and 77,222 lines, with no difference. In the measured files, 2,570 of 4,316 lines held code when the rule was chosen.
- Two pages hold code: `cv-print.html` has 124 lines of it, and `proyectos.html` has 11, two of them event handlers. No other type of file in the repository holds a script, an event handler or a `javascript:` URL.
- Nothing measures 19 files that can hold code: the 11 pages and fragments, and the 8 modules under `js/`.

#### Measurement

| Project | Lines | Branches |
|---|---|---|
| `landing` | 58.36 % (178 of 305) | 88.88 % (40 of 45) |
| `tooling` | 98.96 % (2498 of 2524) | 97.52 % (1221 of 1252) |

- The line figure of the app was 53.36 % in 6.1. The same lines run as before: what changed is that blank lines and comments no longer count.
- Compared with the base of this pull request, `origin/feat/adopt-standard-1-3-1`, the tooling's changed lines and branches reach the same figures, over the minimums of 90 % and 80 %. No measured line of the app changed, and no unmeasured code did.
- The check fails only on the missing `coverage-floors.json`, which comes with the first full run in CI (task 11.6).

#### Negative controls

A script ran the coverage check on copies of the repository, with the report of the last coverage run and a floors file of their own. It put the files back after each case, and removed the copies at the end. The 23 cases took about 9 s, and each gave the expected exit code and message:

| Case | Result |
|---|---|
| Nothing changed | Passes: "not run: no measured changed line" |
| A changed line of a CV script, which no suite runs | Fails: 0 of 1 changed lines ran, under 90 % |
| A changed line of `server.js` with a branch that no suite takes | Fails: under 80 % of the changed branches |
| `server.js` with one line more than in the report | Fails: the file changed after the run |
| A line of a module under `js/` that changed, that is gone, or that became a comment | Fails, and names the line |
| A new comment in that module | Passes |
| A changed line of an inline script of `proyectos.html` | Fails, and names the line |
| An event handler of that page that changed, or that is gone | Fails, and names the line |
| A changed text of that page | Passes |
| A new module under `js/` | Fails: `browser-test-suite` measures browser code |
| A new script outside the scope, and a measured file that moved out of it | Fails: the scope must say which project measures it |
| `--no-report`, and no measured file changed | Passes: both gates report "not run" with the reason |
| `--no-report`, and `server.js` changed | Fails: the suites had to run |
| The same, on a push to `main` | Passes |
| A push to `main`, with the report | Passes: diff coverage reports "not run" |
| A manual dispatch, with a changed line that no suite runs | Fails, compared with `origin/main` |
| An unknown event, and a base that the clone does not hold | Exit code 2 |
| A commit of the base branch that this branch has not merged | Passes: it is no change of this branch |

#### Found by the checks and by self-review, and fixed

- In the plan, browser code could go in silence: a line that became a comment, or an event handler that was removed, was no changed code. The gate now reads both sides of the change (design D4, updated before the code).
- The plan took the event's base commit as the base of a pull request. The first probe showed that it can be old, so design D14 changed before the code.
- Git ends a line with a line feed only, while JavaScript's regular expressions also stop at other characters:
  - after a carriage return inside a line, the reader took the rest of the line for git's own text;
  - a U+2028 in the name of a file cut its path, so no gate would have seen the change.
- Some paths that git writes in quotes were left out. Such a path is now an error, unless the change leaves nothing at it.
- The reader of the pages missed an event handler whose value takes several lines, and one that follows a quote or a slash without a space.

#### Checks before the commit

- `npm test`: 463 tests, 463 passed, 0 failed, 0 cancelled, 0 skipped. There were 362 after 6.1.
- The trace check covers 2 of 2 requirements and 6 of 6 scenarios, and still fails only on the missing `trace-floors.json`.
- The 39 changed or new files, this report included, have LF line endings only, one final newline, no byte-order mark, no tab, no trailing space, no provider id and no prefixed rule key. Each script parses, and `git check-ignore --no-index` matches none of them.
- `openspec validate ci-pipeline --strict` is valid, and `openspec validate --all --strict` passes 4 of 4. `link-agent-artifacts.sh --check` finds 34 links and 0 problems.
- No diagnostic of SonarQube for IDE arrived.

### 6.3: exclusion check and critical modules

Done on 2026-12-24, on top of 6.2 (`879d2bb`). The design and the text of the task changed first. Then each part's tests were written, seen red and then green. In one part the order was another: `exclusion-registry.mjs` was written before its tests ran, and their red run was seen with the module moved away.

| Part | Module | Tests |
|---|---|---|
| The ignore comments, and the lines that they hide | `coverage/ignore-comments.mjs` | 15 |
| Whether a file is only data | `coverage/file-logic.mjs` | 47 |
| The form of an exclusion registry | `coverage/exclusion-registry.mjs` | 17 |
| A registry, compared with the files and with the report | `coverage/exclusion-rules.mjs` | 11 |
| The critical modules | `coverage/critical-modules.mjs` | 14 |
| The projects that the gates judge | `coverage/judged-projects.mjs` | 9 |
| The scope, which names each registry | `coverage/coverage-scope.mjs`, `coverage-scope.json` | 37 |
| The report, compared with the files | `coverage/code-coverage.mjs` | 9 |
| How the gates number and name lines | `coverage/line-locations.mjs` | 2 |
| The rules and the command line | `coverage/coverage-rules.mjs`, `coverage-check.mjs` | 23 |

- The registries `coverage-exclusions.json` and `tooling-coverage-exclusions.json` hold no entry. `critical-modules.json` holds an empty list for `landing`, with its basis.
- `project-structure.json` holds 25 exceptions. The new one, `coverage-exclusions.json`, has every field, and the owner's three fields are empty.
- Every module that this task adds has 100 % of its lines and branches.
- The mutation check did not run on these modules either. It waits for the same decision of the owner as in 6.2.

#### Probes

- The rules of Node.js for its ignore comments come from the source that the installed version carries (26.15.1):
  - it reads its own comments only when they are written exactly as its documentation shows them;
  - its report leaves out the lines that they hide, and keeps the branches that start on those lines.
- A tooling test repeats that comparison with a real run on 24 files, so an upgrade of Node.js that changes a rule fails it.

#### Measurement

| Project | Lines | Branches |
|---|---|---|
| `landing` | 58.36 % (178 of 305) | 88.88 % (40 of 45) |
| `tooling` | 99.06 % (2746 of 2772) | 97.78 % (1367 of 1398) |

- The figures of the app are those of 6.2, because no entry leaves anything out.
- `server.js`, which the pull request proposes as the first critical module, has 100 % of its lines (178 of 178) and 88.88 % of its branches (40 of 45). As a critical module it would fail today, so the list stays empty.
- Compared with `origin/feat/adopt-standard-1-3-1`, the tooling's changed lines and branches reach the same figures, over the minimums of 90 % and 80 %. No measured line of the app changed, and no unmeasured code did.
- The check still fails only on the missing `coverage-floors.json` (task 11.6).

#### Negative controls

A script ran 37 cases on copies of the repository, with the report of the last coverage run and a floors file of their own. It ran 3 more on a small shop with the gates of this repository, each with a real coverage run. The 40 cases took about 16 s, and each gave the expected exit code and messages:

| Rule | Case | Result |
|---|---|---|
| | Nothing changed | Passes |
| 1 | An unknown kind, an unknown category, an empty pattern, an empty reason, a repeated pattern | Each fails |
| 2 | A `branch` entry without its line, its code or its evidence, and one whose line no longer holds its code | Each fails |
| 2 | A `branch` entry of another category, and a `file` entry as `defensive-unreachable` | Each fails |
| 3 | `lcov.mjs` left out as `dto`, as `data` and as `generated` | Each fails: the file holds logic |
| 4 | An ignore comment without its entry: in the tooling, in the app, and in a real run | Each fails |
| 4 | An `inline` entry without its comment | Fails |
| 5 | A real run with a flag that leaves out a file | Fails: the report leaves it out |
| 6 | A `branch` entry for a line of `server.js` that ran with all of its branches | Fails: the entry must go |
| D4 | A `file` entry that matches nothing, or only code that nothing measures; an `attribute` entry | Each fails |
| D4 | A registry that is missing, that is no JSON, or that names another project | Each fails |
| Critical | `server.js` in the list | Fails, and names the lines of its 5 branches |
| Critical | A path that the app does not measure, a typo, and a module that a `file` entry leaves out | Each fails |
| Critical | A missing registry, no list for the app, and a list for the tooling | Each fails |
| | `server.js` in the list, with a `branch` entry for each of those 5 lines | Passes, and the figures of the ratchet stay the same |
| | A real run with a listed ignore comment, a data file left out, and a critical module | Passes: what they hide counts nowhere |
| | A `file` entry for the two CV scripts | The app's figures rise, so the ratchet asks for a higher floor |
| | `--no-report`, with `server.js` in the list | Passes: the critical modules report "not run" with the reason |
| | `--no-report`, with a problem in a registry | Fails |

#### Found by the checks and by self-review, and fixed

- The rule that tells data from logic took some logic for data, because it uses only signs that data uses too: an equality, a sum of names, a counter, a sum in place, and a default value in an assignment to several names. Each has its test now.
- That rule also skipped the code after a U+2028 in a `//` comment, because a dot in a regular expression stops there and the first version did not.
- An ignore comment of istanbul can start on one line and say its words on the next. The check now finds it, on the line where it starts.
- The number of the line at a position had two implementations. It has one now, in `line-locations.mjs`.

#### Checks before the commit

- `npm test`: 586 tests, 586 passed, 0 failed, 0 cancelled, 0 skipped. There were 463 after 6.2.
- The trace check covers 2 of 2 requirements and 6 of 6 scenarios, and still fails only on the missing `trace-floors.json`.
- The 31 changed or new files, this report included, have LF line endings only, one final newline, no byte-order mark, no tab, no trailing space, no provider id and no prefixed rule key. Each script parses, and `git check-ignore --no-index` matches none of them.
- `openspec validate ci-pipeline --strict` is valid, and `openspec validate --all --strict` passes 4 of 4. `link-agent-artifacts.sh --check` finds 34 links and 0 problems.
- No diagnostic of SonarQube for IDE arrived.

## 7. Audit gate

### 7.1: the audit gate, test-first

Done on 2026-12-24, on top of 6.3 (`0ebbc49`). Design D8 and the tasks 7.1, 9.1 and 11.6 changed first. Then the tests were written and seen red against modules that did nothing, and then green.

| Part | Module | Tests |
|---|---|---|
| What `npm audit --json` printed | `audit/audit-report.mjs` | 28 |
| The form of the registry | `audit/audit-baseline.mjs` | 22 |
| The rules | `audit/audit-rules.mjs` | 15 |
| How the gate runs npm | `audit/npm-audit.mjs` | 4 |
| The command, `npm run audit:gate` | `audit/audit-gate.mjs` | 6 |
| What every registry shares, now with the dates and the approvals | `trace/registry-file.mjs` | 11 |
| The command line of the gates, now with how they print a result | `trace/command-line.mjs` | 8 |

- The coverage check prints its result with the shared function too, and its tests did not change.
- `audit/recorded/` holds what npm 11.21.3 printed for a sample project with two old packages, `minimist` and `mkdirp`, which this repository does not use. One of its advisories reaches both the runtime and a development package, and npm names it twice.
- `audit-baseline.json` holds the 23 development advisories of 2026-12-24, on 9 packages: 12 high, 10 moderate and 1 low. The other 5 development packages that `npm audit` names only depend on those. Each entry has `fix-cv-generation`, 2027-03-24 as its last day, and an approval that waits for the owner. There is no waiver.
- Every module that this task adds has 100 % of its lines and branches.

#### What the plan left open, now in design D8

- **The gate runs npm itself.** Read from a file that another step wrote, the report would depend on the settings of npm on that machine.
- **An entry without the owner's approval fails.** The proposal already said that a development advisory fails unless the owner approved it. So the gate stays red until the owner answers question 6 of task 0.4, and the first CI run (11.6) needs that answer.
- **A waiver that matches no advisory fails too,** as a baseline entry does.

#### Probes

Each setting was given to npm 11.21.3 in the environment, and four of them also in an `.npmrc`, on the sample project, which has advisories on 2 packages:

| Setting | `npm audit --json` | The gate's command |
|---|---|---|
| None | 2 packages | 2 packages |
| `offline=true` | No advisory, exit 0 | 2 packages |
| `package-lock=false`, with a range in `package.json` | The runtime audit found no advisory and exited with 0: it judged a newer version than the locked one | The advisory of the locked version |
| `omit=dev`, `only=prod`, `production=true`, `NODE_ENV=production` | 1 package: the development ones are missing | 2 packages |
| Another registry, which does not answer | An error | 2 packages |
| `audit=false`, `audit-level=none`, `json=false`, `prefer-offline=true` | 2 packages | 2 packages |

`dev=true`, which npm deprecated, adds the development packages to the runtime audit. It can make the gate fail, never pass.

#### Negative controls

A script ran `npm run audit:gate` with the real npm on 27 small repositories made from the sample project, in about half a minute. Each gave the expected exit code and messages:

| Case | Result |
|---|---|
| Both advisories accepted, and a project without advisories with two empty lists | Each passes |
| `npm audit` fails: no lockfile, and no way to the registry | Each fails: there is no report |
| A runtime advisory without a waiver, and a development advisory outside the baseline | Each fails |
| A stale entry with a stale waiver | Fails on both |
| An expired entry, and an expired waiver | Each fails |
| An entry, and a waiver, that the owner has not approved | Each fails |
| No registry | Fails |
| Each of the 7 settings that hide advisories, with both advisories accepted | Each passes, with the figures it has without the setting |
| Each of those settings, and an `.npmrc` with four of them, with nothing accepted | Each fails on both advisories |

On this repository, the gate fails only on the advisories of the six runtime packages that task 9.1 upgrades, and on the 23 entries that wait for the owner's approval.

#### The tests

- They reach no network. The 75 tests of `audit/` passed with every connection blocked in each process, and none was tried. The control, a real `npm audit` under the same block, tried one.
- A mutation check of the five new modules, on copies in a scratch folder, killed 89 of 90 mutants. The other one changes no result. Its first run left 6 alive, and the cases that were missing are tests now. The script is not kept: which modules the committed one covers waits for the owner's decision (6.2).

#### Measurement

| Project | Lines | Branches |
|---|---|---|
| `landing` | 58.36 % (178 of 305) | 88.88 % (40 of 45) |
| `tooling` | 99.12 % (2962 of 2988) | 97.93 % (1473 of 1504) |

- Compared with `origin/feat/adopt-standard-1-3-1`, the tooling's changed lines and branches reach the same figures, over the minimums of 90 % and 80 %. No measured line of the app changed, and no unmeasured code did.
- The check still fails only on the missing `coverage-floors.json` (task 11.6).

#### Checks before the commit

- `npm test`: 664 tests, 664 passed, 0 failed, 0 cancelled, 0 skipped. There were 586 after 6.3.
- The trace check covers 2 of 2 requirements and 6 of 6 scenarios, and still fails only on the missing `trace-floors.json`.
- The 27 changed or new files, this report included, have LF line endings only, one final newline, no byte-order mark, no tab, no trailing space, no provider id and no prefixed rule key. Each script parses, and `git check-ignore --no-index` matches none of them.
- `openspec validate ci-pipeline --strict` is valid, and `openspec validate --all --strict` passes 4 of 4. `link-agent-artifacts.sh --check` finds 34 links and 0 problems.
- No diagnostic of SonarQube for IDE arrived.

## 8. Lockfile and link checks

### 8.1: the lockfile check, test-first

Done on 2026-12-24, on top of 7.1 (`7193ed6`). A trial of the upgrade showed that the plan's rules did not fit it, so design D7 and the tasks 8.1 and 9.1 changed first. Then the tests were written and seen red against modules that did nothing, and then green.

| Part | Module | Tests |
|---|---|---|
| Reading `package-lock.json` | `lockfile/lockfile.mjs` | 26 |
| What each entry needs, and which copy it gets | `lockfile/dependency-graph.mjs` | 10 |
| The rules for each entry alone | `lockfile/entry-rules.mjs` | 28 |
| Which new versions the upgrade explains | `lockfile/new-versions.mjs` | 13 |
| The rules that compare the lockfile with the base | `lockfile/upgrade-rules.mjs` | 27 |
| What the check prints for the review | `lockfile/upgrade-notes.mjs` | 5 |
| The command | `lockfile/lockfile-check.mjs` | 6 |
| Reading JSON, which the registries and the lockfile share | `trace/registry-file.mjs` | 12 |
| Reading a file in a commit, which this check and the coverage check share | `trace/trace-repository.mjs` | 5 |
| The lockfiles of these tests | `test/support/fixture-lockfile.cjs` | 2 |

- `readFileAt` moved from `coverage/changed-lines.mjs` to `trace/trace-repository.mjs`, with its test. It now gives `null` for a file that the commit does not hold.
- Every module that this task adds has 100 % of its lines and branches.

#### What the plan had wrong, now in design D7

- **"Only the named packages change"** would have failed the upgrade of task 9.1. The new versions of the six packages require new versions of six others, and one of those also serves a package that nobody names. The check now explains each new version, or fails.
- **"A new entry is reachable only from them"** would have failed it too: npm moves copies of a version between folders. The check compares versions, not folders.
- **The flags** are held to what npm derives, for every entry, because npm trusts what the lockfile says. The probe is in design D7.

#### The upgrade of task 9.1, on a copy

npm 11.21.3 wrote the lockfile of a copy of the project (`npm update --package-lock-only --ignore-scripts --min-release-age=5`, with the six names). Nothing was installed. The check passes, and also with a raised lower bound of `axios`. It prints:

- 241 -> 218 entries, and 208 -> 209 versions of packages;
- the six named packages;
- six others, each with the new version that asks for it: `content-type`, `hasown`, `iconv-lite`, `object-inspect`, `side-channel` and `type-is`;
- `proxy-from-env`, which loses one of its two versions;
- `agent-base` 6.0.2 and `https-proxy-agent` 5.0.1, which only development had, and which now reach the runtime under `axios`.

#### Negative controls

A script changed a copy of that lockfile in one way at a time, and ran the command. Each of the 25 cases failed with the expected messages, and with no other:

| Rule | Cases |
|---|---|
| Only the named packages change, with what they require | A new version of `express`; a new copy of `ms` under `send`; one of the six names left out |
| Every other version stays as it was | `cors` with another integrity, with one more dependency, and with an install script; `raw-body` with another `iconv-lite` |
| The project changes only the ranges of the named packages | Another range of `express`; `axios` moved to another list; another field |
| Each named package changes | No upgrade at all; a name that the base does not have |
| Every entry comes from npm's registry | Another host for an unnamed package; a git address for a named one; a weak integrity; an alias; a bundled package; a link |
| Nothing is missing or left over | A needed package without a copy; an entry that nobody needs |
| The flags are those of npm | A runtime package with `dev`; a development one without it; a wrong `optional` |
| The file is the one that npm writes | Another `lockfileVersion`; another field of the file itself |

#### Real upgrades

To look for false failures, npm made ten other upgrades on copies, one at a time:

- six of them changed versions, and each passes: `axios`, `express` and `puppeteer` inside their ranges, `axios` with a new range, `jsdom` to a new major version, and `jsdom` with `puppeteer`;
- the other four changed no version, and each fails with that reason: `cors`, `dotenv`, `jsdom` inside its range, and `debug` with `ms`.

#### The same answers as npm's own code

A script compared the check with the code of npm 11.21.3 (`@npmcli/arborist`), on this repository's lockfile and on 6,000 random ones. It found no difference in which copy each package gets, in the kind of each dependency, in what is missing, in what nobody needs, or in the flags. With a wrong rule in the check, the same script found differences in 48 of 300. The script is not kept, because it reads internal code of npm. The test on this repository's lockfile tells when npm changes its flags.

#### The tests

- They reach no network. The tests of `lockfile/` passed with every connection blocked in each process, and none was tried. The control tried one.
- A mutation check of the seven new modules and of the two shared functions, on copies in a scratch folder, killed 211 of 211 mutants. Its first run left 20 of 203 alive. The cases that were missing are tests now, and one rule became simpler. As with 7.1, the script is not kept.

#### Measurement

| Project | Lines | Branches |
|---|---|---|
| `landing` | 58.36 % (178 of 305) | 88.88 % (40 of 45) |
| `tooling` | 99.22 % (3312 of 3338) | 98.21 % (1705 of 1736) |

- Compared with `origin/feat/adopt-standard-1-3-1`, the tooling's changed lines and branches reach the same figures, over the minimums of 90 % and 80 %. No measured line of the app changed, and no unmeasured code did.
- The check still fails only on the missing `coverage-floors.json` (task 11.6).

#### Checks before the commit

- `npm test`: 782 tests, 782 passed, 0 failed, 0 cancelled, 0 skipped. There were 664 after 7.1.
- The trace check covers 2 of 2 requirements and 6 of 6 scenarios, and still fails only on the missing `trace-floors.json`.
- The 26 changed or new files, this report included, have LF line endings only, one final newline, no byte-order mark, no tab, no trailing space, no provider id and no prefixed rule key. Each script parses, and `git check-ignore --no-index` matches none of them.
- `openspec validate ci-pipeline --strict` is valid, and `openspec validate --all --strict` passes 4 of 4. `link-agent-artifacts.sh --check` finds 34 links and 0 problems.
- No diagnostic of SonarQube for IDE arrived.

### 8.2: the link check, test-first

Done on 2026-12-24, on top of 8.1 (`66d0654`). Design D9, the proposal and the tasks 8.2, 11.1 and 17.6 changed first: the check now reads every document, so it needs no base and no list of known gaps. Then the tests of each module were written and seen red before its code.

| Part | Module | Tests |
|---|---|---|
| Code and comments, which hold no link, and the code fences that GitHub shows wrongly | `docs/markdown-text.mjs` | 82 |
| Links and images | `docs/markdown-links.mjs` | 52 |
| Anchors of headings, and explicit ids and names | `docs/markdown-anchors.mjs` | 43 |
| The rules | `docs/link-rules.mjs` | 48 |
| The command | `docs/link-check.mjs` | 5 |

- Every module that this task adds has 100 % of its lines and branches.
- On this repository the check passes in less than half a second: 77 documents, 169 links to the repository, 42 of them to a heading or an id, and 4 addresses outside it, which it does not request.

#### What it found in this repository, and this task corrected

- `README.md` showed `assets/og-image.png`, which no commit ever held. The line is gone, and the gap row of the frontend standards says that it can come back with the image.
- `audit-methodology.md`, of the skill `code-auditing`, had an example with code fences inside a fence of the same length: two failures.
- `SKILL.md` and `testing-skills-with-subagents.md`, of the skill `writing-skills`, had four code fences right below a tag, which GitHub showed as text. From there to the next fence, GitHub took text for code.
- GitHub shows the four documents correctly now. The development guide's record of the imported skills has both changes.

#### The same links and anchors as GitHub

GitHub's API gave its own rendering of each document, and a script compared it with what the check reads:

| Documents | Links to the repository | Only on GitHub | Only in the check | Anchors | Only on GitHub | Only in the check |
|---|---|---|---|---|---|---|
| The 77 of this repository, at `66d0654` | 170 | 0 | 0 | 808 | 0 | 2 |
| 26 of public repositories | 1,612 | 0 | 0 | 1,576 | 31 | 2 |

- The two extra anchors of this repository came from the code fences below a tag. The new rule fails on each of those four fences, and on none of the public documents.
- In the public documents, the 31 are underlined headings, headings in HTML and footnotes, and the 2 are a heading that is an image by reference and one without text. Design D9 lists these limits.
- GitHub also rendered the 202 texts of the tests of the three readers. Its answers are what the tests expect, or what the name of the case says that GitHub does.
- The public documents were read one at a time for this comparison, and none is kept.

The comparison and a self-review found three defects in the first version, and each has a test now:

- it failed on an address outside the repository with a percent sign that encodes nothing;
- it hid what follows a comment on its last line, where GitHub shows an HTML link;
- it took a code fence below a tag for code, as its author meant, and said nothing.

#### Negative controls

The command ran on a copy of the repository's documents, with one change at a time:

| Change | Result |
|---|---|
| None | Passes |
| `docs/constitution.md` moves, and no other document changes | 16 failures in 7 documents |
| A heading of the development guide changes | 3 failures in 3 documents |
| A missing file; another letter case; a target outside the repository; a missing heading | 1 failure each |
| No target; a `file:` address; a line of a code file | 1 failure each |
| A code fence without an end; one inside another; one below a tag | 1 failure each |
| The four corrected documents, as they were before | 7 failures in 4 documents |

#### The tests

- They reach no network: they passed with every connection blocked, and none was tried. The command tried none either.
- A mutation check of the five modules, on copies in a scratch folder, killed 295 of 295 mutants. Its first run left 74 of 301 alive. The cases that were missing are tests now, five pieces of code that did nothing are gone, and three mutants that change no result were left out. The script is not kept.

#### Measurement

| Project | Lines | Branches |
|---|---|---|
| `landing` | 58.36 % (178 of 305) | 88.88 % (40 of 45) |
| `tooling` | 99.27 % (3552 of 3578) | 98.32 % (1820 of 1851) |

- Compared with `origin/feat/adopt-standard-1-3-1`, the tooling's changed lines and branches reach the same figures, over the minimums of 90 % and 80 %. No measured line of the app changed, and no unmeasured code did.
- The check still fails only on the missing `coverage-floors.json` (task 11.6).

#### Checks before the commit

- `npm test`: 1,012 tests, 1,012 passed, 0 failed, 0 cancelled, 0 skipped. There were 782 after 8.1.
- The trace check covers 2 of 2 requirements and 6 of 6 scenarios, and still fails only on the missing `trace-floors.json`.
- The 21 changed or new files, this report included, have LF line endings only, one final newline, no byte-order mark, no tab, no provider id and no prefixed rule key. The only trailing space is one that `writing-skills/SKILL.md` already had, on a line that this task does not change. Each script parses, and `git check-ignore --no-index` matches none of them.
- `openspec validate ci-pipeline --strict` is valid, and `openspec validate --all --strict` passes 4 of 4. `link-agent-artifacts.sh --check` finds 34 links and 0 problems.
- The folder of `cleanup-unused-files`, with the frozen copy of its link check, is unchanged.
- No diagnostic of SonarQube for IDE arrived.

### 8.3: the registry check, test-first

Done on 2026-12-25, in the session outside the editor that the development guide records.

- **Test-first:** the tests came before the code. The three files of new modules failed to load, all five tests of the command failed, and so did those of the two new rules, on ranges and on `node_modules`.
- **The code:** `published-form.mjs` gives an answer of the registry the form in which npm writes it, `registry-comparison.mjs` compares, `registry-reader.mjs` asks, and `registry-check.mjs` is the command. `entry-rules.mjs` refuses a range with a `:` or a `/`, and `npm-files.mjs` a `node_modules` folder that git tracks, or a link in its place.
- **The recorded answers:** npm 11.21.3 wrote a lockfile, outside the repository, for six published versions that have those forms. `recorded/versions.json` holds each entry next to the answer of the registry, without the fields that name people. A search of 44 old versions found no answer with a `bin` that is a text, and none with `bundledDependencies`. So the tests of these two forms use invented answers, written after npm's own code.
- **Against npm's registry, on this repository's lockfile:** 218 entries, 209 versions asked for, 209 answers, and no difference, in 4.5 seconds.
- **Negative controls against npm's registry,** on two altered copies of the lockfile outside the repository:

  | Altered | Outcome | Time |
  |---|---|---|
  | `ms` names `left-pad`, which the lockfile gets as a real package of the registry | 1 failure: the `dependencies` of `ms@2.1.3` | 2.1 s |
  | `ms` has a version that nobody published | 1 failure: status 404, after 162 of the 209 answers | 1.4 s |

- **One message changed.** The failure of an entry from another source quoted its address, which a pull request can write. It now gives only the address that it should have.
- **Mutations:** 73 changes of the six modules, one at a time. The first pass missed five of them, and four more tests or cases now see them: 73 of 73. The missed ones were the end of the requests that are still open, a second failure after the first one, a fault of the wait itself, and a `node_modules` folder inside another one.
- **Complexity:** the highest of the 61 functions is 11, and the limit is 15.
- **Not checked:** the three tries of a request against the real registry, because it answered each one at the first try, and the check on Linux.

## 9. Runtime upgrades

### 9.1: the six runtime packages, and the double that the new axios needs

Done on 2026-12-24, on top of 8.2 (`1d6a8d3`). The plan did not fit what the packages do, so the design, the proposal, the tasks and a new specification, `provider-failures`, changed first.

#### The upgrade

npm 11.21.3 wrote the lockfile (`npm update --package-lock-only --ignore-scripts --min-release-age=5`, with the six names), and `npm ci --ignore-scripts` installed it. `package.json` now asks for `axios` `^1.22.0`, where it asked for `^1.6.0`.

| Package | Before | After | Why |
|---|---|---|---|
| `axios` | 1.15.2 | 1.22.0 | named |
| `body-parser` | 2.2.2 | 2.4.0 | named |
| `follow-redirects` | 1.16.0 | 1.16.3 | named |
| `form-data` | 4.0.5 | 4.0.7 | named |
| `proxy-addr` | 2.0.7 | 2.0.8 | named |
| `qs` | 6.15.1 | 6.17.2 | named |
| `content-type` | 1.0.5 | 1.0.5 and 2.1.0 | `body-parser` 2.4.0 |
| `iconv-lite` | 0.6.3 and 0.7.2 | also 0.7.3 | `body-parser` 2.4.0 |
| `type-is` | 2.0.1 | 2.1.0 | `body-parser` 2.4.0 |
| `hasown` | 2.0.3 | 2.0.4 | `form-data` 4.0.7 |
| `side-channel` | 1.1.0 | 1.1.1 | `qs` 6.17.2 |
| `object-inspect` | 1.13.4 | 1.14.0 | `side-channel` 1.1.1 |
| `proxy-from-env` | 1.1.0 and 2.1.0 | 1.1.0 | nothing asks for 2.1.0 any more |

| Check | Before | After |
|---|---|---|
| The lockfile check of 8.1, with the six names |  | Passes: 241 -> 218 entries, 208 -> 209 versions |
| `npm ls --package-lock-only`, with and without `--omit=dev` | Exit code 0 | Exit code 0 |
| `npm audit --omit=dev` | Exit code 1, with advisories on the six packages | Exit code 0, 0 vulnerabilities |
| The audit gate | Fails on the six packages, and on the 23 entries that wait for the owner | Fails only on the 23 entries |
| `npm audit signatures` |  | 218 packages with a verified signature, 16 with an attestation |

- `agent-base` 6.0.2 and `https-proxy-agent` 5.0.1, which only development had, now reach the runtime under `axios`. The runtime has 82 versions of packages.
- No new version asks for a Node.js later than 18, which `express` 5.2.1 already asks for. The comparison with production's own version is now part of task 18.2, because the owner has not stated that version yet (task 0.4, question 1).
- The new versions have the MIT licence, and `qs` has BSD-3-Clause, as before. None has an install script, and none is deprecated.

#### What the plan had wrong, now in the artifacts

- **The double.** axios 1.15.2 sent an `https://` call to a proxy in the clear, and the double read it. Every fixed version opens a tunnel and starts TLS inside. So the double ends that TLS, with a certificate that it makes for the run (design D3).
- **The environment of the server.** With `NODE_USE_ENV_PROXY=1`, Node.js opens the tunnels, and axios runs the code that it runs in production.
- **A failed call that answered 200.** The comparison below found it. The new axios keeps the status of an answer whose body broke, and the server passes that status on. Task 9.2 corrects the server. Both tasks are in this pull request, so the wrong answer never reaches `main`.

#### The harness, test-first

| Part | Module in `test/support/` | Tests |
|---|---|---|
| The certificate of the double | `test-certificate.cjs` | 9 |
| The tunnels, and the end of their TLS | `tls-tunnels.cjs` | 7 |
| The double | `provider-double.cjs` | 20 |
| The client that the tests of these modules use | `tunnel-client.cjs` | 1, and those of the other modules |
| The environment of the server | `server-environment.cjs` | 16 |
| The positive control | `positive-control.cjs` and its client | 12 |
| The server | `server-process.cjs` | 15 |
| The site of a test | `site-under-test.cjs` | 10 |

- **Red:** with the new packages and the old harness, 16 of the 1,012 tests failed: those whose server or control sends a call. Before their code, 12 of the 13 first tests of the new modules failed, and so did 56 of the 71 of the changed ones.
- **Green:** all of them pass. Each case that the checks below added was seen red first, or kills a mutant that lived.

#### Two defects of the new harness, found by the checks

- **A false record under load.** One mutant lived in one run and died in the next. The client of the harness's own tests gave its connection to the request before the TLS handshake was over. If the double had already answered, Node.js found something to read on the connection, and gave the request up. The double then recorded a tunnel without TLS.
  - The cause was reproduced with the client stopped for 50 ms at that point: 10 of 10 requests failed. With the stop after the handshake, none of 10 failed, and none did through Node.js's own agent or through axios. So the server under test was never affected.
  - The client now waits for the handshake. Of 600 requests under load, ten at a time, 59 failed before the change and 0 after it. A test stops the client at that point, and was seen red.
- **A control that passed without a tunnel.** The positive control compared only the addresses that the double recorded, so an axios that sent the `https://` request in the clear would have passed. It now compares the reasons too. A test with such an axios was seen red.

#### The server before and after

A script sent the same 3,372 requests to the server with the old packages and with the new ones. Each provider call went straight to a TLS double, with no proxy, as in production, and any other connection was refused. The script compared the status, the headers and the body of each response, what the double got, and what the server wrote to its log. It left out the `User-Agent` of axios, which names its version, and the stack lines of Express's error pages. Each server ran once with `NODE_ENV=production` and once without it, and the results of both are the same.

- **Control:** two runs with the old packages gave 3,372 equal answers out of 3,372, in each mode.
- **Old against new:** 3,221 equal, and 151 different, each with a known reason:

| Requests | Before | After | Reason |
|---|---|---|---|
| 56 | 500, with an error text | **200, with the same error text** | The provider answered 200 and its body broke, or could not be read. axios now keeps the status of such an answer. **Task 9.2 corrects it** |
| 8 | 200, with the broken bytes as a text | **200, with an error text** | The same, with a body in zstd, which axios did not read before. **Task 9.2 corrects it** |
| 20 | 500, with an error text | The provider's status, with the same text | The same, when the provider answered with an error status |
| 40 | The compressed bytes, as a text | The content | A provider answers in zstd, which the server never asks for. axios now reads it |
| 9 | 415 | What the same body gets without compression: 200, 400 or 413 | A client sends a body in zstd. `body-parser` now reads it, and its size limit still holds |
| 13 | 200, and the provider got no body | 200, and the provider gets the body | The client's `Content-Type` has a malformed parameter, such as `application/json;` |
| 3 | 400 for a repeated `charset`, and 200 without the body for `charset=utf 8` and `;application/json` | 200, 415 and 500 | The same, for these three types |
| 2 | A warning of Node.js in the log, about too many listeners | No warning | axios no longer adds them |

The pages of the site send `application/json`, and no compressed body, so only the first and the third row can reach a visitor. The third changes no page: both statuses are errors, and the pages only look at that.

#### The mutations

- Harness: 127 of 127 mutants of the eight modules are killed. The first run left 12 of 125 alive. The cases that were missing are tests now, three pieces of code that did nothing are gone, and one mutant had lived because of the false record. The script is not kept.
- `server.js`: each of the 25 mutations of task 5.4 still makes its scenarios fail with the new packages. So do 36 of the 37 of the harness. The other one changed a line that section 6 replaced, so it was left out.

#### The tests reach nothing outside

The 178 tests of `test/` ran with every connection to another machine refused, in the test processes, in the servers and in the positive control. They made 176 connections to this machine and tried none to another. The control, a call without a proxy, tried one.

#### Repeated runs

The seven test files that open tunnels passed 24 of 24 times, two runs at a time. An earlier try, with five runs at a time, overloaded the machine, and 27 of its 40 runs failed. Each failure that it printed was a server that took more than the limit of 4 seconds to start. Task 11.6 measures the start in CI.

#### Limits

- Production's version of Node.js is unknown, and everything here ran on 26.15.1. The suites run on production's version before the merge (task 18.2).
- The tests reach the providers through a tunnel, and production does not. The comparison covers the direct path, but it is not part of the suites.
- `HARNESS_REPO_ROOT` works only with a repository whose axios opens tunnels. With axios 1.15.2, the positive control stopped the six tests, as design D3 says.

#### Measurement

| Project | Lines | Branches |
|---|---|---|
| `landing` | 58.36 % (178 of 305) | 88.88 % (40 of 45) |
| `tooling` | 99.31 % (3745 of 3771) | 98.37 % (1879 of 1910) |

- Compared with `origin/feat/adopt-standard-1-3-1`, the tooling's changed lines and branches reach the same figures, over the minimums of 90 % and 80 %. No measured line of the app changed, and no unmeasured code did.
- The check still fails only on the missing `coverage-floors.json` (task 11.6).

#### Checks before the commit

- `npm test`: 1,037 tests, 1,037 passed, 0 failed, 0 cancelled, 0 skipped. There were 1,012 after 8.2.
- The trace check covers 2 of 3 requirements and 6 of 10 scenarios: the four of `provider-failures` get their tests in task 9.2. It also fails on the missing `trace-floors.json`.
- The link check passes: 78 documents, 169 links to the repository, 42 of them to a heading or an id.
- The 24 changed or new files, this report included, have LF line endings only, one final newline, no byte-order mark, no tab, no trailing space, no provider id and no prefixed rule key. Each script parses, and `git check-ignore --no-index` matches none of them.
- `openspec validate ci-pipeline --strict` is valid, and `openspec validate --all --strict` passes 4 of 4. `link-agent-artifacts.sh --check` finds 34 links and 0 problems.
- No diagnostic of SonarQube for IDE arrived.

### 9.2: a failed provider call stays an error

Done on 2026-12-24, on top of 9.1 (`e967435`). `server.js` has a new function, `failureStatus`, and its three routes use it. It passes a provider's status on when that is 400 or higher, and gives 500 in any other case:

| The provider | Before the upgrade | With the upgrade alone | Now |
|---|---|---|---|
| Answers with a status of 400 or higher | The same status | The same status | The same status |
| The same, and its body breaks | 500 | The provider's status | The provider's status |
| Answers 200, and its body breaks or cannot be read | 500 | **200** | 500 |
| Answers from 300 to 399, with no address to follow | The same status | The same status | 500 |
| Gives no answer | 500 | 500 | 500 |

`docs/reference/api-spec.yml` says so for each route.

#### Two more scenarios

The plan had four scenarios. The requirement covers two more cases that no test saw: a provider that gives no answer, and an answer that is neither a success nor an error. With the four scenarios alone, two mutations of the correction lived: a limit of 399 in place of 400, and code that expects every failed call to have an answer. So the specification now has six scenarios, and the design, the proposal and the tasks say so.

#### Test-first

| Part | Module | Tests |
|---|---|---|
| An answer that is cut short | `test/support/provider-double.cjs` | 21 (1 new) |
| What arrived of a broken answer | `test/support/tunnel-client.cjs` | Those of the double |
| A dropped tunnel leaves no record | `test/support/tls-tunnels.cjs` | 7 (1 changed) |
| The requests that the HTTP tests share | `test/support/api-requests.cjs` | 4 (new) |
| The six scenarios | `test/provider-failures.test.cjs` | 6 (new) |

- **Harness:** each new or changed test was seen red before its code. `provider-configuration.test.cjs` now takes its requests from `api-requests.cjs`, and its own copies are gone.
- **Server:** on the upgraded packages with the uncorrected server, four of the six tests failed. Three got 200 where they expect 500, and one got 399. The other two passed, as design D2 says. With the correction, all six pass.

#### The requests of the six scenarios

| Request | The double | Status |
|---|---|---|
| `GET /api/airtable/Profile` | Answers 200, and closes the connection in the middle of the body | 500 |
| `POST /api/airtable/Contact%20Form%20Submissions` | The same | 500 |
| `POST /api/send-email` | The same | 500 |
| Each of the three | Closes the connection without an answer | 500 |
| Each of the three | Answers 400 | 400 |
| Each of the three | Answers 399, with no address to follow | 500 |

Each response held a JSON object with an `error` and nothing else, and each request made its call to the double.

#### A record that a stopping server left

`/api/send-email` calls EmailJS twice at once. When one call fails, the server answers, and the test can stop it while the other call still opens its tunnel. The double recorded that as a tunnel without TLS, and such a record fails the test. A client that only drops its connection sent nothing, so it leaves no record now (design D3).

#### The server before and after, again

The comparison of 9.1 ran again with the corrected server: 3,372 requests in each mode, with the same 3,689 provider calls as with the upgrade alone. Against the old packages, 3,189 answers are equal and 183 are different. Both modes give the same figures, and each difference has a known reason:

| Requests | Before | After | Reason |
|---|---|---|---|
| 88 | The provider's status, from 300 to 399 | 500 | The provider sent no address to follow, or axios gave up following them. For the pages both are failures |
| 20 | 500, with an error text | The provider's status, with the same text | An error status whose body broke |
| 8 | 200, with the broken bytes as a text | 500, with an error text | A body in zstd that breaks or cannot be read, which axios did not read before |
| 40 | The compressed bytes, as a text | The content | As in 9.1 |

The other 27 are those of 9.1: the 9 bodies in zstd that a client sends, the 16 requests with an unusual `Content-Type`, and the 2 with a warning that is gone from the log.

The 56 broken answers that gave 200 with the upgrade alone give 500 again, as before it. In each mode the server logged 841 failed provider calls, and none of them answered with a status under 400. With the upgrade alone they were 152, and with the old packages 88.

#### The mutations

- **The correction:** 23 of 23 mutants are killed. They change its limit, its two results and the reading of the status. In each route they bring the old expression back, fix the status, or rename the `error` of the body.
- **The harness:** 111 of 111 mutants of the four modules that this task adds or changes are killed.
- No server reached its start limit during these runs, so no mutant died because the machine was slow. The script is not kept.
- **The list of 5.4:** 25 of 25 mutations of `server.js`, and the 36 of the harness that still apply, make their tests fail.

#### Repeated runs, and nothing outside

- The six test files that this task adds or changes passed 10 of 10 times, two runs at a time.
- The 189 tests of `test/` ran with every connection to another machine refused. They made 208 connections to this machine and tried none to another. The control tried one.

#### Limits

- The double can cut an answer short, but it sends no body that cannot be read, such as one with broken compression. The comparison covers that case, and the suites do not. For `server.js` both are the same: an error that holds the provider's status.
- An answer that breaks does not say whether EmailJS sent the message. The client gets an error, as it did before the upgrade.
- The limits of 9.1 on production's version of Node.js and on the direct path to the providers hold here too.

#### Measurement

| Project | Lines | Branches |
|---|---|---|
| `landing` | 58.89 % (182 of 309) | 88.37 % (38 of 43) |
| `tooling` | 99.31 % (3785 of 3811) | 98.39 % (1896 of 1927) |

- Compared with `origin/feat/adopt-standard-1-3-1`, the tests run 7 of the 7 changed lines of the app and 4 of their 4 branches. The tooling's changed code reaches the figures of the table, over the minimums of 90 % and 80 %. No unmeasured code changed.
- The check still fails only on the missing `coverage-floors.json` (task 11.6).

#### Checks before the commit

- `npm test`: 1,048 tests, 1,048 passed, 0 failed, 0 cancelled, 0 skipped. There were 1,037 after 9.1.
- The trace check covers 3 of 3 requirements and 12 of 12 scenarios. It fails only on the missing `trace-floors.json` (task 11.6).
- The link check passes: 78 documents, 169 links to the repository, 42 of them to a heading or an id.
- The 16 changed or new files, this report included, have LF line endings only, one final newline, no byte-order mark, no tab, no trailing space, no provider id and no prefixed rule key. Each script parses, and `git check-ignore --no-index` matches none of them.
  - In `server.js` that holds for the 14 lines that this task adds or changes. It does not touch the older lines: two hold the hard-coded base id, which `secure-airtable-proxy` owns, and six end with a space.
- `openspec validate ci-pipeline --strict` is valid, and `openspec validate --all --strict` passes 4 of 4. `link-agent-artifacts.sh --check` finds 34 links and 0 problems.
- No diagnostic of SonarQube for IDE arrived.

## 10. Job selection and verified push

### 10.1: the job selection, test-first

Done on 2026-12-24, on top of 9.2 (`49b6308`). The command is `scripts/ci/ci-changes.mjs`, and the job `changes` of the workflow will run it (task 11.1). It decides whether the job `landing` runs:

| Event | `landing` runs |
|---|---|
| A pull request, or a local run | When a path that changed is of the app |
| A manual dispatch | Always |
| A push to `main` that is not verified | Always |
| A verified push to `main` | Never |

#### The rule is now the other way round

The plan listed the paths that select `landing`. To check that list, a recorder noted every file of the repository that the 1,048 tests of 9.2 opened. Outside `scripts/` and `test/`, they are the pages, `components/`, `css/`, `js/`, `assets/`, `robots.txt`, `sitemap.xml`, `server.js`, the two package files, `coverage-exclusions.json` and `project-structure.json`. The list lacked the last one, so a change of the manifest would have run no suite, and nothing would have said so.

- So the rule lists what does not select the job: `docs/`, `openspec/`, `ai-specs/`, `.agents/`, `.claude/`, the documents and the licence at the root, and the two files of `.github/` that only GitHub reads. Any other path runs the suites. The design and the tasks say so.
- The recorder saw no test open a file of that list. It ran again with the 70 new tests, with the same result.
- A page can start to show one of those files. So a test takes every file that the site shows from the inventory, and fails when one of them would not select the job.
- With the recorder loaded, one test of `tunnel-client.cjs` fails, because the recorder replaces `execFile` and `promisify` then gives the test one output in the place of two. Without the recorder, every test passes.

#### Test-first

| Part | Module | Tests |
|---|---|---|
| Which paths and events select the job | `scripts/ci/job-selection.mjs` | 25 |
| Whether a push is verified | `scripts/ci/verified-push.mjs` | 20 |
| The reads of GitHub's API | `scripts/ci/github-api.mjs` | 9 |
| The command, its outputs and its log | `scripts/ci/ci-changes.mjs` | 10 |
| A double of the API, for the tests | `test/support/github-double.cjs` | 6 |

Each test file was seen red before its module existed. `base-commit.mjs` now exports its pattern of a full SHA, so the rule stays in one place.

#### What verifies a push

| The API says | The push |
|---|---|
| The commit's pull request was merged into `main`, its head holds the same tree, and its latest `pull_request` run passed `ci-required` | Is verified |
| No pull request, one that is open, or one that was merged into another branch | Runs the suites |
| Another tree | Runs the suites |
| No completed run on that head, or only one of a manual dispatch, of another commit, or that goes on | Runs the suites |
| `ci-required` failed or was cancelled, or the run has no such job | Runs the suites |
| A later run did not pass, in whatever order the API gives the runs | Runs the suites |
| An error, no answer in ten seconds, or an answer that lacks a field | Runs the suites, and the log says which read failed |

#### The same reads against GitHub

No test calls GitHub. So a script outside the repository ran the check with the real reader, which only reads, on seven merges of a public repository (`vitejs/vite`) and on the tip of this repository's `main`. The script also worked out each answer on its own, from the older version of the API and a field that the new version no longer has. The eight answers are equal:

| Commits | Answer |
|---|---|
| 2 | Verified |
| 1 | The latest run did not pass |
| 4 | Another tree |
| 1, this repository's | No pull request |

That repository gives its aggregate another name, which the script replaced. With a wrong token the API answered 401, and the push was not verified.

#### The log names no path

A runner obeys a command such as `##[set-output name=landing]true` at any place of a line that a step prints (`ActionCommand.cs` and `ActionCommandManager.cs` of `actions/runner`, read on 2026-12-24). A file can have that name. So the command prints how many paths changed, and never a path. One test gives a file that name, and another one checks that the log of a failed read holds no token.

#### The mutations, and repeated runs

- 120 of 120 mutants of the five new modules are killed. The script is not kept.
- The five test files passed 10 of 10 times, two runs at a time.
- On this branch, compared with `origin/feat/adopt-standard-1-3-1`, the command finds 183 changed paths, 158 of them of the app, and selects `landing`.

#### Limits

- On GitHub, the reads need the permissions that the workflow gives its token. No run can prove them before the merge. The first push to `main` does (task 18.4), and until then the only risk is that the suites run when they need not.
- These tests ran on Windows. The first CI run repeats them on Linux (task 11.6).

#### Measurement

| Project | Lines | Branches |
|---|---|---|
| `landing` | 58.89 % (182 of 309) | 88.37 % (38 of 43) |
| `tooling` | 99.34 % (3963 of 3989) | 98.44 % (1963 of 1994) |

- The five new modules reach 100 % of their lines and branches. No unmeasured code changed.
- The check still fails only on the missing `coverage-floors.json` (task 11.6).

#### Checks before the commit

- `npm test`: 1,118 tests, 1,118 passed, 0 failed, 0 cancelled, 0 skipped. There were 1,048 after 9.2.
- The trace check covers 3 of 3 requirements and 12 of 12 scenarios. It fails only on the missing `trace-floors.json` (task 11.6).
- The link check passes: 78 documents, 169 links to the repository, 42 of them to a heading or an id.
- The 14 changed or new files, this report included, have LF line endings only, one final newline, no byte-order mark, no tab, no trailing space, no provider id and no prefixed rule key. Each script parses, and `git check-ignore --no-index` matches none of them.
- `openspec validate ci-pipeline --strict` is valid, and `openspec validate --all --strict` passes 4 of 4. `link-agent-artifacts.sh --check` finds 34 links and 0 problems.
- No diagnostic of SonarQube for IDE arrived.

## 11. Workflow and repository files

Tasks 11.4 and 11.5 were done on 2026-12-24, before section 4. They add configuration and a document with no code, and they depend on no earlier task. The session that did them was connected to the editor, where the development guide allows no code edit until the owner confirms that SonarQube for IDE is off ("Sonar's analyzers"). The files were written outside the repository and committed without a checkout, so the working copy never changed.

### 11.1 and 11.3: the six dependencies

Read on 2026-12-24 through GitHub's API, before the owner approved the six that day (constitution 5.8; task 0.2). Nothing was downloaded to the development machine.

| Dependency | Version | Published | Commit of the tag | SHA-256 of its licence file |
|---|---|---|---|---|
| `actions/checkout` | v7.0.1 | 2026-07-20 | `3d3c42e5aac5ba805825da76410c181273ba90b1` | `3e855ffa704114a51628ef8f0bf3aeb41728adf9d9070e263bf58aa5640b0eb5` |
| `actions/setup-node` | v7.2.0 | 2026-12-02 | `8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce` | `7d070f6b64d9bcc530fe99cc21eaaa4b3c364e0b2d367d7735671fa202a03b32` |
| `actions/upload-artifact` | v7.0.2 | 2026-10-07 | `cf430e030ddbb5b0abf93d22962f4752f3646cd9` | `3e855ffa704114a51628ef8f0bf3aeb41728adf9d9070e263bf58aa5640b0eb5` |
| `actions/download-artifact` | v8.0.2 | 2026-10-07 | `9000827ccba6bdab643e8b6fd33ac0654aef8333` | `3e855ffa704114a51628ef8f0bf3aeb41728adf9d9070e263bf58aa5640b0eb5` |
| `gitleaks/gitleaks` | v8.30.1 | 2026-03-21 | `83d9cd684c87d95d656c1458ef04895a7f1cbd8e` | `e3884b252b3bfc045e55be43a34d1e80da070bc6f804ac95bf4660e97d62ebc6` |
| `rhysd/actionlint` | v1.7.12 | 2026-03-30 | `914e7df21a07ef503a81201c76d2b11c789d3fca` | `03a26b06d224380a02bf100e05fff3b2dfc71b14d4e2fa685ec9963a87563c22` |

- Each version is the latest stable release and more than five days old. Each tag points at its commit directly, and the API gives the same commit for the name of the tag. No repository is archived.
- **Licences:** each licence file, read at the commit, is the text of the MIT licence, word by word, after its title and its copyright line.
- **Advisories:** none covers these versions. `actions/download-artifact` has one, GHSA-cxww-7g56-2vh6, for 4.0.0 to 4.1.2.
- **Signatures:** GitHub verifies the signature of the commit of each action. gitleaks and actionlint do not sign theirs.
- **The two archives,** with the SHA-256 of the checksum file of each release, which equals the one that GitHub reports for the file:
  - `gitleaks_8.30.1_linux_x64.tar.gz`: `551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb`. The release has no attestation, so the checksum rests on its publisher's account alone;
  - `actionlint_1.7.12_linux_amd64.tar.gz`: `8aca8db96f1b94770f1b0d72b6dddcb1ebb8123cb3712530b08cc387b349a3d8`. Its attestation is verified: the workflow `.github/workflows/release.yaml` of `rhysd/actionlint`, at the tag `v1.7.12`, built the archive with that SHA-256 from the commit above. The copy of sigstore that npm carries checked the certificate, the signature and the transparency log. It refused the same attestation with another statement, and with the identity of another repository.
- **The source of the pinned versions** settles what design D11 left to task 11.3:
  - gitleaks takes `--config` and `--gitleaks-ignore-path`, and still reads a `.gitleaksignore` at the root of the folder that it scans;
  - two more ways to hide a finding, now closed in design D11: the comment `gitleaks:allow` in a line, and an `.github/actionlint.yaml` or `.github/actionlint.yml` with patterns to ignore;
  - gitleaks prints no finding unless its output is verbose, and then it also prints the author of the commit, with the e-mail. A report template shows only the rule and the fingerprint.

### 11.3: the history before its first scan

gitleaks cannot run on the development machine until the owner answers question 5 of task 0.4, and the log of its first run is public. So on 2026-12-24 a script outside the repository applied its rules to the history first. It printed the rule, the commit, the file and the line of each finding, and no value.

- **What it applied:** the 222 rules and the exclusions of `config/gitleaks.toml`, read at the commit of v8.30.1. It follows `detect.go` of that commit: the words that a rule needs, its entropy, its exclusions, and up to five decoding passes, of base64 and percent codes only.
- **What it read:** the additions of every commit on the branches of `origin`, with the options that gitleaks gives to `git log`.
- **Control:** it found six invented values, one for each of six rules. It let through a canary of the tests, and code that reads a key from the environment.
- **Result** at `45bd734`, over 97 commits: one value, in two places, and it is no secret.

| Fingerprint | What it is |
|---|---|
| `093d8cdc2954ceee1f1b2c16e82486eda8384b21:server.js:airtable-api-key:21` | The id of the Airtable base, as the default value of a constant of the server |
| `653cf39b0ca84b0c08765952fe857f29789f6549:server.js:airtable-api-key:45` | The id of the Airtable base, as the default value of a constant of the server |

- The rule `airtable-api-key` takes any 17 letters and digits after the word. A key of Airtable starts with `key` and a token with `pat`; this value starts with `app`, as the id of a base does.
- Both commits are of 2026-04-23, on `main`, so the entries name them. No later commit changes that line, so the squash merges of the open pull requests bring no new finding of it.
- `.gitleaksignore` accepts the two. The id itself is a known gap of the backend standards, which `secure-airtable-proxy` closes.
- **Limit:** this is an emulation. The scan that counts is the one of the first run (11.6).

### 11.2: the tree of the OpenSpec CLI, resolved before its step is written

Done on 2026-12-24 in a scratch folder: a package file that asks for `@fission-ai/openspec` 2.0.0, then `npm install --package-lock-only --ignore-scripts --before=2026-12-19`, then `npm audit --package-lock-only`. npm read metadata only.

- The registry serves the integrity that the development guide records.
- The tree holds 57 packages. None has an install script, and the lockfile gives them three licences: MIT, ISC and BSD-3-Clause.
- **Found:** three published advisories cover one of them, `cross-spawn` 7.0.6: GHSA-ghv9-86vm-4v8m (critical, of 2026-12-01), GHSA-m6qr-m48x-3xhh and GHSA-w3gc-668g-rf8f (high, of 2026-12-04). On Windows, an argument can run a command, or turn into several arguments, when the program that starts is a batch file.
  - CI runs on Linux, which they do not affect.
  - The development machine runs Windows. In the source of the installed CLI, only `openspec config edit`, `openspec workset open` and the upgrade that `openspec update` offers in a terminal start a program with that package. This project uses none of them, and no text of a repository reaches their arguments but the names of a workset's folders.
  - `--before` cannot bring the fix, because the CLI asks for exactly 7.0.6. OpenSpec 2.3.0, of 2026-12-02, is the first version with a fixed one.
  - The standard sets the pin, so the owner decides when it moves. The development guide records the gap ("OpenSpec").

### 11.1 to 11.3: the workflow lands

Done on 2026-12-25, after the corrections of its audit (14.2). It waited for the owner's approval of the six dependencies, and for a session outside the editor.

- **Against the plan:** a script outside the repository read `ci.yml` with the `yaml` package of the OpenSpec CLI. It compared the jobs, permissions, timeouts, runner, checkouts, names of the aggregate, variables of the base, order of the steps and pins with designs D6, D10, D11 and D14, and each SHA with the evidence of the table above. It found nothing. Of 24 altered copies, it refused each one for its own reason.
- **Its scripts, run for real:** another script ran each `run` block that has logic, in Git's `sh`, with doubles in the place of `curl`, `npm` and the two tools: 37 cases, all as expected. Among them are a wrong SHA-256, a finding, a file at the root that would hide one, another integrity of the CLI, and each result that `ci-required` can get.
- **`fetch-pinned-tool.sh`:** 18 of 18 tests pass, with a wrong checksum among them.
- **The CLI:** `--before` is 2026-12-20, five days before that day. It gives the same 57 packages as the date of 2026-12-24, and the registry still serves the recorded integrity.
- **The placeholder check** prints nothing and exits 1.
- **What only a run can show** is in 11.6: the licence files of the two archives, the version of the CLI and its installed tree.

### 11.4: Dependabot

- `.github/dependabot.yml` keeps the two blocks of the standard's template that apply (`templates/dependabot.yml` at tag `v1.3.1`):
  - GitHub Actions at `/` and `/.github/actions/*`;
  - npm at `/`, the folder of the app `landing`;
  - the template's container block is left out, because the repository has no Dockerfile.
- A script read it with the `yaml` package of the pinned OpenSpec CLI: 0 errors, 0 warnings. It compared each value with design D12:
  - on both blocks: monthly at 06:00 America/Bogota, a five-day cooldown, and majors ignored, with no other ignore;
  - one group for the actions, and minor and patch updates grouped for npm;
  - the prefixes `ci` and `build`;
  - each block equals the template's, apart from its time zone and, for npm, its folders.
- The file also passed a check against SchemaStore's `dependabot-2.0.json`, read on 2026-12-24: 0 errors. The check handled every keyword that the schema uses.
- Negative controls:
  - broken indentation, a three-day cooldown, a weekly run, and npm majors no longer ignored each failed the value check;
  - an unknown interval, a misspelt key, an unknown ecosystem and an unknown update type each failed the schema check.
- Dependabot reads its configuration only from the default branch, so the file acts once this pull request merges. The review of open alerts reads the log of its first monthly run (design D12; task 17.3).

### 11.5: the pull-request template

- `.github/pull_request_template.md` has the five sections of the standard's template (`templates/pull-request-template.md` at tag `v1.3.1`), in its order, with its comments.
- This project's lines:
  - **Endpoints** drops "(QA)": there is no QA environment, and the HTTP suite with the test double is the endpoint check (design D3; task 17.2).
  - **Static gates** names every gate of Step N+1b, and says how a gate is reported until its change lands. The structure check and the analyzer licence check each come with their recorded gap (design D13, D14).
  - **CI and its gates**, a new line under Status, is the flag of design D6. It names `.github/`, `scripts/ci/`, `scripts/quality/`, the app's `coverage-exclusions.json`, `.nvmrc`, and any `.gitleaks.toml` or `.gitleaksignore`.
- A script compared it with the standard's template:
  - the section headings are the same, in the same order;
  - the bullet labels are the same, apart from the two lines above;
  - each path of the flag is present.
- GitHub applies the template to new pull requests once it is on the default branch.

### Checks before the commit

- Both files have LF line endings only, one final newline, no BOM, no tab and no trailing space.
- On the tree of the commit, exported to a temporary folder that was then removed: `openspec validate --all --strict` passes 4 of 4, `openspec validate ci-pipeline --strict` is valid, and the change is at 12 of 48 tasks.

### 11.6: the first runs

On 2026-12-25, on `ubuntu-24.04`. The aggregate is called `ci-required (informational)` in each one, because this pull request is stacked.

| Run | Commit | Event | Result |
|---|---|---|---|
| [51888130705](https://github.com/jlgarcia1989/Door-Technologies-Portafolio/actions/runs/51888130705) | `afe236b` | Pull request | Red, only because `coverage-floors.json` was missing. The step of the trace check, which misses its own file too, did not run |
| [51888381154](https://github.com/jlgarcia1989/Door-Technologies-Portafolio/actions/runs/51888381154) | `3b01b12` | Pull request | Green, with the two files of floors |
| [51888553955](https://github.com/jlgarcia1989/Door-Technologies-Portafolio/actions/runs/51888553955) | `3b01b12` | By hand | Red in the coverage check, as the plan expects |
| [51889428246](https://github.com/jlgarcia1989/Door-Technologies-Portafolio/actions/runs/51889428246) | `503aa61` | Pull request | Green, with the corrections of the last audit |

- **The suites:** 1,343 tests in the first run: 1,342 pass, and one is skipped, because it is for Windows only.
- **Coverage:** 59.68 % of the lines of the app (188 of 315) and 89.13 % of its branches (41 of 46), as on the development machine. `server.js` has 100 % of its lines. The floors are those figures, rounded down. The first run did not reach the trace check, so its floors come from the same tests on the development machine, and the second run gives the same 3 of 3 and 14 of 14.
- **The guards:** gitleaks scanned 110 commits and found nothing beyond the two accepted lines, and 114 in the last run. actionlint found nothing, with shellcheck 0.9.0. The SHA-256 of the licence file of each archive is the one of the table above.
- **The registry check** got 209 of 209 answers, in two seconds.
- **The start of the server** took 119, 188 and 212 ms. The slowest on the development machine took 1,343 ms, so the limit of 14 seconds stays.
- **The OpenSpec CLI:** `openspec --version` prints 2.0.0, and npm added 57 packages. The last run prints `npm ls --global --all`: the 57 packages and versions of the tree of 11.2 are all there, and the rest is npm itself.
- **By hand:** the run took `74f6284`, the tip of `main`, as its base, and selected every job. It is red because the browser code that the parent branches change counts too, in six files that nothing measures. This change touches none of them.

### 11.7: the negative controls

Each push waited for the end of the run before it.

| Planted | Run | Result | Run of its revert |
|---|---|---|---|
| A test that fails (`1bff1ae`) | [51888600799](https://github.com/jlgarcia1989/Door-Technologies-Portafolio/actions/runs/51888600799) | `landing` ends in failure: "negative control of task 11.7: a failing test must turn ci-required red". The aggregate: "At least one CI job failed or was cancelled." | [51888730573](https://github.com/jlgarcia1989/Door-Technologies-Portafolio/actions/runs/51888730573), green |
| A licence check that fails (`e62b444`) | [51888889059](https://github.com/jlgarcia1989/Door-Technologies-Portafolio/actions/runs/51888889059) | Its test passes, 1 of 1. The check prints `pull_request` and the base `838298a95c87500e2b57aab20c715e784dd0f667`, and exits with 1. The aggregate: "The analyzer licence check did not succeed (failure). The step "Analyzer licences" of the job changes says why. After a network error, use "Re-run all jobs"." | [51889043382](https://github.com/jlgarcia1989/Door-Technologies-Portafolio/actions/runs/51889043382), green |

## 12. Existing tests

- **12.1** On 2026-12-24, `git ls-tree -r --name-only 353496d` lists 142 files, the tree this change starts from. None sits in a folder for tests, carries the name of a test file or configures a test tool, and no script or page loads `node:test` or an assertion library. The only match of the search is `openspec/specs/.gitkeep`, in the folder of the specs. As a control, the same search on this branch finds its 76 test files. So there was no test to update.

## 14. Static quality gates

### 14.1: the hand checks of the code written so far

Done on 2026-12-24, before section 11, on the 162 JavaScript files that this change adds or modifies. The task stays open: the workflow and its scripts do not exist yet, and the list of the passed and the missing gates comes with them.

- **Cognitive complexity,** at most 15 in each function (constitution 3.5), counted as Biome's `noExcessiveCognitiveComplexity` counts it. A probe in the session's scratch folder follows Biome's source, with six controls of a known score.
  - The first run found 4 of 2,150 functions over the limit: `judge` (27) and `validateOwnedLists` (16) in `test/support/inventory.cjs`, `handle` (17) in `test/support/provider-double.cjs`, and `main` (19) in `inventory-mutation-check.cjs`.
  - Each one is now split into smaller functions. The last run found none of 2,163 over the limit, and the highest is 14.
- **Cyclomatic complexity,** counted as ESLint's core rule `complexity` counts it, from its source, with five controls. The highest is 16, in the contact route of `server.js`, which `harden-contact-email` changes. The rule's default limit is 20, and the owner sets the one of this project with `lint-and-complexity-gates`.
- **Regular expressions:** a second probe measures each one. For every quantifier without an upper limit, it repeats what the quantifier accepts, ends the text so that the match fails, and reads how the time grows, both from one start and along the text. Its four controls (exponential, quadratic from one start, quadratic along the text, linear) fall in the expected class. It finds a slow text only when one quantifier alone builds it, so it proves nothing about the rest.
  - The first run found 6 of the 137 patterns of the live code slow from one start, which the `recommended` config of eslint-plugin-regexp refuses (`no-super-linear-backtracking`): the two for `url(...)` in the inventory; the heading, the inline code and the list of marks that holds it in `markdown-anchors.mjs`; and the target of a link in `markdown-links.mjs`. They read only files of this repository, and none of them is code of the site.
  - The last run found none of 140, and none of the 96 of the tests and the evidence scripts. Four more, built from a word, hold one quantifier each.
  - Eight are slow only while the search moves along the text, at most 32 ms on their worst text of 3,840 signs. The rule for that, `no-super-linear-move`, is off in the `recommended` config, so they stay.
- **The items of the licence check** (the standard's stack profiles, section 10.1), on every tracked file: no package, lock or update file names an analyzer of Sonar; no file configures a linter or recommends an editor extension; and no code file holds a suppression comment, but for the texts of the coverage gate that refuses them. As a control, the same search finds axios in both package files.

**The fixes change no result, but for the defect below.**

- The readers of the link check, before and after, give the same links and the same anchors on the 78 documents and on 600,000 random texts.
- The inventory, before and after, gives the same result on this site (30 files, no problem) and on 200 random sites with random owned lists.
- A new test holds every form of `url(...)`, and it also passes on the old code.
- `inventory-mutation-check.cjs` follows the new code: 74 of 74 mutations caught, run in four parts at the same time. The same kind of check on the two readers and on the double's answer, from the scratch folder, caught 118 of 118. Its first run left 4 alive, and each one now has its case in the tests. Two changes that only slow a pattern down are not among them, because no test measures time.

**Found by the check, and fixed, test first:** the link check gave some headings an anchor that is not GitHub's. Backticks that start no code hid the emphasis marks after them, and the space that only keeps code apart from its marks counted as part of the code. Three of the new cases failed on the old code. GitHub's own rendering of each new case, read from its API on 2026-12-24, gives the text that the test expects. No document of this repository has such a heading.

**The rest of the code,** on 2026-12-25, at `503aa61`: the 177 JavaScript files that this change adds or modifies.

- **Cognitive complexity:** none of 2,507 functions is over 15, and the highest is 14.
- **Regular expressions:** those written after the measures above were read by hand. The specialist timed the ones of `npm-files.mjs` and the one of the SHA-512 value on hostile texts of up to 280,000 signs: under 5 ms.
- `node --check` passes on the 177 files. No package, lockfile or file of `.github/` names an analyzer of Sonar, and only the coverage gate and its tests hold the text of a suppression comment.

| Gate of Step N+1b | State |
|---|---|
| Coverage, trace, audit, registry check, links of the documents, links of the agent artifacts | Pass |
| actionlint, gitleaks | Pass, in CI |
| ESLint with `complexity` and eslint-plugin-regexp, and Biome's cognitive complexity | Missing: `lint-and-complexity-gates`. Checked by hand |
| Static security analyzer | Missing: `static-security-analysis`. The audits of 14.2 hold its part |
| Analyzer licence check | Missing: `analyzer-licence-check`. Checked by hand, and its step warns in CI |
| Structure check | Missing: `structure-check`. Its step warns in CI |
| SonarQube Cloud | Does not apply: no part of the project is in its scope |

### 14.2: the specialist audit

The task stays open. The first two audits are done and their findings are closed. `devops-infrastructure` and `qa-test-architect` read the fixed code after them, and part of their findings is closed. The workflow had its audit as a draft, on 2026-12-25, and the plan holds its corrections. The last documents get theirs once they exist.

**The first two audits** ran on 2026-12-24 on commit `3cafa53`: `application-security` and `software-architect`, at the same time and each on its own, in folders outside the repository. They found no blocker, 6 major problems, 9 minor ones and 7 notes on the files of this change. The design lists each one with its fix ("Review after code").

| Fix | Failed before the fix, of the tests of the file | Mutations caught |
|---|---|---|
| `c4f35e2`, the harness | `server-process` 5 of 20, `site-under-test` 3 of 11, `preconditions` 1 of 12, `inventory` 1 of 19 | 15 of 17 |
| `b47a4d5`, npm's own files and the lockfile | `entry-rules` 9 of 38, `upgrade-notes` 1 of 6, `audit-gate` 1 of 7; the module of `npm-files` did not exist | 33 of 33 |
| `e3fff98`, the trace check | `trace-rules` 3 of 20, and then 1 of 20 for the test without a function; the function that `spec-tags` tests did not exist | 41 of 41 |
| `42ae4da`, the coverage gates and the floors | `changed-lines` 2 of 3, `coverage-rules` 9 of 18, `coverage-check` 4 of 9, `judged-projects` 1 of 9; then `coverage-rules` 1 of 19, `changed-lines` 1 of 4, `code-lines` 1 of 22 and `spec-tags` 1 of 12; the other new functions did not exist | 78 of 78 |
| `14d0f11`, the link check | `markdown-links` 17 of 81, `link-rules` 1 of 49 | 26 of 26 |
| `972d3c6`, the answers of Airtable | `provider-failures` 1 of 7: the server answered 200 with a page of HTML | 8 of 8 |
| `6208791`, the verified push | None. The script already refused a run without a job called `ci-required`, and the new case holds it to that | Not run: only a comment of the script changed |

- **Mutations:** each one changes one piece of the new code in a copy of the repository, and the tests of that piece must fail. The first runs left 10 alive, and each one now has its test. The two of the harness that stay alive change no result: the harness always asks for port 0, and the empty text after the last name that git prints is no file of the site.
- **Probes behind the fixes,** with npm 11.21.3, Node.js 26.15.1 and git 2.56.1, outside the repository:
  - `minimist` 0.0.8 in a sample lockfile gives one critical advisory and the exit code 1. With `"name": "left-pad"` in its entry, `npm audit` finds nothing and exits with 0, and `npm ci` still installs `minimist` 0.0.8.
  - A script that exits with 1 makes `npm run` exit with 1. With another `script-shell` in `.npmrc`, `npm run` exits with 0 and runs nothing.
  - With a symbolic link in the index, the test of the plain files fails and names it.
  - Node.js passes a `test`, an `it` and a `describe` that have only a name.
  - The audit gate gives its answer with no package installed, so it can come first.
  - GitHub's own rendering of 47 texts, read from its API, agrees with the new tests of the link check.
- **Found by the new rules:** two files of the tooling had run fewer than 80 % of their branches, `run-coverage.mjs` (2 of 4) and `trace-check.mjs` (4 of 6). Both got tests.
- **The checks with every fix in place:**
  - `npm test` and `npm run test:coverage` pass 1,213 of 1,213.
  - The coverage check: 59.68 % of the lines of the app ran (188 of 315) and 88.88 % of its branches (40 of 45); each of the 78 files of the tooling reaches its minimums; the changed lines of the app, 15 of 15; and none of the 19 files with code that nothing measures changed any of it.
  - The trace check covers 3 of 3 requirements and 13 of 13 scenarios.
  - Both checks still fail for one reason, the floors files, which task 11.6 adds.
  - The link check, the agent links and `openspec validate --all --strict` pass.
- **The requests of the seventh scenario** (`972d3c6`). Each response held a JSON object with an `error` and nothing else, and each request made its call to the double:

  | Request | The double answers 200 with | Status |
  |---|---|---|
  | `GET /api/airtable/Profile` and `POST /api/airtable/Contact%20Form%20Submissions` | A page of HTML | 500 |
  | The same two | An empty body | 500 |
  | The same two | JSON without its end | 500 |
  | The same two | The JSON value `null` | 500 |

- **Limits:**
  - The audits and the probes ran on Windows. Nothing ran on Linux or on GitHub, because the workflow does not exist yet.
  - Three calls of the architecture audit were denied, and nobody did them in another way: two reads of the standard's registry rules, and a probe that would have checked the certificate of a tunnel.

**The second two audits** ran on 2026-12-24 on commit `45bd734`, with the fixes above in place: `devops-infrastructure` and `qa-test-architect`, at the same time and each on its own, in folders outside the repository. They found no blocker, 2 major problems, 13 minor ones and 5 notes. Each correction comes in its own commit, and the design lists them all when the last one is in.

- **Closed first, the tests of the product** (`19232a1`): a major problem, two minor ones, a note and a gap that the audit named in passing.
  - No test made only one of the two e-mails of a contact message fail. A server that lost the failure of one of them passed every test. The eighth scenario of `provider-failures` makes each of the two fail.
  - No status of 500 or more and no compressed answer had a test. Now 503 and gzip have one.
  - An array is no JSON object, and it reached the client as a success. The test failed before the correction, with the body `[]` and the status 200.
  - Only one of the three EmailJS identifiers that the route needs was ever missing. Now each one is, in turn.
  - The provider double learned two options for these tests. Of its 23 tests, three failed first.
  - 23 of 23 mutations of `server.js` caught. Among them are the breaks that the audit had seen pass every test: the lost failure of one e-mail, the lost status of 500 or more, and the compressed answers.
- **The requests that these tests added,** in the run of 2026-12-25 on the code of `19232a1`. Each response held a JSON object with an `error` and nothing else, and each request made its call to the double:

  | Request | What the double answers | Status |
  |---|---|---|
  | `GET /api/airtable/Profile` and `POST /api/airtable/Contact%20Form%20Submissions` | 200 with the JSON value `[]`, and then with `7` | 500 |
  | `POST /api/send-email` | 400 for the notification, and 200 for the confirmation | 400 |
  | `POST /api/send-email` | 200 for the notification, and 400 for the confirmation | 400 |
  | The three routes | 503 | 503 |

- **The checks with this correction:**
  - `npm test` and `npm run test:coverage` pass 1,221 of 1,221.
  - The trace check covers 3 of 3 requirements and 14 of 14 scenarios. It and the coverage check still fail for one reason, the floors files.
- **Open:** the other corrections are decided, and they come next.
- **Editor diagnostics:** one of SonarQube for IDE arrived on 2026-12-24, after an edit of `test/support/provider-double.cjs`. Nobody used it or quoted it. The agent stopped editing, and went on when the owner renewed the confirmation, on 2026-12-25. No diagnostic arrived during the edits of `19232a1`. After them, the list of processes showed the extension still at work in the window of the session, which had not been reloaded since before the first confirmation. It started again with VS Code later that day. So no code file is edited there while it runs. The development guide records it.

**The audit of the workflow** ran on 2026-12-25. `application-security` read the draft of `ci.yml` and of the files that come with it, which no commit holds yet, next to commit `fd47405`. It changed nothing. It found no blocker, a major problem, two minor ones and a note. Each one was checked again before the plan changed, with npm 11.21.3 and git 2.56.1, outside the repository.

- **A package that only the lockfile names** (major). npm installs what the entries of the lockfile ask for, and GitHub shows a change of that file closed.
  - In memory, on this repository's lockfile, with an invented package in the `dependencies` of another one:

    | Where it hangs | The rules that CI runs | The comparison with the base, by hand |
    |---|---|---|
    | From `express`, at the version that the base has | 0 failures | 3 failures, with `--packages express` |
    | From a new version of `qs` | 0 failures | 0 failures, with `--packages qs` |

  - In a sample project whose lockfile hangs `semver` from `ms`, which needs nothing: `npm ci --omit=dev --ignore-scripts` installed it and linked its command in `node_modules/.bin`, the first folder in the path of `npm run`. `npm ls --all --omit=dev` found no problem.
  - When only the project's own entry of the lockfile names the package, `npm ci` does not install it.
  - The audit proposed to compare with the base in every pull request. The second row shows what that would miss, so the plan has the registry check instead (design D7, task 8.3).
  - A probe asked npm's registry for the 209 versions of the 218 entries, 12 at a time: no error, 3.0 to 4.7 seconds, 527 KiB. The fields that the check compares were equal in every entry, and so was `deprecated`. `funding` had another form in 28 entries. Both cases of the table were caught.
- **A line of `.gitattributes` that hides a file from the secret scan** (minor). In a sample repository with `config/*.json -diff`, the git command that gitleaks runs printed "Binary files differ" for the file of that folder. With `GIT_ATTR_SOURCE` set to the empty tree, it printed the line that the file holds. In the whole history of this repository, the variable turns two more files into text, the site's PDF and one of its PNG files, and gitleaks leaves both out by their names. The audit of the documents, below, found a second way to hide a file, and the plan now has one option for both (design D11).
- **The order of the steps** (minor), confirmed in GitHub's documentation and in the draft: a test that writes to `GITHUB_PATH` changes the programs of the steps after it. The guards now come first (design D6).
- **What gitleaks never reads** (note), confirmed in its default configuration at `v8.30.1` (design D11).
- **Found while the first one was checked:** a `node_modules` folder that git tracks.
  - In a sample project, a file of `ms` 2.1.3 was altered by hand. `npm install` said "up to date" and kept it, and `npm ls` exited with 0. `npm ci` put the published file back. So the suites of CI would run on other files than production, if Render installs with `npm install`, which is an open question.
  - The rule for the code that nothing measures sees only the files with an extension of code, and gitleaks skips the folder. This repository tracks none. The audit gate will refuse it (design D8, task 8.3).
- **Where it stands:** the plan holds the five corrections. Their code waits, with the rest of this task, for an editor without SonarQube for IDE.

**The audit of the documents** ran on 2026-12-25. `software-architect` read, at `70b8360`, what the latest commits had written in the documents, and the design of the registry check before its code. It changed nothing. Its list has no blocker, a major problem, twelve minor ones and five notes. Each one was checked again before anything changed, in the code, in npm's own files and with probes outside the repository.

- **One altered copy of a version** (major). The plan said that a package and a version always mean the same content, and asked for one comparison for each version. A version can have several entries: in today's lockfile, six versions have 15. In memory, with an invented package in the `dependencies` of one entry at a time:

  | The altered entry | The rules that need no base | The comparison with the parent's branch |
  |---|---|---|
  | Each of the two of `content-type` 2.1.0, a version that this change brings | 0 failures | 0 failures |
  | Each of the 13 of the other five versions, which the base has | 0 failures | 1 or 2 failures |

  The plan now compares every entry (design D7, task 8.3).
- **An alias, and a package that bundles others** (minor). Each passes when its entry leaves out the field that says so, `name` or `bundleDependencies`. In memory, such an alias gave 0 failures. None of the 344 ranges of today's lockfile holds a `:` or a `/`, so a new rule refuses both signs, and the registry check compares `bundleDependencies` too.
- **A zero byte hides a text file from the secret scan** (minor). In a sample repository, `.gitattributes` has a `-diff` line for one text, and another text holds a zero byte. There, `git log` with the options of gitleaks printed:

  | With | Added lines | Files without their lines |
  |---|---|---|
  | Those options alone | 2 | Both |
  | `GIT_ATTR_SOURCE` set to the empty tree, the first correction | 3 | The one with the zero byte |
  | `--text` | 6 | None |

  Git looks for that byte among the first 8,000 only: with one at the next place, it showed the file. In the history of this repository, `--text` adds lines of the PDF and of six PNG files, and of no other file (design D11).
- **The rest of the design** (five minor, three notes). The plan now lists the forms in which npm writes each field, the waits between two tries, and the controls that were missing. It says how the check fits a command line that is synchronous, and what the check does not see. Three sentences are corrected: who installs the development packages, which is an open question; what compares a version with its range in CI, which is `npm ci`; and a step of the workflow that does not exist.
- **The documents** (five minor, two notes). They said more or less than the code does in these places: the reasons and the exit codes of the audit gate, the floors, the helpers of `scripts/ci/`, the rules of the registries, the files that name Sonar, the two corrections of `server.js`, and the list of scenarios.
- **Found while the zero byte was checked:** GitHub shows at most 20,000 lines and 1 MB of a pull request (its documentation, read that day). This one has 23,783 lines and 1.5 MB against its parent, in 208 files. Each of its commits is smaller, and the largest one has 233 KB. The infrastructure notes say how to review such a pull request.
- **What the audit did not check:** the network, the whole suite, the coverage and the trace checks, and whether Dependabot's npm writes the lockfile as the project's npm does.

**The code of the corrections** came on 2026-12-25, from the session outside the editor.

- **Routes** (`3e72b8e`): a test reads the routes that `server.js` defines, and fails when the test of every path does not request one of them.
- **The harness and the samples** (`225f5da`): the cause of a failed product test, the settings of the machine, the colored output, the fixed wait, the four notes, and the time that the server takes to start. In five full runs the slowest start took 1,343 ms, so the limit is 14 seconds.
- **The registry check and the two rules:** section 8.3.
- **Checks of the first two commits:** 1,233 of 1,233 tests. Of 43 mutations, 41 are seen. The other two take out the names of the hash and reference formats, which are the defaults of today's git: they guard against those of a later one.
- **Not run again:** the whole suite with hostile git settings and `FORCE_COLOR`. That run had one failure, a colored output in the test of the tunnel client. The correction passes in the runs without them.

**The audit of what landed** ran on 2026-12-25. `devops-infrastructure` read `8adcf5b` and `afe236b`, ran 13 test files and the registry check, and changed nothing. It found two minor problems and a note, and the design has a row for each.

- **The secret scan** (minor) was checked again in a sample repository, where a file with a planted line takes the place of a link. `git log` printed the line 0 times with the filter of gitleaks, and once without its `t`.
- **The rule on ranges** (note): five more forms failed first, and pass now.
- **What it did not check:** the runs on GitHub, which 11.6 covers, and the push to `main`, which only a merge can show.

## 16. UI verification

Not applicable: `git diff --name-only origin/feat/adopt-standard-1-3-1...HEAD` lists no page, no file of `js/` and no file of `css/`, on 2026-12-25.

## 17. Documentation

### 17.2: the HTTP suite takes the place of the local endpoint check

Done on 2026-12-24, before section 11, because it depends on nothing that waits.

- **The plan changed first.** The task named two documents. A search of every live document found the retired mode in four more: `AGENTS.md`, the development guide, the agent `qa-test-architect` and the skill `show-spec-working`. Two others, the base standards and the agent `backend-developer`, told a test to inject a client of its own, which would have been a second test double (constitution 2.3). The task, design D9 and the proposal took them in, and tasks 17.1 and 17.5 each gave it one point.
- **A rule file changed:** section 8 of `AGENTS.md` allowed two ways to start the server, and now allows one, the harness. The pull request shows the sentence to the owner.
- **Search after the change,** over the root documents, `docs/`, `ai-specs/`, `.github/` and `openspec/config.yaml`:
  - "endpoint check", "endpoint-check", "localhost:3000" and "sink" give three lines, all as they should be: the address of the server in the API specification, and two sentences that call the HTTP suite the endpoint check. As a control, the same search on `58dbf0d` gives 20 lines in 7 documents.
  - `fetch` appears in four documents, and only one speaks of a test that calls the server: the development guide, which forbids it.
  - The designs, tasks and reports of the earlier changes still name the mode. They record what was done then, and tell no later change to run it (design D9).
- **The demo of the skill:** a script outside the repository started the server with the modules that the skill names, and synthetic data. The home page, the contact page, a table and a contact message answered 200. The double recorded one call to Airtable and two to EmailJS, and refused none. `server.stop`, which rejects any exit code but 0, ended the server, and its working folder was gone. The step of the skill that opens a browser was not run.
- **Checks:** the link check passes on 78 documents, with the new section and its links, and `bash scripts/link-agent-artifacts.sh --check` finds 34 links and 0 problems.

### 17.1 and 17.3 to 17.5: the part that needs no workflow

Done on 2026-12-25, before the workflow, because the documents were behind the branch: some still said that no test and no gate existed. The four tasks stay open, and the rest of their text comes with the workflow.

- **The development guide:**
  - the commands of the suites, and a section on the gates with what makes each one fail;
  - the stack profile, where the suites, the coverage, the trace check and the dependency audit are now installed;
  - the registries that exist, and the 25 exceptions of the manifest, where it said 23;
  - the gap table without the app's `coverage-exclusions.json`, and with two rows cut to what is still missing: the workflow, and the two floors files;
  - that stopping the processes of SonarQube for IDE does not turn it off. The owner allowed it on 2026-12-25, and the extension started a new process within a minute. No code file was edited under that permission.
- **The known gaps:** the row on the runtime advisories is closed, because 9.1 upgraded those packages. The one on the development packages points to the audit baseline, which the owner approved. The rows on the static root and on the base id say what design D2 asks for. The frontend standards gain the browser code that nothing measures.
- **The infrastructure notes, `openspec/config.yaml` and five agents** describe the gates and the harness as they are. They no longer give most line numbers of `server.js`, which 9.2 had moved.
- **A rule file changed:** section 4 of `AGENTS.md` says where the tests and the gates are. The pull request shows the sentence to the owner.
- **Two corrections of this report:** the sentence of 5.5 on the refused requests, which claimed more than the mutations prove, and the requests of the seventh and eighth scenarios, which 14.2 did not list.
- **Checks,** with no code changed:
  - `npm test` passes 1,221 of 1,221;
  - the link check passes on 78 documents and 191 links, the agent links give 34 links and 0 problems, and `openspec validate --all --strict` passes 4 of 4;
  - the trace check covers 3 of 3 requirements and 14 of 14 scenarios, and still fails for one reason, its floors file.

### 17.1 and 17.3 to 17.6: the rest

Done on 2026-12-25, with the workflow (`afe236b`) and its floors (`3b01b12`).

- No document says "Planned: `ci-pipeline`". The gap table names this change only in the row of `.nvmrc`, which waits for the owner (18.2).
- The infrastructure notes describe the workflow, and the specialist found their section equal to it.
- Production's Node.js version is not in them, because only the owner can read it. Task 18.1 writes it there, and task 17.3 now says so.
- `artifacts/` and `/coverage/` are ignored, and the floors are not.
- The link check passes on 79 documents, and the agent links give 34 links and 0 problems.

### 17.7: the request of 2026-12-25

Done on 2026-12-28.

- **The merge** of `feat/adopt-standard-1-3-1` had four conflicts, all in documents. Each took the new wording and kept what is this branch's own: the finding on the static files, the row on the development advisories, the date of the owner's confirmation and the question on GitHub's settings.
- **The phrase search** looks for the expressions that told how a weakness can be abused, in every `.md`, `.yml` and `.yaml` file. Before the edits it found one line, in the proposal. A second look, by hand, found the same kind of detail in the design, a task and the backend standards. Now neither finds any.
- **Scope:** the difference with the previous tip (`13130ad`) holds documents and `.claude/settings.json` only.
- **Checks:** 224 tests of `test/` and 1,124 of `scripts/` pass, none skipped. The trace covers 3 requirements and 14 scenarios of 14. OpenSpec validates 4 items of 4. The link check passes on 79 documents, and the agent links give 34 links and 0 problems.

### 17.8: the request of 2026-12-28

Done on 2026-12-28.

- **The reviews:** `application-security`, `software-architect`, `devops-infrastructure` and `qa-test-architect` read all the code of this branch that day, at most two at a time, and changed nothing. Their reports are private, because some of their findings are about open weaknesses ([base standards](../../../../docs/standards/base-standards.md), section 13). The ids below are those of the reports.
- **What landed here:**

| Document | What it gained | Finding |
|---|---|---|
| `docs/infra/README.md` | When a release is finished | DR-4, AR-1 |
| | How an urgent release goes | DR-3 |
| | Two limits on going back to an older deploy, and what the owner does instead | SR-8, DR-10 |
| | The repair of a fault is deployed by hand, after a rollback | DR-4 |
| | The repair of a page stays red too, until the browser suite exists | DR-7 |
| | What Render does by default, and the build command that this project needs | DR-8 |
| | When `EMAILJS_PRIVATE_KEY` is required | SR-7 |
| | The libraries of a CDN, in the monthly review, and the two inside html2pdf.js with the advisories that GitHub lists for them | SR-15 |
| `.github/pull_request_template.md` | A line for the files that rule the agents | SR-14 |
| `docs/standards/development-guide.md` | How to test a tree with an older axios, and a link to what Render does by default | DR-2, DR-8 |
| | Lighthouse CI can be a change of its own | A note of `qa-test-architect` |
| `docs/standards/backend-standards.md` | The limits are for every route under `/api/`, and a retry also stores the message again | SR-9, AR-5, AR-10 |
| `docs/standards/frontend-standards.md` | Known gaps of the CV | AR-6, AR-8, AR-9, AR-12, AR-14 |
| | Known gaps of the contact form | AR-4, AR-7 |
| | `Navigation` without its header | A note of `software-architect` |
| | The empty last page of the PDF, when it comes and why | QR-5, and the comparison of the CV of #2 |
| `docs/reference/data-model.md` | The form's rules change before the server repeats them | AR-4 |
| `ai-specs/agents/software-architect.md` | A retry stores the message again (SA-1) | AR-5 |
| | A second CV can come out without its data (SA-4) | A note of `qa-test-architect` |

- **What did not land here** belongs to the changes that own the code, the setting or the decision, and to the owner. The private reports name each one.
- **Render:** its documentation on deploys, rollbacks, the Node.js version, the variables and the logs was read on 2026-12-28, the date that the runbook gives. Nobody looked at the settings of the service: question 1 still waits.
- **Scope:** the difference with the merge commit (`4adc891`) holds ten Markdown files: the seven documents of the table, and the design, the tasks and this report of the change. No code, test, gate, workflow or package file changed.
- **Checks:** 224 tests of `test/` and 1,124 of `scripts/` pass, none skipped, with axios 1.22.0 and Express 5.2.1. The trace covers 3 requirements and 14 scenarios of 14. OpenSpec validates 4 items of 4. The link check passes on 79 documents and 210 links, and the agent links give 34 links and 0 problems.

### 17.10: the closed list of modules

Done on 2026-12-28.

- **Red first:** 9 of the 21 tests of `preconditions.test.cjs` failed against the old check. All 21 pass against the new one.
- **What changed for a source:** the tests hold 148 of them. 79 passed before and are refused now, 36 were refused before and still are, and 33 pass in both. The server of this branch passes, and so does the one of `secure-airtable-proxy`.
- **No test asks for less.** Two tests looked for the words "network module" in the message, and now look for the name of the module and its line. The fake servers of two test files loaded Express by its absolute path, which the list refuses. Each fake repository now has an `express` package of its own, which gives the real one.
- **Faults on purpose:** 77, each one a part of the check taken away or changed. In the first round four passed. One showed a question that the code asked twice, and it is gone. The other three got sources of their own in the tests. Now a test sees every one.
- **Limits:** the check is for a mistake, not for a source that hides. It does not look for `eval`, `Module._load`, `process.binding` or a letter written as an escape. And it can stop a correct source: the word `require` or `import` alone in a comment is one case, and its message gives the line.
- **Older evidence:** `mutation-check.cjs` is the record of tasks 3.1 and 3.2. Two of its faults name text of `preconditions.cjs` that this task replaced, so it does not run on the file of today.
- **Suites and gates:** 233 tests of `test/` and 1,124 of `scripts/` pass, none skipped, with axios 1.22.0 and Express 5.2.1. The changed code has all its lines (52) and branches (21) covered. The figures of `landing` do not move, 59.68 % of the lines and 89.13 % of the branches, so its floors stay. The trace covers 3 requirements and 14 scenarios of 14, and the lockfile matches the registry in its 209 versions.

### 17.11: the documents of the second request of 2026-12-28

Done on 2026-12-28.

- **The reviews:** `legal-compliance` and `ui-ux-designer` ended after task 17.8. One finding of `application-security` about the harness, and one of `qa-test-architect` about its evidence, were still without a place. Their reports are private, like the others.
- **What landed here:**

| Document | What it gained | Finding |
|---|---|---|
| `docs/standards/development-guide.md` | The evidence of a run against another repository is copied after each run | QR-6 |
| | Secret scanning is on already, and the ruleset leaves the merged branches deletable | The settings, read again |
| `docs/infra/README.md` | The same about the settings | The same |
| `docs/standards/frontend-standards.md` | Known gaps: the form that tells a screen reader nothing, the menu that cannot scroll, the PDF with no text | UR-1, UR-2, UR-3 |
| | Known gaps: the other faults of its section 7, two headings that are cut, and the weight of the images | UR-6, UR-10, UR-11, UR-14, UR-15 |
| `docs/standards/backend-standards.md` | The script of the PDF holds the only code that can write a file with text | UR-2 |
| `docs/reference/data-model.md` | Two more places of a visitor's data | LR-3, LR-12 |
| `ai-specs/agents/legal-compliance.md` | Research and drafts go to `artifacts/legal/`, which git ignores | A note of `legal-compliance` |
| The design of this change | The closed list of modules of the harness | SR-16 |

- **The settings of GitHub** were read through its REST API on 2026-12-28. Secret scanning and its push protection are enabled, and a branch is deleted when its pull request is merged.
- **The figures about the pages** come from the review, and a second read of the files confirmed them before the edit: seven pages with no `h1`, two buttons with no name, five links to pages in the footer, the size and the type of the images, and the contrast of the buttons.
- **Scope:** the difference with the previous tip (`30f04a2`) holds ten Markdown files: the six documents of the table, and the proposal, the design, the tasks and this report of the change.
- **Checks:** 224 tests of `test/` and 1,124 of `scripts/` pass, none skipped, with axios 1.22.0 and Express 5.2.1. The trace covers 3 requirements and 14 scenarios of 14. OpenSpec validates 4 items of 4. The link check passes on 79 documents and 211 links, and the agent links give 34 links and 0 problems.

### 17.12: the documents of the last two reviews

Done on 2026-12-28.

- **The reviews:** `application-security` and `software-architect` read the code of `secure-airtable-proxy`, and `database-administrator` read all the code that touches the data. Their reports are private, like the others.
- **What landed here:**

| Document | What it gained | Finding |
|---|---|---|
| `docs/infra/README.md` | The proof that a credential no longer works: an address of the CV's data that answers an error twice, or the error of the form | XS-1, XA-1 |
| | The page is loaded again before each CV | The same |
| | The branch of a weakness is pushed when the owner is ready to finish the release | XS-5 |
| `docs/standards/development-guide.md` | What stops the harness, with the closed list of 17.10 | A note of 17.10 |
| `docs/standards/backend-standards.md` and `ai-specs/agents/database-administrator.md` | The script that fills the CV tables can leave `Profile` empty or with two records, and ends with exit code 0 even then | DR2-9 |
| `docs/reference/data-model.md` | The same, and that nothing checks that `Profile` holds one record | DR2-6, DR2-9 |
| `docs/standards/frontend-standards.md` | The CV asks for no order for four of its lists | DR2-8 |

- **The other findings** belong to the changes that own the code, or to the owner. The private reports name each one.
- **Each statement was read in the code** before the edit: the three outcomes of the script, the read of `Profile`, and the calls of the CV, which send no order.
- **The search for the wrong proof:** no document names a CV that comes out empty as the proof that a credential no longer works. The runbook names it once, to say that it proves nothing.
- **Scope:** the difference with the previous tip (`56324d2`) holds the four files of `test/support/` of 17.10 and nine Markdown files: the six documents of the table, and the design, the tasks and this report of the change.
- **Checks:** OpenSpec validates 4 items of 4. The link check passes on 79 documents and 212 links, and the agent links give 34 links and 0 problems. The trace covers 3 requirements and 14 scenarios of 14. The suites ran on the commit of 17.10, and the CI runs them again on this one.

### 17.13: the five new advisories of 2026-12-31

- **Before:** the CI run of pull request #7 on 2026-12-31 failed only in "Audit the locked packages", with five advisories that the baseline lacks: GHSA-2xrw-5p2q-h55j on `js-yaml` 4.1.1, and GHSA-rx28-c24h-x234, GHSA-w7p6-25gg-jppr, GHSA-8862-65x6-997w and GHSA-25qv-j4h4-x525 on `ws` 8.20.0. That branch has the lockfile of this one. `npm audit --omit=dev` reported none.
- **The change:** `npm update ws js-yaml --package-lock-only --ignore-scripts`, in a copy. Two packages change their version, and `package.json` does not change.
- **After:** the audit gate passes with 0 runtime advisories, and with 16 development advisories on 7 packages for 16 entries.
- **The packages that load them,** after `npm ci --ignore-scripts` in the copy: jsdom parses a page, and its `WebSocket` sends a message to a local `ws` server and gets the answer; Puppeteer loads; cosmiconfig, which Puppeteer uses, reads a YAML text with `js-yaml`.
- **Not run:** the two CV scripts, and Puppeteer with a browser.

## 18. Archive readiness

### 18.1: the answer to question 7

Done on 2026-12-28. The task stays open: of its seven questions, 6 and 7 have their answer.

- **The approval:** "sí, apruebo el manifiesto y la tabla de incumplimientos". The question showed this branch's two texts, at `8118a2d`: the manifest with its 25 exceptions, `test` and `coverage-exclusions.json` among them, and the gap table with its 16 rows.
- **The merge** of `feat/adopt-standard-1-3-1` at `29ce869` brought the approval of the other 23 exceptions. It had two conflicts, resolved by hand:
  - in the manifest, `rule` loses the sentence on the pending approval, `approval.reference` names this pull request next to #4, and the two exceptions of this branch hold the decision, the approver and the date;
  - in the development guide, the table loses the row of the manifest's approval, each of its other 15 rows holds the date, and the open question goes.
- **In `AGENTS.md`**, section 8, the exception of the gap table loses its last sentence, on three rows that this branch had already closed.
- **Checks:** without the fields of the approval, the manifest equals the one the owner saw. It has 25 exceptions, and none is incomplete. Without its last column, the table equals the one the owner saw, less the row of the approval.
