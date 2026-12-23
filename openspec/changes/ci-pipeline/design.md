# Design

## Context

- **No suite and no CI.** `git ls-files` holds no test file, and the repository has no `.github/` folder. `cleanup-unused-files` verified its removals with scripts kept in its `reports/` folder. Its endpoint check runs the real server with both providers replaced by a sink. The development guide calls that check a temporary mode until this change ports it to an automated HTTP test and retires it.
- **The server cannot be imported by a test.** `server.js` calls `require('dotenv').config()` and `app.listen` when it loads, and exports nothing. Changing that is `secure-airtable-proxy`'s work (C3), so the tests run the file as it is, in a child process.
- **How axios reaches a proxy.** With `HTTP_PROXY` and `HTTPS_PROXY` set to an `http://` proxy, axios sends even an `https://` target to the proxy as a plain request whose path is the absolute URL (`node_modules/axios/lib/adapters/http.js`, the proxy branch). So a local proxy can read each outbound request (method, URL, headers and body) and answer it. `proxy-from-env`, which axios uses, reads the lower-case variable name before the upper-case one.
- **How the server starts.** Express 5.2.1 passes the `listen` callback to the server's `error` event too (`node_modules/express/lib/application.js`, `app.listen`). So when its port is taken, `server.js` still logs that it is running, and does not exit.
- **What the server serves.** `express.static` serves the whole repository root, `server.js` included, and `server.js` holds the Airtable base id as a hard-coded fallback. Both are known gaps owned by C3 (backend standards, section 9).
- **Promises this change keeps.** Earlier documents give this change:
  - the regression test for "no route returns provider configuration", early enough that C3 runs under it (backend standards, section 9);
  - the in-range runtime upgrades, once a suite runs and before any change sets `trust proxy` (same section);
  - the registries the standard's gates read, the pull-request template and Dependabot, which `bootstrap-spec-toolchain` deferred;
  - the rows "Planned: `ci-pipeline`" of the development guide's stack profile.
- **The platform.** Node.js 26.15.1 on the development machine, npm 11.21.3, and a public repository on GitHub Free, where Actions minutes on standard runners cost nothing. The production Node.js version on Render is unknown (development guide, open questions).
- **Probes of 2026-12-22 (Node.js 26.15.1, Windows):**
  - With `--experimental-test-coverage` and `--test-coverage-include-all`, a child process spawned by a test was measured when the test passed `NODE_V8_COVERAGE` to it. The `lcov` reporter listed the child's file with its lines and branches, and listed a file no process loaded at 0 %.
  - `server.js`, started with `PORT=0` and the preload of D3, bound a port that the operating system chose and reported it over IPC. It answered `GET /index.html` with 200. It exited with code 0 and wrote its coverage both on a stop message and when the parent disconnected. The sink counted no connection.

## Goals / Non-Goals

**Goals:**
- A test runner and one harness that every later HTTP test uses, with a test double for both providers.
- The first two requirements, proven by tagged tests. Each test is seen failing before it counts, on an older commit or against a mutated copy of the server.
- The gates of the standard that apply to code run by Node.js:
  - the coverage ratchet, diff coverage and the exclusion check;
  - the trace check;
  - the dependency audit;
  - the secret scan;
  - the workflow lint;
  - the link check;
  - the strict OpenSpec validation.
- One workflow whose `ci-required` check decides the merge.
- The runtime advisories gone, inside the current version ranges, proven by tests that exercise the upgraded packages.

**Non-Goals:**
- Browser tests, accessibility checks and coverage of the browser modules (D1).
- Linting and cognitive complexity (C7), mutation testing, Lighthouse, SonarQube Cloud.
- Any change to `server.js`, the pages, the browser modules or the stylesheets.

## Decisions

### D1. The browser suite is its own change, and comes before any change to browser code

- **Choice:** this change covers the code that Node.js runs: the server, the project's scripts and the test harness. Playwright with playwright-bdd and page objects, `@axe-core/playwright` and the coverage of the browser code go to a new change. Its recommended name is `browser-test-suite`, and the owner decides its name and place.
- **Why:**
  - Size: this change already adds a harness, several gates and a workflow.
  - The browser download needs the owner's approval (the standard's QA rules, section 8).
  - The accessibility baseline belongs with `content-and-accessibility-fixes` (C8), which fixes it.
- **Consequence:** the diff-coverage gate fails on every changed line of browser code, because nothing measures it yet (D4). That includes the modules under `js/` and the inline scripts of the pages. So `browser-test-suite` is a required predecessor of any change to browser code:
  - C3 must let the server choose the Airtable table, and the browser chooses it today (`js/contact.js` and the inline client of `cv-print.html`). So the owner's answer on the browser suite's place comes before C3 is planned.
  - The alternatives for C3 are a plan that touches no browser code, or a waiver the owner signs (constitution, Article 8).
  - C4 and C6 change browser code too.
- **Alternatives:**
  - Everything in this change. Rejected: one very large pull request, blocked by a download approval.
  - The browser suite inside `harden-contact-email` (C4). Rejected: it would mix test infrastructure into a security change and make both harder to review.
  - Leave inline scripts unmeasured as a known gap. Rejected: C3's change to `cv-print.html` would pass unchecked.

### D2. Two requirements land here, each test seen failing first

- **Choice:** the capability `provider-configuration` lands with two requirements, and the HTTP tests that prove their six scenarios.
  - **No response reveals provider configuration:** a canary in every provider variable, and every path and branch requested, including the provider branches answered by the test double of D3. A third scenario covers the branches where configuration is missing.
    - Its tests are red on a temporary worktree of `2d15d41`, the commit of `cleanup-unused-files` that still serves `/api/emailjs-config`, and green on this branch.
  - **Provider configuration goes only to its provider:** the three outbound calls.
    - They characterize behavior that already holds, so their red runs come from three single mutations of `server.js` on a temporary worktree: a wrong Airtable host, a missing `Authorization` header, a missing `accessToken`. Each mutation must make its scenario fail.
  - The backend standards' row "`harden-contact-email` owns the requirement" changes to say that this change adds it. C3 and C4 modify the requirements when they change the routes.
- **Why now, although `cleanup-unused-files` declared no spec** (its design D1 left the requirement to C4):
  - Constitution 3.3: an untagged test is tagged in the same change, and the trace check fails on a tag that names no requirement. So the requirements must exist when their tests do.
  - The upgrades of D7 move axios across five minor versions, on the path that every Airtable read and every e-mail takes. A suite that never runs axios cannot prove them (constitution 5.8).
  - One capability fits both providers, because the rule is the same for both: their configuration stays in the server and goes only to them.
- **What the scenarios assert:** the targets, the credentials and the shape of each call, which the upgrade must keep. They assert nothing about the recipients or the table names, which C3 and C4 change.
- **Limits, stated in the requirement and recorded as known gaps:**
  - The requirement covers values that the server reads from its environment. `GET /server.js` returns the source file, with its hard-coded Airtable base id, which a canary cannot reveal. When production's base id equals that fallback, the file reveals it. C3 owns both gaps (the fallback and the static root), and adds the scenario "no served file holds a provider identifier".
  - The double sees only clients that honor the proxy variables. The preconditions of D3 keep any other client out of the server.
- **Alternatives:**
  - An untagged characterization test. Rejected: constitution 3.3.
  - Leave the requirement to C4, and the axios upgrade to C3 under a waiver. Rejected: the tests would stay untraced for three changes, and the 28 axios advisories would stay open with them.

### D3. One harness runs the real server, with a test double for both providers

`test/support/` holds the harness, which every HTTP test uses. It ports every safeguard of the endpoint check of `cleanup-unused-files`, and those the review found missing. It takes the repository root as one parameter, which defaults to its own repository. The same root serves the server, the inventory and the axios of the positive control, so the red run of D2 can point at a worktree.

- **Preconditions,** checked before the first start, on `server.js` and every local module it loads:
  - dotenv is loaded with no path;
  - no network module is loaded (`http`, `https`, `http2`, `net`, `tls`, `dgram`, `undici`, and the common third-party clients);
  - the server makes no call to Node.js's own `fetch`, `WebSocket` or `EventSource`;
  - no axios `proxy` or `adapter` option is set, and no assignment to `axios.defaults`.
  - Why: the double only sees clients that honor the proxy variables, and `NODE_USE_ENV_PROXY=1` breaks axios (the probe of `cleanup-unused-files`).
- **Working directory:** a new temporary folder for each server, removed afterwards. dotenv looks for `.env` only in the working directory, so it finds none.
- **Environment of the server:**
  - It is built from scratch, never inherited. It holds:
    - `PATH`, and `SystemRoot` on Windows;
    - `PORT=0`;
    - `HTTP_PROXY` and `HTTPS_PROXY`;
    - `NODE_V8_COVERAGE` when the run measures coverage;
    - the test's canary values.
  - The preload reports the names of the server's environment, never the values, and the harness compares them with the built ones. Beyond the built names, the check allows only:
    - `NODE_CHANNEL_FD` and `NODE_CHANNEL_SERIALIZATION_MODE`, which Node.js adds for the IPC channel. Node.js removes them before the server's code runs, so they are allowed, not required.
    - On Windows, the variables that libuv copies from the parent when the given environment lacks them: `HOMEDRIVE`, `HOMEPATH`, `LOGONSERVER`, `SYSTEMDRIVE`, `TEMP`, `USERDOMAIN`, `USERNAME`, `USERPROFILE` and `WINDIR` (its required variables, seen by the probe of 2026-12-22). None of them names a proxy or a provider. On Windows the names are compared in any letter case, as Windows does.
  - A test may set only the seven provider variables that `server.js` reads: `AIRTABLE_BASE_ID`, `AIRTABLE_API_KEY`, `EMAILJS_SERVICE_ID`, `EMAILJS_TEMPLATE_ID`, `EMAILJS_AUTOREPLY_TEMPLATE_ID`, `EMAILJS_PUBLIC_KEY`, `EMAILJS_PRIVATE_KEY`. No canary can name a proxy variable or `PORT`, in any letter case, and redirect the calls.
  - Each value is generated for the run and matches `^canary_[a-z0-9_]+$`. No file holds it, because `express.static` also serves `test/`.
- **Test double:** both proxy variables point at a port the harness holds.
  - It reads each request. It answers only a request whose absolute URL is on `https://api.airtable.com/v0/` or is `https://api.emailjs.com/api/v1.0/email/send`, with the status and JSON body the test sets. It records the method, the URL, the headers and the body.
  - It refuses and records everything else: another host or path, a `CONNECT` tunnel, or a request with no absolute URL. Any such record fails the test.
  - A test can also make it refuse the provider calls, to drive the refused-connection branch.
  - It never forwards anything. The process holds only canary values, so even a call that escaped the double could not read or send anything real. The positive control and the preconditions keep calls from escaping.
- **Positive control:** once per test process, before the first server starts, a child with the same kind of environment sends one `https://` and one `http://` request to `positive-control.invalid` through the repository's axios. The double must record exactly two, or the suite stops.
- **Port and readiness:**
  - The server starts with `PORT=0`, so the operating system chooses a free port. A preload of the harness, loaded with `--require`, reports over IPC the port the server really bound. So there is no race, and the harness never trusts another process that holds a port (probe of 2026-12-22).
  - The harness waits for that report. Its limit is ten times the slowest start measured by the probe test on the development machine and in CI, rounded up to a second, with the measurement recorded (constitution 3.7).
  - A server that exits first fails the test with its exit code.
- **Clean stop:** V8 writes coverage only when a process exits normally, and on Windows `kill` ends a process at once.
  - The preload exits with code 0 on a stop message from the harness, and when the parent disconnects, so a test process that dies never leaves a server running.
  - The harness waits for the server's `exit`, so the coverage is on disk before the runner reads it. It also waits for the end of the error output, and never for `close`, which Node.js 26 does not fire after a disconnect (probe of 2026-12-22).
  - The preload unrefs its IPC channel, so a server that ends on its own exits with its own code, which the harness reports.
  - The test runner runs with `--test-force-exit`. A test that fails while its server runs cannot keep the run alive: the test process ends, the channel closes, and the preload stops the server.
  - The preload wraps `http.Server.prototype.listen` only to report the port. It adds no route and changes no response. When the server reports its own port and handles `SIGTERM`, which Render's deploys would also benefit from, the preload goes away.
  - The probe becomes a tooling test of the harness: the server writes its coverage on a clean stop.
- **Requests:** one helper sends every request, with `node:http` and `agent: false`, from the test process. It follows no redirect, so a `Location` header is scanned like any other. It stops if `NODE_USE_ENV_PROXY` is set in the test process.
  - It maps the site's own origin, which the pages name in 48 absolute links (canonical and Open Graph tags), to local paths.
  - It refuses any URL whose resolved origin is not the local server, including protocol-relative and backslash forms.
  - It refuses any `/api/` path, in any letter case, that the test did not declare.
  - It never prints a response body. Failures print the path, status, length and SHA-256, because the CI logs of a public repository are public.
- **Scan:** each response's status line, headers and body are searched for every canary. A tooling test proves that the scan fails on a canary in a header and on one in a body.
  - A finding names the variable and the place, never the value.
  - The scan looks for each value exactly as generated. It would miss an encoded copy, such as Base64 or another letter case. `server.js` encodes no configuration value today; JSON, URL and HTML escaping leave a canary unchanged, because it holds only lower-case letters, digits and underscores.
- **Inventory:** the reference collector of the endpoint check, ported with its tests:
  - The pages, fragments, modules, stylesheets and the files they reference come from `git ls-files`.
  - The collector reads `href` and `src` attributes, `url()` in stylesheets, and static `import` specifiers.
  - A file counts only with exactly the letter case that git tracks, because Render runs Linux.
  - Owned lists cover what is not a plain file reference. Each entry names its owner and fails when it goes stale:
    - known missing files, such as `/assets/og-image.png`, owned by C8;
    - strings that are not URLs, such as the PDF's download file name in `js/cv-generator.js`;
    - references built at run time.
  - A served file passes only when its body equals the file on disk. That proves the request reached the real file, because the fallback answers every unknown path with `index.html` and status 200. The tagged THEN is the canary scan.
- **What the test processes may load:** a tooling test fails when any test file, harness module or gate script loads `dotenv`, `server.js` or either CV script. `scripts/scrape-to-airtable.js` starts its sync as soon as it loads.
  - The rule holds at load time. The `npm test` script loads `test/support/loads-guard.cjs` into every test process with `--require`. Its resolve hook (`module.registerHooks`) throws before any of those modules loads, for `require` and `import` alike. A gate script is covered when its tests load it.
  - A scan of the source text would fail on the tests themselves, which hold `require('dotenv')` as text: the sources of fake servers, and the inputs of the precondition tests.
  - A test file that never loads the guard itself proves that `--require` reached its process. The server and its fakes run in child processes, which do not inherit the guard.
- **Alternatives:**
  - Import an app factory from `server.js`. Rejected for now: it needs a change to the server, which is C3's work. In-process tests would also need a guarantee that the real `.env` is never loaded into the test process.
  - Keep the endpoint check's driver as the regression test. Rejected: it is a scratch script outside the suites, and the development guide promised to retire it.
  - A double that terminates TLS with a test certificate authority. Rejected: axios already sends plain requests to an `http://` proxy, so no certificate is needed.

### D4. Coverage uses the platform, with a recorded scope

- **Tool:** Node.js's built-in V8 coverage (`--experimental-test-coverage`, `--test-coverage-include-all`, the `lcov` reporter). The harness passes `NODE_V8_COVERAGE` to the server, and the probes of 2026-12-22 showed that the child's coverage is collected. No package is added (base standards, section 11: prefer the platform).
  - The flag is still experimental, so a Node.js upgrade repeats the probes before it lands.
- **Scope:** `scripts/quality/coverage/coverage-scope.json` records what each measured unit covers: its include globs, and the globs of its test files and fixtures, which are not source code. The scope says what is measured; it is not an exclusion, so the exclusion registries stay the only way to leave source out. An app's key is its name in `project-structure.json` (`project-structure.md`, section 3.2, and the registries' README).
  - `landing`, the app:
    - `server.js`, and the two CV scripts in `scripts/`, which the manifest gives to the app. The CV scripts measure 0 % until `fix-cv-generation` decides their future.
    - Its browser code, the modules under `js/` and the inline scripts of the pages, has no measurement yet (D1).
    - Its exclusion registry is `coverage-exclusions.json`, with `project` set to `landing`, at the app's root, which is the repository root (D13).
  - `tooling`: the scripts that CI and the hooks run, under `scripts/ci/` and `scripts/quality/`, and the harness under `test/support/`, whose double, preconditions and collector are real logic.
    - It is no app, so it has no floor: diff coverage and the unmeasured-code rule hold it.
    - Its registry is `scripts/quality/coverage/tooling-coverage-exclusions.json`, with `project` set to `tooling`.
  - Tools live under `scripts/`, each with its tests. A change's `reports/` folder holds evidence only.
- **Gates:** `scripts/quality/coverage/`, with its own tests. The tests of every gate run in `ci-required` before the gates judge anything.
  - **Ratchet:** the app's line and branch percentages stay at or above its floor in `coverage-floors.json`, under `projects.landing`.
    - The floors come from the first full run in CI, on Linux, after the upgrades, rounded down. `basis` records the measurement and the platform.
    - A measurement that beats its floor by a whole point fails until the floor is raised (the standard's registry rules, section 3).
  - **Diff coverage:** on a pull request, the changed lines of measured files reach 90 % line and 80 % branch coverage.
    - The changed lines come from the merge base of the pull request's base commit and `HEAD`, so a commit of the base branch that this branch has not merged never counts as a change.
  - **Unmeasured code:** a changed line of browser code, or of JavaScript that no scope entry measures, fails the gate. Browser code means a module under `js/`, or a line inside an inline `<script>` of a page. The message names the change that will measure the code.
  - **No report:** when the `landing` job did not run (nothing it measures changed) or the push was verified, the ratchet and the diff coverage report "not run" with that reason. The unmeasured-code rule needs only the diff, so it always runs.
  - **Exclusion check:** the checks of the standard's registry rules, section 5. The tools read no other exclusion list: the gate applies each `file` entry when it reads the `lcov` report. Built-in ignore comments (`node:coverage ignore`) need a matching `inline` entry.
- **Critical modules:** `scripts/quality/coverage/critical-modules.json` starts empty, under `projects.landing`.
  - A listed module must reach 100 % line and branch coverage, and a negative control proves that rule. Its mutation score of 80 % is measured before a release build.
  - The pull request asks the owner to approve the future list. The recommendation is `server.js`, which handles personal data and sends e-mail; the outbound tests of D2 bring it close.
  - The first change that brings a listed module to 100 % adds it.

### D5. The trace check is a project script

- **Choice:** `scripts/quality/trace/trace-check.mjs` and its tests. It implements the ratchet mode of the standard's registry rules, section 4.
- **Specs:** the main specs, with the deltas of the changes in scope applied in order. ADDED adds, MODIFIED replaces, REMOVED removes, and RENAMED renames and moves the key. Requirements of out-of-scope changes are listed in the report and never counted.
- **Keys:** built from the titles with the slug rule.
- **Tags:** `// spec: <key>` on the line before a `node:test` `test`, `it`, `describe` or `suite` call, or at the top of a test file.
- **Coverage:**
  - A scenario is covered when a test carries its key, or when a valid manual mark names it.
  - A requirement is covered when a test carries its key, or when all of its scenarios are covered.
- **Failures:**
  - malformed, detached and stale tags;
  - an invalid `release-scope.json`, including an active change left unclassified;
  - an invalid `manual-uat.json`. No mark is needed while the checklist index does not exist, but a mark needs it;
  - requirement text over 500 characters;
  - percentages below `scripts/quality/trace/trace-floors.json`.
- **Reports:** `artifacts/trace/<date>.md` and `.json` (ignored, D13) and the job summary.
- **Floors:** the first run measures two requirements and six scenarios, so both floors start at 100 %.
- **Tooling tests:** the tests of the harness and of the scripts prove the gates, not product behavior. They carry no tag and do not count toward traceability. Constitution 3.3 binds scenarios to tests, and the standard's QA rules, section 7.9, ask the tools to have tests of their own.
- **Not now:**
  - Release mode, which needs test results for the build under release, comes with the release gate.
  - Gherkin `@spec:` tags come with the browser suite.

### D6. One workflow, shaped by the standard's skeleton

- **Triggers:** every pull request, pushes to `main`, and manual dispatch.
  - The skeleton listens only to pull requests to `main`. This repository stacks pull requests (constitution 6.5), and a stacked pull request would get no evidence until it is retargeted.
  - The extra runs cost nothing on a public repository, and the check is required only on `main`.
  - Never `pull_request_target`: a pull request from a fork runs with a read-only token and no secret.
- **Jobs:**
  - `changes`:
    - It runs the tests of its selection script first.
    - It selects `landing`, the app's job, when any of these change. The job and its output carry the app's name (`project-structure.md`, section 3.2):
      - the server;
      - the site's files: pages, fragments, modules, stylesheets, assets, `sitemap.xml`, `robots.txt`;
      - the scripts and the tests;
      - the package files;
      - the workflow, and `.nvmrc` once it exists (D10);
      - the files the server's gates read: the coverage scope and registries, both exclusion registries, the audit baseline.
    - It skips the suites on a verified push. Two conditions must hold:
      - the pushed tree equals the tree of the merged pull request's head commit;
      - a `ci-required` check run by GitHub Actions passed on that exact commit.
      - Both are read through the API, because the branch is deleted after the merge. The token is read-only and is used only on pushes. Any API error runs the suites.
    - Guards run as steps with their own ids: the secret scan and the workflow lint (D11).
    - The skeleton's structure step (id `structure`) runs on every event. Until `scripts/quality/structure/check-structure.mjs` exists, it prints the skeleton's warning and passes. The change `structure-check` adds the check and removes the warning (D13).
  - `landing`:
    - `npm ci --omit=dev --ignore-scripts`. The suites need no development package, so they run against the packages production installs.
    - The suites with coverage. Only the `lcov` file is uploaded, kept for seven days.
    - The audit gate (D8).
  - `ci-required`:
    - It always runs. It fails when `changes` did not succeed, when a guard or the structure step did not succeed, or when a job failed or was cancelled.
    - Then the tests of `scripts/quality/`, so the gates are proven before they judge.
    - Then the coverage gates (D4).
    - Then, on every run:
      - the trace check;
      - the registry checks;
      - the link check of the changed documents;
      - `openspec validate --all --strict`, with telemetry off. The CLI is installed as the skeleton installs it, `npm install --global @fission-ai/openspec@2.0.0`, after one check and with two flags:
        - first, `npm view @fission-ai/openspec@2.0.0 dist.integrity` must equal the integrity that the development guide records, which the workflow holds too. If it differs, the step fails: the registry is not serving the package that was vetted (the standard's `spec-toolchain.md`, section 4.1);
        - `--ignore-scripts`: the package has no install script today, and none may run later;
        - `--before=<date>`: npm resolves every package of the tree from the versions published by that date, so the tree is fixed without a lockfile. The date is five days before the day the step is written, the cooldown of D7, and never earlier than the publication of 2.0.0 (2026-11-11), or npm finds no version. It moves with the CLI's pin, or alone, in a reviewed change, to take a fix for an advisory.
      - Nothing reports advisories in the CLI's tree: Dependabot does not see a global install, and `npm audit` reads a lockfile. So the monthly review audits it: a lockfile written in a scratch folder outside the repository, with the same version and date, then `npm audit` there (`docs/infra/README.md`).
- **Hygiene:**
  - `permissions: {}` at the top. Each job asks for `contents: read`. `changes` also asks for read access to pull requests, checks and actions, for the verified push.
  - `persist-credentials: false` on every checkout.
  - No `${{ }}` expression of event data inside a `run:` script.
    - Values reach scripts only through `env:`, and only SHAs and the event name.
    - The selection script reads paths from `git diff -z`, from the merge base of the event's base commit and `HEAD`, and never passes them to a shell. A commit of the base branch that this branch has not merged is never a change of this branch.
    - It writes only booleans and fixed reason codes to `GITHUB_OUTPUT`.
  - Concurrency groups as in the skeleton.
  - Runner `ubuntu-24.04`, and a timeout on every job.
  - `TZ: America/Bogota`, and telemetry off.
  - Every action is pinned by commit SHA with its version comment, and no third-party action is used (D11).
  - No secret, and no write permission.
  - A pull request can change its own workflow and gates:
    - The pull-request template asks the author to flag changes to `.github/`, `scripts/ci/`, `scripts/quality/` (the gates, their registries, the audit baseline and the gitleaks files), the app's `coverage-exclusions.json`, `.nvmrc`, and a `.gitleaks.toml` or `.gitleaksignore` anywhere in the tree.
    - The owner is asked to require approval for workflows from every outside contributor.
- **Alternatives:**
  - One job for everything. Rejected: the standard asks for path selection and an aggregate that tolerates skipped jobs.
  - A committed tool lockfile for the OpenSpec CLI, in `.github/tools/openspec/`. Rejected: `.github/` holds only the entries that the standard lists (`project-structure.md`, sections 2 and 8), and `--before` fixes the tree without a file. Another place for a lockfile needs the owner's approval (`adopt-standard-1-2-0`, design D11).
  - The global install with no flags, as the skeleton writes it. Rejected: its dependency tree would float, which the review before code found (Security 12).

### D7. Runtime upgrades inside the current ranges, after the suite is green

- **Choice:** once the HTTP suite passes on the current lockfile, update six packages inside the ranges their dependents declare: `axios`, `body-parser`, `follow-redirects`, `form-data`, `proxy-addr` and `qs`. The command is `npm update --package-lock-only --ignore-scripts --min-release-age=5`.
  - The five-day window matches Dependabot's cooldown. npm 11.21.3 accepts it for `update`. If it blocks a fix, the gate stays red and the owner decides.
  - Raise the lower bound of `axios` in `package.json` to its fixed version, so the declared range admits no vulnerable release. `axios` is the only one of the six that `package.json` declares.
- **Verify:**
  - `scripts/quality/lockfile/`, a new lockfile check that judges upgrades, with its tests and negative controls. The comparison of `cleanup-unused-files` checks a removal and fails on any changed version, so it cannot judge an upgrade. The rules:
    - only the named packages change;
    - a new entry is allowed only when it is reachable only from them;
    - the development flags match reachability.
    - The same check can judge Dependabot's grouped pull requests.
  - The `engines.node` of every changed entry accepts the version production runs (D10).
  - `npm audit --omit=dev` reports nothing.
  - The whole suite passes again, including the outbound calls of D2, which run axios.
- **Why now:** constitution 5.8 lands an upgrade with green suites. `body-parser`'s advisory is reachable today. Any later change that sets `trust proxy` makes `proxy-addr`'s critical advisory reachable.
- **Alternatives:**
  - `npm audit fix`. Rejected: it can rewrite versions beyond the request, and it runs install scripts.
  - `overrides` in `package.json`. Rejected: not needed while the fixes are inside the ranges.

### D8. The audit gate: zero runtime advisories, no unapproved development advisory

- **Choice:** `scripts/quality/audit/audit-gate.mjs` and its tests, which feed it recorded `npm audit` output and never call the network. In CI it reads `npm audit --json` and `npm audit --omit=dev --json`. It fails when:
  - `npm audit` itself fails or returns output it cannot read;
  - a runtime advisory exists that has no current waiver;
  - a development advisory is missing from `scripts/quality/audit/audit-baseline.json`;
  - a baseline entry is no longer reported, so the list only shrinks;
  - a baseline entry or a waiver has expired.
- **Entries:** keyed by package and GHSA id. Each holds the owning change, the owner's approval (reference and date) and an expiry.
  - Adding an advisory to the baseline accepts it, and agents never waive a gate (constitution, Article 8).
  - So the owner approves the first baseline and every new entry, and a runtime advisory gets only a dated waiver.
- **Why a baseline for development packages:** they serve only the owner's CV scripts, which no suite covers and which `fix-cv-generation` decides about. Six of the fourteen have fixes inside their ranges, and eight need new major versions of Puppeteer or jsdom. Without a suite, neither kind of upgrade can be proven. The baseline keeps new advisories out without blocking every change on that decision.
- **With Dependabot:** a grouped Dependabot pull request that fixes listed advisories leaves stale entries, so its gate fails until they are removed. When the owner asks to process that pull request, the agent removes the entries in a commit on its branch.
- **Trade-off:** the audit reads the registry's live advisories, so a newly published advisory can turn a pull request red with no code change. That is the gate working.

### D9. The local endpoint-check mode is retired, and live tools move under `scripts/`

- **Choice:**
  - The development guide replaces its "Local endpoint check" section with a section on the HTTP suite and its harness.
  - Step N+2 of the mandatory steps points to that suite: each branch of a changed endpoint becomes a test.
  - The link check of `cleanup-unused-files` moves to `scripts/quality/docs/`, with its tests and its known-gap file, and runs in CI. Its upgrade comparison is replaced by D7's check.
  - The scripts in that change's `reports/` folder stay there as frozen evidence, and no later change runs them.
- **Why:** constitution 2.3, one canonical implementation. Every check has tests of its own (the standard's registry rules), and a change's folder moves to the archive.

### D10. The Node.js version is production's, in `.nvmrc` once the owner states it

- **Facts:**
  - Render takes the Node.js version from, in descending precedence: the `NODE_VERSION` environment variable, a `.node-version` file, a `.nvmrc` file, and `engines` in `package.json`.
  - Without them, the default depends on when the service was created, and 26.15.1 applies only to services created from 2026-12-21.
  - Source: Render's documentation, "Setting your Node.js version" (https://render.com/docs/node-version), read on 2026-12-22.
- **Choice:**
  - The pull request asks the owner which version Render runs and where it comes from: the deploy log shows the version, and Render's settings show whether a `NODE_VERSION` variable sets it. It also asks the owner to confirm that Render's build does not run `npm test`. The merge waits for that answer, and `docs/infra/README.md` records the version and its source.
  - Until then, the workflow sets the version in one place, `node-version: 26.15.1`, the version of the development machine, so the first runs can happen.
  - With the answer, `.nvmrc` at the root holds that exact version, and every job reads it with `node-version-file: .nvmrc`, as the standard's skeleton does (design D6 and D11 of `adopt-standard-1-2-0`). The inline pin goes.
    - Render reads `.nvmrc` only when no `NODE_VERSION` variable and no `.node-version` file is set. The file holds the version production already runs, so the next deploy keeps it.
    - The pull request asks the owner to approve the file with that version (task 0.4, question 1).
    - A `NODE_VERSION` that names only a major version, or `lts`, moves production with no change in the repository, and CI would stop testing what production runs. The pull request tells the owner, who decides whether to set an exact version.
  - If production runs a version other than 26.15.1, the suites and the coverage probes run on it in CI, through the workflow's pin, before the merge. No other Node.js is installed on the development machine.
  - Changing production's version is the owner's decision and its own change.
- **Why:** a `.nvmrc` with any version but production's would change production's runtime on the next deploy, and no reviewer of a CI change expects that. With production's version it changes nothing there, and CI tests the version that serves the site. The standard lists `.nvmrc` at the root (`project-structure.md`, section 2.1), and the development guide's gap table gives it to this change.
- **Alternatives:**
  - `.nvmrc` now, with the development machine's version. Rejected for the reason above.
  - The version only inside the workflow, for good. Rejected: the standard's skeleton reads `.nvmrc`, and the `pre-push` hook will run the structure check with the version of `.nvmrc` (`adopt-standard-1-2-0`, design D8).
  - A matrix of the likely versions. Rejected: it guesses, and it multiplies the runs for an answer the owner can give.

### D11. The secret scan and the workflow lint run pinned binaries

- **Choice:** gitleaks and actionlint, both MIT-licensed. Each is downloaded in CI from its GitHub release, and runs only after these checks pass:
  - the version is pinned, and was released more than five days before it is adopted;
  - the SHA-256 is taken from the release's checksum file and recorded in the workflow;
  - the signature or attestation is verified where the release publishes one;
  - only the binary is extracted from the archive.
  - One POSIX `sh` script in `scripts/ci/`, with its tests, downloads and checks both binaries, as `project-structure.md`, section 7, asks of the scripts that CI runs. A negative control proves that a wrong checksum stops it.
  - Licences, versions and hashes are confirmed at implementation.
- **gitleaks:**
  - It scans the whole history with `--redact`, because the CI logs of a public repository are public. Its report is never uploaded.
  - Its files sit in `scripts/quality/secrets/`: `.gitleaks.toml`, and `.gitleaksignore` once a finding needs it. The step passes both by path, with the flags of the pinned version (`--config` and `--gitleaks-ignore-path`, confirmed in task 11.3). A repository-wide tool keeps its configuration in `scripts/quality/` (`project-structure.md`, section 2.3), so no gitleaks file sits at the root.
  - gitleaks also reads a `.gitleaksignore` at the root of the folder it scans, whatever the flag says (its `cmd/root.go` on the main branch, read in the review of 2026-12-23; task 11.3 confirms it for the pinned version). So the step fails when a `.gitleaks.toml` or a `.gitleaksignore` sits at the root, and the pull-request template flags both (D6). Once it exists, the structure check fails on such a root entry too.
  - `.gitleaks.toml` allows the test canaries (`^canary_[a-z0-9_]+$`), and nothing else.
  - A finding is either a real secret or a false positive:
    - The owner rotates a real secret. It still needs a `.gitleaksignore` entry with its fingerprint, because the history keeps it.
    - A false positive goes to `.gitleaksignore` with its fingerprint and the reason in the pull request.
  - It finds a secret only after the secret is public. Prevention is GitHub's secret scanning with push protection, which is free on public repositories. The pull request asks the owner to turn that setting on.
  - Its README says that it is feature complete, that future releases are security patches only, and points to a successor project (read on 2026-12-23). The standard names gitleaks for CI (`project-structure.md`, section 10), so it stays. Another scanner is a question for the standard, and the pull request tells the owner.
- **actionlint:**
  - It lints `.github/workflows/`.
  - It calls the `shellcheck` of the runner image, which is not pinned. Its version is printed in the log.
- **Updates:** Dependabot does not see these binaries. The development guide records them, to be reviewed with each monthly Dependabot pull request.
- **Local runs:**
  - Installing or downloading either tool on the development machine needs the owner's approval, and the pull request asks.
  - Until then, the first lint and scan run in CI on this pull request, before anything reaches `main`. That falls short of the standard's "lint before pushing", and the pull request says so.
- **Alternatives:**
  - The gitleaks GitHub Action. Rejected: a third-party action with its own licence logic, where a pinned binary is enough.
  - Docker images. Rejected: no container is needed elsewhere in CI.

### D12. Dependabot, the pull-request template and the repository settings

- `.github/dependabot.yml` follows the standard's template:
  - ecosystems: npm at `/`, the app's folder, and GitHub Actions at `/` and `/.github/actions/*`, as the template lists them (`adopt-standard-1-2-0`, design D11). npm gains `/qa` when the browser suite creates `qa/`;
  - no composite action exists yet, so `/.github/actions/*` matches nothing, and Dependabot's documentation does not say how it treats such a glob: it documents `/`, which covers the workflows and a root `action.yml` (read on 2026-12-23). The monthly review checks the log of the first run, and an error for that entry is fixed in a reviewed change, with its reason in a comment (`docs/infra/README.md`);
  - a monthly run at 06:00 America/Bogota, minor and patch updates grouped, majors ignored, a five-day cooldown;
  - commit prefixes `build` and `ci`.
- `.github/pull_request_template.md` follows the standard's template, with this project's verification lines and the flag of D6. Its static-gates line names the structure check's recorded gap until `structure-check` lands (D13).
- `docs/infra/README.md` records the monthly review of open Dependabot alerts (the standard's configuration, section 7).
- After the merge, once `ci-required` has run on `main`, the agent makes it a required status check on `main` through the API (decision 6 of 2026-12-22). It reads the current branch protection first, because a write replaces all of it, and it ties the check to the GitHub Actions app.
- The owner approves the repository security settings:
  - Dependabot alerts;
  - Dependabot security updates;
  - secret scanning with push protection;
  - approval for workflows from outside contributors.

### D13. The paths of standard 1.2.0

- **Origin:** on 2026-12-23 this branch took standard 1.2.0 from `feat/adopt-standard-1-2-0`, with plain merges (`5acf68a`, `31fc645`). That change's design D11 lists what this plan inherits, and constitution 2.5 puts the plan update before the next task. The rules are those of the standard's `project-structure.md` at tag `v1.2.0`.
- **Paths:**

| Plan of 2026-12-22 | Now | Rule (`project-structure.md`) |
|---|---|---|
| The gates in `scripts/qa/coverage/`, `trace/`, `audit/`, `lockfile/` and `docs/` | The same folders under `scripts/quality/` | Section 7: the checks that judge the tree, with their registries |
| `scripts/coverage-exclusions.json`, the tooling's registry | `scripts/quality/coverage/tooling-coverage-exclusions.json` | Section 7: no file directly in `scripts/` |
| `tests/`, with the harness in `tests/support/` | `test/`, with the harness in `test/support/` | Section 5.2, the `node` row: tests that span modules go in `test/` |
| The CI job `server`, and the coverage keys `server`, `tooling` and `browser` | The app's job, its `changes` output and its coverage keys are `landing`. The scripts and the harness keep `tooling`, which is no app and has no floor (D4) | Section 3.2, and the registries' README |
| Reports in `qa-artifacts/` | Reports in `artifacts/`, which `.gitignore` already ignores | Section 11 |
| `.gitleaks.toml` and `.gitleaksignore` at the root | `scripts/quality/secrets/`, passed to gitleaks by path (D11) | Sections 2 and 2.3 |
| `.github/tools/openspec/`, the OpenSpec CLI's tool lockfile, and its Dependabot entry | No file: the skeleton's global install, with its tree bound to a date (D6) | Sections 2 and 8 |
| The Node.js version only inside the workflow | `.nvmrc` with production's version, once the owner states it (D10) | Section 2.1 |
| The merge plan of 2026-12-22 | The guarded merge of the development guide, with the owner's part (Migration Plan) | `AGENTS.md`, section 8: no force push, in any form |

- **Kept:** `scripts/ci/` holds the job selection, as section 7 says. The app's `coverage-exclusions.json` stays at the app's root, which is the repository root while the app is there (sections 3.3 and 9.3).
- **Scripts that CI runs** are POSIX `sh`, or `.mjs` files that use only Node.js's standard library, each with its tests next to it (`*.test.mjs`; section 7). The harness in `test/support/` is test code that `npm test` loads, not a CI script, so it stays CommonJS, like the server it starts.
- **The manifest:** the app `landing` sits at the root, so its two new root entries are exceptions, like its other 23 (section 9.3): `test` and `coverage-exclusions.json`.
  - Each has the rule `section 2`, its reason, and the change that removes it, `move-site-to-apps-landing`. `source`, `approvedBy` and `approvedOn` wait for the owner, as for the other 23.
  - Every change to `exceptions` renews the owner's approval of the manifest (section 9.1), so the pull request asks for it (task 0.4, question 7).
  - The manifest's `rule` says that its approval waits for the pull request of `adopt-standard-1-2-0`. Task 2.2 adds that it waits for this pull request too, and task 18.1 records the approval. When #4's approval reaches this branch, the two edits of `rule` meet in a plain merge, resolved by hand.
  - `.nvmrc` is a root entry of the standard (section 2.1), so it needs no exception.
- **The structure check** does not exist yet; `structure-check` adds it (development guide, gap table). Until then, the workflow carries the skeleton's structure step, which warns (D6), and the pull-request template's static-gates line names the gap (D12).
- **Work already done:** tasks 2.1 to 3.2 wrote the test command and the harness under `tests/`. Task 2.2 moves them before the next task. The evidence in `reports/`, `mutation-check.cjs` included, keeps the old path, because it records what ran.
- **The review before code** found that the CLI's dependency tree floated (Security 12). The tool lockfile answered it then, and `--before` answers it now (D6). The review's table stays as it was written.
- **The check of this update:** `git grep -n -i -e 'reba[s]e' -e 'force-with-leas[e]' -- openspec/changes/ci-pipeline` prints only prohibitions. `git check-ignore --no-index` matches none of the versioned paths above, and matches the report paths in `artifacts/`. The brackets keep the command from matching its own text.
- **Alternatives:**
  - Keep the paths of 2026-12-22 until the app moves to `apps/landing/`. Rejected: agents apply the standard at the pinned version (`AGENTS.md`), and the structure check would fail on each of those paths once it exists.
  - The tests in `apps/landing/test/` now. Rejected: the app still sits at the root, and moving it is `move-site-to-apps-landing`.
  - The tooling's registry named `coverage-exclusions.json` inside `scripts/quality/coverage/`. Rejected: two registries with one name, for two applications, invite a mix-up. The scope names each registry (D4).

## Risks / Trade-offs

| Risk | Mitigation |
|---|---|
| The preload wraps `http.Server.prototype.listen` | It only reports the port and stops the process; no route or response changes. It goes away when the server reports its own port (D3) |
| A provider call escapes the double | The preconditions and the positive control keep it from escaping. The process holds only canary values, so an escaped call could not read or send anything real |
| The experimental coverage flag changes in a later Node.js | Node.js is pinned, in the workflow and then in `.nvmrc` (D10), and an upgrade repeats the probes (D4) |
| A newly published advisory turns unrelated pull requests red | Expected behavior of the audit gate (D8). Runtime advisories need a fix or the owner's dated waiver |
| gitleaks finds a secret in the public history | The output is redacted. The owner rotates the secret; rewriting public history is the owner's decision |
| A pull request changes its own gates | The template flags those paths, and the owner reviews every merge (D6) |
| `express.static` serves `test/`, `scripts/` and `server.js` with the rest of the repository | Known gaps owned by C3. The canary values are generated for each run and live in no file |
| The upgrades change production's packages | Only inside the ranges, after the suite passes, with a five-day release age. The audit and the suite run again after the upgrade |
| The browser suite's place blocks C3 | The owner answers before C3 is planned (D1) |
| Production runs a Node.js older than the tools need: the loads guard uses `module.registerHooks`, added in Node.js 22.15 and 23.5, and the OpenSpec CLI declares Node.js 22.12 or later | The merge waits for the owner's answer (D10). An older version reopens this plan before the merge |

## Migration Plan

- **Stacked branch:** `feat/ci-pipeline` starts from `fix/cleanup-unused-files` (pull request #2), which starts from pull request #1. On 2026-12-23, pull request #4 (`adopt-standard-1-2-0`) came between them: this branch took it with plain merges (`5acf68a`, `31fc645`), and this pull request targets `feat/adopt-standard-1-2-0`.
  - The merge order is #1, #2, #4, then this pull request. Its diff holds only this change's work, so no browser code of #2 trips the unmeasured-code rule. The gates read the same diff, from the merge base (D4, D6).
  - While #4 is open, each new commit of its branch comes here with a plain merge.
  - After #4's squash merge, this branch takes `main` through the guarded merge of the development guide, with P and S read from #4's pull request. GitHub retargets this pull request to `main` when #4's branch is deleted; otherwise the agent retargets it through the API. The verification report records P, S, `main`, the tip, the preconditions, the guards and the checks.
  - **The owner's part:** before merging #4, its head holds `main`'s tip. From the moment this pull request targets `main` until its guarded merge is pushed, the owner does not use "Update branch", "Resolve conflicts" or "Squash and merge" on it (development guide, "The guarded merge").
  - No commit of this branch is rewritten, never a rebase or a force push, so the commit ids that the evidence records stay valid.
- **Rollout:** the merge adds the workflow. Its first run on `main` shows the verified-push path. Then `ci-required` becomes required on `main`.
- **Rollback:** revert the squash commit. No data and no production setting changes. The upgraded packages go back with the lockfile.

## Review before code (Step 0b)

Two reviews ran on commit `66da634`: `devops-infrastructure` with `application-security`, and `software-architect` with `qa-test-architect`. Each finding was checked in the code before it was folded in. Where both reviews found the same problem, one row covers it.

| Finding | Severity | What changed |
|---|---|---|
| **Architecture 1.** The applications had no recorded scope, so this change's own tests and scripts would fail the unmeasured-code rule; tools were run from another change's `reports/` folder | Blocker | D4, "Scope": `coverage-scope.json`, the harness measured under `tooling`; D9: live tools under `scripts/` |
| **Security 1.** Requests were not pinned to the local server; the pages hold 48 absolute links to the production origin, and protocol-relative or backslash paths switch the host | Major | D3, "Requests" |
| **Security 2, Architecture 6a.** A canary named after a lower-case proxy variable, `PORT` or a base variable would redirect or override the harness | Major | D3: only the seven provider variables may be set |
| **Security 3, Architecture 9.** The lockfile comparison of `cleanup-unused-files` fails on any changed version, so it cannot verify an upgrade | Major | D7: `scripts/qa/lockfile/` with negative controls |
| **Security 4.** No test ran axios, so the upgrade from 1.15.2 to 1.20.0 would be proven only in production | Major | D2 and D3: a test double that answers, a second requirement for the three outbound calls, red runs from single mutations |
| **Security 5.** The upgrades were proven only on the development machine's Node.js | Major | D7 and D10: the `engines` check, and the merge waits for production's version |
| **Security 6.** The audit baseline's rationale was wrong, it collided with Dependabot, and nobody approved its entries | Major | D8: corrected rationale, entries with the owner's approval and an expiry, the Dependabot procedure, a failing `npm audit` fails the gate |
| **Security 7.** gitleaks detects a secret only after it is public | Major | D11: push protection asked of the owner; canary allowlist; rotated secrets still need an ignore entry; no uploaded report |
| **Architecture 2.** Scenario 2 named variables that the harness refused, and D2 misstated where the keys are read | Major | Spec and D2 rewritten: canaries in every variable, with the double answering the provider calls |
| **Architecture 3.** The requirement promised more than canaries can show: `GET /server.js` returns a hard-coded base id | Major | The requirement covers values read from the environment; D2 states the limits; C3 owns the gaps and their future scenario |
| **Architecture 4.** Branches were missing: no JSON body, a non-string name, missing configuration | Major | Spec scenario 3; task 5.1 lists every branch |
| **Architecture 5.** "Every file the pages reference" was undefined, and the owned lists of the old check were lost | Major | D3, "Inventory" |
| **Architecture 6b–e.** The `/api/` guard, `fetch` following redirects and honoring `NODE_USE_ENV_PROXY`, canaries in served files, a header scan never seen failing | Major | D3: declared `/api/` paths, `node:http` with no redirect, values generated per run, a negative control for headers |
| **Architecture 7, Security 11.** The port race could pass falsely, because Express calls the `listen` callback on an error | Major | D3: `PORT=0`, the port reported over IPC, exit on disconnect, the harness waits for `exit` (probe of 2026-12-22) |
| **Architecture 8, Security 13.** Job selection missed the site files and the registries; the cases with no coverage report were undefined | Major | D6, `changes` and `ci-required`; D4, "No report" |
| **Architecture 10.** The split blocks C3, which must change browser code, and inline scripts would pass unchecked | Major | D1: the browser suite comes before any change to browser code; inline script lines count as browser code |
| **Security 8.** No rule against script injection in the workflow | Minor | D6, "Hygiene" |
| **Security 9.** The verified push needs the merged branch, which is deleted after the merge; the required-check write replaces the whole protection | Minor | D6 and D12 |
| **Security 10.** The test processes run with the developer's environment, and the scraper starts its sync on load | Minor | D3, "What the test processes may load"; explicit globs in `npm test`; no response body in failure messages |
| **Security 12, Architecture 14.** The OpenSpec CLI's dependency tree floated; the upgrades ignored the cooldown; the binaries' checks were thin; `npm audit` errors passed; the preconditions saw one file | Minor | D6: tool lockfile; D7: `--min-release-age=5`; D11: checksum file, signature, release age, binary only; D8; D3 |
| **Architecture 11.** Task order and size: the trace check came after the tests it verifies, `npm test` came late, 4.2 was too large, audit tests needed the network, the probe was deleted, two documents were missed | Minor | `tasks.md` reordered and split; the probe becomes a test; `openspec/config.yaml` and the `software-architect` agent in task 17.4 |
| **Architecture 12.** Floors from a Windows run, and no rule for a floor that was beaten | Minor | D4, "Ratchet" |
| **Architecture 13.** The trace check did not define coverage or handle MODIFIED, REMOVED and RENAMED deltas | Minor | D5 |
| **Architecture, notes.** D2 reverses the earlier decision; the startup limit had no measurement; the retarget window | Note | D2, "Why now"; D3, "Port and readiness"; Migration Plan |
| **Security, note.** Dependabot alerts, the monthly review, the unused composite-action entry, the binaries | Note | D11 and D12 |

### Review of the plan update (2026-12-23)

`devops-infrastructure` reviewed the update of D13 before any further task, against the standard's copy at tag `v1.2.0`. Each finding was checked in the files before it was folded in.

| Finding | Severity | What changed |
|---|---|---|
| **F1.** The job `server` and the coverage keys `server`, `tooling` and `browser` broke the rule that the app's name is its identity in CI and in the registries | Major | D4: the keys `landing` and `tooling`, the CV scripts in `landing`, no floor for `tooling`; D6: the job `landing`; D13: a row; tasks 6.1, 6.3, 10.1, 11.1 and 11.6 |
| **F2.** The install dropped the integrity check of the CLI that the standard's machine setup asks for | Major | D6: `dist.integrity` compared with the guide's value before the install; task 11.2 |
| **F3.** Nothing reported advisories in the CLI's tree, the date could not move for a fix, and a date before the publication of 2.0.0 finds no version | Minor | D6: the monthly audit in a scratch folder, a reviewed date move, the lower limit; tasks 11.2 and 17.3 |
| **F4.** Question 1 asked for the version but not its source, and a floating `NODE_VERSION` would let CI drift from production | Minor | D10; task 0.4, question 1; task 17.3 |
| **F5.** The manifest's `rule` tied its approval to #4 only | Minor | D13; tasks 2.2 and 18.1 |
| **F6.** gitleaks also reads a `.gitleaksignore` at the root of the folder it scans | Minor | D11: the step fails on a root gitleaks file; D6: the template flags them; task 11.3 |
| **F7.** Leaving out the template's `/.github/actions/*` departed from the template and from design D11 of `adopt-standard-1-2-0` | Minor | D12: the entry stays, and the monthly review checks the first run; task 17.3 |
| **F8.** Task 2.2 missed the `tests` and `scripts/qa` paths of the loads guard's test, and its search matched a tool-managed skill | Minor | Task 2.2 |
| **F9.** Task 18.3 left out guard B's recovery and the conflict case, and `main` has taken direct commits | Minor | Task 18.3 |
| **F10.** A two-dot diff from the base commit would count a commit of #4 that this branch has not merged | Minor | D4 and D6: the merge base; tasks 6.2 and 10.1; Migration Plan |
| **F11.** The moved link check must be an `.mjs` file with `*.test.mjs` tests, or `npm test` misses them | Minor | Task 8.2 |
| **F12.** The guide's "floors start at 0", the risk row on the pin, the base of task 16.1, and no home for the binaries' download | Note | Task 17.1; Risks; task 16.1; D11 and task 11.3 |
