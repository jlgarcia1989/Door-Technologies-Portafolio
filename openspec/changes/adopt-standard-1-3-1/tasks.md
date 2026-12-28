# Tasks

The change is documentation only (proposal; design, Context), so its steps have no red tests: each task names the check that proves it. The evidence goes to `reports/2026-12-23-verification.md`.

## 0. Setup

- [x] 0.1 Branch `feat/adopt-standard-1-3-1` exists and was created before the artifacts. It starts from the tip of `feat/adopt-standard-1-2-0` (`325489c`), not from `main`, because pull requests #1, #2 and #4 wait for the owner (design D1). Verify: `git branch --show-current`, and `git merge-base --is-ancestor 325489c HEAD` exits 0.
- [x] 0.2 The owner's approval of the plan is recorded: on 2026-12-23 the owner asked "revisa de nuevo el repo de estandar y aplica los cambios solicitados y actualiza todo tu trabajo" (constitution 2.5; proposal, Why). The owner reviews this plan in its pull request before the merge. Verify: this task and the pull request state the date and the request.
- [x] 0.3 `openspec/release-scope.json` classifies `adopt-standard-1-3-1` as `in`, after the entries it already holds. Verify: the file parses as JSON, the entry names the change, and nothing else in the file changes.
- [x] 0.4 The local copy is at tag `v1.3.1` (design D9). Verify: every file's git blob hash matches the tag's tree (59 files, none missing or extra), and `git check-ignore -q .door-standard` exits 0.
- [x] 0.5 The owner's part on SonarQube for IDE is asked first (design D4): in the chat, which asked it on 2026-12-23 once the review before code was folded in, and at the top of the pull request's description. The owner chooses one of 1.3.1's two ways for each folder that an agent connects to for this repository, and confirms it with the date. With it, the owner decides whether agents keep editing documents in a session connected to the editor until then, and whether `.claude/settings.json` denies the two tools that fetch the editor's diagnostics. The development guide's Sonar section then records the confirmation. Until then, and after it, the standing rule of `AGENTS.md`, section 8, holds. The owner answered on 2026-12-24: way 1, for the folder `portafolio-online`; the deny rule stays an open question of the guide. Verify: the chat and the pull request ask it; the guide's confirmation line names the way, the folders, the date and where it was given.

## 1. Design review before code (Step 0b)

- [x] 1.1 `software-architect` and `devops-infrastructure` review the plan; the second because design D5 and D7 shape the CI workflow. Each finding is checked in the files, then folded into the artifacts before any file outside the change folder changes. Verify: `design.md`, section "Review before code", lists each finding, its check and what changed; `openspec validate adopt-standard-1-3-1 --strict` exits 0.

## 2. Version pin and adapted copies (design D2)

- [x] 2.1 `project-structure.json`: `standard` becomes `1.3.1`. Verify: the file parses, and `git diff -U0 325489c -- project-structure.json` shows that one line.
- [x] 2.2 `docs/constitution.md`: the tag's Version and Date rows, C3.5 and C5.8, with links written as text; the Standard followed row names `v1.3.1` and its commit; the "Project adaptation" bullet of design D2. Verify: `git diff --no-index` of `.door-standard/constitution.md` against the copy shows only adaptation lines, each listed in the report, and the copy has no CR byte.
- [x] 2.3 `docs/standards/openspec-tasks-mandatory-steps.md`: items 1 and 3 of Step N+1b take design D2's texts. Verify: the diff against `325489c` is those two items; the standard's diff between the tags changes only item 3's line of the template, and item 1's addition is the adaptation whose reason design D2 gives.
- [x] 2.4 `openspec/config.yaml`: the version in the header comment (line 1) and in the context (line 10), and the quality-gates line of the context (line 18), which takes design D2's text. Verify: `git diff -U0 325489c -- openspec/config.yaml` shows those three lines; `openspec instructions proposal --change adopt-standard-1-3-1 --json` returns the new context, and `openspec validate --all --strict` passes.
- [x] 2.5 `AGENTS.md`: the bullet of design D2 on the editor's diagnostics, in section 8. Verify: the diff against `325489c` is that bullet, and the link check of task 4.5 resolves its link.

## 3. Development guide, standards and agents (design D1, D3 to D6, D8 to D10)

- [x] 3.1 Sonar's output leaves the records, on #4's branch first (design D3). With this branch's work committed, switch to `feat/adopt-standard-1-2-0`. As a request after apply (`AGENTS.md`, section 7), that change's `tasks.md` gains the step and its check first. Then each list of rule keys goes: the guide's line 154, its `design.md` line 281, and its report's lines 239, 280, 341 and 378, each sentence keeping its facts. Its check runs, then commit, push to #4, switch back, and merge `feat/adopt-standard-1-2-0` into this branch with a plain merge. Verify:
  - on both branches, `git grep -n -E "\b[A-Za-z]+:S[0-9]{3,5}\b"` prints nothing;
  - the merge commit has both parents;
  - every match of design D3's wider search is sorted in the report, which also names each edited line and states that git history keeps the keys.
- [x] 3.2 The guide's section on the standard's local copy: version 1.3.1, the annotated tag `v1.3.1` on commit `5298ac5b7335e67a7a108d03a42830499002dcc5`, 59 files, the refresh of 2026-12-23, and how a branch that pins an older version reads the standard (design D9). Verify: the section names the tag, the commit and the count, no longer names `v1.2.0` or 58 files, and states the rule for older pins.
- [x] 3.3 The guide's gap table (design D3, D5, D6, D8):
  - its first column becomes "Rule of the standard", and its introduction speaks of the version in the manifest and explains the new column;
  - a fifth column, "Approved", holds a date or the change whose pull request asks for the approval;
  - the gap 26 row goes, and the seven rows of design D3 come in, the static-gates row with the candidates of design D6.

  Verify: every row has five cells; each change it names is in the queue or proposed in design D5 or D8; each "Approved" cell holds a date or a pending change; the static-gates row names ESLint's `no-new` and Biome's `correctness` and `suspicious` groups.
- [x] 3.4 The guide's stack profile (design D3, D6, D8):
  - lint with ESLint's core `complexity` and eslint-plugin-regexp, and cognitive complexity with Biome, the lint row naming the candidates of design D6;
  - the analyzer licence check with its path, whose CI step warns once `ci-pipeline` adds it, static security analysis, and SonarQube Cloud as the owner's decision;
  - the formatter, the API contract with OpenAPI lint and fuzzing through `ci-pipeline`'s test harness, load, and the structure check;
  - a short list after the table of the gates that do not apply, each with its reason;
  - a paragraph after the list for the rest of the Node.js column: its TypeScript tools and its rows of formats.

  Verify: no row gives a gate to a Sonar analyzer or waits for SonarQube Cloud; every gate that the gap table lists has its row; each gate of the stack profiles' Node.js column and cross-stack tools is in the table, in the web gates, or in that list; each other row or tool of the Node.js column is in that paragraph; the lint row names the candidates; and no row says that CI's step warns without "once `ci-pipeline` adds it".
- [x] 3.5 The guide's section "Sonar's analyzers (gap 26)" becomes "Sonar's analyzers" (design D3, D4, D8). It holds:
  - the rule and the evidence;
  - the open tools, with ESLint's `no-new` and Biome's `correctness` and `suspicious` groups as candidates for the bug-pattern net that eslint-plugin-sonarjs was to be, and the analyzer licence check, whose CI step warns once `ci-pipeline` adds it;
  - SonarQube for IDE, with 1.3.1's two ways, the standing rule per folder and a confirmation line that reads "pending";
  - SonarQube Cloud, with the facts of the public repository and of the stack: a stacked pull request is analyzed only once it targets `main` and a new commit is pushed, because a retarget alone starts no run.

  The two links to its old anchor move to `#sonars-analyzers`. Verify: `git grep -n "sonars-analyzers-gap-26" -- . ':!openspec/changes/adopt-standard-1-3-1'` prints only dated records of `adopt-standard-1-2-0` (this plan names the old anchor on purpose); the link check of task 4.5 resolves the new anchor; the section names the candidates, says that a retarget alone starts no run, and says that CI's step warns only once `ci-pipeline` adds it.
- [x] 3.6 The guide's open questions (design D4, D5, D6, D8):
  - SonarQube Cloud is reworded as the owner's decision, a "no" being a standing exception;
  - "Gap 26" gives way to "SonarQube for IDE", which also asks about document edits and the deny rule;
  - static security analysis (with CodeQL as a possible amendment), the inline scripts and the CI aggregate before `ci-pipeline` (#1, #2, #4 and this change) come in;
  - "MCP servers, plugins and connectors" names the editor connection;
  - "New changes" adds `analyzer-licence-check`, `static-security-analysis` and `api-contract-check`, with the proposed order.

  Verify: no open question names gap 26, and each owner decision of the design has its open question or its gap row.
- [x] 3.7 The base standards name the linters and the static security analyzer instead of "its Sonar rules", and state C5.8 whole; the frontend standards' known gap on `js/main.js` names ESLint's core rule `no-new` (design D6). Verify: `git grep -n -i sonar -- docs/standards/base-standards.md docs/standards/frontend-standards.md` prints nothing.
- [x] 3.8 The gate lines of `ai-specs/agents/backend-developer.md` and `ai-specs/agents/frontend-developer.md` point to the static gates of Step N+1b of the mandatory task steps (design D10). Verify: each line names Step N+1b, and `bash scripts/link-agent-artifacts.sh --check` passes.
- [x] 3.9 The guide's OpenSpec pin reads the licence file again at a major version or a licence change (design D3), and its section on MCP servers names the editor connection's two diagnostics tools, with the owner's decision on a deny rule (design D4). Verify: both texts are in the guide, and the link check of task 4.5 passes.
- [x] 3.10 The guide's section "The guarded merge", and its open question on the owner's part: the owner's part adds the retarget of each child to `main` before its parent merges, by the agent through the API when the owner asks, or by the owner in GitHub (constitution 6.5; design D1). Verify: the section and the open question name the retarget, the section names the article, and the link check of task 4.5 passes.

## 4. Verification (Steps N to N+5)

- [x] 4.1 Existing tests and full suites (Steps N and N+1): this branch holds no test, because the harness lives on `feat/ci-pipeline`. Verify: `git ls-files` finds no test file; the report says so instead of giving a count.
- [x] 4.2 Static gates (Step N+1b): no linter is installed, and the analyzer licence check and static security analysis do not exist yet, so each is reported as missing. The rest are checked:
  - the JSON files parse;
  - the changed text files have LF endings, no tab, no trailing space and a final newline;
  - `bash scripts/link-agent-artifacts.sh --check` passes;
  - the structure check is still a gap.

  The agent reads no editor diagnostics (design D4); the report records whether any arrived after this change's edits, never their content. Verify: each command and its result is in the report.
- [x] 4.3 Endpoint and UI verification (Steps N+2 and N+3): no server, page or module changes. Verify: `git diff --stat 325489c` is empty over the pages, `server.js`, `js/`, `css/`, `components/`, `assets/`, `scripts/`, `package.json` and `package-lock.json`.
- [x] 4.4 The searches of the old version and of Sonar's rule ids, after every edit:
  - the version: `git grep -n -F "1.2.0" -- . ':!openspec/changes/archive'`;
  - the rule ids: design D3's wider search, run again, with the prefixed form counted only (`git grep -c`).

  Verify: every line of the first is a dated record, a package version in the lockfile, or the name of the change `adopt-standard-1-2-0`; every match of the second is of design D3's second kind; the report sorts them.
- [x] 4.5 The link check: `cleanup-unused-files`'s `reports/link-check.cjs` over the Markdown files that differ from `325489c`, staged by path first. Verify: 0 problems.
- [x] 4.6 Specialist audit of the diff (Step N+1b, item 6): `software-architect`, `application-security`, and `devops-infrastructure` for the guide's CI and tool rows, each over `ce186c5...HEAD`, never from `325489c` (design D3, the reading rule). Each finding is checked, then folded into the plan before the files it changes. Verify: `design.md`, section "Review after code", lists each finding and what changed.
- [x] 4.7 `openspec-verify-change` over this change, reading the diff over `ce186c5...HEAD`. Verify: no critical issue is left open other than the tasks this plan puts after it (0.2, 0.5 and section 5), and each warning is fixed or listed with the change that owns it.
- [ ] 4.8 Request after apply, approved by the owner on 2026-12-25 (design D4): `.claude/settings.json` denies `mcp__ide__getDiagnostics` and `mcp__claude-vscode__getDiagnostics`, and the development guide says so in its section on the rules, in its section on MCP servers and in its open questions. Verify:
  - the file parses, and its diff adds two deny rules and removes none; no rule occurs twice;
  - the guide's count of deny rules equals the file's;
  - `openspec validate adopt-standard-1-3-1 --strict` exits 0, and the link check of task 4.5 finds 0 problems.

## 5. Delivery and the owner

- [x] 5.1 Commit, push, and open the pull request against `feat/adopt-standard-1-2-0`, as a draft. Its description opens with the question of task 0.5, then lists the owner's decisions of the design. Its merge order is #1, #2, #4, this pull request, then #3, with the owner's part of design D1: each child retargeted to `main` before its parent merges. Verify: the remote branch equals the local one; the pull request's base and draft state are right; its first section is the question of task 0.5, and its merge order names the retarget.
- [x] 5.2 Update #4's description:
  - the gap 26 question is settled by 1.3.0;
  - the merge order includes this pull request, with each child retargeted to `main` before its parent merges (design D1);
  - the request after apply of task 3.1 is listed;
  - the local copy: `.door-standard/` holds 1.3.1, so #4's guide is wrong about it, and agents on #4 read 1.2.0 at its tag (design D9).

  Verify: reading #4 back shows all four, and a count of prefixed keys in #4's description and comments is 0.
- [x] 5.3 Merge this branch into `feat/ci-pipeline` with a plain merge, keeping every release-scope entry in queue order. First, `git merge-tree --write-tree --name-only` lists any conflict without touching the tree. `feat/ci-pipeline` has not changed the three files that task 3.1 redacted since it took `325489c` (`git diff --stat`, no content), so they take this branch's side; a conflict elsewhere is resolved and reviewed by hand. Push; retarget #3 to this branch; update #3's merge order, with the retarget of design D1, and its local-copy note (design D9). Verify: the merge commit has both parents, #3's base is this branch, `openspec validate --all --strict` passes on `feat/ci-pipeline`, and `git grep -c -E "\b[A-Za-z]+:S[0-9]{3,5}\b"` finds nothing there, because the merge brings the redaction of task 3.1.
- [ ] 5.4 After #1, #2 and #4 merge, this branch takes `main` with the guarded merge of the development guide. Verify: the guards pass and the push is a fast-forward, with their output in the report.

## Workflow follow-up

- After the merge of this pull request: archive the change, remove its release-scope entry, and run `openspec validate --specs --strict` (Step N+5).
