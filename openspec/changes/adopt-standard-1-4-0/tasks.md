# Tasks

No behavior of the product changes, so no scenario is added or modified. What the scripts and the workflow do has its red run, recorded with `code` in `review-record.json` (design D4 to D6). "The tag" is `v1.4.0`, and "the base" is `4748cce`, the tip of `feat/ci-pipeline`. The evidence goes to `reports/`.

## 0. Setup (Step 0)

- [x] 0.1 Branch `feat/adopt-standard-1-4-0` was created from the base before the artifacts (design D1). Verify: `git merge-base --is-ancestor 4748cce HEAD` exits 0.
- [x] 0.2 The owner's go-ahead is recorded: on 2026-12-28 the owner asked "Revisa en github el estandar porque se actualizo para que lo apliques a tu trabajo" (constitution 2.5; proposal, Why). It covers the text of the standard. It does not cover what the standard leaves to the owner, which task 11.3 asks. Verify: this task and the pull request state the date and the request.
- [x] 0.3 Every file of the tag was read through GitHub's API, compared by blob hash with the tag's tree, and compared with `v1.3.1`. Verify: 63 files, none missing or extra; 37 changed, four of them new; design D2 places each piece that a product copies.
- [x] 0.4 `openspec/release-scope.json` classifies the change as `in`, after the entries that it holds. Verify: the file parses, and its diff is that entry.
- [x] 0.5 `review-record.json` is a copy of the tag's `templates/reviews/review-record.json`. Verify: its git blob hash is the tag's, `02c3dfa8032afeac6dba961095e150c5be542569`.

## 1. The specialists (design D3)

- [ ] 1.1 The eight definitions of `ai-specs/agents/` take the sentence in their description, the section "Mandatory review of a change (constitution C3.9)" before "Output", with the lines that the tag gives to three of them, and one scale of severities. `product-strategy-analyst` gets `Bash`, `devops-infrastructure` the providers' consoles, and `qa-test-architect` the version of `@playwright/test`. Verify:
  - the section of each file equals the tag's, line by line;
  - no definition writes a severity as "Blocker" or "Major", and none keeps a placeholder;
  - `bash scripts/link-agent-artifacts.sh --check` passes.
- [ ] 1.2 Each specialist answers its smoke question at the start of its first review, before it reads the plan. Verify: `reports/2026-12-28-smoke-tasks.md` holds each question, the answer known beforehand, the answer given and the result.

## 2. Design review before code (Step 0b)

- [ ] 2.1 `software-architect` reviews the plan first and alone, and its findings are folded in before the next review starts. Verify: `reports/2026-12-28-design-review.md` holds its findings, each with its check and what changed.
- [ ] 2.2 `application-security` and `devops-infrastructure`, each in a session of its own. Verify: the same.
- [ ] 2.3 `qa-test-architect`, `legal-compliance` and `database-administrator`, each in a session of its own. Verify: the same.
- [ ] 2.4 `ui-ux-designer` and `product-strategy-analyst`, in one shared and fresh session, unless one of them doubts (design D3). Verify: the report holds what each one read and why its domain is not touched, or its findings.
- [ ] 2.5 The eight lines of `design` in `review-record.json`, each written after its review. Verify: each line has its date, result, counts and report; `openspec validate adopt-standard-1-4-0 --strict` exits 0.
- [ ] 2.6 A summary of the reviewed plan goes to the owner in the chat, with the decisions that go beyond the standard's text. Verify: the design's section "Review before code" says when it was sent, and what the owner answered.

## 3. The review check (design D4)

- [ ] 3.1 `scripts/quality/reviews/` gets `check-reviews.mjs`, `check-reviews.test.mjs` and `review-record.json`. The tests run first against a program with the same exports and no behavior, and that run is recorded. Verify: the red run is in `redRuns`; the three git blob hashes are the tag's; the tests pass.
- [ ] 3.2 `own-paths.json`, and `own-paths.test.mjs`, which is seen failing on a pattern that matches no tracked file. The test also asserts that the check accepts the file's form. Verify: the red run is in `redRuns`; the patterns are those of design D4; the test passes.
- [ ] 3.3 The new files go through the gates of the tooling. Verify: `npm run test:coverage` passes with no new exclusion; each file of the folder is over 90 % of lines and 80 % of branches.

## 4. CI (design D5)

- [ ] 4.1 `scripts/ci/workflow.test.mjs`, seen failing first on today's workflow, reads the workflow and `project-structure.json`. It fails when an app has no output, no job or no place in `ci-required`; when a job is not among its needs; when the outcome of a guard step is not read; and when it cannot read one of those parts. Verify: the red run is in `redRuns`; a copy of the workflow with each of those faults fails its test.
- [ ] 4.2 The guard step "Mandatory reviews", its output, and the last step of `ci-required`. The tests run the script of each step with a shell, as `scripts/ci/fetch-pinned-tool.test.mjs` does: an outcome that is empty, `failure` or `skipped` fails. Verify: the red run is in `redRuns`; the step is the last of its job, and so is its reader.
- [ ] 4.3 `ci-required` accepts only `true:success` and `false:skipped` for the job `landing`. Verify: the red run is in `redRuns`, with the pair `true:skipped`, which passes today.
- [ ] 4.4 The secret scan gets `--diff-merges=first-parent`. The test takes the options from the workflow and looks for a line that only a merge commit adds. Verify: the red run is in `redRuns`; the comment of the step says why the option is there.
- [ ] 4.5 The first run on GitHub. Verify: the report holds the time of each job and of the three runs of the review tests; the secret scan reads the merges and accepts only the two findings of `.gitleaksignore`; "Mandatory reviews" is the only red step until the record is complete.

## 5. The trace check (design D6)

- [ ] 5.1 The keys come from the `slug` of the review check, and the project's own function goes. Verify: the red run is in `redRuns`; `git grep -n slugify -- scripts` prints nothing; the keys of today's specs and tags do not change.
- [ ] 5.2 `review-records.mjs` reads the record of each active change: none, only a plan, or built. A placeholder of the template never counts as written, and a record that cannot be read fails. Verify: the red run is in `redRuns`; there is a test for each case.
- [ ] 5.3 Rule 6: the scenarios of a change that brought only its plan are listed and not counted, their keys are known, and the JSON report has them. Verify: the red run is in `redRuns`; a change without a record still counts.
- [ ] 5.4 Rule 7: a red run that names a scenario needs a test tagged with that key; one that names a requirement needs one test with it, or one for each scenario; a key that no spec defines fails. No floor and no manual mark excuses it. Verify: the red run is in `redRuns`; there is a test for each case, and one for an entry with `code`.
- [ ] 5.5 The check runs on this repository. Verify: `node scripts/quality/trace/trace-check.mjs --base 4748cce` passes with the same totals as on the base.

## 6. Permission rules and ignored files (design D7, D8)

- [ ] 6.1 `.claude/settings.json`: the 16 deny rules and the 35 ask rules of the tag's template, each `Bash` rule with its PowerShell twin. Verify: the file parses; the diff only adds rules; no rule occurs twice; 257 deny rules and 72 ask rules.
- [ ] 6.2 `.gitignore` gets `.playwright-cli/`, and `.github/dependabot.yml` leaves out `playwright` and `@playwright/test`. Verify: `git check-ignore -q .playwright-cli/x` exits 0; the Dependabot file states why, in the tag's words adapted to one folder.

## 7. Texts (design D2, D8 to D11)

- [ ] 7.1 `docs/standards/openspec-tasks-mandatory-steps.md` (design D9). Verify: a diff against the tag's template shows only this project's facts, each listed in the verification report.
- [ ] 7.2 `AGENTS.md`: sections 6, 7, 8 and 10. Verify: the diff is those sections; no safety rule of section 8 loses a word.
- [ ] 7.3 `openspec/config.yaml`, `.github/pull_request_template.md`, `docs/standards/base-standards.md`, the skill `commit`, and the skill `bootstrap-spec-toolchain`, copied from the tag. Verify: the copied skill's blob hash is the tag's; `openspec instructions proposal --change adopt-standard-1-4-0 --json` returns the new context.
- [ ] 7.4 The development guide: the tools and their versions, the gates, the gap table, the stack profile, the counts of the permission rules, the paths of the review check with their reasons, how a stacked change takes its fingerprint, and the open questions. Verify: each text is there; the link check passes; no row names a tool that the project does not have as if it had it.
- [ ] 7.5 `docs/infra/README.md` (design D5, D10). Verify: the three sections that it had are unchanged except for the links; each step of the release names who does it; no text names a route or a tool that does not exist.
- [ ] 7.6 `reports/2026-12-28-product-audit.md` (design D11). Verify: one line for each specialist, with its date, the commit that it read and the changes that own its findings; the file tells no count, no severity and no detail of an open weakness.

## 8. The version, last (design D12)

- [ ] 8.1 In one commit: `project-structure.json`, `docs/constitution.md`, `openspec/config.yaml` and the guide's section on the local copy. Verify: a diff of the constitution against the tag's shows only adaptation lines, each listed in the verification report; `git grep -n -F "1.3.1"` prints only dated records, the name of the change, a package version, or a criterion of WCAG.
- [ ] 8.2 The local copy, `.door-standard/`, moves to the tag when this branch is the one checked out at the repository's root. Verify: 63 files, none missing or extra, each blob hash equal to the tag's; `git check-ignore -q .door-standard` exits 0.

## 9. Verification (Steps N to N+4)

- [ ] 9.1 Existing tests and full suites, in two halves because of the machine's memory. Verify: the report holds the commands and the counts; nothing is left in the temporary folder.
- [ ] 9.2 Static gates: the JSON files parse; LF endings, no tab, no trailing space and a final newline; no function over the complexity limit, counted by hand and recorded; the link check; `bash scripts/link-agent-artifacts.sh --check`; `openspec validate --all --strict`; the audit of the packages; the secret scan. The gates whose tool is missing are named as missing. Verify: each command and its result is in the report.
- [ ] 9.3 Endpoints and screens (Steps N+2 and N+3): nothing changes. Verify: `git diff --stat 4748cce` is empty over the pages, `server.js`, `js/`, `css/`, `components/`, `assets/`, `package.json` and `package-lock.json`.
- [ ] 9.4 `openspec-verify-change` over the change. Verify: no critical issue is open except the tasks that come after it, and each warning is fixed or has its owner.

## 10. Reviews of the diff (Step N+5)

- [ ] 10.1 The author reads the whole diff against the artifacts. Verify: `reports/`, the report of the diff reviews, holds what was found and what changed.
- [ ] 10.2 An independent code review, in a fresh session that gets the artifacts and the diff, and not the author's conclusions. Its findings are fixed before the specialists start. Verify: the same.
- [ ] 10.3 The eight specialists, with the sessions of design D3. Each finding is fixed in the same pass, with its red test first. Verify: the same; the code reviewer and each specialist that a fix touches read it again.
- [ ] 10.4 The record: the ten lines of `diff`, the red runs, and last the fingerprint, taken against the parent's branch. Verify: `node scripts/quality/reviews/check-reviews.mjs --base origin/feat/ci-pipeline` passes, and so does the step "Mandatory reviews" in CI.

## 11. Delivery and the owner

- [ ] 11.1 Push, and a draft pull request against `feat/ci-pipeline`. Its description says who reads what, the merge order with the retarget of each child, and the owner's decisions. Verify: the remote branch equals the local one; the pull request read back holds those parts.
- [ ] 11.2 Pull request #6 says what its change owes after this one (design D13). Verify: its description, read back, names the record and the design review.
- [ ] 11.3 The owner's decisions, each asked in the chat and in the pull request: Playwright on the machine; an assisted session, provider by provider (design D8); and Claude Code's PowerShell tool (design D7). Verify: each answer is recorded with its date, and an answer that is missing is an open question of the development guide.
- [ ] 11.4 Only after the owner's yes: Playwright 1.66.1 on the machine, with the steps of the skill `bootstrap-spec-toolchain`. Verify: both integrities were compared before the installation; the version is the pin; one empty window opened and closed; the row of the gap table goes.
- [ ] 11.5 After #2, #4, #5 and #3 merge, this branch takes `main` with the guarded merge of the development guide. Verify: the guards pass, the push is a fast-forward, the fingerprint is the same, and the run against `main` is green.

## Workflow follow-up

- After the merge: archive the change, remove its release-scope entry, and run `openspec validate --specs --strict` (Step N+6).
- `move-hosting-to-vercel` and each change of the queue start their record from the template (design D13).
