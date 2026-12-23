# Design

## Context

- **The two versions:**
  - The project adopted standard 1.1.0 (commit `5c9a29c`) in pull request #1.
  - Version 1.2.0 was merged and tagged on 2026-12-23. Tag `v1.2.0` is an annotated tag on commit `f5a986be5d81edbcd44c5a6c18cd79129577394e`, whose parent is `5c9a29c`.
  - The tag's tree holds 58 files. 26 files changed between the versions: 5 new and 21 modified.
- **How the standard was read:** through the GitHub REST API, file by file at the tag, with the owner's credentials. The repository was neither cloned nor downloaded as an archive. Each file's git blob hash matched the tag's tree. This departs from the standard's README, and D2 records it as the owner's exception.
- **What binds this project:**
  - constitution C7.6 and the new `project-structure.md`;
  - Article 9 (pinned versions; a version move applies the new rules or records the owner's dated exceptions) and the new Precedence paragraph;
  - C3.5 and gap 26 (Sonar's downloadable analyzers);
  - C3.6 and C3.11, item 4;
  - the settings template, the hook template and the CI skeleton;
  - the registries' paths;
  - the QA workspace (`qa/`);
  - the web gates W1 to W6.
- **What does not bind it:**
  - C5.6 and the mobile gates: no mobile app;
  - rule D1 of the stack profiles: Node.js's V8 coverage measures branches;
  - C6.6: every planned tool is free.
- **The queue when 1.2.0 arrived:**
  - #1 (`bootstrap-spec-toolchain`) and #2 (`cleanup-unused-files`) are complete and wait for the owner.
  - #3 (`ci-pipeline`) is in progress: its harness is done (head `666cc92`), and its product tests, gates and workflow are not written yet.

## Goals / Non-Goals

**Goals:**
- Pin 1.2.0 in the manifest. Move the constitution copy, the agent instructions, the settings, the hook and the docs to 1.2.0 together.
- Declare the inherited structure in the form the standard's text accepts, so the owner can approve it with a date.
- Apply every 1.2.0 rule that this change can apply. List each one it cannot apply in a gap table, with the change that closes it, for the owner's dated decision.

**Non-Goals:**
- Write the structure check (D8).
- Move any file to a standard path (D3).
- Change product behavior, Render, or any package.
- Edit the standard's repository. Amendments are proposed to the owner, who decides (D3, D4).

## Decisions

### D1. A sibling branch, and merges instead of rebases

- **The branch:** it starts at the tip of `fix/cleanup-unused-files` (`353496d`) and takes that branch's later commits through merges.
  - The first is the plan update of `cleanup-unused-files` (task 1.2). It is a fast-forward, because this branch has no commit yet.
- **`ci-pipeline`:** after this change is committed, `feat/ci-pipeline` merges this branch.
  - It is a real merge. Both branches add an entry to `openspec/release-scope.json` at the same place, so the conflict is resolved by keeping both entries, in queue order.
  - Pull request #3 is then retargeted to this branch, so its diff shows only its own commits.
  - The merge order becomes #1, #2, this pull request, then #3.
- **A child after its parent's squash merge** takes `main` through a guarded merge, never a rebase.
  - Why not a plain merge: a plain `git merge origin/main` is a three-way merge against the old base, the commit the parent started from.
    - It conflicts wherever the child re-edited the parent's lines. A read-only simulation (`git merge-tree`) of #2 over #1's squash showed 24 conflict hunks.
    - It can also revert the child's work without any conflict. A line or a file that the parent added and the child removed comes back, because `main` holds it and the old base does not (review of task 6.4).
  - The recipe names two commits, both read from the parent's pull request once it is merged into `main` (`merged` is true): P, its head when it merged (`head.sha`), and S, the squash commit on `main` (`merge_commit_sha`, which names a test merge commit until then). It records `main`'s commit once, and every step uses that commit. The development guide, "The guarded merge", holds the commands:
    1. Preconditions: S is on `main`, and S is not yet in the child. If S is already there, `main` was merged into the child before the recipe, for example with GitHub's "Update branch", and no check can prove that tip, so the child stops and reports.
    2. Guard A: P is an ancestor of the child, so the child holds every commit that was merged. If not, the child merges P first and starts again.
    3. Guard B: S and P have the same tree, so the squash holds exactly the parent's content. When `main` gained a commit between the parent's last update and its squash, S's first parent is not in P. The child then merges that first parent, which holds none of the parent's content, and starts again; guard B compares S's tree with the merge of P and that first parent (`git merge-tree --write-tree`). In any other case, the child stops and reports.
    4. `git merge -s ours S`. Guards A and B make it safe: a three-way merge of the child and S with base P gives the child's own tree.
    5. Guard C: the tree id did not change.
    6. A plain merge of the recorded `main`. Its base is now S, so it brings only what `main` gained after the squash. Two equalities of patch ids prove the result: the merge brought exactly `main`'s later changes, and against `main` the child differs by its own work only, measured from S. `git patch-id --verbatim` counts whitespace, which `--stable` ignores, and indentation carries meaning in YAML and in nested Markdown lists.
    7. A normal push, only when guard C and both checks hold. A check that differs without a conflict ends the attempt: `git reset --keep` back to the recorded tip removes the local merges, which were never pushed, and the child reports. A conflict is resolved by hand: both checks must then hold outside the conflicted paths, and the report shows each conflicted path's two diffs.
  - One commit, P, serves both guard A and guard B. With two different commits, a late commit of the parent that the child never merged would pass both guards and be lost (review of task 6.4).
  - **The owner's part:** before the owner merges a parent, its head holds `main`'s tip, so guard B holds without the recovery. From the moment a child targets `main` until its guarded merge is pushed, the owner does not use GitHub's "Update branch", "Resolve conflicts" or "Squash and merge" on it: each merges `main` against the old base, as the rejected plain merge does. The bodies of #2, this pull request and #3 say so.
  - The review of task 6.4 tested the recipe in a scratch repository, case by case: the preconditions, guard B's recovery, the way back and the patch-id options (the verification report, section 6.4).
- **Every update of a parent reaches its children:** when a parent gets a commit (for example task 1.2, or the owner's approval of task 7.3), its child merges it. The grandchild then merges the child.
- **CI:** `ci-pipeline` triggers its workflow on every pull request (its design, "Triggers"), so a stacked pull request is checked as soon as its branch holds the workflow.
  - This pull request merges before `ci-pipeline` does, so the merge rule of `AGENTS.md`, section 8, which asks for the CI aggregate green, cannot hold for it. #2 asks the owner for a dated exception in which the local checks stand in for CI, for #1 and #2 (its task 7.5). This pull request asks that the exception cover it too (task 7.3; found in task 7.1).

Alternatives considered:
- **Rebase `feat/ci-pipeline` onto this branch, or a child onto `main` after a squash.** Rejected for two reasons. It needs a force push, which the 1.2.0 settings deny in every form (D4). It also changes the commit ids that the evidence of C1 and C2 records.
- **A plain `git merge origin/main` after a squash.** Rejected, as the default and as a fallback. It conflicts in every file that the child re-edited, and it can silently bring back what the child removed. A plain merge runs only after `git merge -s ours S`, when its base is S. GitHub's "Update branch", "Resolve conflicts" and "Squash and merge" do the same merge on a child that has not taken S, hence the owner's part.
- **Stack this branch on `feat/ci-pipeline`.** Rejected. C2's remaining tasks need 1.2.0 (D11), and the owner asked for the standard first.
- **Fold the move into `ci-pipeline`.** Rejected. Article 9 makes it its own reviewed change, and each change has one branch.

### D2. The pin, the constitution copy and how the standard is read

- **The pin:** the manifest's `standard` field holds `1.2.0` and is the record of the version (Article 9). `AGENTS.md` names the field, as the template does, not the number. Three files state the number too: the constitution copy's header (next bullet), `openspec/config.yaml`, whose template asks for it, and the development guide. Every other reference names the field, and the guide's refresh steps find each of them (verification of task 6.5).
- **The constitution copy:** `docs/constitution.md` is the tag's `constitution.md`, adapted exactly as the 1.1.0 copy was:
  - three header rows: project, standard followed (version, tag and commit), adaptation date;
  - the opening paragraph, which says that this file is the project's copy and where it is linked from;
  - links to the standard's files written as text ("the standard's `project-structure.md`"), because those files are not in this repository. Two of them also point to the project's own file: its specialists, and its trace-tag convention;
  - the "Project adaptation" section at the end, which gains two bullets: the project structure, and the stricter force-push rule (D4).
  - No rule is removed or loosened. The standard's own sentence on force pushes stays as written.
- **The README's procedure:** "For AI agents: start here" reads the standard at the tag with the owner's GitHub CLI session, and puts the whole standard in `$HOME/.door-standard/<tag>`. This project departs from it in three points:
  - **the tool:** the GitHub REST API with the credential git already uses, because this machine has no GitHub CLI;
  - **the place:** the whole standard sits in `.door-standard/` at the repository root, ignored and never committed. A folder outside the repository would break `AGENTS.md`, section 8: no private folder outside it is authorized;
  - **the method:** the copy is built file by file. The owner asked on 2026-12-21 that repositories be read, never cloned or downloaded, and on 2026-12-22 that the whole standard sit in the project folder.
- **The exception:** the README's step 4 puts a project's exception in its `AGENTS.md`, with the owner's approval and date. Section 8 therefore records this one, with those two dates, and the pull request asks the owner to confirm its wording.
  - What the README's procedure protects still holds. Every file is read at the tag, and its git blob hash must match the tag's tree. A copy that fails the check is never read.
- **`.door-standard/`:**
  - Each refresh replaces it with the tag's files and checks every blob hash. It was refreshed this way on 2026-12-23: 58 files, 0 mismatches.
  - A deny rule, `Edit(.door-standard/**)`, keeps Claude Code's file tools from editing it (D4). Claude Code applies `Edit` rules to all of its file-writing tools and matches no `Write` rule, so no `Write` rule is added.

Alternatives considered:
- **Repeat the version number in `AGENTS.md`.** Rejected: two records drift, and the template names the field.
- **Delete `.door-standard/` and follow the README.** Rejected. The owner asked for the copy inside the project, and the procedure needs the GitHub CLI and a folder outside the repository.
- **Record nothing.** Rejected by the Precedence paragraph: a conflict with the standard is never resolved silently.

### D3. The manifest of an inherited product

Proposed content (owner's approval pending):

| Field | Value |
|---|---|
| `version` | `1` |
| `standard` | `1.2.0` |
| `product` | `DoorPortafolio` |
| `origin` | `inherited` |
| `specWorkflow` | `openspec-only` |
| `agentTools` | `["claude"]` |
| `approval` | `by`, `on` and `reference` empty until task 7.3 |
| `rule` | What the file declares, how it is approved and renewed, and that its approval is pending |
| `apps` | One app: `name` and `role` `landing`, `stack` `node`, `path` `.`, `sourceRoots` `["."]`, `layout` `legacy` |
| `packages` | None |
| `mappings` | None |
| `exceptions` | The 23 entries below |

| Exception paths | Rule they depart from (`project-structure.md`) | `change` |
|---|---|---|
| `server.js`, `package.json`, `package-lock.json`, `.env.example` | Section 2.3: application code, build files, lockfiles and `.env.example` sit in the app | `move-site-to-apps-landing` |
| The nine pages (`index.html`, `sobre-mi.html`, `experiencia.html`, `habilidades.html`, `proyectos.html`, `certificaciones.html`, `filosofia.html`, `contacto.html`, `cv-print.html`), `assets`, `components`, `css`, `js`, `robots.txt`, `sitemap.xml` | Section 2: nothing else is tracked at the root | `move-site-to-apps-landing` |
| `scripts/generate-pdf.js`, `scripts/scrape-to-airtable.js` | Section 7: no file sits directly in `scripts/` | `move-site-to-apps-landing`, which moves them to `apps/landing/scripts/` |
| `scripts/link-agent-artifacts.sh` | Section 7 | `move-link-script-to-scripts-dev` |
| `DOCUMENTACION.md` | Section 2 | `legacy-documents` |

- **Each exception** has all seven fields of section 9.1.
  - `reason` says in one sentence what the entry is and why it is still where it is.
  - `source`, `approvedBy` and `approvedOn` stay empty until task 7.3. Then `source` names the owner's decision with its date and this pull request.
  - Whichever change removes a path also removes its exception. For example, `fix-cv-generation` may retire a CV script before the move.
- **Role:** `landing`. The site is public, with no sign-in. Its `/api` routes are its own back end, in the same process and on the same Render service. A second app would need a second deployable.
- **Why the app's own files are exceptions:**
  - Section 2 tracks a root entry outside its tree only as an app's `path`, a mapping or an exception.
  - `server.js` is not the app's path, which is `.`. A check written to the text (item 2) would therefore fail every one of the app's 19 root entries.
  - Section 9.2 makes everything else that departs from the file an exception.
- **Mappings:** none.
  - A mapping's key must be a path that the file defines (item 12). `scripts/dev/` is such a path, but `scripts/dev/link-agent-artifacts.sh` is not, so the link script is an exception.
  - `apps/landing` → `.` would repeat `apps[].path`. Section 9.2 keeps mappings for the other standard paths.
- **Where 1.2.0 speaks and the project cannot comply yet:**
  - **The root entries** (sections 2, 2.3 and 9.2): the exceptions above, removed by the move.
  - **The stack row** (sections 5.2, 5.3 and 12): `node` is "Node.js with TypeScript", with `tsconfig.json`, `src/` and `main.ts`.
    - No row fits a JavaScript server with a static front end, and section 12 makes a new row an amendment.
    - `node` is proposed as the nearest row, because its gate tools apply to every JavaScript app (stack profiles, section 3).
    - Until an amendment lands, a check would fail items 1 (`sourceRoots` not in the row's `src/` form) and 4 (no `tsconfig.json`). Both are rows of the gap table (D12).
  - **The app's name as its identity** (section 3.2): it cannot hold at `.`. It holds after the move.
- **Where 1.2.0 is silent** (the owner chooses; an amendment is proposed):
  - **the `path` of an app at the repository root:** `.` is proposed;
  - **the root `scripts/`:** it is also the app's optional `scripts/` (sections 3.3 and 7). The two CV scripts are listed as exceptions, the safe reading.
- **The approval:** committing the manifest with empty approval fields is acceptable on three conditions:
  - no check reads the manifest yet. Section 10's item 1 (an incomplete `approval`) and item 12 (an exception with an empty field) are conditions of the check, not of a commit;
  - the exceptions' approval fields stay empty too;
  - task 7.3 is a precondition of the merge, and the pull request says so.

  The fields are never filled from the owner's request of 2026-12-23, which asked for the move to 1.2.0, not for this manifest.
- **Moves:** none in this change. The proposed changes are:
  - `move-site-to-apps-landing`: moves the site to `apps/landing/`, with the CV scripts in `apps/landing/scripts/`. It needs the owner to change Render's root directory at the moment of the merge, and a search for every consumer of each path (C3.8).
  - `move-link-script-to-scripts-dev`: moves the link script to `scripts/dev/`, with every link to it.
  - `legacy-documents`: carries out the owner's answer to the open question on the legacy documents (development guide).

Alternatives considered:
- **Only `path: "."`, with the app's files counted as the app.** Rejected after the design review. Sections 2 and 9.2 leave the app's root entries without a form, so a check written to the text would fail all 19.
- **Map each root entry.** Rejected: `apps/landing/server.js` is not a path that the file defines (item 12).
- **Move the site to `apps/landing/` now.** Rejected: it changes Render's settings, which only the owner touches, and every path in the repository. An inherited product maps first (section 9.2).
- **Choose a stack or a path on the agent's own judgment.** Rejected by the Precedence paragraph: where the standard is silent, the owner chooses.

### D4. Shared settings, force pushes and the real database

- **Template rules:** every rule of the template's `deny` and `ask` lists that `.claude/settings.json` lacks is added: 26 deny rules (15 Bash, 9 `Read`, 2 `Edit`) and 2 ask rules.
  - They are added in the template's order, each in the group of its kind.
  - Each new Bash rule gets its PowerShell twin, as the development guide's rule says.
  - `Read(!.env.example)` stays after `Read(.env.*)`, as in the template.
- **What `Read` and `Edit` rules cover:** Claude Code's file tools, and the file commands that Claude Code recognizes in Bash. PowerShell commands are not covered.
  - Each signing-key `Read` rule therefore gets a `PowerShell(Get-Content *.<extension>*)` twin, as the `.env` rules already have: 6 rules.
  - The PowerShell `.env` rules stay as they are. A `Get-Content *.env.*` twin of `Read(.env.*)` would also deny `.env.example`, and a PowerShell rule cannot carry an exception.
  - `Select-String`, PowerShell's grep, prints the lines it matches. So the `.env` and signing-key rules also get `Select-String` twins: 5 and 6 rules (review of task 6.4).
  - Bash rules are not a security boundary (the standard's `configuration.md`, section 4). The hook and CI stay the enforced form.
- **The standard's copy:** `Edit(.door-standard/**)` (D2).
- **The tool-managed skills in a worktree** (review of task 6.4): a path rule without a leading `/` or `**/` is anchored at the session's folder. The template's `Edit(.agents/skills/**)` therefore misses the copy in a worktree, which the `using-git-worktrees` skill puts in `.worktrees/<branch>/`. `Edit(**/.agents/skills/**)` reaches it.
- **One deny rule per real database** (`configuration.md`, section 4): "denies its client pointed at that database's name". The only real database is the Airtable base named by `AIRTABLE_BASE_ID`. Its clients:
  - any HTTP client pointed at Airtable's API. The existing host rules already deny them in Bash, PowerShell and WebFetch: the API serves only the real base, so the host names it;
  - the scraper, which writes to the base. `npm run sync-cv` and its `node` rules already deny it;
  - the site's own server. It loads `.env` through dotenv and reaches the base on its first `/api` request. New rules deny its plain start: `npm start`, `npm run start`, `npm run dev` and `node server.js`, each bare and with arguments, in Bash and PowerShell (16 rules).
    - The review of task 6.4 found usual variants that passed, and 22 more rules deny them: `node` with a path or options before `server.js` (`node *server.js`), `node server`, `npm restart`, `npm run-script`, and npm options before `start` or `dev`.
    - `node *server.js` also denies `node --check server.js`. The test suite and the linter cover the file's syntax.
  - the deployed site. Its `/api` routes reach the real base with the production key, and no agent task targets production. WebFetch of its domain and of Render's hosts (`*.onrender.com`), and any command that names an `/api` path on either, are denied (7 rules; review of task 6.4).
  - The test harness of `ci-pipeline` starts `server.js` from Node as a child process, with its providers replaced, so these rules do not touch it. A live demo with real data needs the owner, as `AGENTS.md`, section 8, already says.
  - `npm run generate-cv` is not a client of the base. It prints a page of the public site, and `fix-cv-generation` owns it.
- **Agent instructions that start the server** (found during apply, completed by the review of task 6.4): the `show-spec-working` skill, in its frontend and backend steps, the environment line of the `qa-test-architect` agent, and `AGENTS.md`, section 8.
  - `npm start` was never safe with test doubles: npm runs a script from the package root, where dotenv loads the real `.env`. So does any start from the repository root.
  - Only the test harness of `ci-pipeline` and the development guide's local endpoint check start the server, with every guard of the check: a working folder outside the repository, an environment built from scratch with no provider credential, and both providers answered by test doubles (the harness) or blocked at a sink (the check).
  - Nothing answers the providers on this branch. A demo that needs their data, or that sends e-mail, is a blocker that the agent reports.
  - `AGENTS.md` said that agents never start the server and that the deny rules block it, which also forbade the harness and the check. It now says that agents never start it from the repository root, names the two ways that may, and says that the rules block the usual forms without being a boundary.
- **MCP servers, plugins and connectors** (review of task 6.4): `configuration.md`, section 4, allow-lists them per project and reviews them like dependencies, which the owner approves (constitution C5.8).
  - No project file allow-lists any. The sessions on the owner's machine load servers from the owner's own settings, among them one that runs shell commands and reads files. Only an `mcp__…` rule reaches an MCP tool; the Bash, PowerShell, `Read` and `Edit` rules do not.
  - `AGENTS.md`, section 8, and the development guide now say that none is allow-listed, so agents use none for the project's work. The pull request asks the owner to decide, server by server, whether to allow-list it or to deny it with an `mcp__…` rule.
  - The project's files do not name the owner's servers, because the repository is public.
- **Kept rules:** every existing rule stays. `Bash(gh pr merge *)` and `PowerShell(gh pr merge *)` stay in `deny`, which is stricter than the template's `ask`. They are also listed under `ask`, so that the template's list is present as written. A deny rule takes precedence over an ask rule.
- **Counts:** deny rules go from 106 to 223. The first 64 are 26 template rules, 15 Bash twins, 6 key twins, 1 for the standard's copy and 16 for the server's plain start. The review of task 6.4 added 53: 22 for the server's variants, 7 for the deployed site, 11 `Select-String` twins, 12 for grouped force flags and 1 for the tool-managed skills in a worktree. Ask rules go from 0 to 3.
- **Force pushes:**
  - The template denies them in every form, including `--force-with-lease=<branch>:<sha>`.
  - The 1.2.0 constitution (Article 6) and the project-instructions template (its line on commits and pushes) still allow that form.
  - The project takes the stricter rule: never force-push. Article 9 lets a project add stricter rules without an amendment ("What a project adapts").
  - Every allowance in the project's files goes: `AGENTS.md`, section 8; the base standards; the development guide; the `devops-infrastructure` agent; the `commit` skill; and the plan of `cleanup-unused-files` (task 1.2).
  - The constitution copy keeps the standard's sentence, and its "Project adaptation" section records the stricter rule.
  - An amendment that aligns the constitution and the template with the settings is proposed to the owner.
  - Grouped short options, such as `git push -fu`, escape the template's `-f` rules. Their usual forms, `-fu` and `-uf`, are denied too (12 rules; review of task 6.4).
  - Unique prefixes of the long options, and a forced update through the API, stay unnamed. The control that holds is on GitHub: a ruleset that blocks force pushes and deletions on every branch. The pull request asks the owner for it.
- **When the rules apply:** Claude Code watches `.claude/settings.json`. The probes of task 3.1 run right after the edit, and they show whether the running session applies the new rules. If it does not, the rules apply from the next session.

Alternatives considered:
- **Keep the force-push allowance through an owner exception.** Rejected: it loosens a minimum rule for no benefit, because guarded merges cover the stacked branches (D1).
- **Add `git * push` forms of the force rules.** Rejected. The template has none. Agents in this project push with `git push`. The hook protects `main`, and a force push to a change branch is recoverable.
- **Write the base id into a deny rule.** Rejected. The host rules already name the only API that serves the base, so the rule would add nothing, only another copy of the id. The id is already public as a fallback in `server.js` (AS-8). No change owned that fallback, so the backend standards' known gaps give it to `secure-airtable-proxy` (review of task 6.4).
- **Add `Write(.door-standard/**)`.** Rejected, because Claude Code matches no `Write` path rule (D2).

### D5. The hook

`scripts/git-hooks/pre-push` becomes the 1.2.0 template, word for word, so its git blob hash equals the tag's. It holds:
- the `main` block, which runs before anything else, so a deletion of `main` is blocked too;
- a branch deletion skipped;
- the warning while `scripts/quality/structure/check-structure.mjs` is missing;
- the call of the check on the commit of each pushed ref, once the check exists.

The change that adds the check deletes the warning block. The tests feed the simulated input of the standard's `configuration.md`, section 6, with the real `HEAD`:
- a push to `main` exits 1;
- a push to a branch exits 0 with the warning;
- a branch deletion exits 0 without the warning;
- a deletion of `main` exits 1;
- a branch and then `main` in one push exits 1;
- `main` and then a branch in one push exits 1.

`controls.cjs` proves that each case can fail: the previous hook fails two, a hook that blocks nothing fails five, and the template without its deletion case fails exactly the branch deletion. That last control came with the review of task 6.4.

The development guide's install step gains one check after the copy (review of task 6.4). Git must run hooks from the folder that the hook was copied to, which `git rev-parse --path-format=absolute --git-path hooks` names, a configured hooks path included. The installed hook must also equal the file. Without that check, a configured hooks path would leave the copy inert, and nothing on that machine would block a push to `main`. The standard's `configuration.md`, section 6, and the template's comment install the hook the same way, without the check, so the pull request proposes it as an amendment.

### D6. Root files

- **`.editorconfig`** (new): `root = true`, plus UTF-8, LF and a final newline for every file. These are the rules the standard lists; no rule for one stack is added.
- **Final newlines:** `README.md`, `docs/standards/documentation-standards.md` and `ai-specs/skills/writing-skills/graphviz-conventions.dot` end without one. Each gets its final newline. The `.dot` file belongs to an adapted skill, not a verbatim copy (development guide, "Imported artifacts").
- **`.nvmrc`: not added, recorded as a gap (D12).**
  - Render reads `.nvmrc` when no `NODE_VERSION` variable or `.node-version` file is set. Adding it before the owner states production's version could change production's Node.js at the next deploy.
  - `ci-pipeline` adds it with production's version once the owner answers question 1 of pull request #3. CI then reads it with `node-version-file`, as 1.2.0 says.
- **`LICENSE`:** it already holds the proprietary notice of C4.8.
- **`docs/README.md`** (new): the index of every document in `docs/`, which 1.2.0 makes mandatory.

### D7. Ignore rules

- `.claude/*` with `!.claude/settings.json` replaces the separate `.claude/` lines. It also covers `.claude/worktrees/`.
- `.cursor/` is ignored whole, because Cursor is not in `agentTools`.
- The patterns of `project-structure.md`, section 11, that `.gitignore` lacks are added, because `configuration.md`, section 14, asks for every one of them: the installed dependencies of other stacks (`.venv/`, `Pods/`), database backups and files, keystores and signing files, packaged binaries, workspace and machine files, and design sources.
- Section 11 also lists "keys and certificates with private keys" without a pattern. The review of task 6.4 found them not ignored, so `*.pem`, `*.key`, `id_rsa*`, `id_ed25519*` and `id_ecdsa*` are added.
- The real database's exports are CSV files from Airtable's interface (the review of task 6.4). `AGENTS.md` asks for an export before any write, so `*.csv` is ignored; no CSV file is tracked.
  - The backup comment named "the owner's authorized backups folder", which does not exist yet (`AGENTS.md`, section 8). The comment now says so, and the pull request asks the owner to name one (constitution C5.7).
  - An export in JSON cannot be ignored by pattern. It stays outside the repository by the same rule.
- `coverage/` becomes `/coverage/` (review of task 6.4). Unanchored, it also ignored `scripts/quality/coverage/`, where the standard keeps `coverage-floors.json` and `critical-modules.json` (`project-structure.md`, sections 7 and 8). `git add` would refuse them, and forcing them in would fail item 11 of the structure check. Coverage reports go to `artifacts/` (section 11), which stays ignored, and so does a tool's default `coverage/` folder at the root.
- The check:
  - `git ls-files -ci --exclude-standard` lists no tracked file;
  - `.claude/settings.json`, `.env.example` and the three registries of `scripts/quality/` (`coverage/coverage-floors.json`, `coverage/critical-modules.json` and `trace/trace-floors.json`) are not ignored;
  - the link folders, `.claude/worktrees/`, `.claude/settings.local.json`, `.door-standard/`, `artifacts/`, a root `coverage/` folder, `.cursor/`, `.env.local`, a signing key, a private key and a CSV export are ignored.

### D8. The structure check: a gap and a change of its own

The check holds twelve conditions, each with its tests, and it enforces a manifest that the owner has not approved yet.
- This change records the check's absence as a gap: in the gap table (D12), in the pull request, and in the warning that the hook and CI print.
- It also proposes a new change, `structure-check`. That change writes `scripts/quality/structure/check-structure.mjs` with its tests, wires the check into the hook and CI, and deletes both warning blocks. It also updates the development guide's pointer to `hook-cases.cjs`, whose cases expect the warning (review of task 6.4).
- **When it can start:** after `ci-pipeline` and after `.nvmrc` exists, because the hook runs the check with the Node.js version of `.nvmrc`. It also waits for two of the owner's answers:
  - the stack-row amendment (D3);
  - the gap table (D12).

  Without them, the check either fails this tree or builds unapproved rules into its code.
- The standard asks the first product that writes the check to propose it upstream as `templates/structure/`.

Alternative considered:
- **Write the check here.** Rejected: it would triple this change, and part of what it reads waits for the owner's decisions of D3 and D12.

### D9. Sonar's analyzers: gap 26

- **What changes:** this project adds no Sonar analyzer. The stack profile and the plan of `lint-and-complexity-gates` drop eslint-plugin-sonarjs. ESLint (MIT) stays.
- **Cognitive complexity:** it comes from SonarQube Cloud's S3776 rule in CI once the owner connects the repository (an open question). Until then it is a declared gap that the specialist review checks.
- **Analyzers already in use:** the repository configures none. The owner's editor runs one (next bullet), and the development guide records it as a licence risk.
- **The IDE** (found during apply): Claude Code reads the diagnostics of the VS Code window it connects to, and that window runs SonarQube for IDE.
  - On 2026-12-23, after the agent edited a report script, diagnostics with Sonar rule keys (`javascript:S4036`, `javascript:S4624`, `javascript:S7772`) reached it. That is the use that gap 26 holds back.
  - Until the owner decides, the agent does not act on those findings.
  - The pull request asks the owner to turn the analyzer off in that window or to accept the risk.
- **The owner's earlier request:** the owner named SonarJS on 2026-12-22. Version 1.2.0, which the owner asked to apply on 2026-12-23, holds it back until the owner decides gap 26, so the question is asked again.

### D10. The web gates

The stack profile lists W1 to W6. Each has a change that owns it, or a reason it does not apply:
- **W1** (end-to-end on three browsers): the browser suite. That is `browser-test-suite` if the owner approves the split (question 2 of pull request #3), and `ci-pipeline` otherwise.
- **W2** (accessibility): axe runs in the same browser suite. The signed manual screen-reader case is a genuinely manual check, made by the owner in the joint session of the mandatory task steps.
- **W3** (Lighthouse CI): the browser suite. The development guide's "Later" becomes that change.
- **W4** (ZAP baseline, the MDN HTTP Observatory grade, and CSP):
  - security headers and CSP are server code, owned by `secure-airtable-proxy` and `harden-contact-email` (backend standards, known gaps);
  - the Observatory grades a deployed URL, so the owner decides when it scans production;
  - the ZAP baseline runs against a QA environment, which does not exist, so it stays a declared gap.
- **W5** (technical SEO): a known failure today. The fallback of `server.js` answers every unknown path with `index.html` and status 200, which is a soft 404. `secure-airtable-proxy` already owns the static serving of the root, so it takes the fallback too, as a new row of the backend standards' known gaps. The missing `og:image` stays with `content-and-accessibility-fixes`.
- **W6** (PWA): does not apply, because the site is not a PWA.

### D11. What `ci-pipeline` inherits

After its merge of this branch, `ci-pipeline` updates its plan before its next task (constitution 2.5):

| `ci-pipeline`'s plan today | 1.2.0 target | Rule (`project-structure.md`) |
|---|---|---|
| `scripts/qa/coverage/` (gates, `coverage-scope.json`, `critical-modules.json`) | `scripts/quality/coverage/`, with `coverage-floors.json` and `critical-modules.json` | Section 7 |
| `scripts/qa/trace/` (`trace-check.mjs`, `trace-floors.json`) | `scripts/quality/trace/` | Section 7 |
| `scripts/qa/audit/`, `scripts/qa/lockfile/`, `scripts/qa/docs/` | Under `scripts/quality/`, the checks that judge the tree; a guard that selects jobs goes to `scripts/ci/` | Section 7 |
| `scripts/coverage-exclusions.json` (the tooling's registry) | A path under `scripts/quality/coverage/`; C2 chooses the name | Section 7: no file directly in `scripts/` |
| The app's `coverage-exclusions.json` at the root | Stays at the root while the app is there, with its manifest exception | Sections 3.3 and 9.3 |
| `tests/` | `test/`, the `node` row's folder for tests that span modules, with its manifest exception while the app is at the root | Sections 5.2 and 9.3 |
| `qa-artifacts/` (reports) | `artifacts/` (already ignored) | Section 11 |
| `.gitleaks.toml` and `.gitleaksignore` at the root (its D11; task 11.3) | Under `scripts/quality/`, passed to gitleaks by path; a file that gitleaks can read only from the root gets a manifest exception | Sections 2 and 2.3; item 2 |
| `.github/tools/openspec/`, the CLI's tool lockfile (task 11.2), with its Dependabot entry | `.github/` holds only the entries that section 8 lists. The CI skeleton installs the pinned CLI with `npm install --global`; any other place needs the owner's approval | Sections 2 and 8; item 8 |
| The merge plan: a rebase onto `origin/main`, pushed with `--force-with-lease`, and the pull request targeting `main` before #2 merges (its Migration Plan; task 18.2) | The pull request targets this branch until this pull request merges (D1). It then takes `main` through the guarded merge of the development guide, with the owner's part | Not a structure rule: D1, D4 and `AGENTS.md`, section 8 |

- **Scripts that CI runs:** the job selection, the guards and the checks are POSIX `sh` or `.mjs` files that use only Node's standard library (section 7).
- **Registries:** they are JSON already. Only their paths change. The anchored `/coverage/` of D7 keeps `scripts/quality/coverage/` out of the ignore rules.
- **CI and GitHub files:**
  - the CI skeleton's structure guard step and placeholder grep;
  - the pull-request template's structure line;
  - Dependabot: npm at `/`, github-actions at `/` and `/.github/actions/*`, and `/qa` once `qa/` exists. The npm entry of `.github/tools/openspec/` goes with that folder;
  - `.nvmrc`, read with `node-version-file`, once the owner answers (D6).
- **The manifest:** each new root entry of the app (`test/`, `coverage-exclusions.json`) gets its exception. Every change to `exceptions` renews the owner's approval (section 9.1), so `ci-pipeline` asks for it in its pull request.
- **The check of the plan update:** on `feat/ci-pipeline`, `git grep -n -i -e rebase -e force-with-lease -- openspec/changes/ci-pipeline` prints only prohibitions, and `git check-ignore --no-index` matches none of its registry paths. The last three rows of the table came with the review of task 6.4.

### D12. The rules this change cannot apply yet: the gap table

Article 9 asks a version move to apply each new rule or to record the owner's dated exception. The table below goes to the development guide and to the pull request.

| Rule of 1.2.0 | Check item | Change that closes it | Owner's decision |
|---|---|---|---|
| The structure check exists and passes (C3.11, item 4; section 10) | All | `structure-check` | Its place in the queue |
| `.nvmrc` at the root (section 2.1) | 2 | `ci-pipeline` | Production's Node.js version (pull request #3, question 1) |
| `qa/`, the QA workspace, because the app's role is `landing` (section 2; the QA standard, section 1) | 2 | The browser suite (D10) | Where the browser suite goes (pull request #3, question 2) |
| `.github/` with the CI workflow, Dependabot and the pull-request template (sections 2 and 8) | 2, 9 | `ci-pipeline` | None |
| The registries `trace-floors.json`, `coverage-floors.json` and `critical-modules.json` under `scripts/quality/` (sections 7 and 8) | 9 | `ci-pipeline` | None |
| The app's `coverage-exclusions.json` (sections 3.3 and 8) | 4, 9 | `ci-pipeline` | None |
| A stack row that fits the app (sections 5.2, 5.3 and 12) | 1, 4 | An amendment to the standard | Whether to propose it |
| The app in `apps/landing/`, named by its folder (sections 2, 2.3, 3.2 and 9.2) | 2, carried by the manifest's exceptions | `move-site-to-apps-landing` | The move, and Render's root directory |
| No file directly in `scripts/` (section 7) | 8, carried by the manifest's exceptions | `move-site-to-apps-landing`, `move-link-script-to-scripts-dev` | The moves |
| `DOCUMENTACION.md` at the root (section 2) | 2, carried by the manifest's exceptions | `legacy-documents` | The open question on the legacy documents |
| The manifest's approval (sections 9.1 and 9.3) | 1, 12 | This change, task 7.3 | The manifest |
| The web gates W1 to W5 (stack profiles) | None | D10 | None |
| Cognitive complexity without a Sonar analyzer (gap 26) | None | `lint-and-complexity-gates`, with SonarQube Cloud | Connecting SonarQube Cloud |

- When the owner approves the table, task 7.3 records one exception in `AGENTS.md`, section 8, with its date, pointing to the table. It covers only the rows that the manifest does not carry. The manifest's exceptions record the other three rows, with their own approval (constitution, Article 9), so no row has two records.
- Each row ends with the change it names, which deletes the row.
- The review of task 6.4 corrected the check items:
  - item 12 fails every exception with an empty approval field;
  - section 2 lists `.github/` with no condition, so item 2 also fails;
  - a missing entry fails neither item 7 nor item 8;
  - item 9 also requires the registries, the app's among them.

## Risks / Trade-offs

- **An unapproved manifest is committed.** Its approval fields stay empty until the owner approves, and no check reads it yet. If the owner rejects it, the next commit changes it before anything enforces it.
- **The manifest lists 23 exceptions.** The list is long because the app is not in `apps/landing/`. Each exception goes when its change lands, and the move removes 21 of them at once.
- **A wrong tree could pass through `-s ours`.** Guards A and B, on the one commit P, are mandatory before it, and guard C proves the tree afterwards. The plain merge that follows has S as its base, and two equalities of patch ids prove what it brought.
- **The recipe proves the tip it starts from, not that tip's history.** A merge of `main` made before it cannot be detected afterwards when `main` gained nothing after the squash. So the preconditions stop when S is already in the child, and the owner's part keeps GitHub's merge buttons off a child until its guarded merge is pushed (D1).
- **No agent can repair a branch by rewriting it.** A bad commit is fixed by a new commit, which is the standard's intent.
- **Agents never start the server from the repository root.** Only the test harness and the local endpoint check start it, with their guards. A live demo with real data needs the owner, which `AGENTS.md` already requires.
- **`Read(!.env.example)` may not reopen `.env.example`.** That happens if Claude Code evaluates each rule alone. The probe of task 3.1 shows it. A failure becomes a note to the owner and a proposed amendment, not a reason to drop a template rule.
- **The new rules may bind only the next session.** The probes of task 3.1 show which.
- **The warning blocks could stay forever.** The change that adds the check must delete both blocks. A later deletion of the check then fails instead of warning (the CI skeleton's comment).

## Migration Plan

1. Fold the design review into this plan (done). Then task 1.2: the plan update of `cleanup-unused-files` on its own branch, pushed, with the body of pull request #2 updated. This branch then fast-forwards.
2. Implement and verify on `feat/adopt-standard-1-2-0`. Push, and open the pull request against `fix/cleanup-unused-files`, as a draft that asks the owner's questions.
3. Merge this branch into `feat/ci-pipeline`, resolving `openspec/release-scope.json`, and push. Retarget #3 to this branch, and update the merge-order sections of #2 and #3.
4. The owner answers. Task 7.3 fills the approvals, and `ci-pipeline` merges this branch again.
5. Before #1 merges, check that its head holds `main`'s tip, and retarget #2 to `main`. After each squash merge, the child takes `main` through the guarded merge of D1, with P and S read from the parent's merged pull request. Until that merge is pushed, the owner does not use GitHub's "Update branch", "Resolve conflicts" or "Squash and merge" on the child.
6. Rollback: revert the squash commit of this pull request. Nothing outside the repository changed, and each machine reinstalls the previous hook from the file.

## Owner decisions

- **2026-12-21:** read repositories, never clone or download them (D2).
- **2026-12-22:** keep the whole standard inside the project folder (D2).
- **2026-12-23:** move to 1.2.0 before the queue continues (proposal, Why).
- **Pending, in this pull request:**
  - the manifest (D3);
  - the gap table, as dated exceptions until each change (D12);
  - the wording of the exception for the standard's local copy (D2);
  - the amendments: the `path` of a root app and the root `scripts/` (D3), a stack row for a JavaScript server with a static front end (D3), the force-push wording of the constitution and the template (D4), and a check in the hook's install step that git runs hooks from the folder it copies to (D5);
  - the owner's part of the guarded merge: a parent's head holds `main`'s tip before its merge, and GitHub's "Update branch", "Resolve conflicts" and "Squash and merge" stay unused on a child until its guarded merge is pushed (D1);
  - the merge rule: whether the exception asked in #2, in which the local checks stand in for the CI aggregate until `ci-pipeline` lands, also covers this pull request (D1);
  - where `structure-check`, `move-site-to-apps-landing`, `move-link-script-to-scripts-dev` and `legacy-documents` go in the queue (D3, D8);
  - gap 26 and SonarJS, and SonarQube for IDE in the VS Code window that Claude Code connects to: turn it off there, or accept the licence risk (D9);
  - the MCP servers, plugins and connectors that the sessions load: allow-list each one for the project, or deny it with an `mcp__…` rule (D4);
  - on GitHub: a ruleset that blocks force pushes and deletions on every branch, and secret scanning with push protection for the repository (D4);
  - the authorized backups folder for exports of the real database (constitution C5.7; D7);
  - optionally, a read-only token for reading the standard, instead of the credential git uses (D2).
- **Pending, in pull request #3:** production's Node.js version, which unblocks `.nvmrc` (D6), and the browser suite's place (D10).

## Review before code (Step 0b)

On 2026-12-23, `software-architect` and `devops-infrastructure` reviewed the first version of this plan, which was not yet committed. Every finding was checked against the standard at the tag and against the repository before it changed the plan. Two claims did not hold and are marked "not confirmed".

| Finding | Severity | Check | What changed |
|---|---|---|---|
| **Architecture 1.** D1 said that the merge after a squash is clean | Major | `git merge-tree` of #2 over #1's squash: 24 conflict hunks. Both branches add a `release-scope.json` entry at the same place | D1: the guarded `-s ours` recipe, the grandchild rule, the known conflict; tasks 7.2 and 7.4 |
| **Architecture 2.** The mappings and the exceptions had the wrong form | Major | Sections 9.1 to 9.3 and item 12 | D3: no mappings; the link script is an exception; the approval fields stay empty until task 7.3; `DOCUMENTACION.md` goes to `legacy-documents`, because `content-and-accessibility-fixes` does not cover it |
| **Architecture 3.** Two of the three "silences" are answered by the standard | Major | Sections 2, 2.3, 3.2, 5.2, 9.2 and 12; items 1, 2 and 4 | D3: one exception per root entry of the app; the points are split into "the standard speaks" and "true silences" |
| **Architecture 4.** The gaps were incomplete | Major | Article 9; sections 2, 3.3, 7 and 8 | D12, the gap table |
| **Architecture 5.** D11 did not match `ci-pipeline`'s real paths | Major | `ci-pipeline`'s design: `scripts/qa/…`, `scripts/coverage-exclusions.json`, `qa-artifacts/`. Not confirmed: registries written as `.js` modules; they are JSON | D11 rewritten as a table of paths |
| **Architecture 6.** D2 departs from the README without a recorded exception | Major | The README, "For AI agents: start here", steps 2 and 4 | D2: the exception in `AGENTS.md`, section 8; the rule `Edit(.door-standard/**)`; no `Write` rule, which Claude Code would not match |
| **Architecture 7, DevOps 5.** The proposal said that what Render serves does not change | Minor | `server.js`, line 15; `send` 1.2.1 ignores dotfiles by default | The proposal's Impact; the static root stays a known gap of `secure-airtable-proxy` |
| **Architecture 8.** The proposal said that 1.2.0 denies force pushes in every form | Minor | Constitution, Article 6; the template's line on pushes; the settings template | D4: a stricter project rule, and an amendment proposed |
| **Architecture 9.** Committing an unapproved manifest is acceptable, with conditions | Note | Section 10, item 1 | D3, "The approval"; task 7.3 |
| **Architecture 10.** `structure-check` needs the owner's answers first | Note | Section 10 | D8 |
| **DevOps 1.** Force-push allowances remain in eight files | Major | `git grep`, outside the archive | D4; tasks 1.2, 2.2 and 2.4 |
| **DevOps 2.** `Read(!.env.example)` needs its place and a test | Major | The template's order | D4; task 3.1's order check and probes |
| **DevOps 3.** `Read` rules do not cover PowerShell | Minor | The existing `.env` rules already have PowerShell twins | D4: 6 key twins |
| **DevOps 4.** One deny rule per real database | Minor | `configuration.md`, section 4; the existing host rules | D4: the server's start rules |
| **DevOps 6.** Three files lack a final newline | Minor | A scan of the tracked text files | D6; task 3.3 |
| **DevOps 7.** D10 named no owner for W3 to W5 | Minor | Backend standards, known gaps; the fallback of `server.js` | D10; task 5.4 |
| **DevOps 8.** The ignore check missed `.claude/worktrees/` | Minor | `.gitignore` | D7; task 3.4 |
| **DevOps 9.** The hook tests missed a deletion of `main` and pushes of two refs | Minor | The template checks `main` before it skips deletions | D5; task 3.2. Also `structure-check` waits for `.nvmrc` (D8) |
| **DevOps 10.** The expected counts | Minor | Template against settings: 26 deny and 2 ask missing | D4: 106 to 170 and 0 to 3, with `PowerShell(gh pr merge *)` listed under `ask`. `git * push` forms are not added (D4) |
| **DevOps 11.** Check ancestry before merging `main`; CI runs only on pull requests into `main` | Minor | Not confirmed for CI: `ci-pipeline` triggers on every pull request | D1: guard A |
| **DevOps 12.** `qa/` is a gap | Minor | Section 2 | D12 |
| **DevOps, question.** SonarQube for IDE could pass analyzer findings to the agent | Note | Claude Code reads the IDE's diagnostics | D9: a question to the owner |

## Review after code (task 6.4)

On 2026-12-23, `software-architect` and `application-security` reviewed the implemented change, staged and not yet committed. `devops-infrastructure` then reviewed the revised state, after the second plan update of `cleanup-unused-files`. Every finding was checked against the standard at the tag and against the repository before it changed anything. One more finding, outside this change's diff, went to the owner directly.

| Finding | Severity | Check | What changed |
|---|---|---|---|
| **Architecture 1.** Guards A and B of the guarded merge named two different commits, so a late commit of the parent that the child never merged passed both and was lost | Major | The development guide, "The guarded merge"; D1 | D1 and the guide: one commit P, the parent's head when it merged, for both guards |
| **Architecture 2.** The plain merge, the fallback of the guide and of `cleanup-unused-files`, can bring back what the child removed, with no conflict | Major | A scratch repository: after a plain merge, a line and a file that the parent added and the child removed came back, with exit 0. The recipe kept the removals, and both of its patch-id checks passed. The first check failed on the plain merge's result | D1 and the guide: a plain merge runs only after `git merge -s ours S`. The plan of `cleanup-unused-files` drops its fallback, on its own branch |
| **Architecture 3.** `AGENTS.md`, section 8, said that agents never start the server, which also forbade the harness and the endpoint check | Minor | The sentence was new in this change: commit `48dcef0` does not hold it | D4; `AGENTS.md`, section 8 |
| **Architecture 4, Security 6.** The start instruction of `show-spec-working` lacked the endpoint check's guards | Minor | The skill, Step 2 | D4; the skill names every guard |
| **Architecture 5.** The mandatory task steps still named standard 1.1.0, a second record of the version | Minor | `openspec-tasks-mandatory-steps.md`, line 3; Article 9 | The line names the manifest's field; the guide's refresh steps search for the old version |
| **Architecture 6.** The gap table's check items were wrong | Minor | Section 10, items 1, 2, 4, 7, 8, 9 and 12 | D12 and the guide's table |
| **Architecture 7.** "Every other departure is an exception" contradicted the gap table, whose rows have no exception, and task 7.3 recorded three rows twice | Minor | The manifest's `rule`; the constitution's "Project adaptation"; the proposal | The wording sends the rules that no path can meet to the gap table; D12; task 7.3 |
| **Architecture 8.** The inventory passed inputs that it should fail | Minor | It read the approval state from one field; it ignored the conditional root entries and the manifest's values; it had no `infra` row; item 12 was missing from its expected failures | `structure-inventory.cjs`, and a control for each case |
| **Architecture 9.** Two checks read the working tree, while the inventory and the link check read the index, and the settings check compared with `HEAD` by default | Minor | The scripts | Both checks fail when the working tree differs from the index; `--base` is required, and its commit is printed; new controls |
| **Architecture 10.** The controls' guard on the work folder compared paths with case, which Windows ignores | Minor | `controls.cjs`, the guard | Real paths and `path.relative`, as in the endpoint check of `cleanup-unused-files` |
| **Architecture 11.** Task 7.3 missed statements that go stale when the owner approves | Minor | The manifest's `rule`; `AGENTS.md`, section 4; the guide | Task 7.3 lists them |
| **Architecture, notes 1 to 3.** The guide's pointer to `hook-cases.cjs`; the wording of the local copy's exception, still to be confirmed; the renewal of the approval | Note | D8; `AGENTS.md`, section 8; section 9.1 | D8; `AGENTS.md` marks the wording as pending; the guide names apps, packages, mappings and exceptions |
| **Security 1.** No MCP server, plugin or connector is allow-listed, and the sessions load one that runs shell commands outside every rule | Major | `configuration.md`, section 4; constitution C5.8 | D4; `AGENTS.md`, section 8; the guide; a question to the owner |
| **Security 2.** Usual variants of the server's start passed the rules | Minor | The deny list | D4: 22 rules; `AGENTS.md`, section 8 |
| **Security 3.** No rule kept agents off the deployed site | Minor | Its `/api` routes reach the real base | D4: 7 rules |
| **Security 4.** `Select-String` prints the lines of `.env` and key files | Minor | Only `Get-Content` had twins | D4: 11 rules |
| **Security 5.** Grouped short options, such as `git push -fu`, escaped the force-push rules | Minor | No `-f` rule matches `-fu` | D4: 12 rules; the GitHub ruleset, a question to the owner |
| **Security 7.** The `qa-test-architect` agent's environment line started the server for its suites | Minor | The agent, line 16 | The line names the harness and the endpoint check |
| **Security 8.** Private keys were not ignored | Minor | Section 11 lists them without a pattern | D7: five patterns |
| **Security 9.** Exports of the real database were not ignored, and the backup comment named a folder that does not exist | Minor | Airtable exports CSV files; `AGENTS.md`, section 8 | D7: `*.csv` and the comment; the backups folder, a question to the owner |
| **Security 10.** D4's reason for not writing the base id assumed that the id was private | Minor | `server.js`, lines 21 and 45 | D4's alternative; a known gap of the backend standards, owned by `secure-airtable-proxy` |
| **Security 11.** The wording of the hash check did not say when it runs | Minor | `AGENTS.md`, section 8; the guide | "Checked at each refresh" |
| **Security 12.** The guide did not say how the token reaches the API without being printed | Minor | The guide's section on the local copy | The guide; a read-only token, an optional question to the owner |
| **Security 13.** The template's `Edit(.agents/skills/**)` misses a worktree's copy | Note | The settings' path rules | D4: `Edit(**/.agents/skills/**)`, with a probe |
| **Security 14.** Secret scanning and push protection on GitHub | Note | The repository's settings are the owner's | A question to the owner |
| **DevOps 1.** On a child that targets `main`, GitHub's "Update branch", "Resolve conflicts" and "Squash and merge" merge `main` against the old base, and the recipe cannot detect that afterwards | Major | A scratch repository. After a plain merge of `main` into the child, which is what "Update branch" does, the parent's line and file were back. With nothing on `main` after the squash, the guide's recipe passed every guard and check on that tip; with a later commit, only its first check failed. GitHub itself was not exercised | D1 and the guide: S must not be in the child yet, and the owner's part, also in the bodies of #2, #4 and #3 |
| **DevOps 2.** The unanchored `coverage/` ignored `scripts/quality/coverage/`, where the standard keeps two registries | Major | `git check-ignore --no-index -v`: line 16 of `.gitignore` matched both registries; sections 7, 8 and 11 | D7: `/coverage/`; task 3.4's probes; D11 |
| **DevOps 3.** The recipe gave no way back when a check failed, its checks became advisory after a conflict, and `--stable` ignores whitespace | Minor | The scratch repository: a rename on `main` of a file that the child edited made both checks differ with no conflict, and `git reset --keep` returned to the tip with a clean tree. `--stable` gave two indentations one id. `--verbatim` gave them two, ignored the order of the files, and git refuses both options together | D1 and the guide: the pull request merged, `main` recorded once, guard C on tree ids, `--verbatim`, a push only when every check holds, the way back, and the checks outside the conflicted paths |
| **DevOps 4.** Guard B stopped with no way forward when `main` gained a commit before the squash | Minor | The scratch repository: guard B stopped. A plain merge of S's first parent kept the child's removals, and the recipe then passed, with guard B against `git merge-tree --write-tree P S^1` and the second check measured from S | D1 and the guide: the recovery, and the owner's part, which keeps a parent up to date with `main` |
| **DevOps 5.** D11 missed four parts of `ci-pipeline`'s plan that 1.2.0 breaks | Minor | Its design, lines 222, 311 to 314 and 359 to 360; its tasks 11.2, 11.3 and 18.2; sections 2, 2.3 and 8; the CI skeleton's install of the CLI | D11: three rows, the registries line, the Dependabot line and the check of its plan update. `ci-pipeline` owns the changes |
| **DevOps 6.** The hook's install step did not check that git runs hooks from that folder | Minor | The guide, "After every clone", and the standard's `configuration.md`, section 6. On this machine both paths name the same folder and `cmp` finds the files equal. A configured hooks path was not reproduced, because the deny rule on that key also covers a scratch repository | D5 and the guide: the check after the copy; an amendment proposed |
| **DevOps 7.** No control made the branch-deletion case fail | Note | The template without its deletion case gives "6 pushes, 1 failed" | D5; a control in `controls.cjs` |
