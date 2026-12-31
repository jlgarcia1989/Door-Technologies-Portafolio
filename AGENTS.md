# DoorPortafolio - agent instructions

This project follows the Door Technologies Engineering Standard (repository `jlgarcia1989/Door-Technologies-Standard-Dev`) at the version in the `standard` field of `project-structure.json`. Agents read the standard only at that version's tag, as its README says ("For AI agents: start here"), and apply it as written; section 8 records how this project reads it. The constitution is [docs/constitution.md](docs/constitution.md), that tag's constitution adapted for this project; it wins over anything below except the owner's own words. Moving to a newer version is a reviewed change.

## 1. Core principles

- **Small tasks, one at a time.** Never go forward more than one step.
- **Type safety:** the code is JavaScript with no compiler, so types are guarded by hand:
  - validate every external input at its boundary: request bodies and route parameters on the server, form fields and API responses in the browser;
  - give every exported function and class a JSDoc type signature;
  - use strict equality, `const` by default, and no implicit globals.
- **Clear naming** for variables, classes, methods and functions.
- **Incremental changes** over large modifications.
- **Question assumptions** about roles, states and business constraints; verify in the code.
- **Pattern detection:** highlight repeated code and keep one canonical implementation per rule.

## 2. Language

- **Chat with the owner in Spanish,** every message, without exception.
- **Every technical artifact in English:** code, comments, error and log messages, documentation, schemas, configuration, scripts, commit messages, test names. Legacy names and comments in Spanish stay as they are until their code is touched; new names and comments are English.
- **Exceptions** (recorded with date and approver): none.
- **User-facing text** in Spanish.

## 3. Standards

- [Base standards](docs/standards/base-standards.md): cross-layer conventions (naming, errors, logging, testing, typing) that this file does not hold; never a copy of this file
- [Backend standards](docs/standards/backend-standards.md): the Express server
- [Frontend standards](docs/standards/frontend-standards.md): the static pages, CSS layers and ES modules
- [Documentation standards](docs/standards/documentation-standards.md)
- [OpenSpec tasks mandatory steps](docs/standards/openspec-tasks-mandatory-steps.md)
- [Development guide](docs/standards/development-guide.md): tools, pinned versions, commands
- Reference: [API specification](docs/reference/api-spec.yml) and [data model](docs/reference/data-model.md)

## 4. Project structure

- The repository follows the standard's `project-structure.md` (constitution C7.6), and `project-structure.json` at the root declares its apps, packages, mappings and exceptions.
- **Never create a root entry, an app, a package or a source folder that the standard's layout or the manifest does not allow.** Propose the amendment or the manifest change, and wait for the owner's approval.
- Inside an app with the standard layout: feature first (`features/<feature>/`), then `shared/` and `infrastructure/`, plus only the fixed folders of the app's stack row. An app with the legacy layout keeps its folders until the change that moves it.
- The structure check (`node scripts/quality/structure/check-structure.mjs`) does not exist yet. Until the change `structure-check` adds it, the development guide records the gap, and the `pre-push` hook prints a warning. Once it exists, run it before calling a change done; the hook and CI run it too.
- **App `landing`:** role `landing`, stack `node`, path `.` (the repository root), legacy layout. Each of its root entries is an exception of the manifest, which the owner approved on 2026-12-28.
  - **Server:** `server.js`, Express 5 (CommonJS) on Node.js. It serves the static files, proxies Airtable and sends e-mail through the EmailJS REST API. Configuration comes from environment variables: `.env` locally, Render in production.
  - **Pages:** the `*.html` files at the root, with shared fragments in `components/`, CSS layers in `css/` (`variables`, `base`, `layout`, `components`, `sections`), ES modules in `js/` (API clients in `js/services/`), and images in `assets/`.
  - **CV:** `cv-print.html` renders the CV from Airtable, and `js/cv-generator.js` turns it into a PDF in the browser with html2pdf.js.
- **Tests and gates:** `test/` holds the HTTP tests of the server, with their harness in `test/support/`. `scripts/quality/` holds the quality gates, and `scripts/ci/` the helpers of CI. Their commands are in the [development guide](docs/standards/development-guide.md#the-gates).
- **Scripts:** `scripts/`: the git hooks in `scripts/git-hooks/`, the link script, and the two CV scripts, run by hand (Puppeteer, jsdom).
- **Specifications and docs:** `openspec/` (specs, changes, registries) and `docs/`.
- **Agent artifacts:** `ai-specs/agents/`, `ai-specs/skills/`, and OpenSpec's tool-managed skills in `.agents/skills/`.
- **The standard:** its copy for agents sits in `.door-standard/`, ignored, never committed and never edited (the exception in section 8). The development guide says how to read and refresh it.

## 5. Planning model

Planning workflows (story enrichment, proposing, continuing or fast-forwarding a change) run on a high-reasoning model.

## 6. Agent artifacts and link integrity

- **Canonical sources:** agents in `ai-specs/agents/`, project skills in `ai-specs/skills/`, tool-managed OpenSpec skills in `.agents/skills/` (regenerated by `openspec update`, never edited by hand, never copied into `ai-specs`).
- Claude Code is the only agent tool this project supports. Its folders `.claude/agents/` and `.claude/skills/` hold links only, created by `scripts/link-agent-artifacts.sh` after every clone; `scripts/link-agent-artifacts.sh --check` verifies them. `.claude/settings.json` (shared deny and ask rules, at least those of the standard's `templates/claude-settings.json`) is versioned; `.claude/settings.local.json` is personal and gitignored. Start every agent session at the repository root: Claude Code reads the project's settings only from there.
- **Completion gate:** a change is incomplete if it leaves broken links, stale targets or duplicated canonical artifacts. Renaming or moving a file includes updating every link to it.
- The versions of the OpenSpec CLI and Playwright are pinned in the development guide, set up with the `bootstrap-spec-toolchain` skill, and upgraded only as a reviewed change.

## 7. Requests after apply

A fix or change requested after a change is applied and before its pull request is merged is a specification update first:
1. Update the affected artifacts (requirements, scenarios, design, tasks).
2. Regenerate artifacts with the matching skill if needed.
3. The specialists whose domain the request touches review the new part of the plan, and their `design` line in the review record is written again.
4. Implement only after the artifacts reflect the request.
5. Re-run verification and the reviews of the diff against the updated artifacts before the merge.

After the merge it is a new change (constitution 6.1).

## 8. Safety rules (enforced where possible)

- **Real data:** the Airtable base set by `AIRTABLE_BASE_ID` is this project's real database. It holds the CV content and the contact submissions, which are personal data. Never touch it, not even to read, unless the owner asks for that exact action. A write needs the owner's approval for that instance and a verified export first. One row is outside that rule, the one of the message that proves a delivery (recorded exceptions). There is no QA base and no test base: tests replace Airtable at the HTTP boundary.
- **The site's server** reads `.env` and reaches the base, so agents never start it from the repository root. Only the test harness in `test/support/` starts it ([development guide](docs/standards/development-guide.md#the-http-suite-and-its-harness)): from Node, with a working folder outside the repository and an environment built from scratch with no provider credential, and with a test double that answers for both providers. The deny rules block the usual starts, but they are not a boundary.
- **Real people:** EmailJS delivers real e-mail. No test, script or manual check sends one; tests replace EmailJS at the HTTP boundary. One case is the owner's alone: the message that proves a delivery after a release (recorded exceptions).
- **Production:** Render serves the site from `main`, so a merge is a release. Never change Render's settings or environment variables.
- Never operate a physical device outside a joint session the owner starts.
- Never commit secrets; mask them in any output. Local secrets live in `.env` (ignored); `.env.example` lists the names only.
- Commit, push and open pull requests without asking. The one exception is a change that repairs an open weakness: it is committed, and reaches this repository on GitHub only when the owner is ready to finish its release (recorded exceptions). Merge only with the owner's approval for that pull request and the CI aggregate green. Never push to `main`, never `--no-verify`, never rewrite `main` or a shared branch, and never force-push, in any form. That last rule is stricter than the standard's template and matches its settings (constitution, "Project adaptation"). A branch whose parent was squash-merged takes `main` through the guarded merge of the [development guide](docs/standards/development-guide.md#the-guarded-merge), never a rebase.
- **Browser windows on the owner's accounts** (a host, a domain, a cloud console): only for what the provider's command-line tool or API cannot do. Write the plan and wait for the owner's yes, open a visible window with the pinned Playwright, and run no command while the owner signs in, accepts terms, declares something in the company's name or handles a secret or payment data, from the first click of that step. Never ask for, type, read, download or store a password, a code or a key (the standard's `configuration.md`, section 16). No agent opens a page that lists people, and the log of a host counts as one, unless the plan names it, says whose data it shows, and `legal-compliance` has read it. In this project the rules above on Airtable, EmailJS and Render come first: no window opens on their consoles unless the owner changes those rules here, with the date. On 2026-12-31 the owner said yes to such sessions on the consoles of Render and Vercel, and to no other: each one waits for its own plan, which names every setting that it reads or changes and every rule that it needs changed, and which the owner approves before the window opens. Outside such a session, the bullet on production holds whole. No browser that an agent drives opens the deployed site, nor the site's server on this machine unless the test harness started it: their pages read the real base, and their form writes there and sends e-mail.
- Stop only processes you started. Resource limits for this 8 GB machine: at most 2 subagents besides the main session, one heavy suite at a time, and no browser that an agent drives, visible or headless, in parallel with anything else.
- Private folders outside the repository: none is authorized. Every personal folder of the owner is off-limits (constitution C5.7).
- **MCP servers, plugins and connectors:** none is allow-listed for this project, so agents use none for its work (the standard's `configuration.md`, section 4; constitution C5.8). Since 2026-12-31 the deny rule `mcp__*` blocks all their tools here, as the owner decided. The [development guide](docs/standards/development-guide.md#mcp-servers-plugins-and-connectors) says how one would come in.
- **Editor diagnostics:** SonarQube for IDE runs Sonar's analyzers, whose licence excludes use with AI (constitution C5.8). It stays off in every editor and workspace whose diagnostics an agent can read, connected mode included. Where the owner keeps it on in a workspace that an agent works in, no agent ever reads that workspace's diagnostics: the owner alone checks its problems panel and never passes its findings to an agent. Agents read editor diagnostics only in a folder where the [development guide](docs/standards/development-guide.md#sonars-analyzers) records, with its date, that the extension is off. Elsewhere they read none: they never ask the editor for them, and in a session connected to the editor they edit no code file (JavaScript, HTML, CSS, a shell script or a CI workflow, scratch scripts included); documents are still edited there until the owner decides otherwise. At any time, a diagnostic of SonarQube for IDE that arrives anyway is neither used nor quoted: the agent stops editing in that session, records only that one arrived and after which file, and that folder's confirmation is void until the owner renews it.
- **Recorded exceptions:**
  - 2026-12-22, approved by the owner: the repository is **public**, against the standard's "private repository" rule (the standard's `configuration.md`, section 7). Consequence: nothing private is ever committed, such as the standard's copy, legal dossiers, data exports or real personal data. How an open weakness can be abused is private too ([base standards](docs/standards/base-standards.md), section 13).
  - 2026-12-28, approved by the owner: until `ci-pipeline` lands, the local checks that a pull request records stand in for the CI aggregate, for pull requests #1, #2, #4 and #5 only. Each merge still needs the owner's approval for that pull request.
  - 2026-12-28, approved by the owner: the rules of the standard that this repository cannot apply yet, which are the rows of the gap table in the [development guide](docs/standards/development-guide.md#project-structure). Each row ends with the change that it names. The manifest's exceptions carry three of the rows, with their own approval.
  - 2026-12-31, approved by the owner with the plan of `adopt-standard-1-4-0`: a change that repairs an open weakness keeps its branch out of this repository on GitHub until the owner is ready to finish its release, against constitution C6.2 ("Always pushed"). Until then it is written in a clone that cannot push here, with a copy in a private repository of the owner that is not a fork of this one. The [mandatory steps](docs/standards/openspec-tasks-mandatory-steps.md), Step 0, hold the rule.
  - 2026-12-31, approved by the owner with the plan of `adopt-standard-1-4-0`: a release that changes neither what the site writes in Airtable nor the base goes out without a backup, against step 2 of the release in the standard's `methodology.md`, section 9. In such a release the site only reads the base and adds records, and each export would be one more copy of the visitors' messages. The others take their export first, and it leaves out the table of the messages when the release does not touch it ([infrastructure notes](docs/infra/README.md#before-a-release)).
  - 2026-12-31, approved by the owner with the plan of `adopt-standard-1-4-0`: the file of a public release, and the report of an audit of the whole product, leave out how many findings there were until the changes that close them are in production, against the report of the release in the standard's `methodology.md`, section 9. This repository is public, and a count would tell how much is open.
  - 2026-12-31, approved by the owner with the plan of `adopt-standard-1-4-0`: after a release that touches the contact form, its two routes or their variables, or after a change of those variables in the host, the owner may send one message from the page, with invented data and an e-mail address of their own, to prove that it arrives ([infrastructure notes](docs/infra/README.md#before-a-release)). It is the one case beside the bullet on real people. The owner then deletes its row by hand, with no export before it, against constitution C5.1 and the bullet on real data. No agent, test or script does either.
  - 2026-12-22, asked by the owner, with this wording to be confirmed by the owner in the pull request of `adopt-standard-1-2-0`: the standard's copy for agents is the gitignored `.door-standard/` folder at the repository root, never committed and never edited. The standard's README ("For AI agents: start here") puts it in `$HOME/.door-standard/<tag>`, a folder outside the repository, and reads it with the GitHub CLI.
    - Its files are read at the pinned tag through GitHub's REST API, with the credential git already uses, because this machine has no GitHub CLI.
    - Each file's git blob hash is checked against the tag's tree at each refresh; a copy that fails that check is never read.
    - The owner asked on 2026-12-21 that repositories be read, never cloned or downloaded, and on 2026-12-22 that the whole standard sit in the project folder. The development guide holds the procedure.

## 9. Specification workflow

**OpenSpec only** (inherited product). Every change is an OpenSpec change (`openspec-*` skills). Spec Kit is not used, and no `specs/` folder exists. [ADR 0001](docs/architecture/0001-specification-workflow.md) records the decision.

## 10. Mandatory tests and reviews

In every change, whatever its size or urgency (constitution 3.2, 3.3 and 3.9):

- **TDD:** the test is written and seen failing before the code, and that red run is recorded. A change that adds no behavior records why it has none.
- **BDD:** every scenario that the change adds or modifies has its tagged test, or its manual case when only a person can check it.
- **Design review** by the eight specialists of `ai-specs/agents/`, before the first test.
- **Reviews of the diff:** the author's, line by line; an independent code review by somebody who did not write it; and the audit by the eight specialists. Findings are fixed in the same pass, and the fixes are read again.
- **The record:** `review-record.json` in the change's folder. `node scripts/quality/reviews/check-reviews.mjs` checks it, on a stacked branch with `--base origin/<parent branch>`, and CI fails while a review is missing. Write a line only after its review took place.
