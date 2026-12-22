# Design

## Context

- **No suite and no CI.** `git ls-files` holds no test file, and the repository has no `.github/` folder. `cleanup-unused-files` verified its removals with scripts kept in its `reports/` folder, and its endpoint check runs the real server with both providers replaced by a sink. The development guide calls that check a temporary mode until this change ports it to an automated HTTP test and retires it.
- **The server cannot be imported by a test.** `server.js` calls `require('dotenv').config()` and `app.listen` when it loads, and exports nothing. Changing that is `secure-airtable-proxy`'s work (C3), so the tests run the file as it is, in a child process.
- **Promises this change keeps.** Earlier documents give this change:
  - the regression test for "no route returns provider configuration", early enough that C3 runs under it (backend standards, section 9);
  - the in-range runtime upgrades, once a suite runs and before any change sets `trust proxy` (same section);
  - the registries the standard's gates read, the pull-request template and Dependabot, which `bootstrap-spec-toolchain` deferred;
  - the rows "Planned: `ci-pipeline`" of the development guide's stack profile.
- **The platform.** Node.js 26.15.1 on the development machine, npm 11.21.3, a public repository on GitHub Free, where Actions minutes on standard runners cost nothing. The production Node.js version on Render is unknown (development guide, open questions).
- **Probe of 2026-12-22.** With `--experimental-test-coverage` and `--test-coverage-include-all`, Node.js 26.15.1 measured a child process spawned by a test when the test passed `NODE_V8_COVERAGE` to it. The `lcov` reporter listed the child's file with its lines and branches, and listed a file no process loaded at 0 %.

## Goals / Non-Goals

**Goals:**
- A test runner and one harness that every later HTTP test uses.
- The first requirement, proven by a tagged test that is seen red before it is green.
- The gates of the standard that apply to code run by Node.js: coverage ratchet, diff coverage, the exclusion check, the trace check, the dependency audit, the secret scan, the workflow lint, and the strict OpenSpec validation.
- One workflow whose `ci-required` check decides the merge.
- The runtime advisories gone, inside the current version ranges.

**Non-Goals:**
- Browser tests, accessibility checks and coverage of the browser modules (D1).
- Provider test doubles that answer requests (C3 and C4 extend the harness).
- Linting and cognitive complexity (C7), mutation testing, Lighthouse, SonarQube Cloud.
- Any change to `server.js`, the pages, the browser modules or the stylesheets.

## Decisions

### D1. The browser suite is its own change

- **Choice:** this change covers the code that Node.js runs: the server and the project's scripts. Playwright with playwright-bdd and page objects, `@axe-core/playwright` and the coverage of the browser modules go to a new change. Its recommended name is `browser-test-suite`, placed right after this one; the owner decides its name and its place in the queue.
- **Why:**
  - Size: this change already adds a harness, four gates and a workflow.
  - The browser download needs the owner's approval (the standard's QA rules, section 8).
  - The accessibility baseline belongs with `content-and-accessibility-fixes` (C8), which fixes it.
- **Consequence:** the diff-coverage gate fails on every changed line of browser JavaScript, because nothing measures that code yet (D4). A change that touches the browser modules therefore waits for the browser suite. That is why the recommended place is right after this change.
- **Alternatives:**
  - Everything in this change. Rejected: one very large pull request, blocked by a download approval.
  - The browser suite inside `harden-contact-email` (C4). Rejected: it would mix test infrastructure into a security change and make both harder to review.

### D2. The requirement lands here, and its test is seen red on an older commit

- **Choice:**
  - The capability `provider-configuration` and its requirement land in this change, with the HTTP test that proves its two scenarios.
  - The test is red on a temporary worktree of `2d15d41`, the commit of `cleanup-unused-files` that still serves `/api/emailjs-config`, and green on this branch.
  - The backend standards' row "`harden-contact-email` owns the requirement" changes to say that this change adds it. C4 modifies it when it changes the e-mail route.
- **Why:**
  - Constitution 3.3: an untagged test is tagged in the same change.
  - The trace check fails on a tag that names no requirement, so the requirement must exist when its test does.
  - The behavior already holds on this branch. The older commit is the only way to see the test fail without breaking the code; it is the same baseline the endpoint check of `cleanup-unused-files` used.
- **What the scenarios do not cover:** the Airtable API key and the EmailJS private key are read only in the outbound branches, which need provider doubles that answer. The scenarios leave both keys unset. C3 and C4 add scenarios for those branches.
- **Alternatives:**
  - An untagged test. Rejected: constitution 3.3.
  - Leave the requirement to C4. Rejected: the test would stay untraced for three changes, while C3 rewrites the routes under it.

### D3. One harness runs the real server in a child process

`tests/support/` holds the harness, which every HTTP test uses. It ports the safeguards of the endpoint check of `cleanup-unused-files` and keeps its proven parts.

- **Preconditions,** checked on `server.js` before the first start:
  - dotenv is loaded with no path;
  - no network module is loaded (`http`, `https`, `http2`, `net`, `tls`, `dgram`, `undici`, and the common third-party clients);
  - the server makes no call to Node.js's own `fetch`, `WebSocket` or `EventSource`;
  - no axios `proxy` or `adapter` option is set.
  - Why: the sink only sees clients that honor the proxy variables, and `NODE_USE_ENV_PROXY=1` breaks axios (the probe of `cleanup-unused-files`).
- **Working directory:** a new temporary folder for each server, removed afterwards. dotenv looks for `.env` only in the working directory, so it finds none.
- **Environment:**
  - Built from scratch, never inherited: `PATH`, `SystemRoot` on Windows, `PORT`, `HTTP_PROXY` and `HTTPS_PROXY`, `NODE_V8_COVERAGE` when the run measures coverage, and the test's canary values.
  - The harness refuses `AIRTABLE_API_KEY`, `EMAILJS_PRIVATE_KEY`, `NODE_USE_ENV_PROXY`, `NODE_OPTIONS`, `NO_PROXY` and `ALL_PROXY`, and any canary that does not match `^canary_[a-z0-9_]+$`. Later changes that bring answering doubles change this rule in their own design.
- **Sink:** both proxy variables point at a port the harness holds. It closes every connection and counts it.
- **Positive control:** once per test process, before the first server starts, a child with the same kind of environment sends one `https://` and one `http://` request to `positive-control.invalid` through the repository's axios. The sink must count exactly two, or the suite stops.
- **Port:** the operating system chooses a free port, which the harness passes as `PORT`. `server.js` reports only the port it was given, so a small race remains between closing that probe socket and the server's `listen`. If it happens, the harness fails with the reason, never retries, and the race is recorded in Risks. C3 can remove it when it changes the server's startup.
- **Readiness and limits:** the harness waits until the port accepts a connection, for at most 10 seconds. Express starts in well under one second; the margin covers a slow CI runner. A server that exits first fails the test with its exit code and the end of its error output. That output holds no secret, because the process has none.
- **Clean stop:** V8 writes coverage only when a process exits normally, and on Windows `kill` ends a process at once. So the harness starts the server with `--require` and a small preload of its own, which exits with code 0 when it receives a stop message on an IPC channel.
  - The preload adds no route and changes no response.
  - A probe at implementation confirms that the server's coverage is written on that stop, on Windows and in CI.
  - When the server handles `SIGTERM` itself, a change Render's deploys would also benefit from, the preload goes away.
- **Inventory:** the pages, fragments, modules, stylesheets and referenced files come from `git ls-files`. A file counts only with exactly the letter case that git tracks, because Render runs Linux. A served file passes only when its body equals the file on disk, because the fallback answers every unknown path with `index.html` and status 200.
- **Requests:** Node.js's `fetch` from the test process to `127.0.0.1`. The test process is not the server, and no proxy variable is set in it on purpose.
- **Alternatives:**
  - Import an app factory from `server.js`. Rejected for now: it needs a change to the server, which is C3's work. In-process tests would also need a guarantee that the real `.env` is never loaded into the test process.
  - Keep the endpoint check's driver as the regression test. Rejected: it is a scratch script outside the suites, and the development guide promised to retire it.

### D4. Coverage uses the platform

- **Tool:** Node.js's built-in V8 coverage (`--experimental-test-coverage`, `--test-coverage-include-all`, the `lcov` reporter). The harness passes `NODE_V8_COVERAGE` to the server, and the probe of 2026-12-22 showed that the child's coverage is collected. No package is added (base standards, section 11: prefer the platform).
  - The flag is still experimental, so a Node.js upgrade repeats the probe before it lands.
- **Applications:**
  - `server`: `server.js`, with its exclusion registry at the repository root, `coverage-exclusions.json`.
  - `tooling`: the scripts under `scripts/`, with its registry at `scripts/coverage-exclusions.json`. This includes the CV scripts, which measure 0 % until `fix-cv-generation` decides their future.
  - Test files and the harness are not source code, and are not measured.
- **Gates:** `scripts/qa/coverage/`, with its own tests.
  - **Ratchet:** each application's line and branch percentages stay at or above `coverage-floors.json`. The floors are set from the first full run, rounded down, with the measurement in `basis`.
  - **Diff coverage:** on a pull request, the changed lines of measured files reach 90 % line and 80 % branch coverage.
  - **Unmeasured code:** a changed line of JavaScript that no application measures fails the gate, and the message names the change that will measure it. That is the browser modules (D1) and any new JavaScript outside both applications. The inline scripts of the pages are listed as a known gap for the browser suite.
  - **Exclusion check:** the checks of the standard's registry rules, section 5. The tools read no other exclusion list: the gate applies each `file` entry when it reads the `lcov` report. Built-in ignore comments (`node:coverage ignore`) need a matching `inline` entry.
- **Critical modules:** `scripts/qa/coverage/critical-modules.json` starts empty.
  - A listed module must reach 100 % line and branch coverage. Its mutation score of 80 % is measured before a release build. No module can meet that before C3 and C4 add the doubles for the outbound branches.
  - The pull request asks the owner to approve the future list. The recommendation is `server.js`, which handles personal data and sends e-mail.
  - The first change that brings a listed module to 100 % adds it.

### D5. The trace check is a project script

- **Choice:** `scripts/qa/trace/trace-check.mjs` and its tests. It implements the ratchet mode of the standard's registry rules, section 4:
  - keys built from the titles with the slug rule;
  - `// spec: <key>` tags on the line before a `node:test` `test`, `it`, `describe` or `suite` call, or at the top of a test file;
  - failures for malformed, detached and stale tags;
  - an invalid `release-scope.json` or `manual-uat.json`, including an active change left unclassified;
  - requirement text over 500 characters;
  - percentages below `scripts/qa/trace/trace-floors.json`.
  - Reports go to `qa-artifacts/trace/<date>.md` and `.json` (gitignored) and to the job summary.
- **Floors:** the first run measures one requirement and two scenarios, so both floors start at 100 %.
- **Tooling tests:** the tests of the harness and of the scripts prove the gates, not product behavior. They carry no tag and do not count toward traceability (constitution 3.3 binds scenarios, not tools; the standard's QA rules, section 7.9, ask for their tests).
- **Not now:**
  - Release mode, which needs test results for the build under release, comes with the release gate.
  - Gherkin `@spec:` tags come with the browser suite.

### D6. One workflow, shaped by the standard's skeleton

- **Triggers:** every pull request, pushes to `main`, and manual dispatch.
  - The skeleton listens only to pull requests to `main`. This repository stacks pull requests (constitution 6.5), and a stacked pull request would get no evidence until it is retargeted.
  - The extra runs cost nothing on a public repository, and the check is required only on `main`.
- **Jobs:**
  - `changes`:
    - runs the tests of its selection script first;
    - selects `server` when the server, the scripts, the tests, the package files or the workflow change;
    - skips the suites on a verified push: the pushed tree equals the head of the merged pull request whose `ci-required` passed. It reads that through the API with a read-only token, only on pushes.
    - Guards run as steps with their own ids: the secret scan and the workflow lint (D11).
  - `server`:
    - `npm ci --omit=dev --ignore-scripts`. The suites need no development package, so they run against the packages production installs.
    - The suites with coverage. The `lcov` report is uploaded as an artifact.
    - The audit gate (D8).
  - `ci-required`:
    - always runs, and fails when `changes` did not succeed, when a guard failed, or when a job failed or was cancelled;
    - then runs the coverage gates on the report;
    - then the trace check and `openspec validate --all --strict`, with the pinned CLI and telemetry off.
- **Hygiene:**
  - `permissions: {}` at the top; each job asks for `contents: read`, and `changes` also for read access to pull requests, checks and actions, for the verified push.
  - Concurrency groups as in the skeleton.
  - Runner `ubuntu-24.04`, and a timeout on every job.
  - `TZ: America/Bogota`, and telemetry off.
  - Every action is pinned by commit SHA with its version comment.
  - No secret, and no write permission.
- **Alternatives:**
  - One job for everything. Rejected: the standard asks for path selection and an aggregate that tolerates skipped jobs.
  - Third-party actions for the scans. Rejected: D11.

### D7. Runtime upgrades inside the current ranges, after the suite is green

- **Choice:** once the HTTP suite passes on the current lockfile, update `axios`, `body-parser`, `follow-redirects`, `form-data`, `proxy-addr` and `qs` inside the ranges their dependents declare, with `npm update --package-lock-only --ignore-scripts`. Raise the lower bound of `axios` in `package.json`, the only one of them declared there, to its fixed version, so the declared range admits no vulnerable release.
- **Verify:**
  - The lockfile comparison of `cleanup-unused-files`, run from that change's folder and not copied, shows only these packages and their new dependencies changed.
  - `npm audit --omit=dev` reports nothing.
  - The suite passes again.
- **Why now:** constitution 5.8 lands an upgrade with green suites. `body-parser`'s advisory is reachable today. Any later change that sets `trust proxy` makes `proxy-addr`'s critical advisory reachable.
- **Alternatives:**
  - `npm audit fix`. Rejected: it can rewrite versions beyond the request and runs install scripts.
  - `overrides` in `package.json`. Rejected: not needed while the fixes are inside the ranges.

### D8. The audit gate: zero runtime advisories, no new development advisory

- **Choice:** `scripts/qa/audit/audit-gate.mjs` and its tests. It reads `npm audit --json` and `npm audit --omit=dev --json`, and fails when:
  - any runtime advisory exists;
  - a development advisory is missing from `scripts/qa/audit/audit-baseline.json`;
  - a baseline entry is no longer reported, so the list only shrinks.
  - Each baseline entry holds the advisory id, the package and the change that owns it (`fix-cv-generation`).
- **Runtime advisories:** a new one fails every pull request until a change fixes it, or until the owner approves a dated waiver (constitution, Article 8), which the baseline records with its expiry.
- **Why:** the development packages serve only the owner's scripts, which `fix-cv-generation` decides about, and their fixes need new major versions. A ratchet keeps new ones out without blocking every change on that decision.
- **Trade-off:** the audit reads the registry's live advisories, so a newly published advisory can turn a pull request red with no code change. That is the gate working.

### D9. The local endpoint-check mode is retired

- **Choice:**
  - The development guide replaces its "Local endpoint check" section with a section on the HTTP suite and its harness.
  - Step N+2 of the mandatory steps points to that suite: each branch of a changed endpoint becomes a test.
  - The driver of `cleanup-unused-files` stays in that change's folder as its evidence, and no later change runs it.
- **Why:** constitution 2.3, one canonical implementation; the guide promised this.

### D10. The Node.js version is pinned in the workflow, not in a file Render reads

- **Facts:**
  - Render takes the Node.js version from, in descending precedence: the `NODE_VERSION` environment variable, a `.node-version` file, a `.nvmrc` file, and `engines` in `package.json`.
  - Without them, the default depends on when the service was created, and 26.15.1 applies only to services created from 2026-12-21. Source: Render's documentation, "Setting your Node.js version" (https://render.com/docs/node-version), read on 2026-12-22.
- **Choice:**
  - The workflow sets the version in one place, `node-version: 26.15.1`, the version of the development machine.
  - The pull request asks the owner which version Render runs. The deploy log shows it.
  - The CI pin then follows production's version. Pinning production itself, in Render or with a `.node-version` file, is the owner's decision and its own change.
- **Why:** a `.nvmrc` added for CI would change production's runtime on the next deploy, which is an outcome no reviewer of a CI change expects.
- **Alternatives:**
  - `.nvmrc`, as the skeleton suggests. Rejected for the reason above.
  - A matrix of the likely versions. Rejected: it guesses, and it multiplies the runs for an answer the owner can give.

### D11. The secret scan and the workflow lint run pinned binaries

- **Choice:** gitleaks and actionlint, both MIT-licensed. Each is downloaded in CI from its GitHub release at a pinned version, and checked against a SHA-256 recorded in the workflow before it runs. Licences, versions and hashes are confirmed at implementation.
  - gitleaks scans the whole history with `--redact`, because the CI logs of a public repository are public.
  - A finding is either a real secret, which the owner rotates, or a false positive, which goes to `.gitleaksignore` with its fingerprint and the reason in the pull request.
  - actionlint lints `.github/workflows/`.
- **Local runs:** installing or downloading either tool on the development machine needs the owner's approval. The pull request asks. Until then, the first lint and scan run in CI on this pull request, before anything reaches `main`. That falls short of the standard's "lint before pushing", and the pull request says so.
- **Alternatives:**
  - The gitleaks GitHub Action. Rejected: a third-party action with its own licence logic, where a pinned binary is enough.
  - Docker images. Rejected: no container is needed elsewhere in CI.

### D12. Dependabot, the pull-request template and the repository settings

- `.github/dependabot.yml` follows the standard's template:
  - ecosystems: npm at the root, and GitHub Actions;
  - a monthly run at 06:00 America/Bogota, minor and patch updates grouped, majors ignored, a five-day cooldown;
  - commit prefixes `build` and `ci`.
- `.github/pull_request_template.md` follows the standard's template, with this project's verification lines.
- After the merge, once `ci-required` has run on `main`, the agent makes it a required status check on `main` through the API (decision 6 of 2026-12-22). Turning on "Dependabot security updates" is a repository setting the owner approves.

## Risks / Trade-offs

| Risk | Mitigation |
|---|---|
| The port race of D3 makes a run fail with `EADDRINUSE` | The harness names the cause and never retries. A failure is a defect to fix in the same pass (constitution 3.7). C3 can remove the race |
| The experimental coverage flag changes in a later Node.js | Node.js is pinned in the workflow; an upgrade repeats the probe (D4) |
| A newly published advisory turns unrelated pull requests red | Expected behavior of the audit gate (D8). Runtime advisories need a fix or the owner's dated waiver |
| gitleaks finds a secret in the public history | The output is redacted. The owner rotates the secret; rewriting public history is the owner's decision |
| `express.static` serves `tests/` and `scripts/` with the rest of the repository | Known gap owned by C3. The tests hold only canary values |
| The upgrades change production's packages | Only inside the ranges, after the suite passes; the audit and the suite run again after the upgrade |

## Migration Plan

- **Stacked branch:** `feat/ci-pipeline` starts from `fix/cleanup-unused-files` (pull request #2), which starts from pull request #1. Before #2 merges, this pull request targets `main`. After #2's squash merge, the branch is rebased onto `origin/main` and pushed with `--force-with-lease=feat/ci-pipeline:<sha>`, and the verification report maps the old commit ids to the new ones.
- **Rollout:** the merge adds the workflow. Its first run on `main` shows the verified-push path. Then `ci-required` becomes required on `main`.
- **Rollback:** revert the squash commit. No data and no production setting changes. The upgraded packages go back with the lockfile.

## Review before code (Step 0b)

Pending: `software-architect`, `devops-infrastructure`, `application-security` and `qa-test-architect` review this design. Their findings are folded in here before the first test is written.
