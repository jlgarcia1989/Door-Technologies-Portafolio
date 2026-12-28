# Proposal

## Why

The project follows version 1.1.0 of the Door Technologies Engineering Standard (commit `5c9a29c`). Version 1.2.0 was tagged on 2026-12-23 (`v1.2.0`, commit `f5a986b`). It adds rules that bind this project:

- one mandatory project structure, declared in `project-structure.json` and enforced by a structure check (constitution C7.6);
- pinned adoption: a project records its version in the manifest's `standard` field, and agents read the standard only at that tag (Article 9, Precedence);
- minimum rules for the shared Claude Code settings. Their template denies force pushes in every form, while the 1.2.0 constitution and its project-instructions template still allow `--force-with-lease=<branch>:<sha>` (design D4);
- a `pre-push` hook that also runs the structure check;
- the web gates W1 to W6;
- the licence finding on Sonar's downloadable analyzers (gap 26): until the owner decides, a project adds none of them.

Article 9 makes the move to a newer version a reviewed change in the project: it applies the new rules or records the owner's dated exceptions. The owner asked for it on 2026-12-23, before the queue of changes continues: "leee de nuevo el repo del standar para que apliques lo que vaya cambiando y continua con la cola de pendientes, pero antes revisa el repo standar para que aplique sus cambios y actualizaciones".

## What Changes

- **Version pin:** a new `project-structure.json` at the root, with `standard` set to `1.2.0`.
  - It declares the one app, `landing`, at its real place, the repository root, with the legacy layout.
  - Each root entry of the app, and each other path that departs from the standard's layout, is an exception that names the change removing it: 23 in all.
  - The rules that no path can meet yet, such as a missing mandatory entry, wait in a gap table for the owner's dated decision (design D12).
  - Its approval fields, and those of each exception, stay empty until the owner approves it in this pull request (design D3).
- **Constitution:** `docs/constitution.md` becomes the 1.2.0 constitution, adapted as before: the same project facts, and links to the standard written as text. Its "Project adaptation" section gains two bullets: the project structure, and the stricter force-push rule (design D2, D4).
- **Agent instructions:** `AGENTS.md` takes the 1.2.0 wording of the project-instructions template: the version comes from the manifest, the structure rule, and sessions started at the root. Section 8 says "never force-push", which is stricter than the template, and it records the owner's dated exception for the standard's local copy (design D2, D4).
- **Force-push allowances:** every other allowance goes: in the base standards, the development guide, the `devops-infrastructure` agent and the `commit` skill. The plan of `cleanup-unused-files` also changes: after the squash merge, it takes `main` through a guarded merge instead of a rebase (design D1, D4).
- **Shared settings:** `.claude/settings.json` gains:
  - every rule of the standard's `templates/claude-settings.json` that it lacks (26 deny, 2 ask);
  - the PowerShell twins of the Bash rules and of the signing-key rules;
  - a rule that keeps the standard's copy from being edited, and one that keeps the tool-managed skills from being edited in a worktree;
  - rules that keep agents from starting the site's server, in its usual forms, because it reaches the real database through `.env`;
  - rules that keep agents off the deployed site, whose `/api` routes reach the real database;
  - `Select-String` twins of the rules that protect `.env` and key files, and the grouped forms of the force flag, such as `-fu`.

  Deny rules go from 106 to 223, and ask rules from 0 to 3. No rule is removed (design D4).
- **MCP servers, plugins and connectors:** none is allow-listed for the project, so agents use none for its work. `AGENTS.md`, section 8, and the development guide say so, and the owner decides each one (design D4).
- **Hook:** `scripts/git-hooks/pre-push` becomes the 1.2.0 template. It still blocks a push or a deletion of `main`. It skips other branch deletions, and it warns that the structure check is missing until the change that adds it lands. The development guide's install step checks that git runs hooks from the folder it copies to (design D5).
- **Root files and ignore rules:**
  - a new `.editorconfig`;
  - a final newline in the three text files that lack one;
  - a new `docs/README.md`, the index of the documentation;
  - `.gitignore` takes the allow-list form for `.claude/` and the patterns of the standard's `project-structure.md`, section 11, with private keys and the CSV exports of the real database. Its `coverage/` rule is anchored to the root, so the standard's coverage registries in `scripts/quality/coverage/` are not ignored (design D6, D7).
- **Imported artifacts:** the `bootstrap-spec-toolchain` skill takes its two changed lines from 1.2.0. The `qa-test-architect` agent takes its new output line, which already names the standard's files as text.
- **Agent instructions that start the server:** the `show-spec-working` skill and the `qa-test-architect` agent said `npm start`, which the new rules deny, and which loads the real `.env`. They point instead to the way the local endpoint check starts the server, with every guard of the check. `AGENTS.md`, section 8, names the only two ways that may start it: the test harness of `ci-pipeline` and that check (design D4).
- **Documentation:**
  - the development guide: how the standard is read and refreshed, the merge recipe for stacked branches, the structure and its gap table, the new rules, the stack profile with gap 26, the web gates and the open questions;
  - the backend standards: the soft 404 of web gate W5 as a known gap;
  - the mandatory task steps;
  - `openspec/config.yaml`.
- **Local copy:** `.door-standard/` (ignored, never committed) was refreshed to the tag. Each of its 58 files matched the tag's tree by git blob hash.

Not in this change:
- The structure check itself. Its absence is recorded as a gap (constitution C3.11, item 4), and a new change, `structure-check`, is proposed (design D8).
- Moving any file to a standard path. Each move is a planned change that the owner approves (design D3).
- `.nvmrc`. Render reads it, so it waits for the owner's answer on production's Node.js version (design D6).
- Product code: no page, script, style, server line or package changes.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None. No behavior of the product changes, so the change declares `skip_specs` and has no delta spec.

## Impact

- **Files:**
  - new: `project-structure.json`, `.editorconfig`, `docs/README.md`;
  - changed: `AGENTS.md`, `README.md` (final newline), `docs/constitution.md`, `.claude/settings.json`, `.gitignore`, `scripts/git-hooks/pre-push`, `docs/standards/base-standards.md`, `docs/standards/backend-standards.md`, `docs/standards/development-guide.md`, `docs/standards/documentation-standards.md` (final newline), `docs/standards/openspec-tasks-mandatory-steps.md`, `openspec/config.yaml`, `openspec/release-scope.json`, `ai-specs/skills/bootstrap-spec-toolchain/SKILL.md`, `ai-specs/skills/commit/SKILL.md`, `ai-specs/skills/show-spec-working/SKILL.md`, `ai-specs/skills/writing-skills/graphviz-conventions.dot` (final newline), `ai-specs/agents/qa-test-architect.md`, `ai-specs/agents/devops-infrastructure.md`;
  - taken by merge from `fix/cleanup-unused-files`: the plan updates of `cleanup-unused-files` (design D1).
- **Agents:** after the merge, the rules deny them force pushes, the usual starts of the site's server, the deployed site, and edits of the standard's local copy. A child branch of a squash-merged pull request takes `main` through the guarded merge of design D1, never a rebase.
- **The owner:** before merging a parent, its head holds `main`'s tip. Until a child's guarded merge is pushed, GitHub's "Update branch", "Resolve conflicts" and "Squash and merge" stay unused on that child (design D1).
- **Each machine:** the hook is reinstalled from `scripts/git-hooks/pre-push`, as the development guide says.
- **Later changes:**
  - `ci-pipeline` takes this branch with a merge and updates its plan: the 1.2.0 paths, the place of its gitleaks files and of the OpenSpec CLI's install, and the guarded merge instead of a rebase (design D11);
  - `lint-and-complexity-gates` drops eslint-plugin-sonarjs while gap 26 is open (design D9);
  - `secure-airtable-proxy` also takes the soft 404 of web gate W5 (design D10);
  - new changes are proposed for the queue: `structure-check`, `move-site-to-apps-landing`, `move-link-script-to-scripts-dev` and `legacy-documents` (design D3, D8).
- **Production:** Render's build and start do not change, and no route or behavior changes.
  - What the site serves does change. Render serves the repository root as static files (`server.js`, line 15, a known gap owned by `secure-airtable-proxy`). After the merge, `/project-structure.json` and `/docs/README.md` become URLs of the site, and the content at `/AGENTS.md` and the other changed documents changes.
  - Dotfiles such as `.editorconfig` are not served.
  - The repository is public, so nothing new is exposed.

## Constitution check

| Article | How this change meets it |
|---|---|
| Precedence | Where 1.2.0 speaks, it is applied as written, or the departure is recorded: the app's root entries are exceptions (the standard's `project-structure.md`, sections 2 and 9.2), and the stack row and the other unmet rules wait for the owner (design D3, D12). Where 1.2.0 is silent, the choice goes to the owner with an amendment proposed for the standard. It is silent on two points: the `path` of an app at the repository root, and the root `scripts/` serving as the app's `scripts/` |
| 2.1 Small steps | One concern: moving the project to 1.2.0. Each task changes one file or one group of files and names its check |
| 2.4 Evidence | Scripts check every template rule, the root inventory and the final newlines. The hook runs on six simulated pushes. Read probes show the new rules at work. No tracked file matches the new ignore rules. The guarded merge is tested case by case in a scratch repository. The constitution's diff against the tag holds only the adaptation lines |
| 2.5 Spec first | This plan, with its design review folded in, comes before any file outside the change folder. The owner asked for the move on 2026-12-23 |
| 3.5 Static analysis | No linter is installed yet. Shell syntax is checked, and the JSON files parse |
| 3.11 Definition of done, item 4 | The structure check does not exist yet. Its absence is recorded as a gap, with the change that adds it |
| 5.3 Secrets | The new deny rules keep signing keys, environment files and the server that loads them out of reach. Private keys and the database's exports are ignored. No secret is read or printed |
| 6.1–6.5 Git | Branch `feat/adopt-standard-1-2-0`, stacked on pull request #2; Conventional Commits; staging by explicit path; no rewrite of any branch and no force push; no merge without the owner's approval. No CI aggregate exists before `ci-pipeline`, so the owner decides whether the local checks stand in for it here, as for #1 and #2 (task 7.3) |
| 7.4 Artifact integrity | No canonical artifact moves. The link script's check passes |
| 7.6 One project structure | The manifest declares the inherited structure for the owner's approval. Nothing is created outside what 1.2.0 allows |
| 9 Versions | The `standard` field, the constitution copy and the docs move together. Each new rule is applied, or listed in the gap table for the owner's dated decision (design D12). The structure check's lists come with the change that adds the check |

## Legal gate (constitution 4.1)

No personal data is collected, stored, shown or sent differently. Ley 1581 de 2012 is not affected.

## Role gate (constitution 4.2)

Roles: the visitor and the owner. Nothing either of them sees or uses changes. The rules change only for agents: they can no longer force-push, start the site's server from the repository root or reach the deployed site, and they gain the structure rule.
