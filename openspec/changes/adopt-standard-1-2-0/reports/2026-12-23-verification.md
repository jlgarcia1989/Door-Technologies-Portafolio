# Verification report: adopt-standard-1-2-0

The evidence for each task of [tasks.md](../tasks.md), in task order. The commands ran on 2026-12-23 in Git Bash on Windows 11, with Node 26.15.1, npm 11.21.3, Git 2.56.1 and OpenSpec 2.0.0. The check scripts sit next to this file and use Node's standard library only.

The standard was read at tag `v1.2.0`: tag object `82879bd`, commit `f5a986be5d81edbcd44c5a6c18cd79129577394e`, tree `7a4c301`. The tag's tree, fetched by commit and by tree id, lists the same 58 files. Each file of the local copy in `.door-standard/` has the git blob hash of its tree entry, and the copy holds no other file (`AGENTS.md`, section 8).

## 0. Setup

- **0.1** `git branch --show-current` prints `feat/adopt-standard-1-2-0`, and `git merge-base --is-ancestor 353496d HEAD` exits 0. The branch has since fast-forwarded to `48dcef0` (task 1.2), then to `520efc6` and `df96b6e` (task 6.4).
- **0.2** The owner asked on 2026-12-23 for the standard's changes to be applied before the queue continues (proposal, Why, in the owner's words). The body of pull request #4, "Approval (task 0.2)", states the date and the request, and says that the owner reviews the plan and the manifest before the merge.
- **0.3** `openspec/release-scope.json` parses as JSON. Its `changes` list holds `cleanup-unused-files` and then `{ "change": "adopt-standard-1-2-0", "scope": "in" }`.
- **0.4** Each pending item of design, "Owner decisions", is a question of pull request #4:
  - the manifest and the gap table (1);
  - the wording of the local copy's exception (2);
  - the four amendments (3);
  - the queue place of the new changes (4);
  - gap 26 and SonarQube for IDE (5);
  - the MCP servers, plugins and connectors (6);
  - GitHub's ruleset and secret scanning (7);
  - the backups folder (8);
  - the optional token (9);
  - the owner's part of the guarded merge (10);
  - the CI merge rule (11).

  Question 12 recalls the two that are pending in #3. The draft lacked the amendment for the hook's install check and the owner's part, which were added before the pull request was opened. The CI merge rule came with commit `14ef598`.

## 1. Design review before code (Step 0b)

- **1.1** `software-architect` and `devops-infrastructure` reviewed the first version of the plan on 2026-12-23, before it was committed, and changed nothing. [design.md](../design.md), section "Review before code (Step 0b)", lists their 22 findings: 8 major, 11 minor and 3 notes. Each was checked against the standard at the tag and against the repository. Two claims did not hold: the registries are JSON files, not `.js` modules, and `ci-pipeline` triggers on every pull request, not only on those into `main`. No file outside the change folder changed before the findings were folded in. `openspec validate adopt-standard-1-2-0 --strict` prints "Change 'adopt-standard-1-2-0' is valid" and exits 0; its only note is that `skip_specs` is set.
- **1.2** Two commits on `fix/cleanup-unused-files`, both pushed:
  - `b90f97a` "docs(cleanup): take main through a guarded merge, not a rebase": the Migration Plan's "Stacked branch" and "Evidence" bullets, task 7.3, the note on the review row "Architecture 6", and the new section "Plan update after apply (2026-12-23)";
  - `48dcef0` "docs(cleanup): align the report and the controls note with the merge plan": the preamble line of the verification report and the comment of `controls.cjs`.

  Checks:
  - `git grep -n "force-with-lease" -- openspec/changes/cleanup-unused-files/` prints nothing;
  - `openspec validate cleanup-unused-files --strict` exits 0;
  - `node --check` passes on `controls.cjs`, and its diff changes comment lines only;
  - `git diff --name-only 353496d 48dcef0` lists four files, all in the change's folder: `design.md`, `tasks.md`, `reports/2026-12-22-verification.md` and `reports/controls.cjs`;
  - `git ls-remote origin` gives `48dcef0995fc255c6c0fb4c2b29915675ad10701` for the branch, the same as the local one;
  - the body of pull request #2 was updated through the API (HTTP 200) with the two commits, the merge order with the guarded steps, and links pinned to `48dcef0`. The pull request is still a draft, with the same base;
  - on this branch, `git merge-base --is-ancestor 48dcef0 HEAD` exits 0, and `git rev-list --merges 353496d..HEAD` counts 0: the branch fast-forwarded.

## 2. Version pin, constitution and agent instructions

- **2.1** `project-structure.json` parses as JSON. `node structure-inventory.cjs .` reads the index and exits 0 with "problems: 0":
  - the index tracks 143 files. The manifest holds 23 exceptions, and its approval is pending, with empty fields;
  - each field of `project-structure.md`, section 9.1, is present. Each exception has its seven fields and a tracked path. `mappings` and `packages` are empty;
  - the 34 tracked root entries are 14 standard root entries and 20 exceptions. The 18 top-level entries of the fixed folders are 15 allowed entries and 3 exceptions: `scripts/generate-pdf.js`, `scripts/link-agent-artifacts.sh` and `scripts/scrape-to-airtable.js`. None is unclassified;
  - no nested `.claude/` path, and no tracked symbolic link;
  - 9 mandatory entries are missing. Two come later in this change: `.editorconfig` (task 3.3) and `docs/README.md` (task 5.1). The other 7 are rows of the gap table (design D12): `.nvmrc`, `.github`, `qa`, the three registries under `scripts/quality/`, and `coverage-exclusions.json`;
  - the failures that a check written to the text would report today are printed and not counted: item 1, the approval (task 7.3); item 1, `sourceRoots` `["."]` instead of the node row's `src`; item 4, no `tsconfig.json`. The last two wait for the stack-row amendment.
- **2.2** `git diff --no-index` of the tag's `constitution.md` against `docs/constitution.md` counts 40 lines added and 17 deleted. The copy has no CR byte. Every differing line:

  | Tag lines | Copy lines | Class |
  |---|---|---|
  | none | 10–12 | the three header rows: the project, the standard followed, the adaptation |
  | 11 | 14 | the opening paragraph: this project's copy, linked from `AGENTS.md`, with the development guide for where to read the standard |
  | 18, 19 | 21, 22 | links as text. Line 21 also links to `ai-specs/agents/` |
  | 73, 86, 99, 107, 117, 145, 195, 205, 282, 321, 323, 338, 340, 346 | 76, 89, 102, 110, 120, 148, 198, 208, 285, 324, 326, 341, 343, 349 | links as text. Line 102 also links to `standards/base-standards.md` |
  | none | 350–369 | the section "Project adaptation (Article 9)", with the structure bullet and the stricter force-push bullet |

  The standard's sentence on force pushes stays, at line 275.
- **2.3** `bash scripts/link-agent-artifacts.sh --check` prints "links expected: 34, unchanged: 34, created: 0, fixed: 0, problems: 0" and exits 0. The grep of task 2.4 passes.
- **2.4** `git grep -n "force-with-lease" -- . ':!openspec/changes/archive/' ':!openspec/changes/adopt-standard-1-2-0/'` finds only the allowed places: 14 deny rules of `.claude/settings.json` (lines 57–63 and 128–134), and the standard's sentence at line 275 of `docs/constitution.md`. Run again in task 6.5: the 14 rules now sit at lines 67–73 and 157–163, because the review of task 6.4 added rules before them, and line 261 of the development guide matches too. That line, also from the review of task 6.4, lists what the deny rules block. It is a prohibition, and the task's verify list now names it.

## 3. Settings, hook and root files

- **3.1** `.claude/settings.json` gains 64 deny rules and 3 ask rules (design D4):
  - the template's 15 Bash, 9 `Read` and 2 `Edit` rules;
  - the 15 PowerShell twins of those Bash rules;
  - 6 `Get-Content` twins of the signing-key rules;
  - `Edit(.door-standard/**)`;
  - the server's 16 start rules;
  - under `ask`: `Bash(gh pr merge *)`, its PowerShell twin, and `Edit(.specify/memory/constitution.md)`.

  Each rule sits in the group of its kind, and every existing rule stays in place. `node settings-check.cjs .` exits 0:

  ```text
  note the standard's copy was read: its blob hash is the tag's (e70bc02d093c579fbf0fde0ef5a88d4177b264b8)
  ok   parse and shape
  ok   template rules
  ok   previous rules kept (HEAD)
  ok   PowerShell twins
  ok   no repeated rule
  ok   Read(!.env.example) after Read(.env.*)
  ok   project rules of design D4
  ok   counts (170 deny, 3 ask)
  settings-check: 8 checks, 0 failed; deny 170, ask 3
  ```

  The Read tool probes ran right after the edit, in this session:
  - `.env.example` was read: 18 lines, variable names with empty values. So `Read(!.env.example)` reopens it after `Read(.env.*)`, and the risk named in the design did not happen;
  - `.env.probe`, which does not exist, was refused with "File is in a directory that is denied by your permission settings.", not reported as missing;
  - `probe.p12` in the session's temporary folder, outside the repository and also missing, was refused with the same message.

  So the running session applies the new rules. `.env` itself was never read.

  After the review of task 6.4 (section 6.4), the file gains 53 deny rules: 22 for the server's variants, 7 for the deployed site, 11 `Select-String` twins, 12 for grouped force flags, and `Edit(**/.agents/skills/**)`. The check now requires `--base`, prints the object it names, and compares the working tree's file with the index's. With every file staged, `node settings-check.cjs . --base 48dcef0` exits 0:

  ```text
  note base 48dcef0 is 48dcef0995fc255c6c0fb4c2b29915675ad10701
  note the standard's copy was read: its blob hash is the tag's (e70bc02d093c579fbf0fde0ef5a88d4177b264b8)
  ok   parse and shape
  ok   working tree equals the index
  ok   template rules
  ok   previous rules kept (48dcef0995fc255c6c0fb4c2b29915675ad10701)
  ok   PowerShell twins
  ok   no repeated rule
  ok   Read(!.env.example) after Read(.env.*)
  ok   project rules of design D4
  ok   counts (223 deny, 3 ask)
  settings-check: 9 checks, 0 failed; deny 223, ask 3
  ```

  The probes of the review ran right after its edit, each with a command that changes nothing if it runs:
  - a Write of `.worktrees/probe/.agents/skills/probe.md` was refused with "File is in a directory that is denied by your permission settings.", and no folder was created;
  - `Select-String -Path probe.env.local -Pattern probe` was refused by the permission system;
  - an `echo` in Bash and a `Write-Output` in PowerShell of a URL on the deployed site's `/api` path were both refused.

  No probe ran a command that would start the server, push or reach a provider: `settings-check.cjs` checks those rules.
- **3.2** `scripts/git-hooks/pre-push` is the tag's `templates/pre-push`, copied byte for byte: 37 lines added and 5 deleted, mode 100644 as before.
  - `git hash-object --no-filters` and `git hash-object` both give `3180bb58ad54aac04ddc8b3a2fb6e35ec90621f1`, the blob hash of the tag's tree entry.
  - `sh -n` passes. The file has no CR byte and ends with a newline.
  - `node hook-cases.cjs <hook>` feeds the six pushes of design D5 with the real `HEAD` (`48dcef0`). Against the previous hook it exits 1, because that hook prints no structure warning: a push to a branch, and a branch then `main`, fail. Against the new file it exits 0:

    | Push | Exit | Warning | Blocked | Result |
    |---|---|---|---|---|
    | a push to main | 1 | no | yes | ok |
    | a push to a branch | 0 | yes | no | ok |
    | a branch deletion | 0 | no | no | ok |
    | a deletion of main | 1 | no | yes | ok |
    | a branch, then main | 1 | yes | yes | ok |
    | main, then a branch | 1 | no | yes | ok |

  - The standard's install command copied it to `$(git rev-parse --path-format=absolute --git-common-dir)/hooks/pre-push` and made it executable. `cmp` finds no difference with the file, and the six pushes give the same table against the installed hook. `git rev-parse --git-path hooks` prints `.git/hooks`, so git runs that folder's hooks.
  - After the review of `devops-infrastructure` (task 6.4), the development guide's install step ends with that check: `git rev-parse --path-format=absolute --git-path hooks` and the folder of the copy both name the repository's `.git/hooks`, and `cmp` finds the files equal. `hook-cases.cjs` gives "6 pushes, 0 failed" against the file and against the installed hook, with `HEAD` at `df96b6e`. The index still holds blob `3180bb58ad54aac04ddc8b3a2fb6e35ec90621f1` with mode 100644, and `git ls-files --eol` shows LF in the index and in the working tree.
- **3.3** `.editorconfig` holds `root = true` and, under `[*]`, `charset = utf-8`, `end_of_line = lf` and `insert_final_newline = true`: the rules of `project-structure.md`, section 2. It adds no rule for one stack. `README.md`, `docs/standards/documentation-standards.md` and `ai-specs/skills/writing-skills/graphviz-conventions.dot` each gain their final newline, and nothing else changes in them.
  - `node text-files-check.cjs .` reads the tracked files and the untracked files that no ignore rule matches, from the working tree. Before the fix it exits 1 and reports exactly those three files.
  - After the fix it exits 0: "154 files, 150 text, 4 binary, 0 skipped; problems: 0". The four binary files are the CV PDF and three images, which git classes as `-text`. The two `.gitkeep` files are empty, and an empty file passes.
- **3.4** `.gitignore` (design D7):
  - `.claude/*` with `!.claude/settings.json` replaces the three `.claude/` lines and the `/.claude/worktrees` line;
  - `.cursor/`, ignored whole, replaces the two `.cursor/` lines;
  - it gains the patterns of `project-structure.md`, section 11, that it lacked: `.venv/` and `Pods/`, `*.apk`, `*.aab` and `*.ipa`, the six signing-key patterns, `*.bak`, `*.bacpac`, `*.dump`, `*.mdf` and `*.ldf`, `*.code-workspace` and `local.properties`, and `*.psd`, `*.sketch`, `*.fig` and `*.xd`.

  D7's list lacked the installed dependencies of other stacks, which `configuration.md`, section 14, also asks for. The design was corrected during apply. Checks:
  - `git ls-files -ci --exclude-standard` prints nothing.
  - `git check-ignore --no-index` evaluates the rules without the index. Without `--no-index`, tracked paths such as `.claude/settings.json` always count as not ignored, so the negative checks would prove nothing.
    - Ignored, by `.claude/*`: `.claude/agents/x`, `.claude/skills/x`, `.claude/settings.local.json` and `.claude/worktrees/x`.
    - Ignored by their own rules: `.door-standard/x`, `artifacts/x`, `.cursor/x`, `.env.local` (by `.env.*`) and `x.p12`.
    - Not ignored: `.claude/settings.json`, by `!.claude/settings.json`, and `.env.example`, by `!.env.example`.
  - `git ls-files -o --exclude-standard` still lists the 11 new files of this change, and `git ls-files .claude` lists only `.claude/settings.json`. `git status --ignored` ignores only `.claude/agents/`, `.claude/skills/`, `.door-standard/` and `node_modules/`.

  After the review of task 6.4, `.gitignore` gains five private-key patterns (`*.pem`, `*.key`, `id_rsa*`, `id_ed25519*` and `id_ecdsa*`) and `*.csv`, for the CSV exports of the real database. The backup comment now says that no backups folder is authorized yet. Checks:
  - `git ls-files -ci --exclude-standard` prints nothing, and no file of `main`, `fix/cleanup-unused-files` or `feat/ci-pipeline` matches the new patterns;
  - `git check-ignore --no-index -v` shows the rule behind each answer: `x.pem`, `x.key`, `id_rsa`, `id_ed25519.pub` and `export.csv` are ignored by their new rules, and the earlier paths by the same rules as before. `.claude/settings.json` and `.env.example` are still kept, by `!.claude/settings.json` and `!.env.example`.

  After the review of `devops-infrastructure`, `coverage/` becomes `/coverage/`, with a comment that says why. Checks:
  - `git ls-files -ci --exclude-standard` prints nothing;
  - `git check-ignore --no-index -v -n`: `coverage/x` is ignored by `/coverage/`. `scripts/quality/coverage/coverage-floors.json`, `scripts/quality/coverage/critical-modules.json`, `scripts/quality/trace/trace-floors.json` and `ci-pipeline`'s planned `scripts/qa/coverage/coverage-scope.json` are not ignored. Before, `coverage/` matched the first two and the last: line 16 of the staged file, and line 8 of `HEAD`'s file, checked in a scratch repository;
  - every other path of the task keeps its answer and its rule.
- **3.5** Found during apply, while task 5.2 rewrote the commands table: three agent instructions said `npm start`, which the rules of task 3.1 deny. `git grep` found no other instruction; README, the standards and the API specification describe the server for people. The plan took the task first: a bullet in design D4, this task, the proposal, and the wording of task 4.2's check. Then:
  - the `show-spec-working` skill, Step 2 item 1, starts the server the way the local endpoint check does, and says why `npm start` is never used; its Step 3 item 2 points to that item;
  - `qa-test-architect`, line 16, says who starts the local server and forbids `npm start`;
  - the development guide's row for `show-spec-working` says so.

  `grep -rn "npm start" ai-specs/` finds three lines: the description of the deployable unit in `devops-infrastructure` and the two prohibitions. The link script's check passes.

  The review of task 6.4 completed the task:
  - the skill's Step 2 item 1 lists every guard of the endpoint check: `node server.js` as the child of a Node process, a working folder outside the repository, an environment built from scratch with no provider credential, and the providers answered by test doubles or blocked at a sink;
  - `qa-test-architect`, line 16, names the only two starters, the test harness and the endpoint check, with the same guards, and leaves to the browser suite's change how Playwright starts the server;
  - `AGENTS.md`, section 8, which said that agents never start the server, now says that they never start it from the repository root, and names the two ways that may.

  `git grep` over `ai-specs/` and `AGENTS.md` finds `npm start` in the same three lines, and two instructions that start the server: both name the three guards. The link script's check passes.

## 4. Imported artifacts

- **4.1** `ai-specs/skills/bootstrap-spec-toolchain/SKILL.md` is the tag's `skills/bootstrap-spec-toolchain/SKILL.md`, copied byte for byte. The standard's skills catalog names it the one skill that Door Technologies owns and ships. The file changes two lines: how to read the standard, at the tag that `project-structure.json` names. `git hash-object`, with and without filters, gives `25c0a5819184bc6f641f278259ad6dd1d7ba4d0e`, the tag's blob hash; the previous file was `d96ab49`. The file has no link. The link script's check passes: 34 links, no problem.
- **4.2** `ai-specs/agents/qa-test-architect.md`, line 51, is now the tag's line 43, word for word: the "Strategy and design" output says where each suite goes, inside `qa/` and each app's tests, and names the standard's `qa-standard.md` and `project-structure.md` as text. `git diff --numstat` gives one line added and one deleted. The link script's check passes.

## 5. Documentation

The link check is `cleanup-unused-files`'s `reports/link-check.cjs`, run as `node link-check.cjs . 48dcef0 reports/link-gaps.json`. It reads every Markdown file that differs from `48dcef0`, the commit this branch started its own work from, and that git tracks. So each new document is staged by its path before the check. `README.md` differs only by the final newline of task 3.3, and its broken image link, `assets/og-image.png`, predates this change: `link-gaps.json` lists it with its owner, `content-and-accessibility-fixes`, as `cleanup-unused-files` did. A listed gap that disappears or resolves fails the check.

- **5.1** `docs/README.md` lists the 11 other tracked documents of `docs/`, each with a link and what it holds. A check finds each of their paths as a link target in the index: 11 documents, none missing. The link check covers 11 changed documents: 67 relative links, 1 known gap, 0 problems.
- **5.2** The development guide (113 lines added, 22 deleted):
  - "After every clone": the hook is the standard's template, word for word. It blocks a push or a deletion of `main`, and warns until the structure check exists; the section also says how to test it without pushing.
  - "The guarded merge" (new): the six steps of design D1, the fallbacks of guards A and B, and why neither a plain merge nor a rebase is used. `AGENTS.md`, section 8, and the base standards now link to it.
  - "Project structure" (new): the manifest, its pending approval, the structure check's gap, and the gap table of design D12.
  - "Stack profile": ESLint without eslint-plugin-sonarjs; cognitive complexity from SonarQube Cloud's rule S3776, a declared gap until then; the browser gates owned by the browser suite. Two new subsections hold gap 26, with its licence clause and the licence risk of SonarQube for IDE (found during task 6.2), and the web gates W1 to W6 with their owners.
  - "Registries": the 1.2.0 paths under `scripts/quality/`, and the app's `coverage-exclusions.json`.
  - "The standard's local copy": the version from the manifest, the tag and its commit, the owner's exception for how the copy is read, the refresh with every file taken from the standard, and `Edit(.door-standard/**)`.
  - "Claude Code deny and ask rules": every group of design D4, the ask rules, and the limits, among them that Bash rules are not a security boundary.
  - "Open questions": gap 26, the manifest and the gap table, the wording of the exception, the three amendments, and the queue of the new changes.
  - The commands table and the row of `show-spec-working` follow task 3.5.

  The link check covers 12 changed documents: 79 relative links, among them the new anchors `#the-guarded-merge`, `#project-structure`, `#web-gates` and `#sonars-analyzers-gap-26`. It reports 1 known gap and 0 problems.
- **5.3** Between 1.1.0 and 1.2.0, the template `tasks-mandatory-steps.md` changed items 3 and 4 of its static gates, and `openspec-config.yaml` did not change.
  - `docs/standards/openspec-tasks-mandatory-steps.md`, Step N+1b:
    - item 3 takes the Sonar rules only as far as gap 26 allows. This project uses no Sonar analyzer, so they come from SonarQube Cloud in CI, and until then they are a declared gap;
    - item 4 adds the structure check with the link script's check mode, and says how its absence is reported until `structure-check`.
  - `openspec/config.yaml`:
    - the version in its header and in the constitution line, which the template writes as `v{{x.y.z}}`;
    - the quality gates: no Sonar analyzer while gap 26 is open, complexity from SonarQube Cloud, and the structure check;
    - `project-structure.json` among the project's documents, and the guide's new sections.

  `openspec validate --all --strict` passes both active changes, 2 of 2. The link check still reports 0 problems.
- **5.4** The backend standards' known gaps gain one row, after the row on unknown `/api/` paths. The fallback at the end of `server.js`, `app.use((req, res) => res.sendFile(... 'index.html'))` at lines 207 to 209, answers every unknown path with `index.html` and `200`. That soft 404 fails web gate W5, and the row gives it to `secure-airtable-proxy`, which owns the static serving of the root. The link check covers 14 changed documents: 98 relative links, 1 known gap, 0 problems.

## 6. Verification

- **6.1** No test exists on this branch. `git ls-files` finds no file named `*.test.*` or `*.spec.*`, none under a `test`, `tests`, `__tests__` or `qa` folder, and no `.feature` file. `package.json` has no `test` script: its scripts are `start`, `dev`, `sync-cv` and `generate-cv`. The harness lives on `feat/ci-pipeline`, which runs `npm test` after it merges this branch (task 7.2). So this report gives no test count.
- **6.2** Static gates (Step N+1b). ESLint, cognitive complexity, coverage and the trace check are not installed yet; `ci-pipeline` and `lint-and-complexity-gates` add them, so they are reported as missing. The structure check does not exist: the hook prints its warning, and the gap table records it (design D8).

  Every file of the change was staged by its path first, because the inventory and the link check read the index. `git status --short` lists 34 staged files, and nothing unstaged or untracked. The runs:
  - the index versions of the four JSON files that differ from `48dcef0` parse: `.claude/settings.json`, `project-structure.json`, `openspec/release-scope.json` and `reports/link-gaps.json`;
  - `sh -n scripts/git-hooks/pre-push` passes. The index entry has mode 100644 and blob `3180bb58ad54aac04ddc8b3a2fb6e35ec90621f1`, the tag's;
  - `node structure-inventory.cjs . --final` exits 0 with "problems: 0". The index tracks 157 files:
    - the 35 root entries are 15 standard entries, `.editorconfig` now among them, and 20 exceptions;
    - the 19 top-level entries of the fixed folders are 16 allowed entries, `docs/README.md` now among them, and 3 exceptions;
    - the 7 missing mandatory entries are the rows of the gap table, and `--final` finds both entries that this change adds;
  - `node settings-check.cjs .` prints the output of 3.1: 8 checks, 0 failed;
  - `node hook-cases.cjs` gives the table of 3.2 against the file and against the installed hook: 6 pushes, 0 failed. `cmp` finds the two files equal;
  - `node text-files-check.cjs .` prints "157 files, 153 text, 4 binary, 0 skipped; problems: 0";
  - `bash scripts/link-agent-artifacts.sh --check` prints "links expected: 34, unchanged: 34, created: 0, fixed: 0, problems: 0";
  - the link check of section 5 covers 19 changed documents, among them the five of this change's folder, now that they are staged. It checks 100 relative links: 1 known gap, 0 problems;
  - `openspec validate adopt-standard-1-2-0 --strict` and `openspec validate --all --strict` pass, 2 of 2. A first call did not start the CLI, because its PATH named the npm folder without `cygpath`. With the PATH of the development guide, it ran.

  `node controls.cjs . 48dcef0 <scratchpad>` builds 38 controls in fixture repositories in the session's scratchpad folder, outside the repository. It uses `git init`, `git add`, `git write-tree` and `git update-index` only, and deletes the fixtures at the end. Every git process it starts ignores the machine's global ignore file and starts no file-system monitor. Each bad input fails with its message, and each good one passes:

  | Script | Good inputs | Bad inputs |
  |---|---|---|
  | `settings-check.cjs` | the current file; the standard's copy with the tag's hash, which is read, and with one byte added, which is not | not JSON; a template deny rule missing; a template ask rule missing; a previous rule missing, read from a tree object; a PowerShell twin missing; a repeated rule; `Read(!.env.example)` before its pattern; a rule of design D4 missing; one rule too many; a malformed rule; a base that lacks the file |
  | `text-files-check.cjs` | a text file, an empty file, a file with a NUL byte, a file with the `binary` attribute, and an ignored file without a final newline | a missing final newline; a CR byte; an untracked file that no rule ignores, without a final newline |
  | `structure-inventory.cjs` | the index as it is, as empty files with the real manifest, with `--final` | an unclassified root entry; an unclassified entry of a fixed folder; an exception path that is not tracked; an exception without `change`, with an empty `reason`, or with a `rule` that is not a section; an approval that the exceptions lack; a repeated exception; `packages` or `mappings` not empty; another version of the standard; a nested `.claude/` folder; a symbolic link in the index; `LICENSE` missing; `.nvmrc` present while the gap table lists it; `--final` without `.editorconfig` |
  | `hook-cases.cjs` | the repository's hook | the hook of `48dcef0`, which prints no warning (2 pushes fail); a hook that exits 0 (5 pushes fail) |

  It prints "controls: 38, failed: 0; fixture folder removed: true" and exits 0. A copy in the scratchpad then checked the harness itself. It expected exit 0 for the input that is not JSON, and a message that the text check never prints. It reported those 2 failures and exited 1, and the copy was deleted. The task gained the line on `controls.cjs` during apply, after the precedent of `cleanup-unused-files`.

  Found during this task: after the edits of `controls.cjs`, the editor's diagnostics carried Sonar rule keys. So the VS Code window that Claude Code connects to runs SonarQube for IDE, and its findings reach the agent, which is the use that gap 26 holds back.
  - The plan took it first: design D9 and its question to the owner.
  - Then the development guide changed: its gap 26 subsection records the licence risk, and its open question asks the owner to turn the analyzer off in that window or to accept the risk.
  - Until the owner decides, the agent does not act on those findings, and none of them changed a file.

  The review of task 6.4 hardened these scripts. Section 6.4 gives their new outputs and the 52 controls.
- **6.3** `git diff --stat 353496d`, and the same command with `--cached`, print nothing over `*.html`, `server.js`, `js/`, `css/`, `components/`, `assets/`, `package.json`, `package-lock.json` and `scripts/*.js`, which holds the two CV scripts. Against `353496d`, the index changes only:
  - `.claude/settings.json`, `.editorconfig`, `.gitignore`, `AGENTS.md`, `README.md`, `project-structure.json` and `scripts/git-hooks/pre-push`;
  - 6 files of `ai-specs/` and 7 of `docs/`;
  - 18 files of `openspec/`: this change's 12, `config.yaml`, `release-scope.json`, and the 4 files of `cleanup-unused-files` from task 1.2.
- **6.4** `software-architect` and `application-security` reviewed the staged change on 2026-12-23, and `devops-infrastructure` then reviewed the revised state. [design.md](../design.md), section "Review after code (task 6.4)", lists their findings with the check behind each one and what changed:
  - architecture: 2 major, 9 minor and 3 notes;
  - security: 1 major, 11 minor (one of them the same as architecture 4) and 2 notes;
  - DevOps: 2 major, 4 minor and 1 note, from the second round below;
  - one more finding, outside this change's diff, went to the owner directly.

  Each finding was checked before it changed anything. Two of the checks ran code.
  - **The guarded merge (architecture 1 and 2).** A scratch repository in the session's scratchpad, deleted afterwards, rebuilt the case. `main` starts at M0. The parent adds a line to `f.txt` and a file `g.txt`. The child removes both and adds a file of its own. The parent is squashed onto `main`, and `main` then gains one more commit.
    - A plain `git merge main` on the child exits 0, with no conflict, and the parent's line and `g.txt` come back.
    - The recipe of design D1 on the same child passes guards A, B and C. It keeps both removals, brings the later commit, and both patch-id checks pass. Applied to the plain merge's result, the first check fails.
  - **The controls' guard (architecture 10).** The previous guard compared resolved paths with case. It stops neither `C:/USERS/ADMIN/DESKTOP/PROYECTOS/PORTAFOLIO-ONLINE` nor `C:/Users/admin/Desktop/Proyectos/Portafolio-Online/OpenSpec/probe-work`. With the new guard, `controls.cjs` exits 2 on both, with "the work folder must be outside the repository", before it creates anything. `git status` shows the working tree unchanged.

  The plan changed first: design D1, D3, D4, D7, D8 and D12, the risks, the migration plan, the owner's decisions and the new review section; tasks 3.1, 3.4, 3.5, 6.4 and 7.3; and the proposal. Tasks 3.1, 3.4 and 3.5 were unticked until their new checks passed. `openspec validate adopt-standard-1-2-0 --strict` passed after the plan update. Then the files changed:
  - the development guide: the guarded merge rewritten as the tested recipe; the manifest's renewal and the gap table; how the token is passed, when the hashes are checked, and a refresh step that searches for the old version; the 223 rules, their limits and a subsection on MCP servers; five open questions;
  - `AGENTS.md`, section 8: the server's starters, the MCP statement, the exception's wording marked as pending, and when the hashes are checked;
  - the wording on exceptions in the constitution's two adaptation lines and in the manifest's `rule`, and the version line of the mandatory task steps;
  - the `show-spec-working` skill and the `qa-test-architect` agent (task 3.5);
  - a known gap of the backend standards for the base id's fallback, owned by `secure-airtable-proxy`;
  - `.gitignore` (task 3.4) and `.claude/settings.json` (task 3.1);
  - the check scripts and their controls.

  Every file was staged by its path again, and every check of task 6.2 and the controls passed again. Their last run, after the review of `devops-infrastructure`, closes this section.

  The controls grew from 38 to 51 in this round. The settings and text inputs are now staged, because both checks compare the working tree with the index, and "an approval that the exceptions lack" now fills all three approval fields. The 13 new controls:

  | Script | New inputs |
  |---|---|
  | `settings-check.cjs` | the base it compared with is printed (good); a working tree that differs from the index; no `--base` (exit 2); a base that names nothing (exit 2); a rule of the review missing (`PowerShell(Select-String *.env)`) |
  | `text-files-check.cjs` | a tracked file whose working tree differs from the index |
  | `structure-inventory.cjs` | the expected failures name item 12 (good); approval fields that disagree; an approval date that is not ISO; an `origin` other than design D3's; an app `layout` other than design D3's; a tracked `.cursor/` while `cursor` is not in `agentTools`; an unclassified entry of `infra/` |

  The editor's Sonar diagnostics arrived again after the edits of `text-files-check.cjs` and `controls.cjs`. As design D9 says, the agent did not act on them.

  **The plan of `cleanup-unused-files`.** Its spec update after apply was made on its own branch, as in task 1.2, in a temporary worktree in the session's scratchpad:
  - its Migration Plan, its "Evidence" bullet and its task 7.3 take the recipe of design D1, with P and S read from #1's merged pull request. Its section "Plan update after apply" gains a second update that says why. The plan names the development guide's recipe only as "a guarded merge", because the guide on that branch has no such section yet;
  - `openspec validate cleanup-unused-files --strict` passes, and no text of the old recipe is left in its reports;
  - commit `520efc6` "docs(cleanup): guard the merge with one commit and drop the plain-merge fallback" changes only `openspec/changes/cleanup-unused-files/design.md` and `tasks.md`: 19 lines added and 12 removed;
  - the push printed the hook's structure warning. `git ls-remote origin` then gives `520efc6335d9864499c5301150c3168ade946ba3` for the branch, the same as the local one;
  - the body of pull request #2 was updated through the API (HTTP 200): a row for `520efc6`, the merge order with the recipe and without the fallback, the status line, and its four links pinned to `520efc6`. The body read back equals the one sent. The pull request is still a draft, with the same base;
  - this branch fast-forwarded from `48dcef0` to `520efc6`. The 34 files stayed staged, nothing became unstaged or untracked, and the worktree was removed.

  **The review of `devops-infrastructure`.** It reviewed the revised state, staged, with `HEAD` at `520efc6`: 2 major findings, 4 minor and 1 note, listed in [design.md](../design.md), section "Review after code (task 6.4)". It changed nothing, sent no request, and reported no denied command. Each finding was checked before it changed anything:
  - **The guarded merge (DevOps 1, 3 and 4).** A script in the session's scratchpad built one repository per case and ran the recipe as a function, with an empty git configuration, so the machine's settings played no part. In every case the parent adds a line to `f.txt`, adds `g.txt` and edits `h.txt`; the child removes the line and `g.txt`, and adds `c.txt`. Results:

    | Case | Result |
    |---|---|
    | `main` gains a commit after the squash | The revised recipe passes. The removals stay, and the later commit comes in |
    | A plain merge of `main` into the child, which is what GitHub's "Update branch" does, with nothing on `main` after the squash | The merge exits 0 with no conflict, and the parent's line and `g.txt` come back. The recipe as the guide had it passes every guard and check on that tip. The revised recipe stops: S is already in the child |
    | The same, with a commit on `main` after the squash | The guide's former recipe fails only its first check, because the later commit is already in. The revised recipe stops at the same precondition |
    | `main` gains a commit before the squash | Guard B stops. A plain merge of S's first parent brings that commit and keeps the removals. The recipe then passes, with guard B against `git merge-tree --write-tree P S^1` and the second check measured from S |
    | `main` renames, after the squash, a file that the child edited | Both checks differ with no conflict. `git reset --keep` returns to the tip with a clean tree |
    | A conflict in the merge of `main`, resolved by hand | Both checks hold with the conflicted path left out, the removals stay, and the path's two diffs show `main`'s line and the resolution |
    | The same conflict, left unresolved | `git merge --abort` and `git reset --keep` return to the tip, without S |
    | The options of `git patch-id` | `--stable` gives one id to two indentations of a YAML line. `--verbatim` gives them two ids and ignores the order of the files, and git refuses both options together |

    GitHub's buttons themselves were not exercised: the cases reproduce the merge that they perform. The script and its repositories were deleted.
  - **The coverage rule (DevOps 2).** `git check-ignore --no-index -v` matched both registries of `scripts/quality/coverage/` with line 16 of `.gitignore`. `project-structure.md`, sections 7 and 8, puts those registries there, and section 11 sends reports to `artifacts/`.
  - **`ci-pipeline`'s plan (DevOps 5).** Read on `feat/ci-pipeline` with `git show`: its design, lines 222, 311 to 314 and 359 to 360, and its tasks 11.2, 11.3 and 18.2 hold the root gitleaks files, `.github/tools/openspec/`, and the rebase with `--force-with-lease`. Sections 2, 2.3 and 8 do not allow those paths, and the CI skeleton installs the CLI with `npm install --global`.
  - **The hook (DevOps 6 and 7).** On this machine, `git rev-parse --path-format=absolute --git-path hooks` names the install folder, and `cmp` finds the files equal. A configured hooks path was not reproduced: the deny rule on that key also covers a scratch repository, and constitution 6.4 forbids working around a denial. The template without its deletion case gives "6 pushes, 1 failed", and the failed push is the branch deletion.

  The plan changed first: design D1, D5, D7 and D11, the risks, the migration plan, the owner's decisions and the review section; tasks 3.2, 3.4, 6.4, 7.1, 7.2 and 7.4; and the proposal. Tasks 3.2 and 3.4 were unticked until their new checks passed. `openspec validate adopt-standard-1-2-0 --strict` passed after the plan update. Then the files changed:
  - the development guide: the guarded merge, with the owner's part, the preconditions, guard B's recovery, guard C on tree ids, `--verbatim`, the push rule and the way back; the check at the end of the hook's install step; an amendment and an open question;
  - `.gitignore`: `/coverage/` (task 3.4);
  - `controls.cjs`: the control for the branch-deletion case.

  **The third plan update of `cleanup-unused-files`.** It was made on that branch, in a temporary worktree in the scratchpad, as before:
  - its Migration Plan, its "Evidence" bullet and its task 7.3 take the revised recipe and the owner's part. The copy says that design D1 wins if the two ever differ. Its section "Plan update after apply" gains a third update;
  - `openspec validate cleanup-unused-files --strict` passes. The only `--stable` left in the change is the third update's explanation;
  - commit `df96b6e` "docs(cleanup): stop on an earlier merge of main and give the guarded merge a way back" changes only `openspec/changes/cleanup-unused-files/design.md` and `tasks.md`: 21 lines added and 13 removed;
  - the push printed the hook's structure warning, and `git ls-remote origin` gives `df96b6eac4fceb2ee2c60d45b605e262370b7e9f`, the local commit;
  - the body of pull request #2 was read first, and it still held the last body sent. Then it was updated through the API (HTTP 200): the merge order with the preconditions and, in bold, the request to leave GitHub's three buttons alone; a row for `df96b6e`; the status line; and its four links pinned to `df96b6e`. The body read back equals the one sent, and the pull request is still a draft with the same base;
  - this branch fast-forwarded from `520efc6` to `df96b6e`. The 34 files stayed staged, and the worktree was removed.

  **The last run of the checks.** Every file was staged by its path: `git status --short` lists 34 staged files, and nothing unstaged or untracked. `HEAD` is `df96b6e`.

  | Check | Result |
  |---|---|
  | The four changed JSON files, from the index | They parse |
  | `sh -n` on the hook | Passes; mode 100644, blob `3180bb58ad54aac04ddc8b3a2fb6e35ec90621f1`, LF in the index and in the working tree |
  | `node --check` on the five scripts | Passes |
  | `node structure-inventory.cjs . --final` | Exit 0, "problems: 0", with an output identical to the first round's. 157 tracked files; 35 root entries, 15 standard and 20 exceptions; 19 entries of the fixed folders, 16 allowed and 3 exceptions; 7 missing mandatory entries, each a row of the gap table. Expected failures, not counted: item 1 (the approval), item 12 (23 exceptions with empty approval fields), item 1 (`sourceRoots`) and item 4 (no `tsconfig.json`) |
  | `node settings-check.cjs . --base 48dcef0` | 9 checks, 0 failed; deny 223, ask 3 (task 3.1) |
  | The guide's install check, then `node hook-cases.cjs` on the file and on the installed hook | Same folder, equal files; 6 pushes, 0 failed, both (task 3.2) |
  | The ignore probes of task 3.4 | Every path gives its expected answer; `git ls-files -ci --exclude-standard` prints nothing |
  | `node text-files-check.cjs .` | "157 files, 153 text, 4 binary, 0 skipped; problems: 0" |
  | `bash scripts/link-agent-artifacts.sh --check` | "links expected: 34, unchanged: 34, created: 0, fixed: 0, problems: 0" |
  | The link check of section 5 | 21 documents that differ from `48dcef0`, 113 relative links, 1 known gap, 0 problems, run again after this section was written. The two more documents are the design and the tasks of `cleanup-unused-files`, which this branch now holds at `df96b6e` |
  | `openspec validate adopt-standard-1-2-0 --strict`; `openspec validate --all --strict` | Valid; 2 passed, 0 failed |
  | `node controls.cjs . 48dcef0 <scratchpad>` | "controls: 52, failed: 0; fixture folder removed: true", in 22 seconds |

  After each round, a copy of the five scripts in the scratchpad checked the harness itself, with two wrong expectations: 223 deny rules expected as 222, and a message that the text check never prints. The last copy reported "controls: 52, failed: 2" and exited 1, and each copy was deleted.

  The editor's Sonar diagnostics arrived again after the edit of `controls.cjs`, and the agent did not act on them.
- **6.5** `openspec-verify-change` ran over the staged change (`HEAD` `df96b6e`, 34 staged files), before any commit of it.
  - **What applies.** `.openspec.yaml` sets `skip_specs: true`, and `openspec status` reports the specs artifact as skipped, so spec coverage, requirement mapping and scenario coverage do not apply. Task completion, design adherence and code pattern consistency do.
  - **Task completion.** `openspec instructions apply` reported 23 of 31 tasks complete. The skill counts each open task as a critical issue: 0.2 and 0.4, which close with the pull request; 6.5 itself; and 7.1 to 7.5, the delivery tasks after this one, of which 7.3 to 7.5 wait for the owner. It found no other critical issue. As first written, the task asked for no critical issue at all, which no run before section 7 can give, so the plan now names the tasks that come after it.
  - **Design adherence:**

    | Decision | Evidence |
    |---|---|
    | D1 | The guide's "The guarded merge" holds, in D1's order, the preconditions, guards A, B with its recovery, and C, `git merge -s ours`, the two `--verbatim` checks, the way back with `git reset --keep`, the checks outside conflicted paths and the owner's part. `AGENTS.md`, section 8, points to it. The body of #2 states the owner's part; this pull request and #3 are tasks 7.1 and 7.2 |
    | D2, D3, D6, D7 | A scratch script read the index: 140 checks, 0 failed. They cover the manifest's fields, its 23 exceptions with their changes and empty approval fields, `.editorconfig`, the absent `.nvmrc`, D7's ignore patterns and no unanchored `coverage/`, `AGENTS.md` naming the field and both dates of its exception, `Edit(.door-standard/**)` with no `Write` rule, `Edit(**/.agents/skills/**)`, `gh pr merge` in deny and in ask, the hook's blob, and the index of `docs/` (task 5.1) |
    | D4 | The settings check: 9 checks, 0 failed; deny 223, ask 3. The grep of task 2.4, above. Each `npm start` in `ai-specs/` describes the deployable unit or forbids the command |
    | D5 | The hook's blob equals the tag's. The guide's install check exits 0, and `hook-cases.cjs` gives 6 pushes, 0 failed, on the file and on the installed hook |
    | D8 | The gap table's first row, `AGENTS.md`, section 4, and the hook's warning. The pull request is task 7.1 |
    | D9 | The guide's stack table and gap 26 section: no Sonar analyzer, eslint-plugin-sonarjs out of the plan of `lint-and-complexity-gates`, rule S3776 from SonarQube Cloud, and the editor's diagnostics as a licence risk. `openspec/config.yaml` says the same |
    | D10 | The guide's web gates table: W1 to W6, each with its owner or reason. The soft 404 row of the backend standards, line 77 |
    | D11 | A plan for `ci-pipeline`, which task 7.2 and that change carry out |
    | D12 | The guide's gap table holds D12's 13 rows, with the same rules and changes. The inventory exits 0 with "problems: 0" |

  - **Two warnings, each fixed in the plan first:**
    - The evidence of task 2.4 had gone stale, as its entry above says. The task's verify list now names the guide's list of what the deny rules block.
    - The guide said that every other file names the field, not the number. `openspec/config.yaml` states `1.2.0` on lines 1 and 10, the second because its template asks for `v{{x.y.z}}`, and the guide states it on lines 108, 110 and 240. Design D2 and the guide now name the three files that state the number. A grep of the index outside the change folders and the lockfile finds it only there, in the manifest, and in ADR 0001, which records 1.1.0 and is dated 2026-12-22. Every other reference names the field.
  - **One suggestion, for the change that owns it:** line 69 of `docs/standards/frontend-standards.md`, a known gap owned by `lint-and-complexity-gates`, says that SonarJS rule S1848 flags bare `new X()` statements. Design D9 takes SonarJS out of that change's plan, and ESLint's `no-new` rule covers the same case. The file is not in this change's diff, so the row stays as it is.
  - **Code pattern consistency.** The five check scripts are kebab-case `.cjs` files in `reports/`, as in `cleanup-unused-files`. Each starts with `'use strict'`, and none uses `var`, a loose equality or a module outside Node's standard library.
  - **Result.** The skill's assessment reads "8 critical issues found. Fix before archiving": the eight open tasks above. The archive is task 7.5.
  - **The checks after the last edit of this task,** with every file staged by its path:

    | Check | Result |
    |---|---|
    | `node text-files-check.cjs .` | "157 files, 153 text, 4 binary, 0 skipped; problems: 0" |
    | The link check of section 5 | 21 documents, 113 relative links, 1 known gap, 0 problems |
    | `node settings-check.cjs . --base 48dcef0` | 9 checks, 0 failed; deny 223, ask 3 |
    | `node structure-inventory.cjs . --final` | Exit 0, with the output of the last run of task 6.4 |
    | The guide's install check, then `node hook-cases.cjs` on the file and on the installed hook | Exit 0; 6 pushes, 0 failed, both |
    | `bash scripts/link-agent-artifacts.sh --check` | 34 links, 0 problems |
    | `node controls.cjs . 48dcef0 <scratchpad>` | "controls: 52, failed: 0; fixture folder removed: true" |
    | `openspec validate adopt-standard-1-2-0 --strict`; `openspec validate --all --strict` | Valid; 2 passed, 0 failed |

  - The editor's Sonar diagnostics reached the session again, on the scratch script of this verification. The agent did not act on them, and the script was deleted.
  - **Missed here, found in task 7.1:** the merge rule of `AGENTS.md`, section 8, asks for the CI aggregate green, and this pull request merges before `ci-pipeline` does. #2 asks the owner for an exception that covers #1 and #2 only (its task 7.5), and this plan asked for none. Design D1, its owner decisions, task 7.3 and the proposal's constitution check now hold the question, and the pull request asks it.

## 7. Delivery and the owner

- **7.1** Commit `9241d46` "chore(standard): move the project to standard 1.2.0" holds the 34 files: 2677 lines added and 84 removed. Commit `14ef598` adds the question on the CI merge rule (task 6.5, last bullet).
  - Both pushes printed the hook's structure warning, and each time `git ls-remote origin` gave the local commit.
  - Pull request #4 was opened through the REST API (HTTP 201), as a draft, with base `fix/cleanup-unused-files` and head `feat/adopt-standard-1-2-0` at `14ef598`. The body read back equals the body sent.
  - Its merge order states the owner's part of design D1, in bold, with the steps of the guarded merge.
  - Before the body was sent, `git diff --stat 353496d HEAD` over the pages, `server.js`, `js/`, `css/`, `components/`, `assets/`, the package files and the scripts in `scripts/` printed nothing, and `git ls-files` found no test file.
  - After this record is committed and pushed, the body's links are pinned to that commit.
- **7.2** `feat/ci-pipeline` merged this branch at `eb8eb1a` with `git merge --no-ff`, after `git merge-tree --write-tree` predicted one conflict: `openspec/release-scope.json`, the only file that both branches changed since `353496d`.
  - Both entries stay, in queue order: `cleanup-unused-files`, `adopt-standard-1-2-0`, `ci-pipeline`. The rest of the file equals both sides.
  - Before the commit:
    - the release scope parses and lists the three changes;
    - `openspec validate --all --strict` gives 3 passed, 0 failed;
    - `git ls-files -ci --exclude-standard` prints nothing;
    - `text-files-check.cjs` finds 186 files and no problem;
    - `npm test` passes: 110 tests, 0 failed.
  - Merge commit `5acf68a` has parents `666cc92` and `eb8eb1a`. The push was a fast-forward, `666cc92..5acf68a`, and printed the hook's structure warning. `git ls-remote origin` gives the local commit. No branch was rewritten.
  - Pull request #3 was retargeted to `feat/adopt-standard-1-2-0` through the REST API (HTTP 200). Its 31 files on GitHub equal `git diff --name-only feat/adopt-standard-1-2-0...feat/ci-pipeline`: 8 in its change folder, 21 in `tests/`, `package.json`, and its entry in the release scope.
  - The bodies of #2 and #3 were read first, then updated (HTTP 200), and each read back equal to the body sent.
    - #2's merge order now names #4 and #3, and says how each takes `main`.
    - #3's merge order states the order, the plain merges from #4, the guarded merge after #4's squash, and the owner's part in bold. It also says that its plan's rebase goes with its next step (design D11), which its status names.
  - The commit that records this reaches `feat/ci-pipeline` with that change's next merge of this branch.
- **7.3** On 2026-12-28 the owner approved the manifest and the gap table, with the words "sí, apruebo el manifiesto y la tabla de incumplimientos".
  - The question, asked in the session's chat that day, showed both as `feat/ci-pipeline` held them: 25 exceptions, this branch's 23 among them, and 16 rows.
  - That table holds this branch's rows, except the three that `ci-pipeline` closes: `.github/`, the registries and `coverage-exclusions.json`. The owner did not see those three in it. They rest on the exception of the CI aggregate, which the owner approved for this pull request the same day, because the three files come with the pipeline. `AGENTS.md`, section 8, and the pull request say so.
  - After the question one text changed: the reason of `assets` no longer names the CV PDF, whose deletion the owner approved the same day (section 9).
  - The manifest's `approval` holds the approver, the date and this pull request. Each of the 23 exceptions holds the decision, the approver and the date. No field comes from the request of 2026-12-23.
  - `AGENTS.md`, section 4, states the approval, and section 8 holds the gap table as a dated exception. The development guide's table lost the row of the manifest's approval, so 12 rows stay. The owner's decisions that its last column names stay open.
  - `AGENTS.md`, section 8, names this pull request in the CI exception since 2026-12-28.
  - `adopt-standard-1-3-1` takes this commit next, and `ci-pipeline` takes it from there. Their reports record it.
  - The checks, on the tree of this commit:

    | Check | Result |
    |---|---|
    | `git grep -n -i -e "approval pending" -e "not approved" -- AGENTS.md docs project-structure.json` | Prints nothing |
    | The fields of `approval` and of each exception | 23 exceptions, 0 incomplete. A control with two emptied fields names both |
    | `node structure-inventory.cjs . --final` | "problems: 0" |
    | `node text-files-check.cjs .` | "156 files, 153 text, 3 binary, 0 skipped; problems: 0" |
    | `node settings-check.cjs . --base 48dcef0` | 9 checks, 0 failed; deny 223, ask 3 |
    | `bash scripts/link-agent-artifacts.sh --check` | 34 links, 0 problems |
    | The link check of `ci-pipeline`, on this tree | No finding in a file of this commit. Its seven findings are older, and `ci-pipeline` holds their fixes |
    | `openspec validate --all --strict` | 2 passed, 0 failed |

## 8. Requests after apply

- **8.1** On 2026-12-23, `adopt-standard-1-3-1` (its design D3) asked for the lists of Sonar rule keys to leave this change's records, because version 1.3.0 of the standard adds to C5.8 that nobody passes the output of Sonar's downloadable analyzers to an agent. The task was added to `tasks.md` first (`AGENTS.md`, section 7). A scratch script then removed one parenthesized list of keys from each of six lines, after checking that each line held exactly one: line 154 of `docs/standards/development-guide.md`, line 281 of this change's `design.md`, and lines 239, 280, 341 and 378 of this report. Each sentence keeps its facts: diagnostics with Sonar rule keys arrived, after which file, and nothing was done because of them. The design's bullet adds that task 8.1 removed their list. `git grep -n -E "\b[A-Za-z]+:S[0-9]{3,5}\b"` prints nothing on this branch. Git history keeps the keys, in commits already pushed, and no history is rewritten.

## 9. Follow-up of the parent branch

- On 2026-12-28 `cleanup-unused-files` deleted the CV PDF of `assets/`, by the owner's decision. The merge of that branch left one conflict, the line of `AGENTS.md` (section 4) that named the file, and the manifest's reason for `assets` named it too. Both now name only the images. The manifest keeps the same entries. Its approval came later that day (7.3).
