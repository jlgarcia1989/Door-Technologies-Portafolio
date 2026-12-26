# Development guide

Tools, pinned versions, commands and the origin of imported artifacts for this project. The rules live in [AGENTS.md](../../AGENTS.md) and [docs/constitution.md](../constitution.md); this guide holds the setup facts they point to.

## Tools and pinned versions

| Tool | Version | Where | Notes |
|---|---|---|---|
| Node.js | 26.15.1 on the development machine | `C:\Program Files\nodejs` | OpenSpec 2.0.0 needs 22.12.0 or later. `package.json` has no `engines` field, and the version Render runs is an open question |
| npm | 11.21.3 | ships with Node.js | `package-lock.json` is versioned; install with `npm ci` |
| Git | 2.56.1 (Git for Windows) | — | Commands run in Git Bash |
| OpenSpec CLI | 2.0.0 | global npm package, `%APPDATA%\npm\openspec` | npm `@fission-ai/openspec`, integrity `sha512-TsGwEAWogMOhuI8npa3o8Y3popwqBIHLdbn80KGUv6rSExvlmY1kYNALMfSZG+qbliH9gffc+CWC4JPlkoFshw==`. Installed 2026-12-22 |
| GitHub CLI (`gh`) | not installed | — | Pull requests go through the GitHub REST API, authenticated with the credential git already uses |

When Git Bash does not find `node` or `openspec`, put both folders on the path: `export PATH="/c/Program Files/nodejs:$(cygpath -u "$APPDATA")/npm:$PATH"`.

## After every clone

Agent links and git hooks are not versioned, so every clone needs this setup once. Run it in Git Bash from the repository root.

1. `git config core.symlinks true`
2. `bash scripts/link-agent-artifacts.sh` links the canonical agents and skills (`ai-specs/agents/`, `ai-specs/skills/` and `.agents/skills/`) into `.claude/agents/` and `.claude/skills/`, which are gitignored. Run it again in every new worktree, and whenever an agent or skill is added, renamed or removed, including by `openspec update`.
3. Install the `pre-push` hook, which blocks any push to `main`. All the worktrees of a clone share its hooks folder. Reinstall the hook when `scripts/git-hooks/pre-push` changes:

   ```sh
   hooks_dir=$(git rev-parse --path-format=absolute --git-common-dir)/hooks
   cp scripts/git-hooks/pre-push "$hooks_dir/pre-push" && chmod +x "$hooks_dir/pre-push"
   ```

4. `npm ci`, before running the server or any script.

`bash scripts/link-agent-artifacts.sh --check` changes nothing. It exits 1 when an entry in the link folders is missing, broken, stale, orphaned, duplicated or not a link; the `sync-agent-symlinks` skill explains each case. On Windows the script creates native symbolic links (`MSYS=winsymlinks:nativestrict`). They need Developer Mode or an elevated shell, and without either the script fails instead of copying the files.

## Commands

| Command | What it does | Notes |
|---|---|---|
| `npm ci` | Installs the exact versions in `package-lock.json` | The only way to set up dependencies |
| `npm start`, `npm run dev` | Run `node server.js` on `PORT` or 3000 | With a real `.env`, the server reaches the production Airtable base and sends real e-mail; agents never start it that way |
| `npm run generate-cv` | Prints `cv-print.html` to `assets/Julian_Garcia_CV_Premium.pdf` with Puppeteer | Broken today ([backend standards](backend-standards.md), section 9) |
| `npm run sync-cv` | Rewrites the CV tables of the real Airtable base from the pages, then runs `generate-cv` | Only the owner, after a verified export; the deny rules block agents |
| `openspec validate --specs --strict` | Validates the main specs | After every archive, until CI runs it |
| `openspec list --json` | Lists the active changes | |
| `bash scripts/link-agent-artifacts.sh --check` | Checks the links in `.claude/agents/` and `.claude/skills/` | Part of the completion gate (`AGENTS.md`, section 6) |

## Local endpoint check

The mandatory steps (Step N+2) allow an endpoint check on a local server only with Airtable and EmailJS replaced by test doubles, never with the real credentials of `.env`. Until `ci-pipeline` ports this check to an automated HTTP test and retires the mode, the check runs as described here. `cleanup-unused-files` built it: its driver is `endpoint-check.cjs`, in that change's `reports/` folder (under `openspec/changes/archive/` once the change is archived). A later change never copies the driver: it writes its own plan file, modeled on that change's `endpoint-plan.json`, and gives the driver its own output folder.

- **Preconditions, which the driver checks before it starts anything:**
  - `server.js` loads dotenv with no path, so dotenv looks for `.env` in the working directory only.
  - The server's only outbound client is axios, which honors the proxy variables. The driver stops if `server.js` loads a network module, uses Node's own `fetch`, `WebSocket` or `EventSource`, or sets the axios options `proxy` or `adapter`. Node's own clients ignore the proxy variables unless `NODE_USE_ENV_PROXY=1` is set, and with that flag Node refuses every axios request before it connects, so no environment lets the sink see both kinds; `env-proxy-probe.cjs`, next to the driver, shows it. A server that needs another client is checked by the automated tests of `ci-pipeline` instead.
- **Packages:** `npm ci --omit=dev --ignore-scripts` installs the runtime packages and runs no install script.
- **Process:** the driver starts `node server.js`, never `npm start`, with its working directory outside the repository, so dotenv finds no `.env`. npm runs a script from the package root, where dotenv would load the real `.env`.
- **Environment:** built from scratch, never inherited, because dotenv never overrides a variable that is already set. It holds `SystemRoot`, `PATH`, `PORT`, `HTTPS_PROXY` and `HTTP_PROXY`, plus the plan's canary values. A plan may never set `AIRTABLE_API_KEY`, `EMAILJS_PRIVATE_KEY` or `NODE_USE_ENV_PROXY`, so the Airtable routes answer 500 before any outbound call.
- **Sink:** both proxy variables point at a port that the driver holds. It closes every connection, and any connection while the server runs fails the run.
- **Positive control:** before the server starts, a child process with the same environment sends one `https://` and one `http://` request to `positive-control.invalid` through the repository's axios. The sink must count exactly two connections, or the run stops.
- **Requests:** only paths that call no provider. The driver refuses a plan that holds any other `/api/` path, in any letter case.
- **Files:** a referenced file counts as present only if HEAD tracks it with exactly that letter case, because Render runs Linux. A served file's bytes on disk must equal its blob in HEAD, so the evidence records the committed bytes.
- **Bodies, not only status codes:** the fallback answers every unknown path with `index.html` and 200, so a file passes only when its body equals the file on disk.
- **What it proves:** no requested response reflects a canary, and nothing reached the sink. It says nothing about files it did not request.
- **Evidence:** the commit, the hashes of the plan and the driver, and per request the method, path, status, length and SHA-256 of the body, with the control, sink and canary counts. Never environment values, machine paths or server logs.

Run it as `node endpoint-check.cjs <repository> <work folder outside the repository> <plan.json> <baseline|after> <output folder>`. `controls.cjs`, in the same folder, proves that its guards fail on bad input.

## Stack profile

The tool for each quality gate, from the standard's stack profiles (Node.js column and cross-stack tools). Each tool is pinned to an exact version and added to the table of tools above by the change that installs it; that change's proposal confirms the plan below.

| Gate | Tool | Status |
|---|---|---|
| Unit and HTTP tests | `node:test` with `node:assert/strict` | Planned: `ci-pipeline` |
| Coverage, ratchet and diff | Node.js's built-in V8 coverage or c8, with the registries of the standard | Planned: `ci-pipeline` |
| Browser behavior (BDD) | Playwright with playwright-bdd and page objects | Planned: `ci-pipeline` |
| Accessibility | `@axe-core/playwright` (WCAG 2.2 AA) | Planned: `ci-pipeline` |
| Trace check | A project script with its own tests, reading the OpenSpec specs and the `// spec:` and `@spec:` tags | Planned: `ci-pipeline` |
| Dependency audit | `npm audit` | Planned: `ci-pipeline` |
| Secret scan | gitleaks | Planned: `ci-pipeline` |
| Workflow lint | actionlint | Planned: `ci-pipeline` |
| Lint at zero | ESLint with `--max-warnings 0` and eslint-plugin-sonarjs | Planned: `lint-and-complexity-gates` |
| Cognitive complexity of 15 or less | `sonarjs/cognitive-complexity` | Planned: `lint-and-complexity-gates` |
| Dead code | knip, as a pinned development dependency | Planned: `lint-and-complexity-gates` |
| Static quality platform | SonarQube Cloud | Open question |
| Mutation score on critical modules | StrykerJS | Later, with the list of critical modules |
| Web performance budgets | Lighthouse CI | Later |

## OpenSpec

- **Pin:** 2.0.0, the version of the standard's spec toolchain (section 2). An upgrade is a reviewed change: read the release notes, run `openspec update --dry-run` first, and update this guide in the same pull request.
- **Machine configuration** (once per machine): `openspec config set telemetry.enabled false`; profile `custom` with the twelve workflows propose, explore, new, continue, apply, update, ff, sync, archive, bulk-archive, verify and onboard. `openspec config list` shows them as `explicit`.
- **Project:** initialized on 2026-12-22 with `openspec init --tools claude --no-animation`. Claude Code is the only agent tool.
- **Tool-managed skills:** the twelve `.agents/skills/openspec-*` folders and `.agents/skills/.openspec-target` are versioned and never edited by hand; `openspec update` regenerates them. `.claude/skills/` holds links to them.
- **Telemetry:** off in the machine configuration. CI sets `OPENSPEC_TELEMETRY: "0"` in the job's environment.
- **Checks:** `openspec validate --specs --strict` exits 0, `openspec update --dry-run` reports "No changes: skills are up to date.", and `openspec list --json` names this repository as `root`.
- **CI gap:** the repository has no CI yet. Until the CI change adds the strict validation step, run `openspec validate --specs --strict` locally after every archive.

## Registries

- `openspec/release-scope.json` classifies every active change as in or out of the next release; `openspec/manual-uat.json` marks the requirements that only a person can verify. Both start empty. The rules are in the standard's `templates/registries/README.md` and inside each file.
- `trace-floors.json`, `coverage-floors.json`, `critical-modules.json` and `coverage-exclusions.json` do not exist yet. Their paths depend on the QA scripts folder and the coverage tool, and only the trace check and the coverage gates read them, so the change that adds those checks creates them: floors start at 0, and the list of critical modules needs the owner's approval.
- The manual checklist index (`docs/qa/manual-checklist-index.json`) is created with the first manual case.

## Imported skills

### Source

The project skills below and [documentation-standards.md](documentation-standards.md) come from Specboot, the owner's OpenSpec repository (`jlgarcia1989/Door-Technologies-OpenSpec`, private), as section 5.2 of the standard's spec toolchain prescribes.

| Item | Value |
|---|---|
| Pinned commit | `d19d286e9895bdf9be54b3e97070b9fe081c93af` |
| Licence | MIT, Copyright (c) 2026 LIDR.co. Each skill folder keeps a copy in `LICENSE` |
| Imported | 2026-12-22 |
| How | File by file through the GitHub REST API with the owner's credentials. The standard downloads the commit's archive with `gh`; `gh` is not installed here, and the owner asked that repositories be read, never downloaded |
| Integrity | The git blob hash of every file read (21 files) matched the pinned commit's tree |

### Review and adaptations

Each skill was vetted in isolation before the first commit (the standard's skills catalog, section 4) and adapted to this project:

| Skill | Use | Changes from the pinned commit |
|---|---|---|
| `adversarial-review` | Independent review of an OpenSpec change before it is archived | The ticket-id example names an OpenSpec change |
| `code-auditing` | Audit of existing code: quality, security, debt, dead code, dependencies | New description. knip runs only as a pinned development dependency (`npx --no-install`). Python and plugin-only steps removed; the TypeScript checks became the project's JSDoc and boundary-validation rules. Network lookups and fixes need approval; the report stays in chat |
| `commit` | Commits, pushes and pull requests | Follows `AGENTS.md` section 8 and constitution article 6: staging by explicit path, Conventional Commits, never merge, never push to `main`, REST API when `gh` is missing |
| `enrich-us` | Refine a user story before an OpenSpec proposal | Jira mode removed; the result stays in chat |
| `explain` | Teach a concept | New description |
| `meta-prompt` | Rewrite a prompt | New description; `$ARGUMENTS` placeholder |
| `show-spec-working` | Live local demo of a change | `localhost` only, with Airtable and EmailJS replaced by test doubles; the plan needs approval first |
| `sync-agent-symlinks` | Maintain the links in `.claude/skills/` and `.claude/agents/` | Uses only `scripts/link-agent-artifacts.sh` and its problem names; Cursor removed; covers subagents and OpenSpec's tool-managed skills |
| `update-docs` | Update the documentation a change affects | Path to `docs/standards/documentation-standards.md` |
| `using-git-worktrees` | Isolated worktrees for parallel work | `npm ci` or a `node_modules` junction; copies only `.claude/settings.json`; `ExitWorktree`; recreates the links in the worktree |
| `writing-skills` | Write, edit or test a skill | `superpowers` dependencies removed; no deletion without approval; project paths; links to Anthropic's official guide instead of a copy |

`documentation-standards.md`: frontmatter removed, references point to `docs/reference/`, user-facing text stays in Spanish, and a rule file changes only after the owner approves the proposed change.

### Files not taken

| File in `writing-skills/` | Reason |
|---|---|
| `anthropic-best-practices.md` | A copy of Anthropic's public documentation. Specboot's licence cannot cover it and this repository is public, so the skill links to the official page |
| `persuasion-principles.md` | A guide to persuasion techniques that raise a language model's compliance; no use in this project |
| `examples/CLAUDE_MD_TESTING.md` | A test campaign about `CLAUDE.md` and personal skill folders, with coercive sample prompts that must never reach the project's rules |
| `render-graphs.js` | Runs Graphviz, which is not part of the stack |

### Third-party origin inside Specboot

- `using-git-worktrees` and `writing-skills` derive from [obra/superpowers](https://github.com/obra/superpowers) (MIT, Copyright (c) 2025 Jesse Vincent): they named its `superpowers:` skills, and that repository has skills with the same names. Both folders keep its licence in `LICENSE-superpowers`. Specboot does not record which superpowers commit it took them from.
- `code-auditing` appears to come from a Claude Code plugin: it called `${CLAUDE_PLUGIN_ROOT}` scripts and a `/dead-code` command. Its original author and licence are not confirmed.

### Updating

A newer Specboot commit is a reviewed change: read the changed files, compare them with this record, vet them again, and update this section in the same pull request.

## The standard's local copy

- `.door-standard/` holds the Door Technologies Engineering Standard at the pinned commit `5c9a29c` (53 files). It is gitignored and never committed: the standard's repository is private and this one is public.
- **Refresh:** read the files of the new pinned commit through the GitHub REST API (never clone the repository or download its archive), check each file's git blob hash against the commit's tree, replace the folder, and update the pin in [AGENTS.md](../../AGENTS.md) and here in one pull request.

## Claude Code deny rules

[.claude/settings.json](../../.claude/settings.json) is versioned and holds only deny rules. The Bash and PowerShell rules mirror each other and block:

- any push to `main`, and force pushes without `--force-with-lease=<branch>:<sha>`;
- hook bypass (`--no-verify`, `git commit -n`, changing `core.hooksPath`);
- `git reset --hard` and `git clean`;
- merging a pull request, from the command line or through the API;
- any command whose text names the Airtable, EmailJS or Render API hosts, `npm run sync-cv`, and the Airtable scraper script;
- reading `.env` files, and fetching the Airtable, EmailJS or Render API hosts from the agent.

Limits: the rules match the text of a command, so they cannot see what a script file does, and some forms (for example `env` before the command) are not unwrapped. The `pre-push` hook and the owner's approval of every merge stay the controls that hold. A protected word inside a commit message also trips a rule: write the message to a file and commit with `git commit -F <file>`.

## Open questions

- **Render:** the build and start commands (including whether the build runs any script of `scripts/`, whether it installs from the lockfile, and whether it leaves out development dependencies), the Node.js version, the time zone (production should run in America/Bogota, as the [constitution](../constitution.md) states), whether `NODE_ENV` is `production` (otherwise Express's error pages show stack traces), the auto-deploy setting, and whether `juliangarcia-portfolio.com` points at the service. Only the owner checks or changes Render.
- **QA data:** whether to create a QA Airtable base with anonymized data (constitution 5.2). Until one exists, tests replace Airtable at the HTTP boundary.
- **Legacy documents:** whether `README.md`, `DOCUMENTACION.md` and `CHANGELOG.md`, written in Spanish before the standard, are kept, translated or replaced by `docs/`.
- **Package name:** `package.json` is still named `julian-garcia-portfolio`.
- **SonarQube Cloud:** the account and token for this repository, before the analysis runs in CI.
- **Developer Mode:** Windows Developer Mode is off (checked on 2026-12-22), so the link script needs an elevated shell until the owner turns it on ([After every clone](#after-every-clone)).
- **`code-auditing`:** its original author and licence ([Third-party origin inside Specboot](#third-party-origin-inside-specboot)).
