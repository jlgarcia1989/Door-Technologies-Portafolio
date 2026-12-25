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
- **Server harness** (`test/support/`, design D3):
  - It starts the real `server.js` in a child process, with its working directory in a new temporary folder and an environment built from scratch.
  - A test may set only the seven provider variables, and only to canary values generated for the run.
  - Every outbound call goes to a test double. It answers only the Airtable API and EmailJS's send endpoint, never forwards anything, and records each call. It ends the TLS of each call itself, with a certificate that it makes for the run.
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
- **The lockfile against npm's registry:** before CI installs anything, a second check compares each package of the lockfile with what npm's registry publishes. Without it, a package that only the lockfile named reached the installation, and no gate said so. The audit of the workflow found this (design D7).
- **Two corrections of `server.js`,** the first of which the upgrades need (design D2 and D7):
  - A provider can answer 200 and fail in the middle of the body. The fixed `axios` keeps that 200 in its error, and the routes copied it to the client. The contact form would have read a failure as a success.
  - A failed provider call now passes the provider's status on only when it is 400 or higher, and answers 500 in any other case.
  - An answer of Airtable that holds no JSON object, such as a page of HTML, counts as a failed call too, whatever its status is.
  - A second capability, `provider-failures`, holds the requirement and its eight HTTP scenarios.
- **Live tools under `scripts/`**, each with its tests: the gates above, the lockfile check and the link check of `cleanup-unused-files`, which moves here, under `scripts/quality/`; the job selection, and the base commit that it shares with the diff gates, under `scripts/ci/` (design D9, D13 and D14).
- **CI workflow** (`.github/workflows/ci.yml`), from the standard's skeleton (design D6):
  - a `changes` job, which selects jobs by path and skips the suites on a verified push;
  - a `landing` job, named after the app as the standard asks (design D13), which audits the locked packages, compares the lockfile with npm's registry, and then runs the suites with coverage;
  - the `ci-required` aggregate, which runs the gates and their tests, the trace check, the link check and `openspec validate --all --strict`. The OpenSpec CLI is installed globally at its pinned version, as the skeleton does, after a check of its integrity, with no install script and its dependency tree bound to a date.
  - Cheap guards run as steps: the secret scan (gitleaks, with redacted output) and the workflow lint (actionlint), both pinned binaries checked by SHA-256. The skeleton's structure step warns until the structure check exists, and its step `licences` warns until the analyzer licence check exists; `ci-required` requires the success of both (design D14).
  - Every action is pinned by commit SHA. Permissions are least-privilege, every job has a timeout, the time zone is America/Bogota, and the scripts follow rules against injection.
- **Node.js version:** inside the workflow until the owner states the version Render runs. Then `.nvmrc` holds that version, which keeps production's runtime as it is, and the workflow reads it (design D10).
- **Repository files from the standard:** `.github/dependabot.yml` (monthly, grouped, majors ignored, a five-day cooldown) and `.github/pull_request_template.md`.
- **Paths and names from standard 1.2.0, kept in 1.3.1** (design D13, from `adopt-standard-1-2-0`): the tests that span modules in `test/`, the gates and their registries under `scripts/quality/`, local reports in the ignored `artifacts/`, and the app's name, `landing`, for its CI job and its coverage keys. The app's two new root entries, `test/` and `coverage-exclusions.json`, are manifest exceptions, so the owner renews the manifest's approval in this pull request.
- **Standard 1.3.1** (design D14, from `adopt-standard-1-3-1`):
  - the step `licences` and its outcome in `ci-required`, with the event name and the base commits in its own `env`;
  - one module for the base commit, which the job selection, the diff gates and the future licence check share, and a manual dispatch that selects every job and runs the diff gates from `origin/main`, informational only, because it never stands in for the pull request's run;
  - the full history on the jobs that compute a base, and the placeholder check of the 1.3.1 skeleton;
  - each tool's and each action's licence read in its licence file (constitution 5.8);
  - the static gates of Step N+1b as the 1.3.1 mandatory steps word them: the missing linters, security analyzer and licence check are reported with their owners, and the specialist audit checks by hand what they would check (task 14.1);
  - from task 4.1 on, a task that edits code runs only in a session that `AGENTS.md`, section 8, allows for code;
  - the strict required check, and the setting that keeps an administrator from bypassing it, both of which the owner approves;
  - the merge order #1, #2, #4, #5, then this pull request, with this pull request retargeted to `main` before #5 merges.
- **Documentation:**
  - the development guide: tools, commands, stack profile, registries, the project structure and its gap table, the HTTP suite in place of the local endpoint check, the licence check's row and the section "Sonar's analyzers", the owner's part of the guarded merge, the list of the branches at an older tag of the standard, and the open questions;
  - the mandatory steps (Step N+2);
  - the other documents that named the local endpoint check, or another way to replace the providers: `AGENTS.md` (section 8, and section 4 for the places of the tests and the gates), the base and backend standards, the agents `qa-test-architect` and `backend-developer`, and the skill `show-spec-working`;
  - the infrastructure notes: the CI section, with the strict required check and the setting that keeps an administrator from bypassing it;
  - `openspec/config.yaml` and the agents that say no gate is installed;
  - `README.md`, without its preview image, which never existed, and three skill documents where GitHub showed code as text and text as code, with their record in the development guide. The link check found both (design D9);
  - the known-gap rows this change closes or changes, in the base, backend and frontend standards.

## Capabilities

### New Capabilities

- `provider-configuration`: the configuration of Airtable and EmailJS stays in the server. It goes only to its own provider, and no response returns it.
- `provider-failures`: when a call to Airtable or EmailJS fails, the site's API answers with an error status.

### Modified Capabilities

None. `openspec/specs/` is empty.

## Impact

- **New files:**
  - `.github/workflows/ci.yml`, `.github/dependabot.yml`, `.github/pull_request_template.md`;
  - `test/` (the harness and the HTTP suite);
  - `scripts/ci/` (the job selection, the base commit and the download of the binaries) and `scripts/quality/` (trace, coverage, audit, lockfile and link checks), each script with its tests;
  - the registries:
    - `scripts/quality/coverage/coverage-scope.json`, `coverage-floors.json`, `critical-modules.json` and `tooling-coverage-exclusions.json`;
    - `scripts/quality/trace/trace-floors.json`;
    - `scripts/quality/audit/audit-baseline.json`;
    - the app's `coverage-exclusions.json`, at the root;
  - `scripts/quality/secrets/.gitleaks.toml`;
  - `.nvmrc`, with the version the owner states (design D10).
- **Changed files:**
  - `server.js`: two functions. `failureStatus` chooses the status of a failed provider call, for its three routes. `airtableData` takes only a JSON object from Airtable, for its two routes;
  - `docs/reference/api-spec.yml`: the statuses of both failures;
  - `package.json`: the test scripts, and the lower bound of `axios` raised to its fixed version;
  - `package-lock.json`: the six runtime packages, within their ranges;
  - `project-structure.json`: the exceptions `test` and `coverage-exclusions.json`;
  - `openspec/release-scope.json`, `openspec/config.yaml`;
  - the documents and agents listed above.
- **Not changed:** the rest of `server.js`, the pages, the browser modules and the stylesheets. The harness runs the server as it is.
- **Production:**
  - The upgrades change the runtime packages that Render installs on the next deploy after the merge. The suite and the audit must pass first. The verification report compares the server's answers before and after, and explains each difference.
  - Render reads `.nvmrc`, so it comes only with the version production already runs, once the owner states it, and the next deploy keeps that version. The merge waits for that answer (design D10).
- **GitHub:**
  - The workflow runs on every pull request, on pushes to `main` and on manual dispatch. It holds no secret and no write permission.
  - After the merge, `ci-required` becomes a required check on `main`. The owner approved that on 2026-12-22 (decision 6); the agent sets it through the API once the check has run on `main`. The pull request also asks the owner to make it strict ("Require branches to be up to date before merging"), because a retarget starts no run, and to turn on "Do not allow bypassing the above settings", because by default an administrator can bypass the protection (design D12, D14).
  - The owner decides the repository's security settings: Dependabot alerts and security updates, secret scanning with push protection, and approval for workflows from outside contributors.
- **Cost:** GitHub Actions is free for public repositories on standard runners. No scheduled run; Dependabot runs once a month.
- **Out of scope:**
  - **The browser suite:** Playwright with playwright-bdd and page objects, `@axe-core/playwright`, and the coverage of the browser code (design D1).
    - It needs a browser download that the owner approves, and an accessibility baseline that `content-and-accessibility-fixes` (C8) fixes.
    - The recommendation is a new change, `browser-test-suite`. The diff-coverage gate fails on any changed line of browser code, because nothing measures that code. So the browser suite must land before any change to browser code, `secure-airtable-proxy` included if it changes the browser's Airtable calls. The owner decides its name and place before C3 is planned.
  - **Linting and the analyzer licence check:** ESLint with its core `complexity` rule and eslint-plugin-regexp, Biome's cognitive complexity and knip stay with `lint-and-complexity-gates` (C7). The licence check goes to `analyzer-licence-check`, which deletes the warning of the step `licences` (design D14). SonarQube Cloud stays an open question for the owner, and the skeleton's comments on its analysis job stay out while it is not connected.
  - **Development dependencies:** their advisories stay with `fix-cv-generation` (C6), which decides whether the scripts stay. Each one is listed in the audit baseline, which the owner approves.
  - **Critical modules:** the registry starts empty, because a listed module must reach 100 % coverage and a mutation score of 80 %. The pull request asks the owner to approve the future list (design D4).
  - **What a canary cannot show:** `GET /server.js` returns the source, with its hard-coded Airtable base id. C3 owns that gap and its scenario (design D2).

## Constitution check

| Article | How this change meets it |
|---|---|
| 2.1 Small steps | One concern: the gates every later change needs. The browser suite, linting and mutation testing are left to their own changes. Two corrections of `server.js` are here: the upgrades of this change make the first one necessary, and its audit found the second one in the same requirement |
| 2.3 One canonical implementation | One harness starts the server for every HTTP test. The safeguards of the endpoint check move into it, and its link check moves to `scripts/quality/docs/`. The scripts left in that change's folder are frozen evidence. One module computes the base commit for the job selection, the diff gates and the future licence check |
| 2.4 Evidence | Each gate is a script with its own tests and negative controls. Two probes on 2026-12-22 proved that the built-in coverage measures the server's process, and that the server stops cleanly and reports its port |
| 2.5 Spec first | This plan comes before code. The owner's go-ahead on the Phase 2 queue names this change (task 0.2) |
| 2.7 Findings | Each gap this change finds and does not fix is a known-gap row with its owner |
| 3.2 TDD | Every script and the harness are written test-first. The product tests fail before they pass here: on `2d15d41`, against single mutations of the server, or on the upgraded packages without the correction |
| 3.3 BDD and trace | The fourteen scenarios are bound to the HTTP tests by `// spec:` tags. The trace check fails on stale or detached tags |
| 3.4 Full suites | `npm test` runs every suite, locally and in CI |
| 3.5 Static analysis | No linter yet (C7), no static security analyzer yet (`static-security-analysis`, whose part the `application-security` audit holds), and no analyzer licence check yet (`analyzer-licence-check`): its step warns. Until they land, the specialist audit checks by hand what they would check (task 14.1). actionlint lints the workflow, and every script passes `node --check`. Sonar's downloadable analyzers never run, SonarQube for IDE included. The editor's problems panel is part of the gate: an agent reads it only in a folder where the development guide records, with its date, that SonarQube for IDE is off, and where the owner keeps it on, only the owner checks the panel. The tasks that edit code wait for such a folder or for a session not connected to the editor (design D14) |
| 3.6 Coverage | A recorded scope; floors from the first CI run, rounded down; diff coverage of 90 % lines and 80 % branches on every pull request and manual dispatch; unmeasured changed code fails; exclusions only through the registries |
| 3.7 Determinism | Each test owns its temporary folder, port, canary values and environment. The server reports its own port, so no port race exists. No test reads `.env`, the clock or the network |
| 3.10 Documentation | The development guide, the mandatory steps, the infrastructure notes, the OpenSpec configuration, the standards and the agents change in this pull request |
| 5.3 Secrets | The workflow holds no secret. gitleaks scans the whole history with redacted output, because the CI logs of a public repository are public. Failure messages never print a response body |
| 5.8 Dependencies | No package is added. The upgrades stay within the current ranges, with a five-day release age, and land after the suite is green. Each new tool (gitleaks, actionlint) is pinned to an exact version and a SHA-256, and is listed for the owner's approval with its licence, read in its licence file and never in the release's metadata alone. So are the four actions of design D6, `actions/checkout`, `actions/setup-node`, `actions/upload-artifact` and `actions/download-artifact`, each pinned by commit SHA, with its licence read in the licence file at that commit (design D6, D11, D14; task 0.2). The OpenSpec CLI keeps its pinned version, with its tree bound to a date |
| 6.1–6.5 Git | Branch `feat/ci-pipeline`, stacked on pull request #5 (`adopt-standard-1-3-1`); below it come #4 (`adopt-standard-1-2-0`), #2 and #1. Conventional Commits, staging by explicit path. Each new commit of the parent comes with a plain merge. This pull request targets `main` before #5 merges, and after #5's squash merge `main` comes through the guarded merge, never a rebase or a force push. No merge without the owner's approval and `ci-required` green |
| 6.6 CI at zero cost | Free runners for public repositories, path-selected jobs, one aggregate, no scheduled run, actions pinned by SHA, least privilege, timeouts on every job, actionlint |
| AGENTS.md, section 8 | No test, script or workflow calls Airtable or EmailJS or reads `.env`. The harness runs the server outside the repository, with canary values only. Its double answers in place of both providers and never forwards a call. The workflow holds no provider secret |

## Legal gate (constitution 4.1)

No personal data is collected, stored, shown or sent differently. The tests use synthetic canary values and synthetic contact messages, never real data. The CI logs and artifacts are public, because the repository is public. They hold test output, coverage counts and redacted secret-scan findings, never environment values, response bodies or personal data. Ley 1581 de 2012 is not affected by this change.

## Role gate (constitution 4.2)

Roles: the visitor and the owner. Neither gains or loses an action. The pages and the forms behave as before: a failed provider call stays an error for them (design D7). The owner gains a merge check, a monthly Dependabot pull request per ecosystem, and the security settings to decide.
