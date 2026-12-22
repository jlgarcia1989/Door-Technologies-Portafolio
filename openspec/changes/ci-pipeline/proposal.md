# Proposal

## Why

The repository has no automated test and no continuous integration. Every check so far ran by hand on one machine, and the merge rule of `AGENTS.md` (section 8), "the CI aggregate green", cannot be met: pull requests #1 and #2 wait for a dated exception (task 7.5 of `cleanup-unused-files`). The next change, `secure-airtable-proxy` (C3), rewrites the server's routes. It must be able to start from a red test, and it must run under a regression test that proves no response reveals provider configuration. The runtime packages also carry advisories with fixes inside the current version ranges, one of them reachable today (`body-parser`, a denial of service through a compressed body). Those upgrades were deferred until a suite could prove them (constitution 5.8).

This change gives the project the minimum that every later change needs: a test runner, a harness that starts the real server with both providers replaced at the HTTP boundary, the first regression test, the gates of the standard, and one GitHub Actions workflow whose aggregate check decides the merge.

## What Changes

- **Test runner:** `node:test` with `node:assert/strict`, from the platform; no test package is added. `npm test` runs every suite.
- **Server harness** (`tests/support/`): it starts the real `server.js` in a child process, with its working directory in a new temporary folder and an environment built from scratch. Every outbound connection goes to a sink that refuses it and counts it (design D3). It ports the safeguards of the local endpoint check of `cleanup-unused-files`, such as the positive control and the preconditions, and it retires that mode (design D9).
- **First requirement and its test:** a new capability, `provider-configuration`, with the requirement that no response reveals a provider's configuration. An HTTP test, tagged with the scenario keys, requests every page, every file the pages reference, each API branch that answers before calling a provider, and the former `/api/emailjs-config` path, with a canary value in each provider variable. It is seen failing on a worktree of commit `2d15d41`, which still has the route, and passing on this branch (design D2).
- **Coverage:** Node.js's built-in V8 coverage, which also measures the server's child process, and includes files that no test loads (design D4). The gates read three registries that this change creates: coverage floors, coverage exclusions and critical modules.
- **Trace check:** a project script with its own tests. It reads the OpenSpec specs, the release scope, the manual marks and the `// spec:` tags, and runs in ratchet mode. Its floors live in a new trace-floors registry (design D5).
- **Dependency audit:** runtime advisories fail the gate. Development advisories fail only when they are new; the known ones are listed with the change that owns them (design D8).
- **Runtime upgrades:** within the current version ranges, after the suite is green, for `axios`, `body-parser`, `follow-redirects`, `form-data`, `proxy-addr` and `qs`. `npm audit --omit=dev` must report no advisory (design D7).
- **CI workflow** (`.github/workflows/ci.yml`), from the standard's skeleton (design D6):
  - a `changes` job, which selects jobs by path and skips the suites on a verified push;
  - a `server` job, which runs the suites with coverage and the audit;
  - the `ci-required` aggregate, which runs the coverage, exclusion and trace gates.
  - Cheap guards run as steps: the secret scan (gitleaks, with redacted output), the workflow lint (actionlint), and `openspec validate --all --strict`.
  - Every action is pinned by commit SHA, permissions are least-privilege, every job has a timeout, and the time zone is America/Bogota.
- **Node.js version:** pinned inside the workflow, never in a file that Render reads (design D10).
- **Repository files from the standard:** `.github/dependabot.yml` (monthly, grouped, majors ignored, a five-day cooldown) and `.github/pull_request_template.md`.
- **Documentation:**
  - the development guide: tools, commands, stack profile, registries, the HTTP suite in place of the local endpoint check, and the open questions;
  - the mandatory steps (Step N+2);
  - the infrastructure notes: the CI section;
  - the known-gap rows this change closes or changes, in the base and backend standards;
  - the `qa-test-architect` and `devops-infrastructure` agents.

## Capabilities

### New Capabilities

- `provider-configuration`: no response of the server reveals the configuration of Airtable or EmailJS.

### Modified Capabilities

None. `openspec/specs/` is empty.

## Impact

- **New files:**
  - `.github/workflows/ci.yml`, `.github/dependabot.yml`, `.github/pull_request_template.md`;
  - `tests/` (the harness and the HTTP suite);
  - `scripts/ci/` (job selection) and `scripts/qa/` (trace check, coverage gates, audit gate), each script with its tests;
  - the registries: `scripts/qa/trace/trace-floors.json`, `scripts/qa/coverage/coverage-floors.json`, `scripts/qa/coverage/critical-modules.json`, and `coverage-exclusions.json` at the root of each application.
- **Changed files:**
  - `package.json`: the `test` scripts, and the lower bound of `axios` raised to its fixed version;
  - `package-lock.json`: the six runtime packages, within their ranges;
  - `openspec/release-scope.json`;
  - the documents listed above.
- **Not changed:** `server.js`, the pages, the browser modules and the stylesheets. The harness runs the server as it is.
- **Production:**
  - The upgrades change the runtime packages that Render installs on the next deploy after the merge. The suite and the audit must pass first.
  - No file that Render reads for the Node.js version is added (design D10).
- **GitHub:**
  - The workflow runs on every pull request, on pushes to `main` and on manual dispatch. It holds no secret and no write permission.
  - After the merge, `ci-required` becomes a required check on `main`. The owner approved that on 2026-12-22 (decision 6); the agent sets it through the API once the check has run on `main`.
  - Turning on Dependabot security updates is a repository setting: the pull request asks the owner.
- **Cost:** GitHub Actions is free for public repositories on standard runners. No scheduled run; Dependabot runs once a month.
- **Out of scope:**
  - **The browser suite:** Playwright with playwright-bdd and page objects, `@axe-core/playwright`, and the coverage of the browser modules. It needs a browser download that the owner approves, and an accessibility baseline that `content-and-accessibility-fixes` (C8) fixes. The recommendation is a new change, `browser-test-suite`, placed right after this one; the owner decides (design D1). Until it lands, the diff-coverage gate fails on any changed line of browser code, because nothing measures that code (design D4).
  - **Provider test doubles that answer:** `secure-airtable-proxy` and `harden-contact-email` extend the harness to them; this change only refuses connections.
  - **Linting:** ESLint, SonarJS, cognitive complexity and knip stay with `lint-and-complexity-gates` (C7). SonarQube Cloud stays an open question for the owner.
  - **Development dependencies:** their advisories stay with `fix-cv-generation` (C6), which decides whether the scripts stay. Each one is listed in the audit gate's baseline.
  - **Critical modules:** the registry starts empty. A listed module must reach 100 % coverage and a mutation score of 80 %, and no module can do that before C3 and C4. The pull request asks the owner to approve the future list (design D4).
  - **The Node.js version of production:** an owner answer, then possibly its own change (design D10).

## Constitution check

| Article | How this change meets it |
|---|---|
| 2.1 Small steps | One concern: the gates every later change needs. The browser suite, linting and mutation testing are left to their own changes |
| 2.3 One canonical implementation | One harness starts the server for every HTTP test. The endpoint check's driver is not copied: its safeguards move into the harness, and the mode is retired |
| 2.4 Evidence | Each gate is a script with its own tests and negative controls. The first HTTP test is seen failing on a commit that still has the removed route. The built-in coverage's handling of the child process was probed on 2026-12-22 before it was chosen |
| 2.5 Spec first | This plan comes before code. The owner's go-ahead on the Phase 2 queue names this change (task 0.2) |
| 2.7 Findings | Each gap this change finds and does not fix is a known-gap row with its owner |
| 3.2 TDD | Every script is written test-first. The regression test is red on `2d15d41` before it is green here |
| 3.3 BDD and trace | The new requirement's scenarios are bound to the HTTP test by `// spec:` tags. The trace check fails on stale or detached tags |
| 3.4 Full suites | `npm test` runs every suite, locally and in CI |
| 3.5 Static analysis | No linter yet (C7). actionlint lints the workflow, and every script passes `node --check` |
| 3.6 Coverage | Floors from the first full run, rounded down; diff coverage of 90 % lines and 80 % branches on every pull request; exclusions only through the registry |
| 3.7 Determinism | Each test owns its temporary folder, port and environment. No test reads `.env`, the clock or the network. The sink refuses every connection |
| 3.10 Documentation | The development guide, the mandatory steps, the infrastructure notes, the standards and the agents change in this pull request |
| 5.3 Secrets | The workflow holds no secret. gitleaks scans the whole history with redacted output, because the CI logs of a public repository are public |
| 5.8 Dependencies | No package is added. The upgrades stay within the current ranges and land after the suite is green. Each new tool (gitleaks, actionlint) is pinned to an exact version and a SHA-256, and is listed with its licence for the owner's approval |
| 6.1–6.5 Git | Branch `feat/ci-pipeline`, stacked on pull request #2. Conventional Commits, staging by explicit path. Retargeted before its parent merges. No merge without the owner's approval |
| 6.6 CI at zero cost | Free runners for public repositories, path-selected jobs, one aggregate, no scheduled run, actions pinned by SHA, least privilege, timeouts on every job, actionlint |
| AGENTS.md, section 8 | No test, script or workflow calls Airtable or EmailJS or reads `.env`. The harness runs the server outside the repository with canary values and refuses every outbound connection. The workflow holds no provider secret |

## Legal gate (constitution 4.1)

No personal data is collected, stored, shown or sent differently. The tests use synthetic canary values, never real data. The CI logs and artifacts are public, because the repository is public. They hold test output, coverage counts and redacted secret-scan findings, never environment values or personal data. Ley 1581 de 2012 is not affected by this change.

## Role gate (constitution 4.2)

Roles: the visitor and the owner. Neither gains or loses an action. The visitor's responses are tested, not changed. The owner gains a merge check and a monthly Dependabot pull request per ecosystem.
