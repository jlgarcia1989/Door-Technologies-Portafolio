# Tasks

No behavior of the product changes, so no scenario is added or modified. What the scripts and the workflow do has its red run, recorded with `code` in `review-record.json` (design D4 to D6 and D13). "The tag" is `v1.4.0`. "The base" is the commit that this branch shares with its parent: after `git fetch origin`, `git merge-base origin/feat/ci-pipeline HEAD`, and with `origin/main` once #3 is merged. It was `4748cce` when the plan was written. The evidence goes to `reports/`.

## 0. Setup (Step 0)

- [x] 0.1 Branch `feat/adopt-standard-1-4-0` was created from the tip of `feat/ci-pipeline` before the artifacts (design D1). Verify: `git merge-base --is-ancestor 4748cce HEAD` exits 0.
- [x] 0.2 The owner's go-ahead is recorded: on 2026-12-28 the owner asked "Revisa en github el estandar porque se actualizo para que lo apliques a tu trabajo" (constitution 2.5; proposal, Why). It covers the text of the standard. It does not cover what the standard leaves to the owner, which task 2.6 asks. Verify: this task and the pull request state the date and the request.
- [x] 0.3 Every file of the tag was read through GitHub's API, compared by blob hash with the tag's tree, and compared with `v1.3.1`. Verify: 63 files, none missing or extra; 37 changed, four of them new; design D2 places each piece that a product copies.
- [x] 0.4 `openspec/release-scope.json` classifies the change as `in`, and its list is sorted by name, as the tag's registry rules ask (section 1). Verify: the file parses; the five active changes are there, in order; compared entry by entry, only one is new.
- [x] 0.5 `review-record.json` is a copy of the tag's `templates/reviews/review-record.json`. Verify: its git blob hash is the tag's, `02c3dfa8032afeac6dba961095e150c5be542569`.
- [x] 0.6 The branch goes to GitHub with a draft pull request against `feat/ci-pipeline`, and from then on each verified block of work goes there too (the tag's Step 0). Its description says what is done and what is only planned. Verify: the remote branch equals the local one; the pull request read back says so.

## 1. The specialists (design D3)

- [x] 1.1 The eight definitions of `ai-specs/agents/` take the sentence in their description, the section "Mandatory review of a change (constitution C3.9)" before "Output", with the lines that the tag gives to three of them, and one scale of severities. `product-strategy-analyst` gets `Bash`, `devops-infrastructure` the providers' consoles, and `qa-test-architect` the version of `@playwright/test`. Verify:
  - the section of each file equals the tag's, line by line;
  - no definition writes a severity as "Blocker" or "Major", and none keeps a placeholder;
  - `bash scripts/link-agent-artifacts.sh --check` passes.
- [ ] 1.2 Each specialist answers its smoke question at the start of its first review, before it reads the plan. Verify: `reports/2026-12-28-smoke-tasks.md` holds each question, the answer known beforehand, the answer given and the result.

## 2. Design review before code (Step 0b)

- [x] 2.1 `software-architect` reviews the plan first and alone, and its findings are folded in before the next review starts. Verify: `reports/2026-12-28-design-review.md` holds its findings, each with its check and what changed, and what it answered after reading the changes.
- [ ] 2.2 `application-security` and `devops-infrastructure`, each in a session of its own. Verify: the same.
- [ ] 2.3 `qa-test-architect`, `legal-compliance` and `database-administrator`, each in a session of its own. Verify: the same.
- [ ] 2.4 `ui-ux-designer` and `product-strategy-analyst`, in one shared and fresh session, unless one of them doubts (design D3). Verify: the report holds what each one read and why its domain is not touched, or its findings.
- [ ] 2.5 The eight lines of `design` in `review-record.json`, each written after its review, and `fixed` only after the reviewer read the changes. Verify: each line has its date, result, counts and report; `openspec validate adopt-standard-1-4-0 --strict` exits 0.
- [ ] 2.6 The owner gets a summary of the reviewed plan in the chat, with the decisions that go beyond the standard's text and the three questions that it leaves to the owner: Playwright on the machine; an assisted session, provider by provider (design D8); and Claude Code's PowerShell tool, off with one rule or on as today (design D7). It asks by its name for the exception to constitution C6.2: a change that repairs an open weakness stays out of the public repository until its release (design D9). It has two forms: with a copy in a private repository of the owner, which the plan proposes, or on one machine only. The summary says what a no means: each repair is public from its first push until its deploy. It asks by its name for a second exception, to the backup of `methodology.md`, section 9, in a release that changes neither what the server writes nor the base (design D10). With a no, every release takes its export. It also says what the release now asks of the owner: a dated waiver for each critical or high defect that is still open (design D10). They are asked now, because an answer written after the reviews of the diff would make them read another diff. Verify: the design's section "Review before code" says when it was sent and what the owner answered.

## 3. The review check (design D4)

- [ ] 3.1 `scripts/quality/reviews/` gets `check-reviews.mjs`, `check-reviews.test.mjs` and `review-record.json`. The tests run first against a program with the same exports and no behavior, and that run is recorded. `copied-files.test.mjs` holds the three git blob hashes of the tag. Verify: the red runs are in `redRuns`, and the one of the hashes fails on that empty program; the three hashes are the tag's; the tests pass.
- [ ] 3.2 `own-paths.json`, and `own-paths.test.mjs` with the four cases of design D4. Verify: the red run is in `redRuns`, with a pattern that matches no tracked file; the patterns are the 34 of the design's table; there is a test for each case, and they pass; with `GITHUB_STEP_SUMMARY` set, the run writes nothing there.
- [ ] 3.3 The new files go through the gates of the tooling. Verify: `npm run test:coverage` passes with no new exclusion; each file of the folder is over 90 % of lines and 80 % of branches.

## 4. CI (design D5)

- [ ] 4.1 A helper in `test/support/` runs a script with the shell that it is asked for, `bash -e` or `sh`, and on Windows starts the one of Git by its full path. The platform is a parameter, as in `test/support/server-environment.cjs`, so a test runs both branches on each system. `scripts/ci/fetch-pinned-tool.test.mjs` asks the helper for `sh`, as the workflow does. Verify: the red run is in `redRuns`, with a script whose first command fails and whose last one passes; the tests of the fetch script pass as before.
- [ ] 4.2 `scripts/ci/workflow.test.mjs` reads the workflow and `project-structure.json`, and fails in each case of design D5, part 3, and when it cannot read one of those parts. Verify: the red run is in `redRuns`, on today's workflow; a copy of the workflow with each fault of the design's table fails a test.
- [ ] 4.3 The guard step "Mandatory reviews", its output, and the last step of `ci-required`. `scripts/ci/ci-changes.mjs` gives the base that it found in one output more, and the guard compares with it. The tests run the script of the guard and those of `ci-required`, as the design says. Verify: the red runs are in `redRuns`; when the event names an older base, the output is the first parent of the test merge; a tag called `origin/main` does not stop the check; an outcome that is empty, `failure` or `skipped` fails, for each guard; the step is the last of its job, and so is its reader.
- [ ] 4.4 `ci-required` accepts only `true:success` and `false:skipped` for the job `landing`. Verify: the red run is in `redRuns`, with the pair `true:skipped`, which passes today.
- [ ] 4.5 The secret scan gets `gitleaks dir .` before the one of the history, and that one `--diff-merges=first-parent` and `--no-renames`. The test takes the options from the workflow, and looks for a line that only a merge commit adds, for the lines of a lock file that only got another name, and for the scan of the files. `scripts/quality/secrets/ignored-lines.test.mjs` reads the line of each entry of `.gitleaksignore` that has no commit, and `workflow.test.mjs` holds both commands word for word, without a settings file, and the refusal of the two files at the root. `.gitleaks.toml` goes. Verify:
  - the five red runs are in `redRuns`. The one of the accepted lines has an invented entry whose line holds a key in the place of the id, and the one of the commands is today's workflow, which names a settings file. A copy of the workflow without `--ignore-gitleaks-allow` in one scan fails a test, and so does one that no longer refuses the files at the root;
  - there is a test for each line that is refused: with no id, with another text of 17 letters or digits beside it, of another rule, past the end of the file, and in a file that git does not track;
  - the comment of the step says why each option is there. The header of `.gitleaksignore` says why a line that stays in a file is accepted without a commit, and what such an entry accepts;
  - the message that refuses a file at the root is the one of the skeleton;
  - no file outside `openspec/` names `scripts/quality/secrets/.gitleaks.toml`, and the design of `ci-pipeline` says that this change takes it away;
  - the message of `ci-required`, the header of `.gitleaksignore` and the development guide have the new name of the step. A search of the old one finds nothing outside `openspec/`;
  - the reason above the entries says that the server holds the id as a default value, and no longer that a change takes it out;
  - the two entries without a commit name the lines of the final files.
- [ ] 4.6 The first run on GitHub. Verify: the report holds the time of each job and of the three runs of the review tests; the secret scan reads the final files and the merges, and accepts only the findings of `.gitleaksignore`; until the record is complete, the only red steps are "Mandatory reviews" and the one that reads it.

## 5. The trace check and the link check (design D6, D13)

- [ ] 5.1 The keys come from the `slug` of the review check, and the project's own function goes. The copies of `scripts/` that `trace-check.test.mjs` and `run-coverage.test.mjs` make take the folder `scripts/quality/reviews/` too. Verify: the red run is in `redRuns`, with a title that holds a letter outside a to z; `git grep -n slugify -- scripts` prints nothing; the keys of the JSON report on this repository are the same before and after.
- [ ] 5.2 The order of `changes[]` decides nothing (design D6): every order of the deltas that OpenSpec accepts gives the same keys, or the check fails and asks for the archive. Verify: both orders of the list give the same report, also when no order works; the red runs are in `redRuns`, one for each of these:
  - a change that modifies what a later name adds;
  - a change that builds on what a later name modifies;
  - a change that removes what a later name adds, which fails with its advice in both orders of the list;
  - a text over 500 characters, which fails also when another change gives the same requirement a shorter one. Its message names the change.
- [ ] 5.3 `review-records.mjs` gives each active change its state: no record, only a plan, built, or a record that cannot be read. Verify: the red run is in `redRuns`; there is a test for each state, for a half-written red run, for each form of JSON that is not a record, and one that compares the placeholders with the answers of the review check.
- [ ] 5.4 Rule 6. Verify: the red run is in `redRuns`; there is a test for each of these:
  - the scenarios of a plan are listed and not counted, in the Markdown and in the JSON report, and their first tagged test is not stale;
  - the old scenarios of a requirement that a plan modifies stay counted;
  - a plan that renames what another plan adds is listed with its scenarios;
  - a delta that OpenSpec would refuse fails;
  - a change without a record still counts;
  - the report shows the scope and the state of each active change.
- [ ] 5.5 Rule 7: a red run that names a scenario needs a test tagged with that key; one that names a requirement needs one test with it, or one for each scenario; a key that no spec defines fails, with the advice of design D6. No floor and no manual mark excuses it. Verify: the red run is in `redRuns`; there is a test for each case, and one for an entry with `code`.
- [ ] 5.6 The check runs on this repository. Verify: `node scripts/quality/trace/trace-check.mjs --base <the base>` passes with the same totals as on the base; on a copy that also holds the folder of `move-hosting-to-vercel`, classified `in` and with an untouched record, its 4 requirements and 7 scenarios are listed as a plan and the totals do not change. The check of today fails on that copy.
- [ ] 5.7 The link check also judges each active change as archived, and the links that would break are written from the root: the six that are left, because the one of this design already is. Verify: the red run is in `redRuns`, with those six; there is a test for a relative link that leaves the folder, for a link from the root into the folder itself, for a link of another document into it, and for one that stays inside; the check passes on this repository.

## 6. Permission rules and ignored files (design D7, D8)

- [ ] 6.1 `.claude/settings.json`: the 16 deny rules and the 35 ask rules of the tag's template and the five deny rules of design D7, each `Bash` rule with its PowerShell twin, and the two ask rules of that shell for the captured console files. With the owner's yes to turning that tool off, one deny rule more, `PowerShell`. Verify: the file parses; the diff only adds rules; no rule occurs twice in the same list; 267 deny rules, or 268 with the yes, and 74 ask rules; the matches of the rules were simulated on commands that they have to deny, to ask for and to leave free, in both shells.
- [ ] 6.2 `.gitignore` gets `.playwright-cli/`, and `.github/dependabot.yml` leaves out `playwright` and `@playwright/test`. Verify: `git check-ignore -q .playwright-cli/x` exits 0; the Dependabot file states why, in the tag's words adapted to one folder. Its header no longer says that no entry has a reason of its own. It also says that a security update skips an ignored type of update, and not a package that is ignored by its name: that one gets no security pull request, so the monthly review reads its advisories.

## 7. Texts (design D2, D8 to D11)

- [ ] 7.1 `docs/standards/openspec-tasks-mandatory-steps.md` (design D9), with its texts on a change that repairs an open weakness, on the author's last look, and on a change of the base, which comes before the merge here (design D10). It also says that a pull request that brings only a plan takes the example entries and `noRedRun` out of its record, and that a link that leaves the folder of a change is written from the root. Verify: a diff against the tag's template shows only this project's facts, each listed in the verification report.
- [ ] 7.2 `AGENTS.md`: sections 6, 7, 8 and 10, with the sentence of design D8 on the deployed site, and the exception of design D9 in the bullet on commits and in the recorded exceptions, in the form that the owner approved and with the date of that yes. The exception of design D10 on the backup goes there too, on the same terms. Verify: the diff is those sections; no safety rule of section 8 loses a word.
- [ ] 7.3 `openspec/config.yaml`, `.github/pull_request_template.md`, `docs/standards/base-standards.md`, whose section 12 names the exception to C6.2 and whose section 13 links to the rule on open weaknesses of task 7.1, the skill `commit`, with the same exception, and the skill `bootstrap-spec-toolchain`, copied from the tag. Verify: the copied skill's blob hash is the tag's; `openspec instructions proposal --change adopt-standard-1-4-0 --json` returns the new context; the skill `commit` says that a push to `origin` fails on purpose in the clone of a repair, gives no command that would publish one, and gives the one that saves a block in the private repository.
- [ ] 7.4 The development guide: the tools and their versions, the gates, the gap table, the stack profile, the counts of the permission rules, the paths of the review check with their reasons, how a stacked change takes its fingerprint, the proposed ruleset without `dependabot/**`, in "After every clone" the command that copies git's name and e-mail from the main checkout, never the values and never with `--global`, and the owner's answers to task 2.6 with their dates. A question without an answer goes in its open questions. Verify: each text is there; the link check passes; no row names a tool that the project does not have as if it had it.
- [ ] 7.5 `docs/infra/README.md` (design D5, D9, D10): the release, the section "Dependabot", the proposed ruleset, and in "Reviewing a pull request" who reads a change of the gate itself. One sentence of `openspec/changes/ci-pipeline/design.md` (D8, "With Dependabot") says the same. Verify: the three sections on a release that it had change only in their links, the checks (the empty form, the log and the second round), the sentence on the push of a repair, and one bullet each on the record of a repair and of a revert; the export and a change of the base come before the merge; each step of the release names who does it; no text names a route or a tool that does not exist, and none sends a person or an agent to a branch of Dependabot.
- [ ] 7.6 `reports/2026-12-28-product-audit.md` (design D11). Verify: one line for each specialist, with its date, the code that it read and the changes that own its findings; the file tells no count, no severity and no detail of an open weakness. Before the merge, each finding of security that is open has its draft advisory, and the others are in `artifacts/.audit/`.
- [ ] 7.7 Only with the owner's yes to task 2.6, and after task 6.1: Playwright 1.66.1 on the machine, with the steps of the skill `bootstrap-spec-toolchain`, and its row out of the gap table. A yes that comes after the reviews of the diff goes in a change of its own. Verify: both integrities were compared before the installation; the version is the pin; one empty window opened and closed.

## 8. The version, last (design D12)

- [ ] 8.1 The local copy, `.door-standard/`, moves to the tag when this branch is the one checked out at the repository's root. Verify: 63 files, none missing or extra, each blob hash equal to the tag's; `git check-ignore -q .door-standard` exits 0.
- [ ] 8.2 In one commit: `project-structure.json`, `docs/constitution.md`, `openspec/config.yaml` and the guide's section on the local copy, which tells the refresh of 8.1. Verify: a diff of the constitution against the tag's shows only adaptation lines, each listed in the verification report; `git grep -n -F "1.3.1"` prints only dated records, the name of the change, a package version, or a criterion of WCAG.

## 9. Verification (Steps N to N+4)

- [ ] 9.1 Existing tests and full suites, in two halves because of the machine's memory. The coverage counts every file, so it comes from CI's run on the final commit. Verify: the report holds the commands and the counts, and names that run; nothing is left in the temporary folder.
- [ ] 9.2 Static gates: the JSON files parse; LF endings, no tab, no trailing space and a final newline; no function over the complexity limit, counted by hand and recorded; the link check; `bash scripts/link-agent-artifacts.sh --check`; `openspec validate --all --strict`; the audit of the packages. The secret scan and the lint of the workflow run only in CI, so their evidence is the same run. The gates whose tool is missing are named as missing. Verify: each command and its result is in the report.
- [ ] 9.3 Endpoints and screens (Steps N+2 and N+3): nothing changes. Verify: `git diff --stat <the base>` is empty over the pages, `server.js`, `js/`, `css/`, `components/`, `assets/`, `package.json` and `package-lock.json`.
- [ ] 9.4 `openspec-verify-change` over the change. Verify: no critical issue is open except the tasks that come after it, and each warning is fixed or has its owner.

## 10. Reviews of the diff (Step N+5)

They start when this branch holds the tip of its parent (design D1).

- [ ] 10.1 The author reads the whole diff against the artifacts. Verify: `reports/`, the report of the diff reviews, holds what was found and what changed.
- [ ] 10.2 An independent code review, in a fresh session that gets the artifacts and the diff, and not the author's conclusions. Its findings are fixed before the specialists start. Verify: the same.
- [ ] 10.3 The eight specialists, with the sessions of design D3. Each finding is fixed in the same pass, with its red test first. Verify: the same; the code reviewer and each specialist that a fix touches read it again.
- [ ] 10.4 The record: the ten lines of `diff`, the red runs, and last the fingerprint, taken against the parent's branch after `git fetch origin`. Then the author reads the record, this file and `reports/` once more (design D9). Verify: `node scripts/quality/reviews/check-reviews.mjs --base origin/feat/ci-pipeline` passes, and so does the step "Mandatory reviews" in CI; the three hold no capture, secret or personal data, and nothing on how an open weakness can be abused.

## 11. Delivery

- [ ] 11.1 The final description of the pull request: who read what, the merge order with the retarget of each child, the owner's decisions, and the go/no-go of design D10 for this merge, with the waivers that may be public. Verify: the remote branch equals the local one; the description read back holds those parts.
- [ ] 11.2 Pull request #6 says what its change owes after this one (design D13). Verify: its description, read back, names the record and the design review.
- [ ] 11.3 After #2, #4, #5 and #3 merge, this branch takes `main` with the guarded merge of the development guide, and the entries of `.gitleaksignore` are written again for the lines of that day (design D5, part 4). #3 changes the same file as `secure-airtable-proxy`, so the squash of that change and the merges that brought it here may need an entry each. Verify: the guards pass, the push is a fast-forward, the fingerprint is the same, or what changed it was read again (design D1), and the run against `main` is green.

## Workflow follow-up

- After the merge: archive the change, remove its release-scope entry, and run `openspec validate --specs --strict` (Step N+6).
- `move-hosting-to-vercel` and each change of the queue start their record from the template (design D13).
