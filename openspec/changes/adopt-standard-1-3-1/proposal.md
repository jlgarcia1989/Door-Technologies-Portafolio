# Proposal

## Why

The project follows version 1.2.0 of the Door Technologies Engineering Standard (tag `v1.2.0`, commit `f5a986b`), through the change `adopt-standard-1-2-0`, which waits for the owner in pull request #4. Two versions were tagged after it on 2026-12-23:

- **1.3.0** (`v1.3.0`, commit `7edcb14`), a minor version. It records the owner's decisions on Sonar and closes gap 26, whose interim rule this project applies today:
  - a new rule, constitution C5.8: a tool whose licence excludes use with AI never runs in a build, lint, hook, CI step or agent loop, and nobody passes its output to an agent. Today that covers Sonar's downloadable analyzers, SonarQube for IDE included;
  - open-licensed tools take the gates those analyzers held (the standard's `stack-profiles.md`, section 10.2), and SonarQube Cloud stays for the parts of a product that fit its Free plan (section 10.3);
  - an analyzer licence check, run as a CI guard step `licences`, which warns until the product adds its check (section 10.1);
  - C3.5: the editor's problems panel stays part of the gate without those tools, and an agent reads it only where the owner has confirmed that SonarQube for IDE is off.
- **1.3.1** (`v1.3.1`, commit `5298ac5`), a patch: SonarQube for IDE need not be uninstalled. In VS Code, Disable (Workspace) and a window reload turn it off for one workspace only. An agent that receives its diagnostics uses its output, even when it only drops them.

Article 9 makes the move to a newer version a reviewed change in the project. The owner asked for it on 2026-12-23: "revisa de nuevo el repo de estandar y aplica los cambios solicitados y actualiza todo tu trabajo". It comes now for two reasons. The VS Code window that Claude Code connects to runs SonarQube for IDE, and its diagnostics reach the agent after edits, which is the use that C5.8 now forbids. And `ci-pipeline` is about to write the CI workflow, which 1.3.0 changes.

## What Changes

- **Version pin:** the `standard` field of `project-structure.json` goes from `1.2.0` to `1.3.1` (design D2).
- **Constitution:** `docs/constitution.md` takes 1.3.1's header rows, C3.5 and C5.8, adapted as before: links to the standard written as text. Its "Project adaptation" section gains a bullet on static analysis: no excluded tool is referenced, each waiting gate is in the gap table, and agents read editor diagnostics only in a folder that the owner confirmed off (design D2, D4).
- **`AGENTS.md`:** section 8 gains a bullet on the editor's diagnostics, the standing rule of design D4, because it is the file every agent session loads (design D2).
- **Mandatory task steps:** item 3 of Step N+1b takes 1.3.1's wording, adapted to this project. It names the open lint tools, owned by `lint-and-complexity-gates`, and the analyzer licence check, owned by the proposed change `analyzer-licence-check`. Until each tool lands, its gate is reported as missing and the specialist audit checks it by hand. The template's SonarQube Cloud sentence is kept as written. Item 1 adds the static security analyzer beside the linters, as C3.5 names it, so that the static gates that the developer agents point to include it (design D2, D5, D10).
- **`openspec/config.yaml`:** the version, and the quality gates of its context, the formatter and the API contract included (design D2).
- **Development guide:**
  - the guarded merge: the owner's part adds the retarget of each child to `main` before its parent merges, as constitution 6.5 asks (design D1);
  - the standard's local copy: version 1.3.1, 59 files, and how a branch that pins an older version reads the standard (design D9);
  - the gap table: its rules named for the standard's version in the manifest, a column for the owner's approval of each row, the gap 26 row gone, and seven rows in. The rows cover the static gates of C3.5, with the candidates of design D6, the inline scripts that no linter reads, the analyzer licence check, static security analysis, SonarQube Cloud, a formatter and the API contract (design D3);
  - the stack profile: the open tools of section 10.2 and the candidates of design D6, the licence check, static security analysis, SonarQube Cloud as the owner's decision, the formatter, the API contract, load and the structure check, the gates that do not apply, each with its reason, and where the rest of the gate map goes (design D3, D6, D8);
  - the Sonar section, rewritten: the licence rule, how this project meets it, and the owner's part on SonarQube for IDE with the standing rule per folder (design D3, D4);
  - the OpenSpec pin, which reads OpenSpec's licence again at a major version or a licence change, and the section on MCP servers, which names the editor connection's diagnostics tools (design D3, D4);
  - the open questions (design D4, D5, D6, D8).
- **Base and frontend standards:** the two lines that name SonarJS name the open tools instead. The base standards name ESLint and Biome, and the static security analyzer once chosen, and state C5.8 whole; the frontend standards' known gap of `js/main.js` names ESLint's core rule `no-new` (design D6).
- **Developer agents:** the gate lines of `backend-developer` and `frontend-developer` point to the static gates of Step N+1b (design D10).
- **Sonar's output in documents:** the lists of Sonar rule keys that reached the agent on 2026-12-23 leave the development guide and the records of `adopt-standard-1-2-0`. That happens on #4's own branch, as a request after apply, so the keys never reach `main`. The records keep that diagnostics arrived, without the keys (design D3).
- **Queue:** three changes are proposed, and their places wait for the owner. After `ci-pipeline`, the proposed order is `secure-airtable-proxy`, `harden-contact-email`, `contact-data-consent`, `fix-cv-generation`, then `analyzer-licence-check` (design D5) and `static-security-analysis`, which adds the static security gate unless the owner takes it from SonarQube Cloud (design D8), then `lint-and-complexity-gates`, `content-and-accessibility-fixes` and `light-theme-and-tokens`. `api-contract-check` would check the API contract, at a place the owner chooses (design D8).
- **Local copy:** `.door-standard/` (ignored, never committed) was refreshed to tag `v1.3.1`. Each of its 59 files matched the tag's tree by git blob hash (design D9).

Not in this change:
- The analyzer licence check itself, which `analyzer-licence-check` writes (design D5).
- The open lint tools, which `lint-and-complexity-gates` adopts after measuring them (design D6).
- A static security analyzer, and SonarQube Cloud: the owner decides both (design D8).
- The API contract check, which `api-contract-check` writes (design D8), and the formatter, which `lint-and-complexity-gates` proposes (design D6).
- Moving or linting the inline scripts, which the owner decides and the changes that own those pages carry out (design D6).
- The CI workflow. `ci-pipeline` takes this branch with a merge and updates its own plan (design D7).
- Turning SonarQube for IDE off: only the owner changes the editor (design D4).
- Product code: no page, script, style, server line or package changes.

## Request after apply (2026-12-25)

The owner approved a deny rule on each of the two tools that fetch the editor's diagnostics. This change planned it as the owner's decision, so it carries it out: two rules in `.claude/settings.json`, and the development guide (design D4, task 4.8).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None. No behavior of the product changes, so the change declares `skip_specs` and has no delta spec.

## Impact

- **Files:**
  - changed: `project-structure.json`, `AGENTS.md`, `docs/constitution.md`, `docs/standards/openspec-tasks-mandatory-steps.md`, `docs/standards/development-guide.md`, `docs/standards/base-standards.md`, `docs/standards/frontend-standards.md`, `ai-specs/agents/backend-developer.md`, `ai-specs/agents/frontend-developer.md`, `openspec/config.yaml`, `openspec/release-scope.json`;
  - changed on `feat/adopt-standard-1-2-0`, and taken here with a merge: that change's `tasks.md`, `design.md` and `reports/2026-12-23-verification.md`, and the guide's line with the list of keys (design D3).
- **Agents:** they read editor diagnostics only in a folder where the development guide records that SonarQube for IDE is off. Elsewhere they never ask the editor for them, and in a session connected to the editor they edit no code file (JavaScript, HTML, CSS, a shell script or a CI workflow, scratch scripts included); documents are still edited there until the owner decides otherwise. A diagnostic that arrives anyway is neither used nor quoted, and editing stops in that session. The queue's code work waits for a session that the rule allows (design D4). Reviews of this pull request read `ce186c5...HEAD` (design D3).
- **The owner** answers the decisions of the design, each recorded with its date:
  - first, SonarQube for IDE, with document edits meanwhile and a deny rule on the diagnostics tools (design D4);
  - the new rows of the gap table (design D3);
  - SonarQube Cloud, where a "no" is a standing exception, and the tool of static security analysis (design D8);
  - the inline scripts (design D6);
  - the queue: the places of `analyzer-licence-check`, `static-security-analysis` and `api-contract-check` (design D5, D8);
  - the merge order: #1, #2, #4, this pull request, then #3, each child retargeted to `main` before its parent merges, and taking `main` through the guarded merge after the parent's squash merge (design D1).
- **Later changes:**
  - `ci-pipeline` takes this branch with a merge and updates its plan: the CI guard step `licences` with its own `env` and its negative control, one module for the base commit that its diff gates and the licence check share, the placeholder check of 1.3.1's skeleton, the licence files of its tools and actions, the retarget before its parent merges, a strict required check, and the new wording of Step N+1b (design D7);
  - `lint-and-complexity-gates` adopts ESLint's core `complexity` and `no-new`, eslint-plugin-regexp, Biome's cognitive-complexity rule at 15 with its `correctness` and `suspicious` groups as candidates, and Prettier, in section 10.2's order: approved, measured, decided, proven and pinned (design D6);
  - `analyzer-licence-check` writes `scripts/quality/licences/check-licences.mjs` with its tests, a check that fails closed when CI gives it no base, and deletes CI's warning block (design D5);
  - `static-security-analysis` adds the static security gate under the public repository's constraints, and `api-contract-check` checks `api-spec.yml` against the code (design D8);
  - `fix-cv-generation` and `content-and-accessibility-fixes` move the inline scripts into modules, if the owner chooses that way (design D6).
- **Production:** Render's build and start do not change, and no route or behavior changes. The site serves the repository root as static files (`server.js`, a known gap owned by `secure-airtable-proxy`), so the changed documents change at their URLs. The repository is public, so nothing new is exposed.

## Constitution check

| Article | How this change meets it |
|---|---|
| Precedence | Where 1.3.1 speaks, it is applied as written. A rule that cannot be met yet is a row of the gap table, with the change that closes it, instead of being dropped. Four such rules had no change before this one: SonarQube Cloud's Free plan for the parts that fit, which this whole product does; static security analysis, a formatter and the API contract, rules since before 1.2.0. Each waits for the owner's dated decision (design D3, D6, D8) |
| 2.1 Small steps | One concern: moving the project from 1.2.0 to 1.3.1. Each task changes one file or one group of files and names its check. The checks and tools themselves come in changes of their own |
| 2.4 Evidence | Every file of the local copy matches the tag's tree by blob hash. The diffs of the constitution and of the task steps against the tag hold only adaptation lines. A search for the old version prints only dated records, and a search for Sonar rule ids is sorted match by match, the prefixed form counted only. The link check passes, and every JSON file parses |
| 2.5 Spec first | This plan, with its review folded in, comes before any file outside the change folder. The edit of #4's records is a spec update on #4 first (`AGENTS.md`, section 7). The owner asked for the move on 2026-12-23 |
| 3.5 Static analysis | No linter is installed yet, and each missing gate is a row of the gap table. The agent reads the editor's problems panel only in a folder that the owner confirmed off; elsewhere it never asks for diagnostics and edits no code file in a session connected to the editor (design D4) |
| 3.11 Definition of done, item 4 | The structure check still does not exist. Its gap stays recorded, with the change that adds it |
| 5.3 Secrets | The standard was read through GitHub's API with the credential git uses, which went only into curl's authorization header and was never printed. No secret is read or written |
| 5.8 Dependencies and licences | No dependency is added. The repository references none of Sonar's analyzers: its two package files were searched, and no Dependabot configuration or `.vscode/` folder exists yet (design D3). Every tool that later changes add is approved with its licence read in the licence file inside the package or archive (design D6, D7), and OpenSpec's licence is read again at a major version or a licence change (design D3) |
| 6.1–6.5 Git | Branch `feat/adopt-standard-1-3-1`, stacked on pull request #4; Conventional Commits; staging by explicit path; no rewrite of any branch and no force push; each child retargeted to `main` before its parent merges (design D1); no merge without the owner's approval. No CI aggregate exists before `ci-pipeline`, so the owner decides whether the local checks stand in for it here, as for #1, #2 and #4 |
| 7.4 Artifact integrity | No canonical artifact moves. A renamed section of the development guide takes every link to it along |
| 7.6 One project structure | No path is created. `scripts/quality/licences/` comes with `analyzer-licence-check`, inside the layout's `scripts/quality/` |
| 9 Versions | The `standard` field, the constitution copy and the docs move together. A branch that pins an older version reads the standard at its own tag (design D9). The structure check has no lists to update yet |

## Legal gate (constitution 4.1)

No personal data is collected, stored, shown or sent differently. Ley 1581 de 2012 is not affected. If the owner later connects SonarQube Cloud, its legal and privacy review comes before the first upload, because the pages carry the owner's own identifiers (design D8).

## Role gate (constitution 4.2)

Roles: the visitor and the owner. Nothing either of them sees or uses changes. The rules change only for agents, which read editor diagnostics only in a folder that the owner confirmed off.
