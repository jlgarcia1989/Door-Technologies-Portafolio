# Design

## Context

See proposal.md, "Why". The facts that shape the approach:

- **The standard's diff:** between `v1.2.0` and `v1.3.1` the standard changes 15 files. The project adapts or mirrors these sources:
  - `constitution.md` (header rows, C3.5, C5.8) → `docs/constitution.md`;
  - `templates/tasks-mandatory-steps.md` (Step N+1b, item 3) → `docs/standards/openspec-tasks-mandatory-steps.md`;
  - `stack-profiles.md` (section 10 rewritten, the analyzer cells, gaps 26 to 29), `configuration.md` (sections 1 and 8) and `methodology.md` (step 5) → the development guide's stack profile and Sonar section;
  - `templates/ci-skeleton.yml` (the step `licences`, the placeholder check) → the CI workflow that `ci-pipeline` writes;
  - `project-structure.md` (section 7, the folder `scripts/quality/licences/`) → the change that adds the check.

  The other templates that the project takes are unchanged: `project-instructions.md` (`AGENTS.md`), `claude-settings.json`, `pre-push`, `openspec-config.yaml`, the registries, and `dependabot.yml` and `pull-request-template.md`, which `ci-pipeline` takes. The agents and the skills are unchanged too, and so is section 1 of `stack-profiles.md`, the trace tags.
- **What was already a rule under 1.2.0:** three gates of the stack profiles that no change of this project planned, and that the development guide did not list:
  - static security analysis, in section 2.2 (Semgrep CE or Opengrep, or Sonar's security rules). Between the tags only its wording changed, to "SonarQube Cloud's security rules (section 10.3)". The review before code found it (D8);
  - the formatter and the API contract, in the gate map of section 2: "Prettier (or the linter's formatter)" and "OpenAPI document (`api-spec.yml`) checked against the code", the same at both tags. The review after code found them (D3, D6, D8).
- **This branch** starts at `325489c`, the tip of `feat/adopt-standard-1-2-0` (pull request #4). That pull request waits for the owner, and its base waits on #2 and #1. `feat/ci-pipeline` (#3) already took #4 with plain merges and targets it.
- **The pins below this branch:** `fix/cleanup-unused-files` (#2) follows 1.1.0, and `feat/adopt-standard-1-2-0` (#4) and `feat/ci-pipeline` (#3) follow 1.2.0. The local copy is now at 1.3.1 (D9).
- **This repository and Sonar:**
  - `package.json` and `package-lock.json`, its only package files, name no Sonar package. No tracked file outside `docs/` and `openspec/` mentions Sonar, except the bullet that this change adds to `AGENTS.md`, section 8, and none contains `NOSONAR`;
  - no `.github/`, `.vscode/` or `.nvmrc` is tracked on this branch;
  - the owner's VS Code window, which Claude Code connects to, runs SonarQube for IDE. Its diagnostics reached the agent on 2026-12-23, after edits of report scripts and of a scratch script, and the development guide and the records of `adopt-standard-1-2-0` listed some of their rule keys (D3).
- **The product's size:** its tracked JavaScript, HTML and CSS outside tests and `openspec/` is 27 files and 3,878 physical lines, counted on 2026-12-23. That is an upper bound of what SonarQube Cloud would count, far below the Free plan's cap of 50,000 lines of private code (D8).
- **Code that no linter reads:** `cv-print.html` holds an inline module (lines 163 to 311), owned by `fix-cv-generation`, and `proyectos.html` an inline script (lines 429 to 441), owned by `content-and-accessibility-fixes`. ESLint and Biome read script files, not HTML (D6).
- **Docs only:** no page, module, style, server line, package, setting or hook changes. Nothing here touches Airtable, EmailJS or Render.

## Goals / Non-Goals

**Goals:**
- Every file the project takes from the standard says 1.3.1, and every rule of 1.3.0 and 1.3.1 is applied, or listed as a gap with the change that closes it and the owner's decision.
- The owner's part on SonarQube for IDE is asked first, and stated where the owner and the agents read it, with a place to record its date.
- The changes that inherit work from 1.3.x (`ci-pipeline`, `lint-and-complexity-gates`, and the proposed `analyzer-licence-check`, `static-security-analysis` and `api-contract-check`) know exactly what they take.

**Non-Goals:**
- Writing the analyzer licence check, installing a linter or a security analyzer, or connecting SonarQube Cloud.
- Changing the CI workflow, which `ci-pipeline` writes on its own branch.
- Changing the editor: only the owner does.

## Decisions

### D1. A change of its own, stacked on #4

`feat/adopt-standard-1-3-1` starts at `325489c` and its pull request targets `feat/adopt-standard-1-2-0`. After it is opened, `feat/ci-pipeline` takes this branch with a plain merge and its pull request (#3) is retargeted here, as it was for #4. The merge order becomes #1, #2, #4, this pull request, then #3. Each child is retargeted to `main` before its parent merges, as constitution 6.5 asks, and takes `main` through the guarded merge of the development guide after its parent's squash merge, never a rebase. The owner's part is that of `adopt-standard-1-2-0`'s design D1, with that retarget added: before merging a parent, its head holds `main`'s tip and its child targets `main`, retargeted by the agent through the API when the owner asks, or by the owner in GitHub; until a child's guarded merge is pushed, GitHub's "Update branch", "Resolve conflicts" and "Squash and merge" stay unused on that child. The guide's section on the guarded merge says so, and so does its open question on the owner's part (task 3.10).

Alternatives:
- **Retarget each child after its parent merges,** as GitHub does when the parent's branch is deleted, and as `ci-pipeline`'s plan says today. Rejected: constitution 6.5 asks for the retarget before, and a departure would need the owner's dated exception (D7 updates that plan).
- **Fold 1.3.1 into `adopt-standard-1-2-0`.** Rejected: that change is applied and waits for the owner's answers on its own plan. Article 9 makes each move a reviewed change, and the change's name, branch and pull request say 1.2.0.
- **Start from `main`.** Rejected: the files this change edits (the manifest, the gap table, the constitution copy at 1.2.0) exist only on #4's branch.
- **Wait until #4 merges.** Rejected: the owner asked for the move now, and `ci-pipeline` needs 1.3.1 before it writes its workflow.

### D2. The version pin and the adapted copies

- **`project-structure.json`:** `standard` becomes `1.3.1`. The field is not an app, package, mapping or exception, so the manifest's approval is not renewed by it (the standard's `project-structure.md`, section 9.1). The approval was still empty when this change set the version. The owner gave it on 2026-12-28.
- **`docs/constitution.md`:** the tag's text for the Version and Date rows, C3.5 and C5.8. The adaptation rules of `adopt-standard-1-2-0`'s design D2 stay: links to the standard's files are written as text ("the standard's `stack-profiles.md`"), the Project, Standard followed and Adapted rows, the opening paragraph and the "Project adaptation" section are the project's. The Standard followed row names tag `v1.3.1` and commit `5298ac5b7335e67a7a108d03a42830499002dcc5`. The "Project adaptation" section gains one bullet:

  > **Static analysis (Articles 3.5 and 5.8):** this project references none of the tools that C5.8 excludes. The open tools of the standard's `stack-profiles.md`, section 10.2, come with the change that adopts them, and the development guide's gap table lists each gate that waits for one, with the owner's decision. Agents read editor diagnostics only in a folder where the development guide records, with its date, the owner's confirmation that SonarQube for IDE is off; where the owner keeps it on in a folder that an agent works in, no agent ever reads that folder's diagnostics. Elsewhere agents read none, and a diagnostic of SonarQube for IDE that arrives anyway is neither used nor quoted (`AGENTS.md`, section 8).

  A diff against the tag's file then holds only adaptation lines, and each is listed in the report.
- **`docs/standards/openspec-tasks-mandatory-steps.md`:** item 3 of Step N+1b takes the template's 1.3.1 wording with this project's facts. The template's SonarQube Cloud sentence is copied as written: it applies only to the parts in the cloud's scope, so it asks nothing until a part is there.

  > 3. This project has no build step. The cognitive-complexity and other lint tools (Biome's cognitive-complexity rule, ESLint's core `complexity` and eslint-plugin-regexp) come with `lint-and-complexity-gates`, and the analyzer licence check (`node scripts/quality/licences/check-licences.mjs`) with `analyzer-licence-check`. Until each lands, its gate is reported as missing, and the specialist audit checks by hand, in every file the change touches: every function against a cognitive complexity of 15, every regular expression for super-linear backtracking, and each item that the standard's `stack-profiles.md`, section 10.1, gives the licence check. Never Sonar's downloadable analyzers, SonarQube for IDE included (the standard's `stack-profiles.md`, section 10.1): agents read editor diagnostics only in a folder where the development guide records that SonarQube for IDE is off (`[development guide](development-guide.md#sonars-analyzers)`). SonarQube Cloud's gate and rule check on the pull request too, for the parts in its scope, unless the owner's dated exception sets a weekly cadence (the standard's `stack-profiles.md`, section 10.3, steps 7 and 12). Under a weekly cadence, or until the product has the rule check, the reviewer checks the gates that only the cloud measures in every file the change touches, pre-existing findings included. No part of this project is in SonarQube Cloud's scope yet (`[development guide](development-guide.md#project-structure)`, gap table).

  Item 1 also gains the static security analyzer, which C3.5 names beside the linters and the template's item 1 leaves out. So the gate has a step, and the developer agents, which point to Step N+1b, name a gate that it holds (D10):

  > 1. Linters at 0 errors and 0 warnings, and the static security analyzer at 0 findings, on every touched file (constitution C3.5). The analyzer comes with `static-security-analysis`, or with the change that connects SonarQube Cloud if the owner takes the gate from its security rules; until then it is reported as missing, and the `application-security` audit of item 6 holds it.

  The other items are unchanged: the template changed only item 3.
- **`openspec/config.yaml`:** the version in its header comment (line 1) and in its context (line 10), and the quality-gates line of its context (line 18), which becomes:

  > - Quality gates (stack profile in docs/standards/development-guide.md): ESLint at zero warnings with its core complexity rule and eslint-plugin-regexp, and cognitive complexity of 15 or less from Biome, which the change lint-and-complexity-gates adds; the analyzer licence check, which the change analyzer-licence-check adds; never Sonar's downloadable analyzers (constitution C5.8); static security analysis, whose tool the owner decides; a formatter, which lint-and-complexity-gates proposes; the API contract checked against the code, whose change the owner places; coverage ratchet and diff gates; trace check; the structure check of project-structure.json, which the change structure-check adds; npm audit; gitleaks; and one required CI aggregate check. None is installed yet: a gate whose tool is missing is reported as missing, never as passed.

  The text from "coverage ratchet" on is today's. The template is unchanged; the file must stay true.
- **`AGENTS.md`:** section 8 gains one bullet, because `CLAUDE.md` imports only `AGENTS.md`, and an agent that never opens the constitution must still meet the rule:

  > - **Editor diagnostics:** SonarQube for IDE runs Sonar's analyzers, whose licence excludes use with AI (constitution C5.8). It stays off in every editor and workspace whose diagnostics an agent can read, connected mode included. Where the owner keeps it on in a workspace that an agent works in, no agent ever reads that workspace's diagnostics: the owner alone checks its problems panel and never passes its findings to an agent. Agents read editor diagnostics only in a folder where the `[development guide](docs/standards/development-guide.md#sonars-analyzers)` records, with its date, that the extension is off. Elsewhere they read none: they never ask the editor for them, and in a session connected to the editor they edit no code file (JavaScript, HTML, CSS, a shell script or a CI workflow, scratch scripts included); documents are still edited there until the owner decides otherwise. At any time, a diagnostic of SonarQube for IDE that arrives anyway is neither used nor quoted: the agent stops editing in that session, records only that one arrived and after which file, and that folder's confirmation is void until the owner renews it.

Links inside these quotes are shown as code, because each is relative to the file that receives the text; the file gets the plain link.

Alternatives:
- **Copy the tag's constitution unchanged.** Rejected: the project's copy has always rewritten links as text, because the links point into a repository that is not here, and it carries the project's facts.
- **Rewrite the cloud sentence of item 3 for this project.** Rejected: the template's sentence is already conditional on the cloud's scope, so copying it keeps the copy close to the template and stays true the day a part is connected.
- **Leave `AGENTS.md` unchanged, since the template did not change.** Rejected: the rule binds every agent session now, and `AGENTS.md` is the file every session loads.

### D3. Sonar's analyzers: the licence rule in this repository

- **No transition.** The standard's transition (section 10.1, "A product that already uses them") applies to a product that loads the analyzers. This one loads none: the evidence is the search of the context, run again in the verification.
- **The development guide's section "Sonar's analyzers (gap 26)"** becomes "Sonar's analyzers". It states the rule, the evidence, the open tools, SonarQube for IDE (D4) and SonarQube Cloud (D8). Its anchor changes from `#sonars-analyzers-gap-26` to `#sonars-analyzers`; the two links to it move along.
- **The gap table:**
  - its first column, "Rule of 1.2.0", becomes "Rule of the standard", and its introduction speaks of the version in the manifest, so the table no longer goes stale with each version;
  - a fifth column, "Approved", holds the date on which the owner approved the row, or the change whose pull request asks for that approval ("Pending, `adopt-standard-1-2-0`" or "Pending, `adopt-standard-1-3-1`"). The introduction says so: `AGENTS.md`, section 8, records the approved rows as a dated exception, and the rows that the manifest's exceptions carry keep the manifest's approval. If #4's approval lands on its own branch first, the merge of #4 into this branch moves its date into the column of each row it covers;
  - the row "Cognitive complexity without a Sonar analyzer (gap 26)" goes. These rows come in, each pending in this pull request:

  | Rule of the standard | Check item | Change that closes it | Owner's decision |
  |---|---|---|---|
  | The static gates of C3.5: lint at zero with ESLint, its core `complexity` and eslint-plugin-regexp, and cognitive complexity of 15 or less with Biome (stack profiles, section 10.2) | None | `lint-and-complexity-gates` | The threshold of ESLint's `complexity`, and the candidates, among them ESLint's `no-new` and Biome's `correctness` and `suspicious` groups, with their licences read (D6) |
  | Every script reaches the linters (C3.5): the inline scripts of `cv-print.html` and `proyectos.html` | None | `fix-cv-generation` and `content-and-accessibility-fixes`, which move them into modules, or `lint-and-complexity-gates`, which lints them in place | Which of the two (D6) |
  | The analyzer licence check as a CI guard step (C5.8; `configuration.md`, sections 1 and 8; stack profiles, section 10.1) | None | `analyzer-licence-check`, proposed | Its place in the queue (D5) |
  | Static security analysis (stack profiles, section 2.2) | None | `static-security-analysis`, proposed, or the change that connects SonarQube Cloud if the owner takes the gate from its security rules | The tool, and the change's place in the queue (D8) |
  | SonarQube Cloud's Free plan for the parts that fit under its cap, with its rule check (`configuration.md`, section 8; stack profiles, section 10.3) | None | A change of its own, if the owner connects it | Whether to connect it; a "no" is a standing exception in `AGENTS.md`, section 8 (D8) |
  | A formatter (stack profiles, section 2: Prettier, or the linter's formatter) | None | `lint-and-complexity-gates` | The tool, with its licence read, and whether that change reformats the existing code (D6) |
  | The API contract: `docs/reference/api-spec.yml` checked against the code, with OpenAPI lint and fuzzing (stack profiles, sections 2 and 2.2) | None | `api-contract-check`, proposed | Its place in the queue, and its tools with their licences read (D8) |

- **The stack profile** names the open tools of section 10.2 for JavaScript linted with ESLint, the licence check with its path, static security analysis, and SonarQube Cloud as an open decision. The lint row also names D6's candidates, ESLint's `no-new` and Biome's `correctness` and `suspicious` groups, with the standard's "verify" on the groups under `preset: none`. The licence check's row, like the Sonar section, says that CI's step warns once `ci-pipeline` adds it: no CI exists yet. The cognitive-complexity row no longer waits for SonarQube Cloud. Three rows come in for the rest of the gate map: the formatter (D6), the API contract with OpenAPI lint and fuzzing (D8), and load (k6 with a Service Object Model), which is later, because it runs only against a QA API (the standard's `qa-standard.md`, section 9), and none exists. A fourth row gives the structure check, which the gap table and `openspec/config.yaml` already list as a gate, to `structure-check`. A short list after the table gives the gates of the map that do not apply, each with its reason: integration on a real database engine, migrations, the container image scan, OSV-Scanner and mobile binary security. A paragraph after the list places the rest of the Node.js column: its TypeScript tools, typescript-eslint and `tsc --noEmit`, have no TypeScript to check, and its rows of formats go with the checks they feed (coverage as LCOV from `ci-pipeline`, the test results of the trace check's release mode with the release gate, and Sonar's coverage parameter with SonarQube Cloud).
- **The OpenSpec pin** adds C5.8's licence reading: at a major version, or when the release notes or the registry show a licence change, its licence file is read again.
- **Sonar's output leaves the documents.** C5.8 says nobody passes an excluded tool's output to an agent, and section 10.1 says an agent that receives it uses it. Lists of the rule keys that the editor sent on 2026-12-23 sit in documents that agents read, all of them on #4's branch: the development guide (line 154), `adopt-standard-1-2-0`'s `design.md` (line 281) and its verification report (lines 239, 280, 341 and 378).
  - **Where:** on `feat/adopt-standard-1-2-0` itself, so that the keys never reach `main` if #4 merges first. That change is applied and not archived, so this is a request after apply (`AGENTS.md`, section 7): its tasks gain the step first, then each list of keys goes, and its verification check runs again. The commit is pushed to #4, and this branch takes it with a plain merge before the guide's Sonar section is rewritten here, so the two edits do not meet in a conflict. `feat/ci-pipeline` takes it with this branch (task 5.3).
  - **What stays:** each sentence keeps its facts: diagnostics with Sonar rule keys arrived, after which file, and nothing was done because of them.
  - **Git history keeps the keys,** in commits already pushed to this public repository, and no history is rewritten. No agent reads those commits' diffs to recover them.
  - **The reading rule.** Two commits touch the keys in the three files (the guide, `adopt-standard-1-2-0`'s `design.md` and its report): `9241d46`, which added them, and `ce186c5`, which removed them. So no agent prints a diff, log, show or blame of those files that spans either commit, reads them at a commit between the two, or reads their copies on `feat/ci-pipeline` before task 5.3 brings the redaction. This pull request is reviewed over `ce186c5...HEAD`, never from `325489c`, because the lines that `ce186c5` deletes are the lists. A search for prefixed keys prints counts or `file:line` only, and a view of `ce186c5` that a task needs goes through a filter that masks every prefixed key.
  - **The wider search:** any language-prefixed rule id (`[A-Za-z]+:S` and digits), any bare `S` and three to five digits, `NOSONAR` and `sonarlint`, over every branch of the stack, the prefixed form counted only. Each match is sorted in the report as one of three kinds:
    1. a list of the editor's diagnostics: deleted;
    2. a rule name in a dated record or a design argument, or a term of the standard. It stays. These are `S3776` in the records of `adopt-standard-1-2-0`, where it names the cloud's rule that 1.2.0 planned, and `S1848` in the records of `cleanup-unused-files`, written on 2026-12-22 to argue a design before any code edit of that change and before the first arrival of diagnostics that the records note, and where #4's report quotes it (line 362);
    3. living text that gives a gate to a Sonar rule: it changes with this change's content. These are `S3776` in the guide and in `openspec/config.yaml`, and `S1848` in the frontend standards.

Alternatives:
- **Keep the rule keys in the dated records.** Rejected: they are the analyzer's output, and the records are read by agents; the facts they support survive without them.
- **Delete the keys from this branch only.** Rejected: if #4 merged first, they would reach `main`.
- **Keep the gap 26 row until SonarQube Cloud is connected.** Rejected: 1.3.0 gives cognitive complexity to Biome. Waiting for the cloud would keep a gate without a holder for no reason.
- **Approve the new rows with #4's table.** Rejected: #4's pull request shows the owner 1.2.0's rows; the rows of 1.3.1 are reviewed where their reasons are.

### D4. SonarQube for IDE: the owner's part, asked first

- **First:** task 0.5 asks the owner before any other task of this change: in the chat, which asked it on 2026-12-23, and at the top of the pull request. 1.3.1 gives the owner two ways for each workspace whose diagnostics an agent can read, and the plan recommends the first:
  1. **Turn it off for that workspace:** in VS Code's Extensions view, the gear of SonarQube for IDE, Disable (Workspace), then Developer: Reload Window. The extension stays available in workspaces that no agent reads.
  2. **Keep it on there, and no agent ever reads that workspace's editor diagnostics.** The owner alone checks its problems panel and never passes its findings to an agent. Claude Code's VS Code connection sends the editor's diagnostics to the session, so under this way agents work only in sessions that are not connected to that window.
- **The scope** is the standard's: every editor and workspace whose diagnostics an agent can read, connected mode included. Here that is each folder opened in a VS Code window that Claude Code connects to: the repository's folder, and any worktree or other clone opened that way. VS Code keeps the setting per workspace, so a renamed or new folder is not covered until the owner confirms it too; the planned rename of the folder to `DoorPortafolio` is such a case.
- **The confirmation** names the way, each folder, the date and where it was given. The development guide's Sonar section records it, and its list of folders is what the rule below reads. The owner confirmed way 1 for the folder `portafolio-online` on 2026-12-24, in the chat.
- **The standing rule** (`AGENTS.md`, section 8, quoted in D2) holds before and after the confirmation:
  - agents read editor diagnostics only in a folder that the guide lists as confirmed off;
  - elsewhere they read none. They never ask the editor for diagnostics, and in a session connected to the editor they edit no code file: JavaScript, HTML, CSS, a shell script or a CI workflow, scratch scripts included. Documents (Markdown, JSON, and YAML that holds no code) are still edited in such a session until the owner decides otherwise. That is a residual risk, asked in task 0.5: the diagnostics of 2026-12-23 arrived after edits of scripts, none has arrived after a document edit, and Claude Code's documentation does not say when the connection attaches them;
  - at any time, a diagnostic of SonarQube for IDE that arrives anyway is neither used nor quoted. The agent stops editing in that session, records only that one arrived and after which file, and that folder's confirmation is void until the owner renews it.
- **The tools that fetch diagnostics:** the editor connection offers one in each client, `mcp__ide__getDiagnostics` in the command line's IDE integration and `mcp__claude-vscode__getDiagnostics` in the VS Code extension. Agents never call either. A deny rule on each name in `.claude/settings.json` enforces it for Claude Code: the owner approved it on 2026-12-25, in the chat, and task 4.8 adds both. The rules block the request for diagnostics, not the diagnostics that the connection may attach by itself, so the standing rule above still holds.
- **After the confirmation:** in a folder confirmed off, the problems panel is part of the gate again (C3.5), without the tools that C5.8 excludes. In a folder where the owner keeps the extension on, it never is for an agent: the owner checks it.
- **This change** edits Markdown, JSON and one YAML configuration file (`openspec/config.yaml`), in a session connected to the editor. `ci-pipeline`'s tasks that write code, from its task 4.1 on, and every later code change wait for a session that the rule allows: a folder confirmed off, or a session not connected to the editor.

Alternatives:
- **Uninstall the extension.** Rejected: 1.3.1 says it is not needed, and the owner may keep it elsewhere.
- **Keep working on code until the owner acts, without using what arrives.** Rejected: 1.3.1 counts receiving the diagnostics as using them, even when the agent only drops them.
- **Stop all work until the owner acts.** Rejected: documents can move without code edits, and the owner asked for the move now.
- **Edit no file at all in a connected session** (the review after code, `application-security`, finding 2). Not taken by the agent alone, for the reasons of the residual risk above; the owner decides it in task 0.5, and editing stops as soon as the owner says so.

### D5. The analyzer licence check: a change of its own

A new change, `analyzer-licence-check`, writes `scripts/quality/licences/check-licences.mjs` with its tests in `check-licences.test.mjs`. That is the folder of the standard's `project-structure.md`, section 7, and a name that matches `check-structure.mjs`. The change wires the check into CI, deleting the warning block of the step `licences` (D7), and into the task steps. Its constraints:
- **Node's standard library only,** so it runs in the `changes` job without an install (`project-structure.md`, section 7).
- **What it reads,** as section 10.1 lists it for this stack. Each failure names the file and the package or the rule:
  - every tracked `package.json` and lockfile, and the Dependabot configuration, for `eslint-plugin-sonarjs`, `SonarAnalyzer.*` and any tool that a legal review puts under the rule;
  - rules turned off without their reason in the rules files that take comments, as `lint-and-complexity-gates` adds them (the ESLint configuration, `biome.jsonc`). A rule counts as off at any severity that cannot fail the gate: `off` or `0` in ESLint; `off` or `info` in Biome, and `on` for a rule whose default severity is information *(verify)*. The reason is a comment on the rule's line, or directly above the rule or above the run of turned-off rules it belongs to;
  - inline suppressions without their reason: ESLint's `-- reason`, Biome's explanation after `biome-ignore`. Generated code is exempt; this repository has none;
  - a versioned editor file that turns SonarQube for IDE on: a recommendation of it in `.vscode/extensions.json`, or a `sonarlint.*` setting *(the standard asks to verify the extension's identifier and its settings prefix)*;
  - `NOSONAR` in tracked source; a cognitive-complexity rule set, in an override too, to a severity that cannot fail or to a threshold above 15; and a Sonar rule named in a rules file. The generated-code markers of section 10.1 are .NET's and do not apply here;
  - the ratchet of held cognitive-complexity functions, against the list kept next to the check (each entry with its file, its function and its reason). It fails on a suppression of the rule that is not on the list, on a list that grows, and on a held suppression still in a file that the change modifies, compared with its base.
- **The ESLint configuration is read as text:** with the standard library only, the check never runs ESLint to resolve it. So its rule entries are literal, and a severity or an option that is computed, imported or spread fails the check, which names the file; a test proves it.
- **The base commit and the check's inputs.** A step's `env` reaches no other step, and the skeleton gives `EVENT_NAME`, `PR_BASE_SHA` and `PUSH_BEFORE_SHA` to its `filter` step only (lines 66 to 74); its step `licences` has none (lines 119 to 128). So the step `licences` gets the same three values in its own `env`, an adaptation of the skeleton's step that D7 records. The check compares from the merge base of the event's base commit and `HEAD`, as `ci-pipeline`'s job selection and diff coverage do (its design, lines 163 and 238), so a commit of the base branch that the branch has not merged never counts as the change's own. The event's base commit:
  - on a pull request, `PR_BASE_SHA`;
  - on a push to `main`, `PUSH_BEFORE_SHA`;
  - on a manual dispatch, `origin/main`, as on a local run. On `main` that leaves nothing to compare. On a branch whose pull request targets `main`, the only kind on which `ci-required` is required, it is that pull request's base, so a dispatch runs the same comparisons as the pull request's run instead of skipping them;
  - locally, `origin/main` unless `--base` names another. A stacked branch passes its parent's branch, `--base origin/<parent>`, and the change that adds the check says so in item 3 of Step N+1b. A branch's upstream is not a base: it is the same branch on the remote.

  The check fails closed. In CI (`GITHUB_ACTIONS` is `true`), a base that is empty, all zeros or missing from the clone fails with a message that names the event and the value, and so does an event that the check does not know. One module computes the base for `ci-pipeline`'s job selection and diff gates and for this check (one canonical implementation per rule, `AGENTS.md`, section 1): `ci-pipeline` writes it (D7), and the check imports it. The `changes` job keeps `fetch-depth: 0` (D7). The tests cover each event, the stacked base, an unknown event and a missing base commit.
- **Its tests also cover** what a reader of configuration files can miss:
  - a package under an npm alias (`npm:eslint-plugin-sonarjs@…`), and a lockfile entry whose `name` differs from its key;
  - a preset or an `extends` that turns rules off, so only the presets that the owner approved, named in the check, pass;
  - an ESLint `ignores` entry or a Biome file ignore over tracked source, which this plan treats as rules turned off for those files, so it states its reason;
  - a `*.code-workspace` or `devcontainer.json` file that recommends SonarQube for IDE or sets a `sonarlint.*` setting *(verify, as for `.vscode/`)*.
- **Its CI evidence** includes a negative control that depends on the base, run on a real pull request: a temporary commit grows the held list, and `ci-required` turns red because of the check.
- **Node.js** from `.nvmrc`, which `ci-pipeline` adds, like every other check of the `changes` job.

**Its place in the queue,** which the owner decides: after `fix-cv-generation`, and before `static-security-analysis` and `lint-and-complexity-gates`. With both proposed changes in it, the queue after `ci-pipeline` reads `secure-airtable-proxy`, `harden-contact-email`, `contact-data-consent`, `fix-cv-generation`, `analyzer-licence-check`, `static-security-analysis`, `lint-and-complexity-gates`, `content-and-accessibility-fixes`, `light-theme-and-tokens`; the other proposed changes (`structure-check`, `move-site-to-apps-landing`, `move-link-script-to-scripts-dev`, `legacy-documents` and `api-contract-check`) wait for the owner's places. The four changes before it fix defects of the live site in its security and its personal data, so they come first. It comes before the security analyzer and the linters, so that each tool's configuration is born under the check. Until it lands, CI's step warns once `ci-pipeline` adds it, the gap table lists it, and the specialist audit checks its items by hand (D2).

Alternatives:
- **Add the check to `ci-pipeline`.** Rejected: that change already holds 48 tasks, and half of the check reads lint configuration that does not exist before `lint-and-complexity-gates`.
- **Add it to `lint-and-complexity-gates`.** Rejected: a guard that keeps that change's configuration honest should exist before it, and two small changes review better than one large one (C2.1).
- **No check.** Rejected: the standard's `configuration.md`, section 1, makes it an enforced rule.

### D6. `lint-and-complexity-gates` under 1.3.1

The change keeps its place and its name. Its plan follows section 10.2 for JavaScript linted with ESLint, in the section's order:
1. **The candidates,** each approved by the owner with its licence read in the licence file inside the package, not only in the registry's metadata (C5.8):
   - ESLint with `--max-warnings 0`, its recommended rules, its core `complexity` rule, at a threshold the owner sets at adoption and the development guide records, and its core `no-new` rule, which the recommended set leaves out and the frontend standards' known gap of `js/main.js` needs;
   - eslint-plugin-regexp with its `recommended` config. Version 3.x needs ESLint 9.38 or later and Node.js 20.19, 22.13 or 24 and later; 2.x supports ESLint 8.44 or later, with flat config from 2.3.0. The major follows the Node.js version of `.nvmrc`, which `ci-pipeline` adds, and the ESLint version chosen;
   - Biome with `linter.rules.preset` set to `none`, `noExcessiveCognitiveComplexity` at level `error` with `maxAllowedComplexity` 15, `biome lint --error-on-warnings`, formatter and assist off, and the Biome rules that ESLint already enforces turned off with their reasons in `biome.jsonc`, so that each check has one owner;
   - the recommended rules of Biome's `correctness` and `suspicious` groups. Section 10.2 adds them where sonarjs was the project's bug-pattern net, and this project's plan gave sonarjs that role after the owner named SonarJS on 2026-12-22 (`adopt-standard-1-2-0`, design D9). Whether a group's `recommended` field turns it on under `preset: none` is marked "verify" in the standard, so a planted finding proves it;
   - Prettier, the formatter of the gate map's Node.js column, because Biome's formatter stays off (section 10.2). The owner also decides whether the change reformats the existing code;
   - knip stays.
2. **Measure first,** in a throwaway copy, every rule and threshold over the whole codebase.
3. **Decide every rule:** keep it and fix every finding, tests first where a fix could change behavior, or leave it off with its reason. A function over 15 is refactored or held by the ratchet of C3.5.
4. **Prove each gate fails,** with a planted finding on a scratch branch (the standard's `stack-profiles.md`, section 6, step 3).
5. **Pin each tool,** then delete the trial's downloads and folders.

**In CI,** the lint job needs the development packages, unlike `ci-pipeline`'s `landing` job, which installs with `--omit=dev --ignore-scripts` (its design, line 217). It installs them with `npm ci --ignore-scripts`: Puppeteer is a development package too, and its install script downloads a browser.

**The inline scripts:** ESLint and Biome read script files, so the inline scripts of `cv-print.html` and `proyectos.html` would escape every lint gate. Two ways close the gap, and the owner chooses:
- **Move them into modules in `js/`** (recommended): the frontend standards already forbid inline scripts in new code, and the standard's gap 29 moves the logic of files that the tools cannot read into script modules. `fix-cv-generation` moves the CV page's module, and `content-and-accessibility-fixes` the slider's script.
- **Lint them in place,** with a plugin that `lint-and-complexity-gates` measures and the owner approves with its licence read.

Until one way lands, the reviewer checks every function and regular expression of those scripts when a change touches them (C3.5).

The base standards name the linters and the static security analyzer instead of "its Sonar rules", and they state C5.8 whole: no tool whose licence excludes use with AI runs, and nobody passes its output to an agent. The frontend standards' known gap on `js/main.js` names ESLint's core rule `no-new`, which reports a bare `new X()` statement, instead of a Sonar rule.

Alternatives:
- **eslint-plugin-sonarjs.** Excluded by C5.8.
- **oxlint instead of ESLint.** Not proposed: the plan already names ESLint, and section 10.2 says oxlint has no rule against super-linear backtracking (gap 28).
- **Leave Biome's groups out.** Rejected: the plan gave sonarjs the bug-pattern role, the case for which section 10.2 adds them. Each rule is still measured, then kept or left off with its reason.
- **Biome's formatter instead of Prettier.** Rejected: section 10.2 turns it off where ESLint lints.

### D7. What `ci-pipeline` inherits

After the merge, `ci-pipeline` updates its own plan before its next task (C2.5), on its branch:
- **The step `licences`** in the `changes` job (`Analyzer licences`, `continue-on-error: true`), after the structure step:
  - its own `env` holds `EVENT_NAME`, `PR_BASE_SHA` and `PUSH_BEFORE_SHA`, as the `filter` step's does, because the check's base needs them (D5). The skeleton's step has none, so this is an adaptation of the skeleton, which its design records with that reason; the values are SHAs and the event name, as its hygiene rule allows (its design, line 237);
  - while `scripts/quality/licences/check-licences.mjs` is missing, it prints the skeleton's warning and exits 0;
  - otherwise it runs `node --test scripts/quality/licences/check-licences.test.mjs`, then the check.

  Its outcome is the job output `licences`.
- **In `ci-required`,** `LICENCES_OUTCOME` from that output, and an error when it is not `success`.
- **The full history:** the `changes` job keeps `fetch-depth: 0` (the skeleton's line 59), which the check's base needs (D5). Its task 11.1 verifies it, with the step's `env`.
- **One module for the base commit,** in `scripts/ci/` with its tests: the base of D5, the merge base of the event's base commit and `HEAD`, failing closed in CI. Its job selection and its diff gates use it, and the licence check imports it. Its diff gates are defined on a pull request (its design, lines 162 to 165); on a manual dispatch they take `origin/main` as the base, as D5 does, so that a dispatch never skips a gate that a pull request runs. On a stacked branch that base also counts the parents' commits, so there a dispatch's result can differ from its pull request's; `ci-required` is required only on pull requests into `main`, whose base a dispatch shares.
- **The negative control** of its task 11.7 adds one case: a temporary commit plants a licence test that passes and a licence check that prints the event name and the base commit it received, then exits 1. So `ci-required` turns red because of the check, not of a missing or failing test, and the log shows that the step's `env` reaches it. For this case and for the failing test of task 11.7, the reverting commit is pushed only after the planted run has completed, because a newer commit cancels the run in progress (the skeleton's `cancel-in-progress: true`), and the verification report records `ci-required`'s error line with the run's link.
- **The placeholder check** of the 1.3.1 skeleton's header: `grep -nE '^[^#]*[^$]\{\{|#[[:space:]]*v\{\{' .github/workflows/ci.yml` exits 1 and prints nothing. Exit 1 is the "no match" of `grep`; an error exits 2.
- **The skeleton's comments** on a SonarQube Cloud analysis job and its scope guard stay out while the cloud is not connected (D8).
- **Licences read in the licence file (C5.8),** never the release's metadata alone:
  - for gitleaks and actionlint, the licence file inside the release archive at the pinned version. Nothing is downloaded to the development machine before the owner answers its question 5 (its design, lines 341 and 342; its tasks, line 29). So in CI, after the checksum passes, the download script prints the name and SHA-256 of each licence file in the archive, and the agent compares each hash with the licence file of the tool's repository at the release's tag, read through GitHub's API. Where an archive holds no licence file, the repository's file is the one read. Only the binary is written to disk;
  - for each action, the licence file at its pinned commit (its design, line 243; its tasks, line 155).
- **The stacked merge:** #3's parent becomes this pull request, and the merge order becomes #1, #2, #4, this pull request, then #3. Each child is retargeted to `main` before its parent merges, as D1 says, by the agent through the API when the owner asks, or by the owner in GitHub; its plan no longer waits for GitHub to retarget it after the parent's branch is deleted.
- **The required check is strict:** its D12 and its task 18.4 also turn on "Require branches to be up to date before merging", so `ci-required` must have passed on a head that holds `main`'s tip. Its pull request asks the owner with the other repository settings. A run on the pull request's `edited` activity, filtered to a change of base, is an option that its plan weighs: without it, a retarget alone starts no run (D8).
- **Step N+1b's new wording** in its tasks. Its proposal, design and tasks stop naming SonarJS: linting goes to `lint-and-complexity-gates`, and the licence check to `analyzer-licence-check`.
- **The places to update,** in its files at `f409ac2`:
  - `proposal.md`: line 42 (the guard steps), line 96 (linting without SonarJS), line 113 (row 3.5, with the panel rule of D4), line 118 (row 5.8, the licence file) and line 119 (row 6.1–6.5: the new parent, the merge order and the retarget);
  - `design.md`: lines 25 to 32 (the Goals gain the step `licences`) and line 38 (the Non-goals gain the licence check itself), lines 162 to 165 and 238 (the base module, and a dispatch's base), lines 214 and 215 (the guard steps), line 221 (what `ci-required` fails on), line 237 (the step's `env`), line 243 (each action's licence file), lines 319, 323 and 325 (the tools' licences, what is extracted from each archive, and the licences "confirmed at implementation"), line 354 (the static-gates line of the pull-request template, with the licence check), line 356 (the strict required check) and lines 413 to 417 (the Migration Plan: the new parent, the merge order and the retarget);
  - `tasks.md`: line 155 (task 11.1, each action's licence file), line 156 (its checks gain `fetch-depth: 0` and the step's `env`), line 157 (the step `licences` beside the structure step), line 158 (the new placeholder check), line 163 (task 11.3, the licence file), line 170 (task 11.5, the template), line 177 (task 11.7, the negative control and the order of its reverts), line 190 (the static gates reported as missing), line 215 (task 17.3, the infrastructure notes name the step `licences` and the strict check), line 230 (task 18.3, the new parent and the retarget) and line 237 (task 18.4, the strict check).
- **Its tasks that edit code,** from its task 4.1 on, run only in a session that the rule of D4 allows: a folder confirmed off, or a session not connected to the editor.

Alternative: **write the CI step in this change.** Rejected: the workflow does not exist on this branch; it is `ci-pipeline`'s deliverable.

### D8. Gates without a holder: SonarQube Cloud, static security analysis and the API contract

- **SonarQube Cloud.** The standard's `configuration.md`, section 8, uses its Free plan for the parts that fit under the cap, with the rule check, set up by the sixteen steps of `stack-profiles.md`, section 10.3: the legal and privacy review before the first upload, an organization made by hand, a pull-request analysis job in the aggregate's `needs`, the scope guard as that job's first step, and the rule check. This whole product fits (Context). So leaving it unconnected is not neutral, and the plan records it as a gap row with the owner's decision:
  - **What the open tools hold here:** cognitive complexity (Biome) and unsafe regular expressions (eslint-plugin-regexp).
  - **What only the cloud would add:** Sonar way as a second gate (section 10.3, step 14): ratings of A, reviewed hotspots, at least 80 % coverage of new code and at most 3 % duplication. It would also be one of the two tools of the static security gate.
  - **What connecting needs:** the owner's account and organization, and the legal review of step 3. Sonar may train on the analyzed code, and the code sent must hold no personal data. This repository's pages carry the owner's own identifiers, so they would need excluding.
  - **This repository is public** (`AGENTS.md`, section 8). The cap counts private code, and a public project's results are visible to anyone *(verify)*. They would list the live site's weaknesses, so the project would be private, and this product fits under the cap.
  - **The stack of pull requests:** the Free plan analyzes `main` and the pull requests into `main` only, which the standard handles by having pull requests target `main` (gap 22). This project stacks its pull requests, so only the one that targets `main` would be analyzed, and each other one only once it targets `main` and a new commit is pushed. A retarget is the pull request's `edited` activity, which the default activity types of a `pull_request` trigger leave out, so it starts no run.
  - **What the change that connects it inherits:**
    - the analysis job prints counts, the gate's status and a link only, because the logs of a public repository are public;
    - on a pull request into `main`, a missing token fails the job instead of skipping it;
    - the job runs only when the pull request's base (`github.base_ref`) is `main`, and is skipped otherwise. The skeleton's aggregate lets a job be skipped only because its application did not change (lines 167 and 168), so that change records this second reason in the aggregate.
  - **The decision:** the owner decides whether to connect it, and the date goes into the gap table and the development guide. Connecting it is a planned change of its own. Not connecting it leaves a rule of the standard unapplied for good, so a "no" is a standing exception, recorded with its date in `AGENTS.md`, section 8 (constitution, Article 9), and its row then names no change.
- **Static security analysis** (the standard's `stack-profiles.md`, section 2.2) was already a rule under 1.2.0, and no change of this project planned it.
  - **Its tools:** Semgrep CE or Opengrep with the Semgrep registry rules, read at run time and never copied into this public repository, because the Semgrep Rules License allows internal use only; or SonarQube Cloud's security rules, if the owner connects it.
  - **The proposal:** a change of its own, `static-security-analysis`, proposed right after `analyzer-licence-check` (D5), with its tool and its place decided by the owner; the change that connects SonarQube Cloud closes the row instead if the owner takes the gate from the cloud.
  - **What that change inherits from the public repository:**
    - the logs and artifacts of GitHub Actions on a public repository are public, so the job prints no finding and no rule message to the log, and its results reach only the owner *(that change confirms where)*;
    - the registry's rules are fetched at run time and the run sends no metrics *(verify that the registry rules run with metrics off)*;
    - the run names its rule sets explicitly, never `--config auto`, which needs metrics on *(verify)*, and the verification report records the rule sets' names and the number of rules run;
    - the check of D5 extends to the analyzer's suppressions: a `nosemgrep` comment states its reason, and so does each entry of its ignore file.
  - **CodeQL:** code scanning is free on a public repository. The standard names it only as paid on a private one, and not as a tool of this gate, so using it here would need an amendment to the standard's stack profiles, with its licence read (C5.8). On a public repository its alerts may be visible beyond the owner *(verify)*, which the amendment would weigh as D8 weighs the cloud's results. The owner decides whether to propose one.
  - **Until then:** the `application-security` audit of every change (Step N+1b, item 6) holds it, and the gap table lists it.
- **The API contract** (the gate map: "OpenAPI document (`api-spec.yml`) checked against the code") was a rule under 1.2.0 too, and no change planned it. `docs/reference/api-spec.yml` exists, and nothing checks it against `server.js`. The cross-stack tools add OpenAPI lint and fuzzing: Spectral and Schemathesis, each marked "verify".
  - **The proposal:** a change of its own, `api-contract-check`, whose tools the owner approves with their licences read, and whose place the owner decides. Its fuzzing runs only through `ci-pipeline`'s test harness, which starts the local server outside the repository with Airtable and EmailJS replaced at the HTTP boundary, never against production (`AGENTS.md`, section 8). Schemathesis runs on Python, so that change pins Python's version and the tool's, each approved by the owner.
  - **Until then:** the reviewer of a change that touches a route checks `api-spec.yml` against it, and the gap table lists it.

Alternatives:
- **Plan the cloud's connection now.** Rejected: it needs the owner's account, organization and legal review.
- **Add the security analyzer to `ci-pipeline`.** Rejected: that change already holds 48 tasks, and the tool depends on the owner's decision on the cloud.
- **Check the API contract in `secure-airtable-proxy`.** Rejected: that change fixes a live defect and stays small, and the contract covers every route.
- **Record nothing until the owner decides.** Rejected: a gate is never dropped silently (`stack-profiles.md`, section 11).

### D9. The local copy

`.door-standard/` was refreshed on 2026-12-23 with the development guide's procedure:
- the annotated tag `v1.3.1` (tag object `e6a8d58a42ff842baced82c29994930818f82cf1`) points to commit `5298ac5b7335e67a7a108d03a42830499002dcc5`;
- its recursive tree (not truncated) lists 59 blobs. Each was read by its hash through GitHub's API with curl, and its git blob hash was checked: 59 of 59, no file missing or extra;
- the old folder was replaced and checked again in place, and `git check-ignore` confirms it is ignored.

The development guide records version 1.3.1, the tag, the commit, the 59 files and the refresh date. It also records how a branch that pins an older version reads the standard. Today that is #2 at 1.1.0, and #4 and #3 at 1.2.0. Such a branch reads the files at its own tag through GitHub's API, each checked against that tag's tree, and never from this copy. `AGENTS.md` already says that agents read the standard only at the pinned version's tag.

The guides of those branches still describe the copy at their own version: #2's names the 1.1.0 commit and 53 files, and #4's and #3's name 1.2.0 and 58 files. That text is false while the copy is at 1.3.1. It is not edited there: a request after apply on #2 or #4 would be one more commit that each child takes with a plain merge before its guarded merge (guard A), and the guides would conflict. Instead #4's description says it (task 5.2), #3's says it when #3 is retargeted (task 5.3), and an agent on any of those branches follows the rule above.

Alternatives:
- **One subfolder per tag** (`.door-standard/<tag>/`). Rejected for now: the owner's exception in `AGENTS.md`, section 8, names one folder, and the older pins live only on branches that merge before this one.
- **Keep the copy at 1.2.0 until #4 merges.** Rejected: this branch, and `ci-pipeline` after it, follow 1.3.1.
- **Correct the older guides on their own branches.** Rejected, for the reasons above.

### D10. What stays

`CLAUDE.md`, `.claude/settings.json`, `scripts/git-hooks/pre-push`, the registries, the agents and the skills: their sources did not change between the two tags. Two adaptations change anyway, because item 3 of Step N+1b did: the gate lines of `backend-developer` and `frontend-developer` name "the linter with zero findings" alone, and they point instead to the static gates of Step N+1b (task 3.8). `.claude/settings.json` gains only the two deny rules on the diagnostics tools, which the owner approved after apply (D4, task 4.8). `AGENTS.md` gains only the bullet of D2; it names no version, because the manifest holds it. The structure check has no lists to update, because it does not exist yet.

## Failure modes, rollout and rollback

- **No runtime effect:** documents only, so no failure mode reaches the product, its data or its users. No Airtable table or field changes.
- **The real risk is a wrong document:** a stale version number, a broken link or anchor, an adapted copy that drops a rule, or a gate that disappears without a row. The verification checks each: the version search, the link check, the diffs against the tag, and the gap table against the stack profile.
- **The stack of branches:** the redaction lands on #4 before this branch takes it, and this branch before `ci-pipeline` takes it; each merge is plain, and `openspec validate --all --strict` runs after each.
- **Rollout:** the documents take effect for agents when this branch is checked out, and for the project when the pull request merges.
- **Rollback:** a revert commit of this pull request, never a rewrite. The local copy goes back to `v1.2.0` with the same refresh procedure. Once #3 has merged after it, #3's workflow and plan follow 1.3.1, so the rollback is then a forward fix, or a revert of both pull requests, the newest first.

## Risks / Trade-offs

- [The editor keeps sending Sonar's diagnostics until the owner acts] → The owner is asked first. Until a folder is confirmed off, agents never ask for diagnostics and edit no code file in a session connected to the editor; a diagnostic that arrives anyway is neither used nor quoted, and editing stops in that session (D4). The queue's code work waits for a session that the rule allows, so the confirmation is the owner's first decision.
- [A document edit in a connected session could still bring a diagnostic] → None has arrived after a document edit, but Claude Code's documentation does not say when the connection attaches diagnostics. The owner is told and decides in task 0.5; if one arrives, editing stops in that session (D4).
- [A review range that spans `ce186c5` shows the lists of keys] → The reading rule of D3: this pull request is reviewed over `ce186c5...HEAD`, searches for prefixed keys print counts, and the older copies are not read before task 5.3.
- [The stack grows to #4, this pull request, then #3] → Each pull request's diff stays small. #3 is retargeted here, so its diff keeps only its own work. The guarded merge handles each squash merge.
- [A later change edits the records of an earlier one] → Only the lists of rule keys go, on that change's own branch, as a request after apply. The facts stay, and the report names each edited line.
- [A Sonar plugin is added before the licence check exists] → A new dependency needs the owner's approval with its licence read (C5.8), CI's step warns on every run once `ci-pipeline` adds it, and the specialist audit of Step N+1b checks the items of section 10.1 by hand.
- [The queue grows by three proposed changes] → Each is small and single-purpose, and the owner places them; until then their gates are rows of the gap table.
- [Several facts in 1.3.x are marked "(verify)"] → This plan writes none of them as fact. D5 keeps the marks it uses (Biome's `on`, the extension's identifier and settings prefix) for `analyzer-licence-check` to prove with a planted case; D6 keeps the one on Biome's groups for a planted finding; D8 marks its facts on public projects and on Semgrep's metrics.

## Owner decisions

Each is pending, except where its answer is recorded here. The date of each answer goes into the development guide, and into the gap table where a row depends on it.

1. **SonarQube for IDE** (D4), asked first: one of 1.3.1's two ways for each folder that an agent connects to, confirmed in this pull request. With it: whether agents keep editing documents in a session connected to the editor until then, and whether `.claude/settings.json` denies the two tools that fetch the editor's diagnostics. **Answered on 2026-12-24, in the chat:** way 1 for the folder `portafolio-online`, which also ends the question on documents there. **Answered on 2026-12-25, in the chat:** the two tools are denied (task 4.8).
2. **The new rows of the gap table** (D3): approve the seven rows in this pull request. The choices they name come with the changes that close them. **Answered on 2026-12-28, in the chat:** approved, with the manifest and the rest of the table ("sí, apruebo el manifiesto y la tabla de incumplimientos"). Each row of the guide's table holds the date.
3. **SonarQube Cloud** (D8): connect it, as a planned change of its own, or not; a "no" is a standing exception in `AGENTS.md`, section 8.
4. **Static security analysis** (D8): its tool, and whether to propose CodeQL to the standard as an amendment.
5. **The inline scripts** (D6): move them into modules, or lint them in place.
6. **The queue** (D5, D8): the proposed order `secure-airtable-proxy`, `harden-contact-email`, `contact-data-consent`, `fix-cv-generation`, `analyzer-licence-check`, `static-security-analysis`, `lint-and-complexity-gates`, `content-and-accessibility-fixes`, `light-theme-and-tokens`, and the place of `api-contract-check`.
7. **CI aggregate:** no CI exists before `ci-pipeline`. As for #1, #2 and #4, the owner decides whether the local checks stand in for it here. **Answered on 2026-12-28, in the chat:** they do, for #5 too (`AGENTS.md`, section 8).

## Review before code

Task 1.1, 2026-12-23. `software-architect` reviewed the whole plan, and `devops-infrastructure` reviewed D5 and D7 and the guide's CI and tool rows. Each finding was checked in the files named, then folded in.

**software-architect:**
1. **Blocking: D4 let the agent keep receiving diagnostics.** Check: the 1.3.1 tag's `stack-profiles.md`, line 277: "An agent that receives its diagnostics uses its output, even when it only drops them." Change: D4 asks the owner first (task 0.5), offers both of 1.3.1's ways, and the confirmation names every workspace; until then, no code edits in a connected session.
2. **`AGENTS.md` must carry the rule.** Check: `CLAUDE.md` imports only `AGENTS.md`. Change: D2 adds a bullet to its section 8, D10 says so, and task 2.5 writes it.
3. **The new gap rows need the owner's dated approval, a SonarQube Cloud row is missing, and the proposal's Precedence claim is wrong.** Check: the guide's line 108 approves the table as a whole; `configuration.md`, line 163, uses the cloud's Free plan for the parts that fit; the product counts 3,878 physical lines; `stack-profiles.md`, line 459, makes Sonar way a second gate. Change: the "Approved" column and the new rows (D3), D8 counts what the cloud would add, owner decisions 2 and 3, and the Precedence row of the proposal is rewritten.
4. **The local copy at 1.3.1 would mislead work on branches that pin older versions.** Check: #2 pins 1.1.0 in its `AGENTS.md`, constitution and `openspec/config.yaml`; #4 and #3 pin 1.2.0 in `project-structure.json`. Change: D9 and task 3.2 (older pins read at their tag through the API); per-tag subfolders rejected for now.
5. **Deleting the keys on this branch would let them reach `main` through #4, and the search was too narrow.** Check: the keys sit on #4's branch at the lines D3 names; the wider search found `S3776` and `S1848` in further files. Change: D3 moves the deletion to #4's branch as a request after apply, records that git history keeps the keys, and sorts every match of the wider search; task 3.1 does it first.
6. **The static security gate is missing.** Check: `stack-profiles.md`, line 89; the row existed at 1.2.0. Change: D8, a gap row and a stack-profile row, owner decision 4, and the proposed `static-security-analysis`.
7. **Item 3's interim audit must say what it checks.** Check: section 10.1's list and gap 28's handling. Change: D2's item 3 names the complexity of every function, every regular expression and section 10.1's items.
8. **D5 must read every package file.** Check: `git ls-files` lists `package.json` and `package-lock.json` only. Change: D5 says every tracked `package.json` and lockfile.
9. **The inline scripts escape ESLint and Biome.** Check: `cv-print.html`, lines 163 to 311; `proyectos.html`, lines 429 to 441. Change: D6, a gap row, and owner decision 5.
10. **The specialist audit needs `application-security`.** Check: the template's Step N+1b, item 6, names it for every change. Change: task 4.6. `legal-compliance` is not added: this change touches no personal data or legal text, the licence reading is the standard's own, and that agent's scope is Colombian law.
11. **Suggestions.** The guide's open question "New changes" lists the two proposed changes (task 3.6); D2 gives the exact `openspec/config.yaml` line; item 3 copies the template's cloud sentence. All three taken.

Found sound and kept: D1, D2's link adaptation, the manifest approval not renewed by the version field, no transition, D5's path, D6's settings, D7 against the skeleton, and the hook and the bootstrap skill byte-identical between the tags.

**devops-infrastructure:**
1. **Static security analysis.** The same as the architect's finding 6, with `configuration.md`, line 163, and the rule that the Semgrep registry rules are never copied into this public repository. Folded into D8.
2. **C5.8's licence file for `ci-pipeline`'s tools and actions.** Check: `ci-pipeline`'s `design.md`, line 319 ("both MIT-licensed", from the releases) and line 323 (only the binary is extracted). Change: D7.
3. **Name `ci-pipeline`'s places by line.** Check: each line at `f409ac2`, as D7 lists them. Change: D7's list, with the negative control of task 11.7.
4. **The inline scripts.** The same as the architect's finding 9.
5. **D6 must follow section 10.2's order.** Check: section 10.2, steps 1 to 4, and section 6, step 3. Change: D6 in that order, with the planted finding, the trial deleted, a reason for Biome's groups, and eslint-plugin-regexp's major chosen by `.nvmrc`.
6. **D5's constraints.** Check: `project-structure.md`, line 212 (standard library only); `stack-profiles.md`, line 311 (the held list next to the check); the skeleton's step passes no base. Change: D5, with ESLint's `0` counted as off.
7. **The unchanged templates.** Check: `dependabot.yml` and `pull-request-template.md` sit in the tag's `templates/` and are not in the diff. Change: the Context names them.

Found sound and kept: D7 against the skeleton, the cloud's comments left out, D6's settings, and the merge in task 5.3, whose conflicts are limited to `project-structure.json` and `openspec/release-scope.json`.

## Review after code

Task 4.6, 2026-12-23. `application-security` and `software-architect` reviewed the diff and the plan at `e8d6ce1`, and `devops-infrastructure` the revised state at `591462e`, over `ce186c5...HEAD`. Each finding was checked in the files named, then folded into this plan before the files it changes.

The first brief gave both reviewers the diff from `325489c`, which spans `ce186c5`, so both received the lists of keys that `ce186c5` deletes. Neither used or quoted them, and neither report holds a key. Both reported it as their first finding, and the reading rule of D3 comes from it.

**application-security** (3 major, 4 minor):
1. **Major: the review range shows the keys.** Check: `ce186c5`, whose parent is `325489c`, deletes the six lists. Change: D3's reading rule; tasks 4.4, 4.6, 4.7, 5.2 and 5.3 use `ce186c5...HEAD` or counts; the report records the exposure without the keys.
2. **Major: the interim rule covers code files only.** Check: the diagnostics of 2026-12-23 arrived after edits of report scripts and of a scratch script, and Claude Code's documentation does not say when the connection attaches them. Change: the code files include shell scripts and scratch scripts (D2, D4). Editing no file at all in a connected session is the owner's decision (task 0.5, owner decision 1); until then documents are still edited, as a stated residual risk (D4, Risks).
3. **Major: the rule is narrower than 1.3.1 and lapses with the confirmation.** Check: `stack-profiles.md`, line 277 ("disabled in every editor and workspace whose diagnostics an agent can read", connected mode too) and line 279 (way 2: "no agent ever reads that workspace's editor diagnostics"). Change: the `AGENTS.md` bullet, the constitution's bullet and D4 take the standard's scope, way 2 whole, a standing rule per folder, and what an arrival does; the confirmation names each folder.
4. **Minor: the public repository changes facts of D8.** Check: the cap counts private code (`stack-profiles.md`, line 100); the repository is public (`AGENTS.md`, section 8); a public repository's Actions logs are public; CodeQL is named as paid only on a private repository (line 89). Change: D8's facts and constraints, and owner decision 4.
5. **Minor: the base standards narrow C5.8 and leave out the security analyzer.** Check: C3.5 names security analyzers, and C5.8 also forbids passing an excluded tool's output to an agent. Change: D6, and line 75 of the base standards takes the reviewer's wording.
6. **Minor: the editor connection is a server of its own.** Check: the guide's section on MCP servers speaks only of servers from the owner's settings. Change: D4 names the two diagnostics tools, the guide's section says so, and the deny rule is owner decision 1.
7. **Minor: OpenSpec's licence is not read again at an upgrade.** Check: the guide's OpenSpec pin reads the release notes only, and C5.8 reads the licence file. Change: D3 and the pin.

One more finding concerns files outside this change's diff. It went to the owner in the chat.

**software-architect** (4 major, 9 minor):
1. **Major: the review range shows the keys.** The same as `application-security`'s finding 1, adding that searches print counts and that a needed view of `ce186c5` masks the keys. Folded into D3.
2. **Major: way 2 was incomplete, and "after the confirmation" held for way 1 only.** Check: line 279. Change: D4.
3. **Major: the shared local copy makes the older branches' guides false.** Check: #2's guide, line 157 (the 1.1.0 commit, 53 files); #4's guide, lines 240, 241 and 254 (1.2.0, 58 files); #3 has not changed the guide since it took #4. Change: D9, and the descriptions of #4 and #3 (tasks 5.2 and 5.3). Correcting the guides on their own branches was not taken (D9).
4. **Major: D5's base was wrong.** Check: a branch's upstream is the same branch on the remote, so it compares a change with itself; the skeleton runs on pull requests and pushes into `main` and on manual dispatch, and passes `PR_BASE_SHA` and `PUSH_BEFORE_SHA` (lines 10 to 15, 70 and 71). Change: D5's base per event, the local merge base with `--base`, and their tests.
5. **Minor: the queue's order contradicted itself.** Check: D5 put the check "right after" `harden-contact-email` and "right before" `lint-and-complexity-gates`, with two changes between them. Change: the explicit order in D5 and owner decision 6, with its reasons; D8 extends the check to the security analyzer's suppressions.
6. **Minor: a "no" to SonarQube Cloud is an exception, and the Free plan analyzes only pull requests into `main`.** Check: constitution, Article 9 ("Loosening or removing a rule for one project needs the owner's exception, recorded with its date in the project's instruction file"); gap 22. Change: D8, its gap row and owner decision 3.
7. **Minor: D5 must carry section 10.1's wording.** Check: lines 295 to 311. Change: D5 takes the severities that cannot fail, with Biome's `on` marked "verify"; "in an override too"; the three triggers of the ratchet; the file and the package named; generated code exempt; the ESLint configuration read as text, with its test; Node.js from `.nvmrc`. The Risks line on "verify" facts no longer says that the plan depends on none.
8. **Minor: D7's details.** Check: the skeleton's step runs the test file before the check (lines 119 to 128); `ci-pipeline`'s `design.md`, line 325 ("Licences, versions and hashes are confirmed at implementation"). Change: D7: the negative control plants a passing test with a failing check; the licence file inside the archive, and the repository's only where an archive holds none; line 325 listed; the waiting tasks in D4's words.
9. **Minor: the rule must stand per folder, with a deny rule.** The same as `application-security`'s findings 3 and 6.
10. **Minor: D6's candidates.** Check: `no-new` is not in ESLint's recommended set; section 10.2 adds Biome's `correctness` and `suspicious` groups where sonarjs was the bug-pattern net, and the owner named SonarJS on 2026-12-22. Change: D6.
11. **Minor: the developer agents' gates name only the linter.** Check: `backend-developer.md`, line 27, and `frontend-developer.md`, line 28. Change: D10 and task 3.8.
12. **Minor: two gates of the map have no row.** Check: the gate map's Node.js column (lines 55 and 59) holds a formatter and the API contract, the same at `v1.2.0`, read through GitHub's API; no change plans either. The check then covered the whole map: OpenAPI lint and fuzzing, load, the gates that do not apply and, found while task 3.4 was verified, the structure check, the map's TypeScript tools and its rows of formats. Change: the Context, D3 (two gap rows, three stack-profile rows for the map, a fourth for the structure check, which the gap table already listed as a gate, the list of gates that do not apply, and a paragraph for the TypeScript tools and the rows of formats), D6 (the formatter), D8 (the API contract and `api-contract-check`) and D2 (the `openspec/config.yaml` line).
13. **Minor: slips in the records.** Check: each line named. Change:
    - the Context's sentence on Sonar outside the documents now names the new `AGENTS.md` bullet;
    - the change's README states the owner's part as 1.3.1's two ways per folder;
    - the guide's open question on the CI aggregate adds #1, as owner decision 7 says;
    - the report's counts: the constitution's adaptation section ends at line 371, the gap table holds nine, three and five rows, and the local copy's section is counted from its heading;
    - the report records that the searches of tasks 1.1 and 3.1 printed the matching lines, so the lists reached the session before the redaction, and that the chat asked the question of task 0.5.

**devops-infrastructure** (2 major, 7 minor, 7 suggestions):
1. **Major: the step `licences` gets no base.** Check: the skeleton gives `EVENT_NAME`, `PR_BASE_SHA` and `PUSH_BEFORE_SHA` to its `filter` step only (lines 66 to 74), a step's `env` reaches no other step, and the step `licences` has none (lines 119 to 128). A check that found no base would compare nothing and pass. Change: D5 (the step's own `env`, and a check that fails closed in CI) and D7 (the adaptation, verified by `ci-pipeline`'s task 11.1, and a planted check that prints what it received).
2. **Major: a manual dispatch was a weaker path.** Check: the skeleton runs on `workflow_dispatch` (line 15), and D5 skipped both comparisons there, so a dispatch on a branch skipped two checks that its pull request runs. Change: D5 takes `origin/main` as a dispatch's base, and D7 asks the same of `ci-pipeline`'s diff gates.
3. **Minor: one base for every event, in one place.** Check: `ci-pipeline`'s design computes the merge base for its job selection and for its diff coverage (lines 163 and 238), and a stacked branch compared with `origin/main` counts its parents' commits. Change: D5 (the merge base for every event, one module that `ci-pipeline` writes and the check imports, `--base origin/<parent>` in item 3 of Step N+1b, and a failure on a missing base, with its test) and D7.
4. **Minor: D7 missed places in `ci-pipeline`'s files.** Check: each line at `f409ac2`: the Goals and Non-goals (lines 25 to 32 and 38), the actions (line 243), the Migration Plan (lines 413 to 417), tasks 11.1, 17.3, 18.3 and 18.4 (lines 155, 156, 215, 230 and 237), and the proposal's Git row (line 119). The archive's licence file cannot be read on this machine before the owner answers question 5 (design, lines 341 and 342). Change: D7's list, and the licence file compared by its hash in CI.
5. **Minor: SonarQube Cloud on a public repository with stacked pull requests.** Check: a retarget is the pull request's `edited` activity, which a `pull_request` trigger's default types leave out; a public repository's logs are public. Change: D8 (a retarget alone starts no run; the logs, the missing token and the job's condition, which the cloud's change inherits; CodeQL's alerts marked "verify") and the guide's line on the stack (task 3.5).
6. **Minor: the retarget comes before the parent merges.** Check: constitution 6.5 (the project's line 280): "With stacked pull requests, retarget the child to `main` before merging the parent." `ci-pipeline`'s Migration Plan lets GitHub retarget its pull request after the parent's branch is deleted (line 416). Change: D1, with the rejected alternative; the guide's section on the guarded merge (task 3.10); D7; tasks 5.1 to 5.3.
7. **Minor: the required check is not strict.** Check: `ci-pipeline`'s D12 (line 356) and task 18.4 make `ci-required` required, without "Require branches to be up to date before merging". Change: D7.
8. **Minor: the guide's lint rows lack D6's candidates.** Check: the gap table's static-gates row and the stack profile's lint row name ESLint, its `complexity`, eslint-plugin-regexp and Biome, without `no-new` and Biome's two groups. Change: D3, and tasks 3.3 and 3.4.
9. **Minor: the developer agents name a gate that Step N+1b does not hold.** Check: after task 3.8, the agents point to Step N+1b's static gates, whose item 1 names linters only, while C3.5 names security analyzers beside them. Change: D2 (item 1 with the static security analyzer) and task 2.3.

Suggestions, all taken:
- **The lint job's install** skips install scripts, because Puppeteer, a development package, downloads a browser in its own (D6).
- **The licence check's tests** cover npm aliases, lockfile entries named apart from their keys, presets, ignores and workspace files (D5).
- **The placeholder check** exits 1 and prints nothing, because `grep` exits 2 on an error (D7).
- **Each planted run completes** before its revert is pushed, and the report records `ci-required`'s error line (D7).
- **The security analyzer** names its rule sets and counts its rules, without `--config auto`, and the contract's fuzzing runs only through `ci-pipeline`'s harness, with Schemathesis's Python pinned and approved (D8).
- **The rollback after #3** is a forward fix, or a revert of both pull requests, the newest first ("Failure modes, rollout and rollback").
- **Words that ran ahead of CI:** "CI's step warns" holds only once `ci-pipeline` adds the step (D3, D5, Risks, and the guide in tasks 3.4 and 3.5); and the report's links to `AGENTS.md` moved (its entry of task 4.5).

Found sound and kept: D7's citations of `ci-pipeline` at `f409ac2`, the skeleton's lines, the `pre-push` hook equal to the template, the guide's tables of 19 and 20 rows, the counts, and the place of this pull request in the stack. The reviewer departed from its brief twice: it wrote a temporary file of file names outside the scratch folder, then deleted it, and it ran one `node -e` command. Neither touched the repository.
