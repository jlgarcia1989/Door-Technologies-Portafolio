# Tasks

Each task names its verification. No behavior of the product changes, so no task adds a scenario or a tagged test (proposal, Capabilities). Check scripts are kept in `reports/` with their output and run with Node's standard library only.

## 0. Setup

- [x] 0.1 Branch `feat/adopt-standard-1-2-0` exists and was created before the artifacts. It starts from the tip of `fix/cleanup-unused-files` (`353496d`), not from `main`, because pull requests #1 and #2 wait for the owner (design D1). Verify: `git branch --show-current`, and `git merge-base --is-ancestor 353496d HEAD` exits 0.
- [x] 0.2 The owner's approval of the plan is recorded: on 2026-12-23 the owner asked for the standard's changes to be applied before the queue continues (constitution 2.5; proposal, Why). The owner reviews this plan in its pull request before the merge. Verify: this task and the pull request state the date and the request.
- [x] 0.3 `openspec/release-scope.json` classifies `adopt-standard-1-2-0` as `in`. Verify: the file parses as JSON, and the entry names the change.
- [x] 0.4 The pull request asks the owner the questions of design, "Owner decisions". Verify: each question is in the pull request.

## 1. Design review before code (Step 0b)

- [x] 1.1 `software-architect` and `devops-infrastructure` review the plan: the change touches the settings, the hook and the ignore rules. Each finding is checked, then folded into the artifacts before any file outside the change folder changes. Verify: `design.md`, section "Review before code", lists each finding, its check and what changed; `openspec validate adopt-standard-1-2-0 --strict` exits 0.
- [x] 1.2 The plan of `cleanup-unused-files` drops its rebase and force push (design D1, D4). This is a spec update after apply (`AGENTS.md`, section 7), made on `fix/cleanup-unused-files`. It updates:
  - the Migration Plan's "Stacked branch" and "Evidence" bullets, with the guarded merge;
  - task 7.3;
  - a note on the review row "Architecture 6", which the update supersedes;
  - a new section, "Plan update after apply";
  - in a second commit, the preamble line of the verification report and the comment of `controls.cjs` that name the rebase.

  The two commits are pushed. The merge plan in the body of pull request #2 is updated, and this branch fast-forwards to the new tip. Verify:
  - `git grep -n "force-with-lease"` over the change's folder prints nothing;
  - `openspec validate cleanup-unused-files --strict` exits 0;
  - `node --check` passes on `controls.cjs`, and its diff changes comment lines only;
  - the two commits touch only the change's folder;
  - the remote branch equals the local one;
  - on this branch, `git merge-base --is-ancestor <new tip> HEAD` exits 0, with no merge commit.

## 2. Version pin, constitution and agent instructions

- [x] 2.1 Create `project-structure.json` with the content of design D3: 23 exceptions, empty approval fields, and empty `source`, `approvedBy` and `approvedOn` in each exception. Verify:
  - the file parses;
  - each field of the standard's `project-structure.md`, section 9.1, is present;
  - each exception has all seven fields, and its path exists in the index;
  - `mappings` and `packages` are empty;
  - `reports/structure-inventory.cjs` classifies every tracked root entry and every top-level entry of the fixed folders as a standard entry or an exception, and leaves none unclassified;
  - the same script lists each mandatory entry still missing, and each one matches a row of the gap table (design D12).
- [x] 2.2 Replace `docs/constitution.md` with the tag's constitution, adapted as in design D2. Its "Project adaptation" section gains the structure bullet and the stricter force-push bullet (design D4). Verify: a diff against the tag's file shows only the three header rows, the opening paragraph, the links rewritten as text, and the "Project adaptation" section. Every differing line is listed in the report.
- [x] 2.3 Update `AGENTS.md`:
  - the opening paragraph from the 1.2.0 template;
  - section 4: the structure, with the manifest and the app at the root;
  - section 6: the settings template, and sessions started at the root;
  - section 8: "never force-push", the merge recipe of design D1 by reference to the development guide, and the dated exception for the standard's local copy (design D2).

  Verify: the link script's check passes; the grep of task 2.4.
- [x] 2.4 Remove every other force-push allowance (design D4): `ai-specs/agents/devops-infrastructure.md`, `ai-specs/skills/commit/SKILL.md`, `docs/standards/base-standards.md` and `docs/standards/development-guide.md`. The `commit` skill's row in the development guide's table of imported artifacts names the change. Verify: `git grep -n "force-with-lease"` over the tree prints nothing, outside these places:
  - `openspec/changes/archive/`;
  - this change's folder;
  - the deny rules of `.claude/settings.json`, and the development guide's list of what they block (review of task 6.4);
  - the standard's own sentence in `docs/constitution.md`.

## 3. Settings, hook and root files

- [x] 3.1 Add to `.claude/settings.json` the rules of design D4: the template's missing rules, the Bash twins, the key twins, `Edit(.door-standard/**)`, the server's start rules, and the three ask rules. The review of task 6.4 adds the server's variants, the deployed site, the `Select-String` twins, the grouped force flags and the worktree rule. Verify:
  - `reports/settings-check.cjs . --base 48dcef0` passes, with every file staged. It prints the commit it compared with, and it checks that:
    - the file parses, and the working tree's file equals the index's;
    - every template deny rule is in `deny`, and every template ask rule is in `ask`;
    - every rule of the previous version (`48dcef0:.claude/settings.json`) is still there;
    - every Bash rule has its PowerShell twin in the same list;
    - no rule repeats;
    - `Read(!.env.example)` comes after `Read(.env.*)`;
    - the project rules of design D4 are present;
    - the counts are 223 deny and 3 ask.
  - The Read tool probes, run right after the edit and recorded in the report:
    - `.env.example` is read;
    - a missing `.env.probe` is denied by the permission system, not reported as missing;
    - a missing `probe.p12` outside the repository is denied the same way.

    `.env` itself is never read.
  - The probes of the review of task 6.4, run right after its edit, each with a command that changes nothing if it runs:
    - a Write of a new file in `.worktrees/probe/.agents/skills/` is denied;
    - `Select-String` over a missing `probe.env.local` is denied;
    - an `echo` and a `Write-Output` of the deployed site's `/api` path are denied.

    No probe starts the server, pushes or reaches a provider: a rule whose command would do that if it ran is checked by `settings-check.cjs` only.
- [x] 3.2 Replace `scripts/git-hooks/pre-push` with the 1.2.0 template (design D5), and reinstall it in `$(git rev-parse --path-format=absolute --git-common-dir)/hooks`. The review of task 6.4 adds the install step's check to the development guide. Verify:
  - the file's git blob hash equals the tag's;
  - `sh -n` passes;
  - with the real `HEAD`, the six simulated pushes of design D5 give their exit codes and messages;
  - git runs hooks from the folder the hook was copied to: `git rev-parse --path-format=absolute --git-path hooks` names it;
  - the installed hook equals the file (`cmp`);
  - the file has LF line endings.
- [x] 3.3 Add `.editorconfig`, and add the missing final newlines (design D6). Verify:
  - the file holds `root = true` and the three shared rules;
  - `reports/text-files-check.cjs` finds no tracked text file without a final newline, and no CR byte.
- [x] 3.4 Update `.gitignore` (design D7). The review of task 6.4 anchors `coverage/` to the root. Verify:
  - `git ls-files -ci --exclude-standard` prints nothing;
  - `git check-ignore` matches `.claude/agents/x`, `.claude/skills/x`, `.claude/settings.local.json`, `.claude/worktrees/x`, `.door-standard/x`, `artifacts/x`, `coverage/x`, `.cursor/x`, `.env.local`, `x.p12`, `x.pem`, `id_rsa` and `export.csv`;
  - it does not match `.claude/settings.json`, `.env.example`, `scripts/quality/coverage/coverage-floors.json`, `scripts/quality/coverage/critical-modules.json` or `scripts/quality/trace/trace-floors.json`.
- [x] 3.5 Point the agent instructions that start the server to the way the local endpoint check starts it, with every guard of the check (design D4, found during apply and completed by the review of task 6.4): the `show-spec-working` skill, in its frontend and backend steps; the environment line of `qa-test-architect`; and `AGENTS.md`, section 8, which names the two ways that may start the server. The development guide's row for `show-spec-working` says so. Verify:
  - each line of `ai-specs/` that names `npm start` describes the deployable unit or forbids the command, and none tells an agent to run it;
  - each instruction that starts the server names the working folder outside the repository, the environment without provider credentials, and the test doubles or the sink;
  - the link script's check passes.

## 4. Imported artifacts

- [x] 4.1 `ai-specs/skills/bootstrap-spec-toolchain/SKILL.md` takes the tag's file. Verify: its git blob hash equals the tag's.
- [x] 4.2 `ai-specs/agents/qa-test-architect.md` takes the 1.2.0 output line, with the standard's files named as text. Verify: apart from the environment line of task 3.5, the diff is that one line; the link script's check passes.

## 5. Documentation

- [x] 5.1 Create `docs/README.md`, the index of every document in `docs/`. Verify: every tracked file in `docs/` is listed, and every link resolves.
- [x] 5.2 Update the development guide:
  - the standard: version, tag, how it is read (the exception of design D2), the refresh, and the rule `Edit(.door-standard/**)`;
  - the hook;
  - the merge recipe for stacked branches (design D1);
  - a new section on the project structure: the manifest and the gap table (design D12);
  - the stack profile: gap 26 (design D9) and the web gates (design D10);
  - the registries' paths;
  - the deny and ask rules (design D4);
  - the open questions.

  Verify: the link check of `cleanup-unused-files` reports no problem in the changed documents.
- [x] 5.3 Update `docs/standards/openspec-tasks-mandatory-steps.md` from the template's 1.2.0 lines: Sonar rules only as far as gap 26 allows, and the structure check with the link script's check mode. Update `openspec/config.yaml` too: the standard's version and the quality gates. Verify: `openspec validate --all --strict` passes.
- [x] 5.4 Add to the backend standards' known gaps the soft 404 of web gate W5, owned by `secure-airtable-proxy` (design D10). Verify: the row names the fallback of `server.js` and the change; the link check passes.

## 6. Verification

- [x] 6.1 Existing tests and full suites (Steps N and N+1): this branch holds no test, because the harness lives on `feat/ci-pipeline`. Verify: `git ls-files` finds no test file; the report says so instead of giving a count.
- [x] 6.2 Static gates (Step N+1b):
  - ESLint, cognitive complexity, coverage and the trace check are not installed yet, and are reported as missing;
  - the structure check does not exist, and is reported as a gap (design D8);
  - run instead, with every file of the change staged, because the inventory and the link check read the index:
    - the JSON parse of every changed JSON file;
    - `sh -n` on the hook;
    - the scripts of tasks 2.1 (with `--final`, which requires the entries this change adds), 3.1, 3.2 and 3.3;
    - the link script's check;
    - `reports/controls.cjs` (added during apply, after the precedent of `cleanup-unused-files`). It builds the inputs of the four check scripts in fixture repositories outside this one: each bad input must fail with its message, and each good one must pass.

  Verify: all pass, every negative control fails as expected, and the output is recorded.
- [x] 6.3 Endpoint and UI verification (Steps N+2 and N+3): no server, page or module changes. Verify: `git diff --stat 353496d` is empty over the pages, `server.js`, `js/`, `css/`, `components/`, `assets/`, `package.json`, `package-lock.json` and the CV scripts.
- [x] 6.4 Specialist audit of the diff: `software-architect`; `application-security` for the settings; `devops-infrastructure` for the hook and the ignore rules. Each finding is checked, then folded into the plan before the files it changes (design, "Review after code"). Besides tasks 3.1, 3.4 and 3.5, the fixes are:
  - the guarded merge of the development guide, with one commit P and the plain merge only after `-s ours` (design D1);
  - `AGENTS.md`, section 8, and the guide: no MCP server, plugin or connector is allow-listed (design D4);
  - the check scripts: the index, a required `--base`, the inventory's missing cases and the controls' path guard, each with its controls;
  - the wording of the manifest's `rule`, of the constitution's two lines on exceptions and of the mandatory task steps' version line;
  - the backend standards: the base id's fallback in `server.js` as a known gap of `secure-airtable-proxy`;
  - the ignore rules for private keys and exports (design D7);
  - the plan of `cleanup-unused-files` drops its plain-merge fallback. This is a spec update after apply, made on its branch as in task 1.2: its Migration Plan and task 7.3 take the recipe of design D1, and its section "Plan update after apply" says why. The commit is pushed, the body of pull request #2 is updated, and this branch takes the new tip.

  `devops-infrastructure` then reviews the revised state. Besides tasks 3.2 and 3.4, its fixes are:
  - the guarded merge of design D1 and of the guide: the pull request merged, S on `main` and not yet in the child, `main` recorded once, guard B's recovery, guard C on tree ids, `git patch-id --verbatim`, a push only when every check holds, the way back with `git reset --keep`, the checks outside the conflicted paths, and the owner's part;
  - the control in `controls.cjs` that makes the branch-deletion case fail (design D5);
  - design D11: the rows that `ci-pipeline` inherits;
  - the plan of `cleanup-unused-files` takes the revised recipe and the owner's part, on its branch as before. The commit is pushed, the body of pull request #2 is updated, and this branch takes the new tip.

  Verify:
  - each finding is fixed in this change, or listed with the change that owns it;
  - the scratch test of the recipe passes every case, with the cases in the report;
  - every check of task 6.2 and the controls pass again, with the output in the report;
  - `openspec validate --all --strict` passes;
  - on `fix/cleanup-unused-files`, `openspec validate cleanup-unused-files --strict` passes, each commit touches only its change folder, and the remote branch equals the local one.
- [x] 6.5 `openspec-verify-change` over this change. It counts each open task as a critical issue, so the tasks that this plan puts after it appear there: 0.2 and 0.4, which close with the pull request, and section 7. Verify: no other critical issue is left open, and each warning is fixed or listed with the change that owns it.

## 7. Delivery and the owner

- [x] 7.1 Commit, push, and open the pull request against `fix/cleanup-unused-files`, as a draft with the owner's questions. Its merge order states the owner's part of design D1. Verify: the remote branch equals the local one; the pull request's base and draft state are right.
- [x] 7.2 Merge this branch into `feat/ci-pipeline` (design D1). The merge is real: in `openspec/release-scope.json`, keep both entries in queue order. Then push, retarget #3 to this branch, and update the merge-order sections of #2 and #3: the guarded merge, never a rebase, and the owner's part of design D1. Verify:
  - the release scope parses and lists the three changes;
  - `openspec validate --all --strict` passes;
  - `git ls-files -ci --exclude-standard` prints nothing on `feat/ci-pipeline`;
  - `npm test` passes there;
  - #3's diff holds only its own files;
  - no branch was rewritten.
- [ ] 7.3 The owner approves the manifest and the gap table, or asks for changes. The owner also decides whether the exception asked in #2 (task 7.5 of `cleanup-unused-files`), in which the local checks stand in for the CI aggregate until `ci-pipeline` lands, covers this pull request too (design D1). Both are preconditions of the merge, and the pull request says so. After the approval:
  - fill the manifest's `approval`: `by`, `on` and `reference`;
  - fill each exception's `source`, `approvedBy` and `approvedOn`;
  - add the gap table's exception to `AGENTS.md`, section 8, with its date. It covers only the rows that the manifest's exceptions do not carry (design D12);
  - update every statement that says the approval is pending: the manifest's `rule`; `AGENTS.md`, sections 4 and 8; and the development guide's "Its approval", the gap table's approval row and the open question on the manifest;
  - if the owner extends the CI exception, `AGENTS.md`, section 8, names this pull request in it;
  - `ci-pipeline` merges this branch again (design D1).

  The fields are never filled from the request of 2026-12-23. Verify:
  - the manifest and `AGENTS.md` record the owner, the date and the pull request;
  - `git grep -n -i -e "approval pending" -e "not approved" -- AGENTS.md docs project-structure.json` prints nothing;
  - `AGENTS.md`, section 8, lists the CI exception with this pull request, or the merge waits for the CI aggregate.
- [ ] 7.4 After #1 and #2 merge, this branch takes `main` with the guarded merge of design D1. Verify: the preconditions, guards A, B and C, and both checks pass, with P, S, `main`'s commit and their output in the report; the push is a fast-forward.
- [ ] 7.5 After the merge of this pull request: archive the change, remove its release-scope entry, and run `openspec validate --specs --strict`.

## 8. Requests after apply (`AGENTS.md`, section 7)

- [x] 8.1 Sonar's output leaves this change's records, as `adopt-standard-1-3-1` asked on 2026-12-23 (its design D3). Version 1.3.0 of the standard adds to C5.8 that nobody passes the output of Sonar's downloadable analyzers to an agent, and documents that agents read pass it on. Each list of the rule keys that the editor sent goes, and each sentence keeps its facts: diagnostics with Sonar rule keys arrived, after which file, and nothing was done because of them. The places: the development guide (line 154), this change's `design.md` (line 281) and its verification report (lines 239, 280, 341 and 378). Git history keeps the keys, and no history is rewritten. Verify: `git grep -n -E "\b[A-Za-z]+:S[0-9]{3,5}\b"` prints nothing on this branch; `openspec validate --all --strict` passes; the report names each edited line.
- [ ] 8.2 Before the archive of task 7.5, `openspec-verify-change` runs again over this change, because task 8.1 changed its records after apply (`AGENTS.md`, section 7, step 4). Verify: the report records its result.
