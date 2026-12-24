# Verification report: adopt-standard-1-3-1

The evidence for each task of [tasks.md](../tasks.md), in task order. The commands ran on 2026-12-23 in Git Bash on Windows 11, with Node 26.15.1, npm 11.21.3, Git 2.56.1 and OpenSpec 2.0.0.

The standard was read at tag `v1.3.1`: annotated tag object `e6a8d58a42ff842baced82c29994930818f82cf1`, tagged 2026-12-23T23:09:08Z, on commit `5298ac5b7335e67a7a108d03a42830499002dcc5`. GitHub's comparison of `v1.2.0` with `v1.3.1` lists two commits, `7edcb14` (1.3.0) and `5298ac5` (1.3.1), and 15 changed files. The recursive tree of the commit is not truncated and lists 59 blobs.

## 0. Setup

- **0.1** `git branch --show-current` prints `feat/adopt-standard-1-3-1`, and `git merge-base --is-ancestor 325489c HEAD` exits 0. The branch was created with `git checkout -b feat/adopt-standard-1-3-1 feat/adopt-standard-1-2-0` before `openspec new change`. Before that, the four branches of the stack were checked against the remote after `git fetch origin --prune`: `main` `74f6284`, `fix/cleanup-unused-files` `df96b6e`, `feat/adopt-standard-1-2-0` `325489c` and `feat/ci-pipeline` `f409ac2`, each equal to its remote branch. The work in progress of `ci-pipeline`'s task 4.1 was set aside first with `git stash push -u`, with a copy in the session's scratch folder.
- **0.3** `openspec/release-scope.json` parses as JSON. Its `changes` list holds `cleanup-unused-files`, `adopt-standard-1-2-0` and then `{ "change": "adopt-standard-1-3-1", "scope": "in" }`. `git diff -U0` shows only those added lines; the approval and the rule are unchanged.
- **0.4** The local copy was refreshed with the development guide's procedure, through GitHub's REST API with curl. The credential came from `git credential fill` and went only into curl's authorization header, through a shell variable unset right after the requests:
  1. `GET git/ref/tags/v1.3.1` gave the tag object, and `GET git/tags/<object>` gave the commit.
  2. `GET git/trees/<commit>?recursive=1` gave the tree, with `truncated` false.
  3. Each of the 59 blobs was read with `GET git/blobs/<sha>` in raw form into a new folder in the scratch folder.
  4. A scratch script, which reaches no network, computed each file's git blob hash (SHA-1 of `blob <size>`, a NUL byte and the content) and compared it with the tree: 59 files in the tree, 59 on disk, 0 problems.
  5. The old copy (tag `v1.2.0`, 58 files) was moved aside, the new folder was moved to `.door-standard/`, and the same check passed in place: 59, 59, 0 problems. The old copy was then deleted.

  `git check-ignore -q .door-standard` exits 0, and `git status --short` showed no new entry.

## 1. Design review before code

- **1.1** `software-architect` reviewed the whole plan, and `devops-infrastructure` reviewed design D5 and D7 and the guide's CI and tool rows. The architect reported 1 blocking finding, 9 to fix and 3 suggestions; the second reviewer reported 7 findings, two of them shared with the architect. Each finding was checked in the files it names before it was folded in, and `design.md`, section "Review before code", lists each finding, its check and what changed. The checks that needed a command:
  - GitHub's comparison of `v1.2.0` with `v1.3.1`, read from the response saved in task 0.4: the row "Static security analysis" of `stack-profiles.md`, section 2.2, existed at 1.2.0, and only "SonarQube security rules" became "SonarQube Cloud's security rules (section 10.3)".
  - `git ls-files` lists `package.json` and `package-lock.json` as the only package files, and no `.nvmrc`, `.vscode/` or `.github/` entry.
  - The tracked JavaScript, HTML and CSS outside tests and `openspec/` is 27 files and 3,878 physical lines (`git ls-files` piped to `wc -l`).
  - The search of design D3 (`\b[A-Za-z]+:S[0-9]{3,5}\b`, `\bS[0-9]{3,5}\b`, `NOSONAR`, `sonarlint`), with `git grep` over `origin/main`, `origin/fix/cleanup-unused-files`, `origin/feat/adopt-standard-1-2-0` and `origin/feat/ci-pipeline`:
    - `main` has no match;
    - #2 has `S1848` in `docs/standards/frontend-standards.md` line 69 and in the records of `cleanup-unused-files` (`proposal.md` line 76, `design.md` line 135). `git log -S` dates them to commits `21a17ce` and `972c3f5` of 2026-12-22;
    - #4 and #3 add the lists of keys at the lines that design D3 names; `S3776` in the guide (lines 141 and 152), in `openspec/config.yaml` (line 18) and in the records of `adopt-standard-1-2-0` (`design.md` line 278, report lines 189 and 354); and `S1848` in that report's line 362, which quotes line 69 of the frontend standards. Each identifier was read with `grep -o` on the whole line.
  - The pins: #2 names 1.1.0 in `AGENTS.md` (line 3), `docs/constitution.md` (line 11) and `openspec/config.yaml` (line 1), and has no `project-structure.json`; #4 and #3 name 1.2.0 in `project-structure.json`.
  - The skeleton's step `licences` (lines 119 to 128 of `templates/ci-skeleton.yml`) runs the check with no argument, while the job fetches the full history.
  - Line 18 of `openspec/config.yaml` was read whole, so that design D2 keeps its text from "coverage ratchet" on.
  - The lines of `ci-pipeline`'s files at `f409ac2` that design D7 lists were read one by one with `git show`.

  `openspec validate adopt-standard-1-3-1 --strict` prints that the change is valid and exits 0. The seven files of the change folder have LF endings, no tab, no trailing space and one final newline. A search of the change folder for the names that public files never carry (the owner's services and connectors, provider hosts, the scraper script) finds 0 matches, and its positive control finds 39. None of the editor's diagnostics reached the session after this task's edits, which were Markdown only.

## 2. Version pin and adapted copies

- **2.1** `project-structure.json` parses, and its `standard` field reads `1.3.1`. `git diff -U0 325489c -- project-structure.json` shows one hunk, line 3, from `"standard": "1.2.0",` to `"standard": "1.3.1",`.
- **2.2** `docs/constitution.md` takes the tag's Version (1.3.1) and Date (2026-12-23) rows, its C3.5 linters and problems-panel bullets, its two licence sentences of C5.8 ("Before adding", "How to upgrade") and its new C5.8 bullet "Licences that exclude AI use". The Standard followed row names tag `v1.3.1` and commit `5298ac5b7335e67a7a108d03a42830499002dcc5`, and the "Project adaptation" section ends with the bullet of design D2 (line 371), equal to the design's text. `git diff --no-index -U0 .door-standard/constitution.md docs/constitution.md` (43 insertions, 19 deletions) holds only adaptation lines:
  - the Project, Standard followed and Adapted rows (lines 10 to 12);
  - the opening paragraph (line 14);
  - 18 lines whose links into the standard are written as text (lines 21, 22, 76, 89, 102, 110, 114, 120, 148, 198, 208, 252, 286, 325, 327, 342, 344 and 350). Each of the 19 removed lines of the tag holds such a link;
  - the "Project adaptation" section (lines 352 to 372).

  A scratch script compared the five lines edited in this task (110, 114, 245, 248 and 252) with the tag's lines 107, 111, 242, 245 and 249: each is identical once the link to `stack-profiles.md` is written as text. The copy holds no CR byte.
- **2.3** Line 38 of `docs/standards/openspec-tasks-mandatory-steps.md`, item 3 of Step N+1b, now holds design D2's text, copied by a scratch script from the design's quote. `git diff --stat 325489c` on the file shows one line changed, and the diff is that item. GitHub's comparison of the tags shows the template `templates/tasks-mandatory-steps.md` with one addition and one deletion, the same item. The file holds no CR byte. Its two links (to the guide's sections "Sonar's analyzers" and "Project structure") are checked by task 4.5.
- **2.4** `openspec/config.yaml`: line 1 (header comment) and line 10 (the context's constitution line) name 1.3.1, and line 18, the quality-gates line, holds design D2's text, copied by a scratch script that first checked the old line and kept its text from "coverage ratchet" on. `git diff --stat 325489c` on the file shows three lines changed, in hunks at lines 1, 10 and 18. `openspec instructions proposal --change adopt-standard-1-3-1 --json` returns a context that names v1.3.1 and the new gates (Biome, C5.8, static security analysis), and no longer "gap 26" or "1.2.0". `openspec validate --all --strict` passes: 3 items, 0 failed. The file holds no CR byte.
- **2.5** `AGENTS.md`, section 8, holds the bullet "Editor diagnostics" of design D2 at line 80, between "MCP servers, plugins and connectors" and "Recorded exceptions". A scratch script copied it from the design's quote, with the link written as a plain link. `git diff --stat 325489c` on the file shows one insertion and no deletion. The file holds no CR byte, and its new link is checked by task 4.5.
