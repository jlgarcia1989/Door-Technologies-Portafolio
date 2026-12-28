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
- The OpenSpec CLI version is pinned in the development guide, set up with the `bootstrap-spec-toolchain` skill, and upgraded only as a reviewed change.

## 7. Requests after apply

A fix or change requested after a change is applied and before it is archived is a specification update first:
1. Update the affected artifacts (requirements, scenarios, design, tasks).
2. Regenerate artifacts with the matching skill if needed.
3. Implement only after the artifacts reflect the request.
4. Re-run verification against the updated artifacts before archiving.

## 8. Safety rules (enforced where possible)

- **Real data:** the Airtable base set by `AIRTABLE_BASE_ID` is this project's real database. It holds the CV content and the contact submissions, which are personal data. Never touch it, not even to read, unless the owner asks for that exact action. A write needs the owner's approval for that instance and a verified export first. There is no QA base and no test base: tests replace Airtable at the HTTP boundary.
- **The site's server** reads `.env` and reaches the base, so agents never start it from the repository root. Only the test harness in `test/support/` starts it ([development guide](docs/standards/development-guide.md#the-http-suite-and-its-harness)): from Node, with a working folder outside the repository and an environment built from scratch with no provider credential, and with a test double that answers for both providers. The deny rules block the usual starts, but they are not a boundary.
- **Real people:** EmailJS delivers real e-mail. No test, script or manual check sends one; tests replace EmailJS at the HTTP boundary.
- **Production:** Render serves the site from `main`, so a merge is a release. Never change Render's settings or environment variables.
- Never operate a physical device outside a joint session the owner starts.
- Never commit secrets; mask them in any output. Local secrets live in `.env` (ignored); `.env.example` lists the names only.
- Commit, push and open pull requests without asking; merge only with the owner's approval for that pull request and the CI aggregate green. Never push to `main`, never `--no-verify`, never rewrite `main` or a shared branch, and never force-push, in any form. That last rule is stricter than the standard's template and matches its settings (constitution, "Project adaptation"). A branch whose parent was squash-merged takes `main` through the guarded merge of the [development guide](docs/standards/development-guide.md#the-guarded-merge), never a rebase.
- Stop only processes you started. Resource limits for this 8 GB machine: at most 2 subagents besides the main session, one heavy suite at a time, and no headless browser in parallel with anything else.
- Private folders outside the repository: none is authorized. Every personal folder of the owner is off-limits (constitution C5.7).
- **MCP servers, plugins and connectors:** none is allow-listed for this project, so agents use none for its work (the standard's `configuration.md`, section 4; constitution C5.8). The owner decides each one; the [development guide](docs/standards/development-guide.md#mcp-servers-plugins-and-connectors) records the question.
- **Editor diagnostics:** SonarQube for IDE runs Sonar's analyzers, whose licence excludes use with AI (constitution C5.8). It stays off in every editor and workspace whose diagnostics an agent can read, connected mode included. Where the owner keeps it on in a workspace that an agent works in, no agent ever reads that workspace's diagnostics: the owner alone checks its problems panel and never passes its findings to an agent. Agents read editor diagnostics only in a folder where the [development guide](docs/standards/development-guide.md#sonars-analyzers) records, with its date, that the extension is off. Elsewhere they read none: they never ask the editor for them, and in a session connected to the editor they edit no code file (JavaScript, HTML, CSS, a shell script or a CI workflow, scratch scripts included); documents are still edited there until the owner decides otherwise. At any time, a diagnostic of SonarQube for IDE that arrives anyway is neither used nor quoted: the agent stops editing in that session, records only that one arrived and after which file, and that folder's confirmation is void until the owner renews it.
- **Recorded exceptions:**
  - 2026-12-22, approved by the owner: the repository is **public**, against the standard's "private repository" rule (the standard's `configuration.md`, section 7). Consequence: nothing private is ever committed, such as the standard's copy, legal dossiers, data exports or real personal data. How an open weakness can be abused is private too ([base standards](docs/standards/base-standards.md), section 13).
  - 2026-12-28, approved by the owner: until `ci-pipeline` lands, the local checks that a pull request records stand in for the CI aggregate, for pull requests #1, #2, #4 and #5 only. Each merge still needs the owner's approval for that pull request.
  - 2026-12-28, approved by the owner: the rules of the standard that this repository cannot apply yet, which are the rows of the gap table in the [development guide](docs/standards/development-guide.md#project-structure). Each row ends with the change that it names. The manifest's exceptions carry three of the rows, with their own approval.
  - 2026-12-22, asked by the owner, with this wording to be confirmed by the owner in the pull request of `adopt-standard-1-2-0`: the standard's copy for agents is the gitignored `.door-standard/` folder at the repository root, never committed and never edited. The standard's README ("For AI agents: start here") puts it in `$HOME/.door-standard/<tag>`, a folder outside the repository, and reads it with the GitHub CLI.
    - Its files are read at the pinned tag through GitHub's REST API, with the credential git already uses, because this machine has no GitHub CLI.
    - Each file's git blob hash is checked against the tag's tree at each refresh; a copy that fails that check is never read.
    - The owner asked on 2026-12-21 that repositories be read, never cloned or downloaded, and on 2026-12-22 that the whole standard sit in the project folder. The development guide holds the procedure.

## 9. Specification workflow

**OpenSpec only** (inherited product). Every change is an OpenSpec change (`openspec-*` skills). Spec Kit is not used, and no `specs/` folder exists. [ADR 0001](docs/architecture/0001-specification-workflow.md) records the decision.
