# Proposal

## Why

The repository has no automated test and no continuous integration. Every check so far ran by hand on one machine, and the merge rule of `AGENTS.md` (section 8), "the CI aggregate green", cannot be met: pull requests #1 and #2 wait for a dated exception (task 7.5 of `cleanup-unused-files`).

The next change, `secure-airtable-proxy` (C3), rewrites the server's routes. It must be able to start from a red test, and it must run under a regression test that proves no response reveals provider configuration.

The runtime packages also carry advisories with fixes inside the current version ranges. One of them is reachable today: `body-parser`, a denial of service through a compressed body. Those upgrades were deferred until a suite could prove them (constitution 5.8).

This change gives the project what every later change needs:
- a test runner;
- a harness that starts the real server with both providers replaced by a test double at the HTTP boundary;
- the first regression tests;
- the gates of the standard;
- one GitHub Actions workflow whose aggregate check decides the merge.

## What Changes

- **Test runner:** `node:test` with `node:assert/strict`, from the platform; no test package is added. `npm test` runs every suite.
- **Server harness** (`tests/support/`, design D3):
  - It starts the real `server.js` in a child process, with its working directory in a new temporary folder and an environment built from scratch.
  - A test may set only the seven provider variables, and only to canary values generated for the run.
  - Every outbound call goes to a test double. It answers only the Airtable API and EmailJS's send endpoint, never forwards anything, and records each call.
  - It ports every safeguard of the endpoint check of `cleanup-unused-files`, adds those the design review found missing, and retires that mode (design D9).
- **First capability and its tests:** `provider-configuration`, with two requirements:
  - no response reveals a provider's configuration;
  - a provider's configuration goes only to that provider.
  - Six HTTP scenarios, each bound to a tagged test. Each test is seen failing first: on a worktree of commit `2d15d41`, which still has `/api/emailjs-config`, or against a single mutation of `server.js` (design D2).
- **Coverage:** Node.js's built-in V8 coverage, which also measures the server's child process (design D4).
  - A versioned scope file says what each application covers.
  - The gates are the ratchet, diff coverage, a rule that fails on changed code nothing measures, and the exclusion check.
  - They read three registries that this change creates: coverage floors, coverage exclusions and critical modules.
- **Trace check:** a project script with its own tests. It reads the OpenSpec specs with their deltas, the release scope, the manual marks and the `// spec:` tags, and runs in ratchet mode. Its floors live in a new trace-floors registry (design D5).
- **Dependency audit:** runtime advisories fail the gate. A development advisory fails unless the owner approved it, with an expiry, in a baseline (design D8).
- **Runtime upgrades:** within the current version ranges, after the suite is green, with a five-day release age, for six packages: `axios`, `body-parser`, `follow-redirects`, `form-data`, `proxy-addr` and `qs`. A new lockfile check judges the upgrade, and `npm audit --omit=dev` must report no advisory (design D7).
- **Live tools under `scripts/`**, each with its tests: the gates above, the job selection, the lockfile check, and the link check of `cleanup-unused-files`, which moves here (design D9).
- **CI workflow** (`.github/workflows/ci.yml`), from the standard's skeleton (design D6):
  - a `changes` job, which selects jobs by path and skips the suites on a verified push;
  - a `server` job, which runs the suites with coverage and the audit;
  - the `ci-required` aggregate, which runs the gates and their tests, the trace check, the link check and `openspec validate --all --strict`. The OpenSpec CLI is installed from a committed tool lockfile.
  - Cheap guards run as steps: the secret scan (gitleaks, with redacted output) and the workflow lint (actionlint), both pinned binaries checked by SHA-256.
  - Every action is pinned by commit SHA. Permissions are least-privilege, every job has a timeout, the time zone is America/Bogota, and the scripts follow rules against injection.
- **Node.js version:** pinned inside the workflow, never in a file that Render reads (design D10).
- **Repository files from the standard:** `.github/dependabot.yml` (monthly, grouped, majors ignored, a five-day cooldown) and `.github/pull_request_template.md`.
- **Documentation:**
  - the development guide: tools, commands, stack profile, registries, the HTTP suite in place of the local endpoint check, and the open questions;
  - the mandatory steps (Step N+2);
  - the infrastructure notes: the CI section;
  - `openspec/config.yaml` and the agents that say no gate is installed;
  - the known-gap rows this change closes or changes, in the base, backend and frontend standards.

## Capabilities

### New Capabilities

- `provider-configuration`: the configuration of Airtable and EmailJS stays in the server. It goes only to its own provider, and no response returns it.

### Modified Capabilities

None. `openspec/specs/` is empty.

## Impact

- **New files:**
  - `.github/workflows/ci.yml`, `.github/dependabot.yml`, `.github/pull_request_template.md`, `.github/tools/openspec/` (the CLI's tool lockfile);
  - `.gitleaks.toml`;
  - `tests/` (the harness and the HTTP suite);
  - `scripts/ci/` (job selection) and `scripts/qa/` (trace, coverage, audit, lockfile and link checks), each script with its tests;
  - the registries:
    - `scripts/qa/coverage/coverage-scope.json`, `coverage-floors.json` and `critical-modules.json`;
    - `scripts/qa/trace/trace-floors.json`;
    - `scripts/qa/audit/audit-baseline.json`;
    - `coverage-exclusions.json`, at the root and in `scripts/`.
- **Changed files:**
  - `package.json`: the test scripts, and the lower bound of `axios` raised to its fixed version;
  - `package-lock.json`: the six runtime packages, within their ranges;
  - `openspec/release-scope.json`, `openspec/config.yaml`, `.gitignore`;
  - the documents and agents listed above.
- **Not changed:** `server.js`, the pages, the browser modules and the stylesheets. The harness runs the server as it is.
- **Production:**
  - The upgrades change the runtime packages that Render installs on the next deploy after the merge. The suite and the audit must pass first.
  - No file that Render reads for the Node.js version is added. The merge waits for the owner to say which version Render runs (design D10).
- **GitHub:**
  - The workflow runs on every pull request, on pushes to `main` and on manual dispatch. It holds no secret and no write permission.
  - After the merge, `ci-required` becomes a required check on `main`. The owner approved that on 2026-12-22 (decision 6); the agent sets it through the API once the check has run on `main`.
  - The owner decides the repository's security settings: Dependabot alerts and security updates, secret scanning with push protection, and approval for workflows from outside contributors.
- **Cost:** GitHub Actions is free for public repositories on standard runners. No scheduled run; Dependabot runs once a month.
- **Out of scope:**
  - **The browser suite:** Playwright with playwright-bdd and page objects, `@axe-core/playwright`, and the coverage of the browser code (design D1).
    - It needs a browser download that the owner approves, and an accessibility baseline that `content-and-accessibility-fixes` (C8) fixes.
    - The recommendation is a new change, `browser-test-suite`. The diff-coverage gate fails on any changed line of browser code, because nothing measures that code. So the browser suite must land before any change to browser code, `secure-airtable-proxy` included if it changes the browser's Airtable calls. The owner decides its name and place before C3 is planned.
  - **Linting:** ESLint, SonarJS, cognitive complexity and knip stay with `lint-and-complexity-gates` (C7). SonarQube Cloud stays an open question for the owner.
  - **Development dependencies:** their advisories stay with `fix-cv-generation` (C6), which decides whether the scripts stay. Each one is listed in the audit baseline, which the owner approves.
  - **Critical modules:** the registry starts empty, because a listed module must reach 100 % coverage and a mutation score of 80 %. The pull request asks the owner to approve the future list (design D4).
  - **What a canary cannot show:** `GET /server.js` returns the source, with its hard-coded Airtable base id. C3 owns that gap and its scenario (design D2).

## Constitution check

| Article | How this change meets it |
|---|---|
| 2.1 Small steps | One concern: the gates every later change needs. The browser suite, linting and mutation testing are left to their own changes |
| 2.3 One canonical implementation | One harness starts the server for every HTTP test. The safeguards of the endpoint check move into it, and its link check moves to `scripts/qa/`. The scripts left in that change's folder are frozen evidence |
| 2.4 Evidence | Each gate is a script with its own tests and negative controls. Two probes on 2026-12-22 proved that the built-in coverage measures the server's process, and that the server stops cleanly and reports its port |
| 2.5 Spec first | This plan comes before code. The owner's go-ahead on the Phase 2 queue names this change (task 0.2) |
| 2.7 Findings | Each gap this change finds and does not fix is a known-gap row with its owner |
| 3.2 TDD | Every script and the harness are written test-first. The product tests fail on `2d15d41`, or against single mutations of the server, before they pass here |
| 3.3 BDD and trace | The six scenarios are bound to the HTTP tests by `// spec:` tags. The trace check fails on stale or detached tags |
| 3.4 Full suites | `npm test` runs every suite, locally and in CI |
| 3.5 Static analysis | No linter yet (C7). actionlint lints the workflow, and every script passes `node --check` |
| 3.6 Coverage | A recorded scope; floors from the first CI run, rounded down; diff coverage of 90 % lines and 80 % branches on every pull request; unmeasured changed code fails; exclusions only through the registries |
| 3.7 Determinism | Each test owns its temporary folder, port, canary values and environment. The server reports its own port, so no port race exists. No test reads `.env`, the clock or the network |
| 3.10 Documentation | The development guide, the mandatory steps, the infrastructure notes, the OpenSpec configuration, the standards and the agents change in this pull request |
| 5.3 Secrets | The workflow holds no secret. gitleaks scans the whole history with redacted output, because the CI logs of a public repository are public. Failure messages never print a response body |
| 5.8 Dependencies | No package is added. The upgrades stay within the current ranges, with a five-day release age, and land after the suite is green. Each new tool (gitleaks, actionlint) is pinned to an exact version and a SHA-256, and is listed with its licence for the owner's approval |
| 6.1–6.5 Git | Branch `feat/ci-pipeline`, stacked on pull request #2. Conventional Commits, staging by explicit path. Retargeted before its parent merges. No merge without the owner's approval |
| 6.6 CI at zero cost | Free runners for public repositories, path-selected jobs, one aggregate, no scheduled run, actions pinned by SHA, least privilege, timeouts on every job, actionlint |
| AGENTS.md, section 8 | No test, script or workflow calls Airtable or EmailJS or reads `.env`. The harness runs the server outside the repository, with canary values only. Its double answers in place of both providers and never forwards a call. The workflow holds no provider secret |

## Legal gate (constitution 4.1)

No personal data is collected, stored, shown or sent differently. The tests use synthetic canary values and synthetic contact messages, never real data. The CI logs and artifacts are public, because the repository is public. They hold test output, coverage counts and redacted secret-scan findings, never environment values, response bodies or personal data. Ley 1581 de 2012 is not affected by this change.

## Role gate (constitution 4.2)

Roles: the visitor and the owner. Neither gains or loses an action. The visitor's responses are tested, not changed. The owner gains a merge check, a monthly Dependabot pull request per ecosystem, and the security settings to decide.
