# Design

## Context

- **No suite and no CI.** `git ls-files` holds no test file, and the repository has no `.github/` folder. `cleanup-unused-files` verified its removals with scripts kept in its `reports/` folder. Its endpoint check runs the real server with both providers replaced by a sink. The development guide calls that check a temporary mode until this change ports it to an automated HTTP test and retires it.
- **The server cannot be imported by a test.** `server.js` calls `require('dotenv').config()` and `app.listen` when it loads, and exports nothing. Changing that is `secure-airtable-proxy`'s work (C3), so the tests run the file as it is, in a child process.
- **How axios reaches a proxy.** With `HTTP_PROXY` and `HTTPS_PROXY` set to an `http://` proxy, axios 1.15.2 sends even an `https://` target to the proxy as a plain request whose path is the absolute URL, with its credentials in the clear. axios 1.16.1 closed that leak: the versions that task 9.1 may install open a `CONNECT` tunnel, and start TLS inside it (`node_modules/axios/lib/adapters/http.js`, `setProxy`). So a local proxy can read each outbound request (method, URL, headers and body) and answer it only if it ends that TLS itself (D3).
- **What axios keeps of a broken answer.** A provider can answer 200 and still fail: its connection closes in the middle of the body, or the body cannot be decoded. The error of axios 1.15.2 then has no response. Since 1.16.0 it has the provider's response, with its status (`node_modules/axios/lib/adapters/http.js`, the handlers of `aborted` and `error`). The three routes of `server.js` copied that status to the client (D7).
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
- The first three requirements, proven by tagged tests. Each test is seen failing before it counts: on an older commit, against a mutated copy of the server, or on the upgraded packages without the correction of D7.
- The gates of the standard that apply to code run by Node.js:
  - the coverage ratchet, diff coverage and the exclusion check;
  - the trace check;
  - the dependency audit;
  - the secret scan;
  - the workflow lint;
  - the link check;
  - the strict OpenSpec validation;
  - the step of the analyzer licence check, which warns until `analyzer-licence-check` adds the check (D14).
- One workflow whose `ci-required` check decides the merge.
- The runtime advisories gone, inside the current version ranges, proven by tests that exercise the upgraded packages.

**Non-Goals:**
- Browser tests, accessibility checks and coverage of the browser modules (D1).
- Linting and cognitive complexity (C7), the analyzer licence check itself (`analyzer-licence-check`), mutation testing, Lighthouse, SonarQube Cloud.
- Any change to the pages, the browser modules or the stylesheets, and any change to `server.js` other than the correction of D7.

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

### D2. Three requirements land here, each test seen failing first

- **Choice:** the capability `provider-configuration` lands with two requirements, and the HTTP tests that prove their six scenarios.
  - **No response reveals provider configuration:** a canary in every provider variable, and every path and branch requested, including the provider branches answered by the test double of D3. A third scenario covers the branches where configuration is missing.
    - The tests of the first two scenarios are red on a temporary worktree of `2d15d41`, the commit of `cleanup-unused-files` that still serves `/api/emailjs-config`, and green on this branch.
    - The third scenario holds on `2d15d41` too. Its red runs come from single mutations of `server.js`: a key that is no longer checked, so the double gets a request, and a refusal that reveals a value.
  - **Provider configuration goes only to its provider:** the three outbound calls.
    - They characterize behavior that already holds, so their red runs come from single mutations of `server.js` too, among them a wrong Airtable host, a missing `Authorization` header and a missing `accessToken`. Each mutation must make its own scenario fail.
  - The mutations run on temporary copies of the repository's files, which `reports/http-mutation-check.cjs` makes and removes. So no run changes the working copy.
  - The backend standards' row "`harden-contact-email` owns the requirement" changes to say that this change adds it. C3 and C4 modify the requirements when they change the routes.
- **The upgrades of D7 bring a second capability,** `provider-failures`, with one requirement, **A failed provider call is answered as an error**, and eight scenarios.
  - Four of their tests are red on the upgraded packages before `server.js` is corrected: those of the three broken answers, and that of an answer that is neither a success nor an error.
  - Two others, a provider's own error status and a provider that gives no answer, hold there too, so their red runs are mutations of the correction.
  - The seventh, an answer of Airtable that holds no JSON object, comes from the specialist audit (task 14.2). The requirement asked for it already, and its test is red before the second correction (D7).
  - The eighth, an e-mail that EmailJS refuses while it accepts the other one, comes from the second pair of audits of the same task. The route already answers it as an error, so its red runs are mutations that lose the failure of one e-mail. All the other tests passed with them.
- **Why now, although `cleanup-unused-files` declared no spec** (its design D1 left the requirement to C4):
  - Constitution 3.3: an untagged test is tagged in the same change, and the trace check fails on a tag that names no requirement. So the requirements must exist when their tests do.
  - The upgrades of D7 move axios across seven minor versions, on the path that every Airtable read and every e-mail takes. A suite that never runs axios cannot prove them (constitution 5.8).
  - One capability for their configuration fits both providers, because the rule is the same for both: their configuration stays in the server and goes only to them.
- **What the scenarios assert:** the targets, the credentials and the shape of each call, which the upgrade must keep. They assert nothing about the recipients or the table names, which C3 and C4 change.
- **Limits, stated in the requirement and recorded as known gaps:**
  - The requirement covers values that the server reads from its environment. A canary cannot show an identifier that is written in a source file. C3 owns both gaps behind that (the fallback and the static root), and adds the scenario "no served file holds a provider identifier".
  - The double sees only clients that honor the proxy variables. The preconditions of D3 keep any other client out of the server.
  - The double's answers hold no configured value, so the tests do not show what a client gets when a provider repeats one. The server passes a provider's answer on, EmailJS's error body included (base standards, section 13). `secure-airtable-proxy` and `harden-contact-email` own those answers, and add that case for their routes.
- **Alternatives:**
  - An untagged characterization test. Rejected: constitution 3.3.
  - Leave the requirement to C4, and the axios upgrade to C3 under a waiver. Rejected: the tests would stay untraced for three changes, and the 28 axios advisories would stay open with them.

### D3. One harness runs the real server, with a test double for both providers

`test/support/` holds the harness, which every HTTP test uses. It ports every safeguard of the endpoint check of `cleanup-unused-files`, and those the review found missing. It takes the repository root as one parameter, which defaults to its own repository. The same root serves the server, the inventory and the axios of the positive control, so the red run of D2 can point at a worktree.

- **Preconditions,** checked before the first start, on `server.js` and every local module it loads:
  - dotenv is loaded with no path;
  - it loads only what a closed list names: `axios`, `cors`, `dotenv`, `express`, `path` and its own files. Any other module fails, and so does a load whose name is not a plain text (second request after apply of 2026-12-28, task 17.10);
  - the server makes no call to Node.js's own `fetch`, `WebSocket` or `EventSource`;
  - axios gets no proxy, adapter, agent, socket or transport of its own (the options `proxy`, `adapter`, `httpAgent`, `httpsAgent`, `socketPath` and `transport`), and nothing names `axios.defaults`.
  - Why: the double only sees clients that honor the proxy variables. `NODE_USE_ENV_PROXY=1` makes Node.js's own clients honor them, but not a client that brings its own agent or socket.
- **Working directory:** a new temporary folder for each server, removed afterwards. dotenv looks for `.env` only in the working directory, so it finds none.
- **Environment of the server:**
  - It is built from scratch, never inherited. It holds:
    - `PATH`, and `SystemRoot` on Windows;
    - `PORT=0`;
    - `HTTP_PROXY` and `HTTPS_PROXY`;
    - `NODE_USE_ENV_PROXY=1`, so Node.js's own agents open the tunnels. axios then leaves the proxy to them, and runs the code that it runs in production. Without this variable, the tests would run axios's own proxy code, which production never uses;
    - `NODE_EXTRA_CA_CERTS`, the file of the double's certificate;
    - the test's canary values.
  - The preload reports the names of the server's environment, never the values, and the harness compares them with the built ones. Beyond the built names, the check allows only:
    - `NODE_CHANNEL_FD` and `NODE_CHANNEL_SERIALIZATION_MODE`, which Node.js adds for the IPC channel. Node.js removes them before the server's code runs, so they are allowed, not required.
    - `NODE_V8_COVERAGE`, which Node.js gives to every child process of a run that measures coverage.
    - On Windows, the variables that libuv copies from the parent when the given environment lacks them: `HOMEDRIVE`, `HOMEPATH`, `LOGONSERVER`, `SYSTEMDRIVE`, `TEMP`, `USERDOMAIN`, `USERNAME`, `USERPROFILE` and `WINDIR` (its required variables, seen by the probe of 2026-12-22). None of them names a proxy or a provider. On Windows the names are compared in any letter case, as Windows does.
  - A test may set only the seven provider variables that `server.js` reads: `AIRTABLE_BASE_ID`, `AIRTABLE_API_KEY`, `EMAILJS_SERVICE_ID`, `EMAILJS_TEMPLATE_ID`, `EMAILJS_AUTOREPLY_TEMPLATE_ID`, `EMAILJS_PUBLIC_KEY`, `EMAILJS_PRIVATE_KEY`. No canary can name a proxy variable or `PORT`, in any letter case, and redirect the calls.
  - Each value is generated for the run and matches `^canary_[a-z0-9_]+$`. No file holds it, because `express.static` also serves `test/`.
- **Test double:** both proxy variables point at a port the harness holds. The server asks it for a `CONNECT` tunnel to a provider, and starts TLS inside it.
  - It accepts a tunnel only to port 443 of the two provider hosts and of `positive-control.invalid`. It ends the TLS itself, with the certificate described below, so it reads each request.
  - It answers only a request in a tunnel whose absolute URL is on `https://api.airtable.com/v0/` or is `https://api.emailjs.com/api/v1.0/email/send`, with the status and JSON body the test sets. It records the method, the URL, the headers and the body.
  - It refuses and records everything else: a tunnel to another host, a tunnel without TLS, a request outside a tunnel, another path, or a `Host` header that names another host. Any such record fails the test.
  - A client that only drops its connection leaves no record. The server does that when it stops while a call is open, such as the call of the second e-mail after the first one failed.
  - A refused tunnel gets the status 502. When a proxy only closes the connection, axios's own proxy code never settles the request (probe of 2026-12-24).
  - A test can also make it refuse the provider calls, to drive the refused-connection branch, or cut an answer short: it sends half of the body, and then closes the connection.
  - An answer can be compressed with gzip, which axios accepts and any provider may use. The tests that read a provider's answer use it, because the comparison of D7 is not repeated at each later upgrade of axios.
  - The e-mails of one template can have an answer of their own, which wins over the answer to the others. So a test can make only one of the two e-mails of a contact message fail.
  - It never forwards anything. The process holds only canary values, so even a call that escaped the double could not read or send anything real. The positive control and the preconditions keep calls from escaping.
- **The double's certificate:** each double makes a self-signed one for those three hosts, with `node:crypto`.
  - Its key never leaves the memory of the test process. The certificate goes to a temporary file, which the double removes when it closes.
  - The server checks it, as it checks a provider's in production. The positive control fails when the server does not trust it.
- **Positive control:** once per test process and repository, before its first server starts, a child with the same kind of environment sends one `https://` and one `http://` request to `positive-control.invalid` through the repository's axios. The double must record exactly those two, the `https://` one in a tunnel, or the suite stops.
- **Port and readiness:**
  - The server starts with `PORT=0`, so the operating system chooses a free port. A preload of the harness, loaded with `--require`, reports over IPC the port the server really bound. So there is no race, and the harness never trusts another process that holds a port (probe of 2026-12-22).
  - The harness waits for that report. Its limit is ten times the slowest start measured by the probe test on the development machine and in CI, rounded up to a second, with the measurement recorded (constitution 3.7). The first test of `server-process.test.cjs` prints how long its start took, in every run, so CI gives its own figures (task 11.6).
  - A server that exits first fails the test with its exit code.
- **Clean stop:** V8 writes coverage only when a process exits normally, and on Windows `kill` ends a process at once.
  - The preload exits with code 0 on a stop message from the harness, and when the parent disconnects, so a test process that dies never leaves a server running.
  - The harness waits for the server's `exit`, so the coverage is on disk before the runner reads it. It also waits for the end of the error output, and never for `close`, which Node.js 26 does not fire after a disconnect (probe of 2026-12-22).
  - The preload unrefs its IPC channel, so a server that ends on its own exits with its own code, which the harness reports.
  - The test runner runs with `--test-force-exit`. A test that fails while its server runs cannot keep the run alive: the test process ends, the channel closes, and the preload stops the server.
  - The preload wraps `http.Server.prototype.listen` to report the port, and to make the server listen only on 127.0.0.1. Production listens on every address. In a test, that would show the files of the work tree to the network of the machine that runs it.
  - It adds no route and changes no response. When the server itself takes its address, reports its port and handles `SIGTERM`, which Render's deploys would also benefit from, the preload goes away.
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
- **Routes:** the inventory finds files, not API routes. So the test that requests every path compares the routes in the source of the server with those that it requests in all their branches. A new route fails it until the test requests that one too.
  - `server-routes.cjs` reads them from the same sources as the preconditions. It lists each call that can define a route, whatever its path is written with, and each middleware that has a path of its own.
  - It leaves out a middleware for every path, such as the parser of the bodies: the requests of the test go through it.
- **A site for each test:** `site-under-test.cjs` joins these parts for an HTTP test: a server with new canary values, a double, the request helper and the scan. The server and the double end with the test, also when an option of the site is wrong.
  - The rules hold without the test's help. When it ends, the test fails if a response held a configured value, if the double refused a request, or if the server did not end cleanly. The test cannot clear the record of a finding or of a refused request.
  - A failed test also prints, as diagnostics, everything that the harness found and the end of the server's error output, unless that holds a canary. Node.js drops the error of a cleanup once the body of the test has failed, so without them a test would show only the wrong status.
  - `HARNESS_REPO_ROOT` names another repository to test, such as the worktree of a red run. Each test then says so in its output, and an empty value fails. The axios installed there must open tunnels, as 1.16.1 and later versions do. With an older one, the positive control stops the tests.
  - `api-requests.cjs` holds what the HTTP test files share: the routes, a valid request for each of them, with synthetic data, and the check of a status.
  - The requests of a test file's last run are listed in `artifacts/http/<test file>.md`, which git ignores: method, path, status, length and the body's SHA-256. A configured value in a path appears as the name of its variable.
- **What the test processes may load:** a tooling test fails when any test file, harness module or gate script loads `dotenv`, `server.js` or either CV script. `scripts/scrape-to-airtable.js` starts its sync as soon as it loads.
  - The rule holds at load time. The `npm test` script loads `test/support/loads-guard.cjs` into every test process with `--require`. Its resolve hook (`module.registerHooks`) throws before any of those modules loads, for `require` and `import` alike. A gate script is covered when its tests load it.
  - A scan of the source text would fail on the tests themselves, which hold `require('dotenv')` as text: the sources of fake servers, and the inputs of the precondition tests.
  - A test file that never loads the guard itself proves that `--require` reached its process. The server and its fakes run in child processes, which do not inherit the guard.
- **Alternatives:**
  - Import an app factory from `server.js`. Rejected for now: it needs a change to the server, which is C3's work. In-process tests would also need a guarantee that the real `.env` is never loaded into the test process.
  - Keep the endpoint check's driver as the regression test. Rejected: it is a scratch script outside the suites, and the development guide promised to retire it.
  - A double that reads plain requests, as this one did until task 9.1. No fixed version of axios sends an `https://` call in the clear.
  - A certificate in the repository. Rejected: its private key would be in a public repository, the secret scan would report it, and the suites would stop on the day it expires.
  - A certificate made by the `openssl` command or by a package. Rejected: nothing pins the version of the command, and the package would be a new dependency (constitution 5.8) for one small module.
  - A server that checks no certificate (`NODE_TLS_REJECT_UNAUTHORIZED=0`). Rejected: production never runs like that.

### D4. Coverage uses the platform, with a recorded scope

- **Tool:** Node.js's built-in V8 coverage (`--experimental-test-coverage`, `--test-coverage-include-all`, the `lcov` reporter). Node.js gives `NODE_V8_COVERAGE` to every child process, so the server's coverage is collected without help from the harness, as a tooling test proves. No package is added (base standards, section 11: prefer the platform).
  - The flag is still experimental, so a Node.js upgrade repeats the probes before it lands.
- **Scope:** `scripts/quality/coverage/coverage-scope.json` records what each measured unit covers: its include globs, and the globs of its test files and fixtures, which are not source code. The scope says what is measured; it is not an exclusion, so the exclusion registries stay the only way to leave source out. An app's key is its name in `project-structure.json` (`project-structure.md`, section 3.2, and the registries' README). Each project names its exclusion registry in `exclusions`.
  - `landing`, the app:
    - `server.js`, and the two CV scripts in `scripts/`, which the manifest gives to the app. The CV scripts measure 0 % until `fix-cv-generation` decides their future.
    - Its browser code, the modules under `js/` and the inline scripts of the pages, has no measurement yet (D1).
    - Its exclusion registry is `coverage-exclusions.json`, with `project` set to `landing`, at the app's root, which is the repository root (D13).
  - `tooling`: the scripts that CI and the hooks run, under `scripts/ci/` and `scripts/quality/`, and the harness under `test/support/`, whose double, preconditions and collector are real logic.
    - It is no app, so it has no floor. Each of its files reaches the minimums by itself instead ("Each file of the tooling", below).
    - Its registry is `scripts/quality/coverage/tooling-coverage-exclusions.json`, with `project` set to `tooling`.
  - Tools live under `scripts/`, each with its tests. A change's `reports/` folder holds evidence only. The scope's `evidence` globs name those folders, so the gates neither measure their scripts nor ask for a measurement.
  - One module reads the scope for the coverage run and for the gates, and checks it against the repository. It fails on:
    - a glob that matches no file, because `node --test` passes with 0 tests then;
    - a test file that no tests glob matches: no run would include it, and the trace check would still count its tags;
    - a tests glob that matches a file that is no test file, a fixtures glob that matches one outside a `test/` folder, and an evidence glob that matches one outside a `reports/` folder. Each would leave source code out with no listing. Each run also names the code that sits in the fixtures;
    - an app of the manifest that has no entry.
- **Run:** `npm run test:coverage` runs `scripts/quality/coverage/run-coverage.mjs`, which starts the command of `npm test` with the coverage flags added. CI starts that script with `node`, and not with npm (D6).
  - Both take the scope's tests globs. A guard test compares the whole text of `npm test` with the command that the scope gives, flags included.
  - By default, Node.js leaves the whole `test/` folder out of the report. The run replaces that list with the test files and the fixtures of the scope, so the harness is measured (probe of 2026-12-24).
  - The report is `artifacts/coverage/lcov.info`. The run removes an earlier one first, so a run that stops early leaves the gates none.
- **Gates:** `scripts/quality/coverage/`, with its own tests. The tests of every gate run in `ci-required` before the gates judge anything.
  - **Command:** `node scripts/quality/coverage/coverage-check.mjs [absolute path of the repository root] [--base <commit>] [--no-report <reason>]`, with the exit codes of the trace check (D5). It also exits with 2 when it cannot tell the base (D14), and when a changed code file holds a carriage return without a line feed, because git and JavaScript do not number its lines alike.
  - **The report must fit the files:** it holds each source file of the scope, with all of its lines but those that a listed ignore comment hides. If not, the check fails and compares nothing. That catches a file left out, and a file whose number of lines changed after the run.
  - **A line counts when it holds code.** Node.js reports blank lines and comments as lines that ran, and in the measured files they are 40 % of the lines (probe of 2026-12-24). A new function that no test calls could then pass behind a long comment. So every rule below leaves those lines out, and a branch counts with the line where it starts.
    - A limit: the rule reads lines, not tokens, so a line of a template literal that looks like a comment does not count. Where that line opens a block comment, nothing counts down to the next `*/`. An opening that nothing closes is no comment.
  - The percentages come from the hits of each line and branch, never from the report's totals, where Node.js counts what an ignore comment hides as covered (probe of 2026-12-24).
  - **Ratchet:** the app's line and branch percentages stay at or above its floor in `coverage-floors.json`, under `projects.landing`.
    - The floors come from the first full run in CI, on Linux, after the upgrades, rounded down. `basis` records the measurement and the platform.
    - A measurement that beats its floor by a whole point fails until the floor is raised (the standard's registry rules, section 3).
    - The projects with a floor are the apps of `project-structure.json`, so no edit of the floors file takes an app out of the ratchet. A floor of any other project fails, because no gate reads it.
    - A floor never goes down. On every event, with or without a report, the check compares each floor with the one of the base (D14), and fails when it is lower. It has no way to accept one: a waiver is the owner's act (constitution, Article 8), and no edit of a pull request stands in for it.
    - A limit: an app that the base holds to no floor starts with its own, so an app that changes its name starts anew. The manifest shows that to the owner, who approves its changes.
    - A limit: V8 lists the branches of the code that ran only, so a file that no test loads counts its lines and no branch. The first test of such a file can lower the app's branch percentage, and a floor never goes down. `fix-cv-generation` meets this with the CV scripts.
  - **Diff coverage:** on a pull request and on a manual dispatch, the changed lines of measured files reach 90 % line and 80 % branch coverage. Each project of the scope is judged by itself, so the tooling's lines never hide the app's. The failure names the lines that did not run.
    - The changed lines come from the base that the module of D14 computes, so a commit of the base branch that this branch has not merged never counts as a change.
    - They are the lines of the work tree, which in CI is `HEAD`. A new file that git does not track yet counts whole. A line that only moved with its file did not change, as long as a project of the base's scope measured the file at its old path. A file that comes from any other place counts whole, because nothing asked for its tests there.
    - A manual dispatch compares from `origin/main`, so a dispatch never skips a gate that a pull request runs (D14).
  - **Each file of the tooling:** on every event with a report, each file reaches 90 % of its lines and 80 % of its branches by itself. The tooling has no floor, so nothing else would tell when a change deletes the only tests of a tool: a test that is gone changes no line of the tool.
  - **Unmeasured code:** a changed line of browser code, or of JavaScript that no scope entry measures, fails the gate. Browser code means a module under `js/`, or the code inside a page: an inline `<script>`, an event-handler attribute or a `javascript:` URL. Data such as JSON-LD is no code. The message names the change that will measure the code.
    - Code that the change removed or replaced counts too, because the code that stays behaves in another way: a line that became a comment, or an event handler that is gone. The gate reads those lines in the base. A deleted file does not count: it leaves no code to measure.
    - A file that moved counts whole, because nothing measures it at its new path.
  - **No report:** when the `landing` job did not run (nothing it measures changed) or the push was verified, the ratchet, the critical modules and the diff coverage report "not run" with that reason. On a push to `main`, diff coverage reports "not run" too, because the standard defines it on the pull request (the skeleton's `ci-required` comments). When no measured line changed, as on a dispatch on `main`, it reports "not run: no measured changed line". The unmeasured-code rule needs only the diff, so it always runs.
    - The workflow gives the reason with `--no-report`. The check does not take it on trust: when a measured file changed on any event but a push, the suites had to run, so it fails.
  - **Exclusion check:** the rules of the standard's registry rules, section 5, on the registry that the scope names for each project. They need no report, so they always run. A registry with a problem fails the check, and nothing is compared then, because the registry decides what counts.
    - **No other list:** the run leaves out only tests and fixtures, which are no source code, and the gate applies the `file` entries when it reads the report. So a tool setting that leaves out anything else shows as a file or a line that the report lacks, and the check fails.
    - **`file`:** the entry leaves out files that the project measures, and fails when it matches none. With the category `dto`, `data` or `generated`, it also fails when a file holds logic. Without a parser, logic is anything but literals, texts joined to each other, names, the lists and objects that hold them, `Object.freeze`, imports and exports; in doubt, it is logic.
    - **`attribute`:** the entry fails, because JavaScript has no attributes.
    - **`inline`:** every ignore comment in a measured file needs its entry, and an entry whose line holds none fails. The standard asks it of the critical modules only. The comments are those of Node.js (`node:coverage`) and of the tools that the standard lists for JavaScript.
      - The lines that such a comment hides count in no figure, and neither do the branches that start on them. The check finds those lines with the rules of Node.js, and a test compares them with a real run.
    - **`branch`:** the entry fails when its line no longer holds its `code`, or when the report shows that the line ran with all of its branches.
      - Its line stays in the figures of the ratchet. The minimums, those of the changed lines and of the critical modules, leave it out: the gates accept such a line while its listing passes every check (constitution 3.6).
- **Shared code:** both checks share the work tree, the command line, the reading of a registry file, and the rule of the floors with its percentages. Those modules stay in `scripts/quality/trace/`, and the coverage gates import them: the standard's layout has no folder for shared code under `scripts/quality/`, and one rule has one implementation (`AGENTS.md`, section 1).
- **Critical modules:** `scripts/quality/coverage/critical-modules.json` starts empty, under `projects.landing`.
  - The registry holds a list for each app of the manifest, and no other list. Each path of a list is a file that the app measures. So neither a typo nor a renamed file turns the rule off in silence.
  - A listed module must reach 100 % line and branch coverage, and a negative control proves that rule. Its mutation score of 80 % is measured before a release build.
  - The pull request asks the owner to approve the future list. The recommendation is `server.js`, which handles personal data and sends e-mail; the outbound tests of D2 bring it close.
  - The first change that brings a listed module to 100 % adds it.

### D5. The trace check is a project script

- **Choice:** `scripts/quality/trace/trace-check.mjs` and its tests. It implements the ratchet mode of the standard's registry rules, section 4.
- **Command:** `node scripts/quality/trace/trace-check.mjs [absolute path of the repository root] [--base <commit>]`. It exits with 0 when the check passes, with 1 when it fails, and with 2 when it cannot use the root or an option, or cannot tell the base (D14).
- **Modules:** one for each responsibility, all in that folder, because the standard's layout has no folder for shared code under `scripts/quality/`:
  - the command line (`trace-check.mjs`), the files of the work tree (`trace-repository.mjs`) and the rules (`trace-rules.mjs`). The rules take a list of files, a function that reads one, and a function that reads one in the base, so their tests need no disk and no git;
  - the specs with their deltas (`openspec-specs.mjs`), the keys (`trace-keys.mjs`), the tags (`spec-tags.mjs`), the registries (`trace-registries.mjs`) and the reports (`trace-report.mjs`);
  - what the coverage gates use too (D4): the arguments and exit codes of a gate (`command-line.mjs`), the reading of a registry file (`registry-file.mjs`), and the floors with their percentages (`floors.mjs`).
- **Specs:** the main specs, with the deltas of the changes in scope applied in order. ADDED adds, MODIFIED replaces, REMOVED removes, and RENAMED renames and moves the key. Requirements of out-of-scope changes are listed in the report and never counted.
  - The reading and the merge follow OpenSpec 2.0.0. What its archive would refuse to merge fails this check, because `openspec validate --strict` reports it only as information. The other form problems of a delta stay the job of `openspec validate`.
  - The delta of an out-of-scope change is read and not merged. Its keys are defined, so a tag that names one is not stale.
- **Keys:** built from the titles with the slug rule.
- **Tags:** `// spec: <key>` on the line before a `node:test` `test`, `it`, `describe` or `suite` call, or at the top of a test file that has one.
- **Coverage:**
  - A scenario is covered when a test carries its key, or when a valid manual mark names it.
  - A requirement is covered when a test carries its key, or when all of its scenarios are covered.
- **Failures:**
  - malformed, detached and stale tags, and a tag in a test of the tools (`scripts/` and `test/support/`);
  - in a file with a tag, a test that proves nothing: one that a run skips, one that may fail (`todo`), or one without a function, which Node.js passes. A tag says that a test proves its scenario, and such a test would keep the scenario covered;
  - an invalid `release-scope.json`, including an active change left unclassified. The check then measures no coverage, because the scope decides what counts;
  - an invalid `manual-uat.json`. No mark is needed while the checklist index does not exist, but a mark needs it;
  - a spec that cannot be traced: a delta that cannot be read or merged, a title without a letter or a digit, two titles with the same key, a scenario with nothing under it, which OpenSpec leaves out in silence, or a capability in a nested folder;
  - requirement text over 500 characters, in the main specs and in every active change, those out of scope included;
  - percentages below `scripts/quality/trace/trace-floors.json`, and a floor below the one of the base, by the rule of D4.
- **Percentages:** cut to two decimals and never rounded up, so 100 % means every one. With nothing in scope, the coverage is 100 %.
- **Limits:** the check reads lines, and it does not parse JavaScript or run a test.
  - It does not see that a test checks something. The review of the tests does.
  - It takes a tagged test inside a template literal, or inside a block comment that opens after code, for a test.
  - It sees a skipped test only where its line says `skip` or `todo`, and a test without a function only when its call stands on one line.
- **Reports:** `artifacts/trace/<date>.md` and `.json` (ignored, D13) and the job summary.
- **Floors:** the first run measures three requirements and fourteen scenarios, so both floors start at 100 %.
- **Tooling tests:** the tests of the harness and of the scripts prove the gates, not product behavior. They carry no tag and do not count toward traceability. Constitution 3.3 binds scenarios to tests, and the standard's QA rules, section 7.9, ask the tools to have tests of their own.
- **Not now:**
  - Release mode, which needs test results for the build under release, comes with the release gate.
  - Gherkin `@spec:` tags come with the browser suite.

### D6. One workflow, shaped by the standard's skeleton

- **Triggers:** every pull request, pushes to `main`, and manual dispatch.
  - The skeleton listens only to pull requests to `main`. This repository stacks pull requests (constitution 6.5), and a stacked pull request would get no evidence until it is retargeted.
  - The extra runs cost nothing on a public repository, and the check is required only on `main`.
  - A retarget is the pull request's `edited` activity, which the trigger's default activity types leave out, so it starts no run. The strict required check covers that (D12, D14).
  - Never `pull_request_target`: a pull request from a fork runs with a read-only token and no secret.
- **Jobs:**
  - `changes`:
    - It checks out the full history (`fetch-depth: 0`, as the skeleton does), because the base of D14 needs it.
    - The guards run first: the secret scan and the workflow lint (D11), each a step with its own id. Then come the tests of `scripts/ci/`, and then the selection. A test that ran before a guard could put a program of its own first in the path of the later steps (`GITHUB_PATH`), and the guard would pass without looking. Of the code of the pull request, the guards run only the script that downloads their binaries. The audit of the workflow asked for this order (task 14.2).
    - It selects `landing`, the app's job, for every change but one of the files that no suite reads and no page shows. The job and its output carry the app's name (`project-structure.md`, section 3.2).
      - The rule lists those files: the folders `docs/`, `openspec/`, `ai-specs/`, `.agents/` and `.claude/`; at the root, the Markdown documents and the licence; and in `.github/`, `dependabot.yml` and the pull-request template. The gates that read them, such as the link check, run in `ci-required` on every run.
      - So the server, the site's files, the scripts, the tests, the registries, the package files, the workflow and `.nvmrc` (D10) select the job, and so does a path that nobody thought of.
      - The first plan listed what selects the job instead. A run of the suites that recorded the files they open (2026-12-24) found one that the list lacked: `project-structure.json`, which the coverage scope reads. Such a list fails in silence, because a change of a file that it lacks runs no suite.
      - A page can start to show a file of those folders, so a test fails when a file of the inventory (D3) would not select the job.
      - A symbolic link of the app could lead to a file of those folders too, so a test fails when git tracks anything but plain files.
    - A manual dispatch selects every job, so a dispatch never runs fewer suites than a pull request (D14).
    - A push to `main` runs no suite when it is verified, and every job when it is not, whatever it changed. Two conditions verify it:
      - the pushed tree equals the tree of the head of the pull request that was merged;
      - the latest completed run of this workflow that a `pull_request` event started on that exact commit passed `ci-required`. A dispatch's run, or a run of another event, never verifies a push (D14), and neither does a run of a stacked pull request, which has no job of that name.
    - The script reads both through the API, because the branch is deleted after the merge: the pull requests of the pushed commit, the two commits, the runs on the head, and the jobs of the latest one.
      - The token is read-only and is used only on pushes. Any API error, an answer that takes over ten seconds included, runs the suites.
      - It asks for version `2026-03-10` of the API, the latest on 2026-12-24. The API answers an unknown version with an error (probe of that day), so once GitHub retires this one, the suites run on every push until the version moves.
      - No test calls GitHub, so the first push after the merge shows whether these reads work there (task 18.4).
      - A limit: the run tested the head merged into the tip that `main` had then. That is the head's own tree when the head holds that tip, as the strict check asks (D12, D14). Without that check, a commit that `main` gained and undid before the merge could have been part of what the run tested.
    - The skeleton's structure step (id `structure`) runs on every event. Until `scripts/quality/structure/check-structure.mjs` exists, it prints the skeleton's warning and passes. The change `structure-check` adds the check and removes the warning (D13).
    - The skeleton's step `licences` (id `licences`, name `Analyzer licences`) runs after it, on every event. Until `scripts/quality/licences/check-licences.mjs` exists, it prints the skeleton's warning and passes. The change `analyzer-licence-check` adds the check and removes the warning (D14).
  - `landing`:
    - The audit gate (D8) comes first, and then the registry check (D7), which says whether the lockfile holds what npm's registry publishes. The job stops when one of them fails. Neither needs an installed package, and a test of the pull request that ran before them could change what they run.
    - `npm ci --omit=dev --ignore-scripts`. The suites need no development package, so they run against the packages production installs.
    - The suites with coverage, which `node` starts, and not `npm run`. npm puts the commands of the installed packages first in the path of its scripts, so one called `node` would run in the place of the suites, and could say that they passed. Only the `lcov` file is uploaded, kept for seven days.
  - `ci-required`:
    - It always runs. It fails when `changes` did not succeed, when a guard, the structure step or the step `licences` did not succeed, or when a job failed or was cancelled.
      - It names every guard that failed, the step that says why, and how to run it again. A failed guard leaves the job `changes` green, so "Re-run failed jobs" keeps its result: after a network error, only "Re-run all jobs" clears it.
    - It is called `ci-required` only in a run that judges the whole change against `main`: that of a pull request that targets `main`, and that of a push. In any other run, of a stacked pull request or of a dispatch, it is called `ci-required (informational)`.
      - A stacked pull request selects its jobs, and judges its lines, from the branch of its parent. With the same name, its result would still count after a retarget, which starts no run. The verified push would then skip the suites for files that no suite ever ran on. The specialist audit found this (task 14.2).
      - A retargeted pull request gets its `ci-required` with its next push, or when somebody closes it and opens it again. Running an old run again gives the old name, because GitHub keeps the event that started it.
    - Then the tests of `scripts/quality/`, so the gates are proven before they judge. A limit: a test of the pull request can change what a gate does after it, as a change of the gate itself can. The template flags the paths of both, and the reviewer reads them.
    - Then the coverage gates (D4). They and the trace check take the base from the module of D14, so this job also checks out the full history (`fetch-depth: 0`).
    - Then, on every run:
      - the trace check, which also checks the registries that it reads (D5), as the coverage gates do with theirs (D4);
      - the link check of every document (D9);
      - `openspec validate --all --strict`, with telemetry off. The CLI is installed as the skeleton installs it, `npm install --global @fission-ai/openspec@2.0.0`, after one check and with two flags:
        - first, `npm view @fission-ai/openspec@2.0.0 dist.integrity` must equal the integrity that the development guide records, which the workflow holds too. If it differs, the step fails: the registry is not serving the package that was vetted (the standard's `spec-toolchain.md`, section 4.1);
        - `--ignore-scripts`: the package has no install script today, and none may run later;
        - `--before=<date>`: npm resolves every package of the tree from the versions published by that date, so the tree is fixed without a lockfile. The date is five days before the day the step is written, the cooldown of D7, and never earlier than the publication of 2.0.0 (2026-11-11), or npm finds no version. It moves with the CLI's pin, or alone, in a reviewed change, to take a fix for an advisory. A package that the CLI asks for by its exact version moves only with the CLI, as `cross-spawn` does (verification report, 11.2).
      - Nothing reports advisories in the CLI's tree: Dependabot does not see a global install, and `npm audit` reads a lockfile. So the monthly review audits it: a lockfile written in a scratch folder outside the repository, with the same version and date, then `npm audit` there (`docs/infra/README.md`).
- **Hygiene:**
  - `permissions: {}` at the top. Each job asks for `contents: read`. `changes` also asks for read access to pull requests and actions, for the verified push. The skeleton asks for `checks` too, which the script does not read: a check does not say which event started it, so the script finds `ci-required` among the jobs of a run.
  - `persist-credentials: false` on every checkout.
  - No `${{ }}` expression of event data inside a `run:` script.
    - Values reach scripts only through `env:`, and only SHAs and the event name.
    - Each step that computes a base gets `EVENT_NAME`, `PR_BASE_SHA` and `PUSH_BEFORE_SHA` in its own `env`, because a step's `env` reaches no other step (GitHub itself sets `GITHUB_ACTIONS` and `GITHUB_SHA` in every step): the `filter` step, as in the skeleton; the step `licences`, whose skeleton step has none (D14); and the coverage check and the trace check of `ci-required`.
    - The selection script reads paths from `git diff-tree -z`, from the base of D14 (the merge base of the event's base commit and `HEAD`), and never passes them to a shell. A commit of the base branch that this branch has not merged is never a change of this branch.
    - It writes only booleans and fixed reasons to `GITHUB_OUTPUT`. It prints how many paths changed and never a path, because the runner obeys the commands that it finds anywhere in a line that a step prints (`ActionCommand.cs` of `actions/runner`, read on 2026-12-24). So the name of a file could set an output.
    - A limit: the gates print names of files and pieces of documents as they are. So a pull request can write a false annotation in the log, or hide a part of it. No step reads that text, the log has no secret to hide, and the exit codes decide.
  - Concurrency groups as in the skeleton.
  - Runner `ubuntu-24.04`, and a timeout on every job.
  - `TZ: America/Bogota`, and telemetry off.
  - Every action is pinned by commit SHA with its version comment, its licence is read in the licence file at that commit (constitution 5.8; D14), and no third-party action is used (D11).
    - The actions are GitHub's own, each under the MIT licence, as its repository states (read on 2026-12-23): `actions/checkout`, `actions/setup-node`, and `actions/upload-artifact` with `actions/download-artifact`, which carry the `lcov` file from `landing` to the coverage gates of `ci-required`.
    - Each is pinned at implementation to the commit of its latest stable release that is more than five days old. A licence file that differs from this plan stops the task, and the owner decides.
    - They are new dependencies, so each one needs the owner's approval (constitution 5.8). The owner gave it on 2026-12-24, for the four and for gitleaks and actionlint (task 0.2).
  - No secret, and no write permission.
  - A pull request can change its own workflow and gates:
    - The pull-request template asks the author to flag changes to `.github/`, `scripts/ci/`, `scripts/quality/` (the gates, their registries, the audit baseline and the gitleaks files), `test/` (every test of a gate starts with `test/support/loads-guard.cjs`), `package.json` (it holds the command of the audit gate), `package-lock.json`, `.gitattributes`, the app's `coverage-exclusions.json`, `.nvmrc`, and a `.gitleaks.toml` or `.gitleaksignore` anywhere in the tree.
    - GitHub shows the changes of some files closed, with only their name, because it takes them for generated ones: `package-lock.json`, what sits in a `node_modules` folder, what `.gitattributes` marks with `linguist-generated`, and a file whose name or text looks generated (GitHub's documentation, and `generated.rb` of `github-linguist/linguist`, read on 2026-12-25). It also leaves out what is over its limits: 20,000 lines or 1 MB in a pull request, 20,000 lines or 500 KB in a file, and 300 files (same documentation and day). So the reviewer opens every closed file, and reads with git what GitHub leaves out (`docs/infra/README.md`). The registry check (D7) and the rule for `node_modules` (D8) judge the two that an installation reads.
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
  - `scripts/quality/lockfile/`, a new lockfile check that judges upgrades, with its tests and negative controls. The comparison of `cleanup-unused-files` checks a removal and fails on any changed version, so it cannot judge an upgrade. Its rules are below.
  - `npm ls --package-lock-only` exits with 0, with and without `--omit=dev`: each version satisfies the ranges that ask for it.
  - The `engines.node` of every changed entry accepts the version production runs (D10).
  - `npm audit --omit=dev` reports nothing.
  - The whole suite passes again, including the outbound calls of D2, which run axios. The fixed axios opens a tunnel, so the double of D3 changes in the same commit.
  - The server answers the same requests before and after the upgrade, with each provider call sent straight to a double, as in production, with no proxy. The verification report lists every difference.
- **A correction of `server.js`.** The comparison found one answer that the upgrade makes wrong.
  - When a provider answered 200 and its body broke, the routes answered 500. With the fixed axios they answered 200 with an error text (Context). The contact form, the e-mail service and the CV page look at the status, so a visitor would have read that a message was sent when its call had failed.
  - `server.js` gets one function, `failureStatus`, which its three routes use. It passes the provider's status on when that is 400 or higher, and gives 500 in any other case. The requirement is in `provider-failures` (D2).
  - The rule has two other effects. A status under 400 that axios reports as a failure, such as a redirect without an address, becomes 500: the server used to pass it on. And an error status whose body broke reaches the client, where it was 500. For the site's pages both were failures, and still are.
  - The specialist audit (task 14.2) found that an answer can also arrive whole and hold nothing to read. axios gives the text of a body that is no JSON, so a page of HTML, an empty body, or JSON that ends too early on a connection without a length, reached the client as a success when its status was 200. A second function, `airtableData`, takes only a JSON object, no array and no other value, and both routes of Airtable use it. The fault is older than the upgrades, and the requirement covers it.
  - The route of EmailJS stays as it is: its answer is a text, which the site's pages never read.
  - `secure-airtable-proxy` and `harden-contact-email` answer a provider's failure with 502 (backend standards, sections 3 and 4), and modify the requirement then.
- **The lockfile check,** `lockfile-check.mjs`, compares `package-lock.json` with the one of the base (D14). `--packages` names the upgraded packages. It compares versions, not folders: npm keeps copies of a version in several folders, and an upgrade moves them. The rules:
  - Only the named packages change, with what their new versions require. A version that the base does not have passes in three cases only:
    - its package is named;
    - a new version that passes asks for it, with a range that its package did not ask for in the base;
    - only new versions that pass lead to it.
  - Every other version keeps its content, and gets the same version of each package that it needs. The notice that a version is deprecated is no change of it, because it can come at any time.
  - The project itself changes only the ranges of the named packages.
  - Each named package changes, so a wrong name or a wrong base never passes.
  - Every entry comes from npm's registry, from the address of its own package and version, with a SHA-512 integrity. So a package and a version always mean the same archive. What their entries say about it can still differ, because a version can have several. For a new version, these rules do not compare them, and the registry check does.
  - Every entry has only the fields that npm writes for a plain package of its registry.
  - No entry asks for a package with a range that holds a `:` or a `/`, as an alias does (`npm:<package>@<range>`), and as a repository, a folder or an address does. Nor with one that starts with a dot or ends like the file of a package (`.tgz`, `.tar`, `.tar.gz`), which npm reads as a folder and a file. An alias whose entry leaves out the field `name` breaks no other rule (task 8.3 adds this one).
  - No needed package is missing, nothing is there that nobody needs, and the flags of each entry (`dev`, `optional`, `devOptional` and `peer`) are those that npm derives from what leads to it.
  - For the review, it prints the versions of each changed package before and after, why each new one is there, which new ones have an install script, and which development packages now reach the runtime.
- **The registry check,** `registry-check.mjs`, asks npm's registry what it publishes under the name and the version of each entry, and fails on any difference. The audit of the workflow found the hole that it closes: a package that only the lockfile names (task 14.2). The rules:
  - It applies the rules above that need no base first, so each entry has one address to ask for. They run in the command that the gates share, `runCommand`, which is synchronous, and the requests start only when it returns 0. The reader of the registry and the comparison are modules of their own, as `github-api.mjs` is (D6).
  - It asks once for each version, and compares every entry of that version. One altered copy is enough to bring another package.
  - It compares what decides what npm installs and runs: `integrity`, `dependencies`, `optionalDependencies`, `peerDependencies`, `peerDependenciesMeta`, `bundleDependencies`, `bin`, `hasInstallScript`, `engines`, `os`, `cpu` and `libc`. It compares `license` too, because a reviewer reads it in the lockfile.
  - It gives the answer of the registry the form in which npm writes it in the lockfile (`normalize.js` of `@npmcli/package-json` and `shrinkwrap.js` of `@npmcli/arborist`, in npm 11.21.3). Today's lockfile holds few of these forms, so each one has a test. Its answer is a recorded one, but for the first form as a text and for `bundledDependencies`, which no answer of the registry had in a search (task 8.3):
    - a `bin` that is a text becomes an object, under the name of the package without its scope, and a path loses its leading `./`;
    - `dependencies` loses what `optionalDependencies` also holds;
    - `bundledDependencies` becomes `bundleDependencies`, a list of names;
    - a `license` that is an object becomes its `type`;
    - `hasInstallScript` says that the package has a script called `preinstall`, `install` or `postinstall`;
    - an empty object and an empty list are left out.
  - Two fields stay out, because they change nothing that npm installs: `deprecated` can come at any time, and `funding` has another form in the registry.
  - It sends 12 requests at a time, and a request gets ten seconds. After a network error, or a status that npm repeats too (408, 420, 429, and 500 or more), it gets two more tries, as many as npm gives its own, after the same waits: 10 seconds, and then 60.
  - It fails when no answer comes, when the answer is no JSON, and when it is about another package or another version. After the first version without an answer it asks for no other one, because a registry that is down would otherwise use up the time of the job.
  - It prints the package and the name of the field, and never the content, which the pull request could have written.
- **Why these rules:**
  - A trial of this upgrade on a copy of the lockfile (2026-12-24, npm 11.21.3) changed more than the six packages. Six others took new versions that the upgrade requires, and the 14 copies of `debug` became one, as those of `ms` did. One of the six others, `type-is`, also serves `express`. The plan's first rules, "only the named packages change" and "a new entry is reachable only from them", would have failed this upgrade.
  - npm trusts the flags of the lockfile. In a sample project with a wrong `dev` flag, `npm audit --omit=dev` lost a critical advisory of a runtime package and exited with 0 (same day).
  - npm trusts its other fields too. In another sample project, the entry of a vulnerable package got the field `name` with the name of another one. `npm audit` lost its critical advisory and exited with 0, and `npm ci` still installed the vulnerable package (same day). The specialist audit found this one (task 14.2).
  - npm also trusts what an entry says that the package needs. In a third sample project, `npm ci` installed a package that only the lockfile named, in the `dependencies` of another one. It linked the command of that package where `npm run` looks first, and `npm ls --all` found no problem (npm 11.21.3, 2026-12-25). On this repository's lockfile, in memory, the rules that need no base accept such a package. The comparison with the base refuses it under a version that the base has, and accepts it under a new version of a named package, because the lockfile alone does not say what that version really needs.
  - No gate runs an install script, but the build of production may. So an upgrade must not bring one unseen.
- **Where they run:**
  - The comparison with the base runs by hand, in the session that upgrades, because only that session knows the names: in task 9.1, and on a grouped pull request of Dependabot, with the names that it lists.
  - A test applies the rules that need no base to this repository's lockfile, so `npm test` applies them to every pull request.
  - The registry check needs no base, no name and no installed package. It runs in the job `landing`, after the audit gate and before the installation (D6), and by hand after any change of the lockfile. It covers the development packages too, which no job of CI installs. A probe asked for the 209 versions of today's lockfile in less than five seconds, and found no difference (2026-12-25).
- **Limits:**
  - No check compares a version with the range that asks for it. In CI, `npm ci` does, and it fails when they do not fit. After an upgrade, `npm ls` also runs by hand (task 9.1).
  - No check judges the direction of a change, nor a licence. The list that the comparison with the base prints shows each change to the reviewer.
  - A bundled package, an alias, a link and any other source fail. This project has none.
  - The flags, and the form of each field, are those of npm 11.21.3. If a later npm derives or writes others, a check fails on this repository's lockfile, and changes with that npm. Dependabot writes the lockfile with an npm of its own. If that one writes another form, its pull request stays red until the agent writes the lockfile again with the project's npm.
  - The registry check reads the manifest that the registry serves, and no archive. An archive can bring more: npm runs `node-gyp rebuild` for a package with a `binding.gyp`, although neither its scripts nor `hasInstallScript` say so (`rebuild.js` of npm 11.21.3). CI installs without scripts. The build command of production is an open question of the development guide.
  - The registry check trusts npm's registry, as `npm ci` does, and does not say whether a version is a good one. A change can still move a package to another version that the ranges accept. The audit gate asks for the advisories of that version, and the reviewer opens the change of the lockfile (D6).
  - No check compares the project's own entry with `package.json`. npm installs what `package.json` names, whatever that entry says (a probe of the same day).
- **Why now:** constitution 5.8 lands an upgrade with green suites, and the suites run now. Any later change that sets `trust proxy` needs these upgrades first.
- **Alternatives:**
  - `npm audit fix`. Rejected: it can rewrite versions beyond the request, and it runs install scripts.
  - `overrides` in `package.json`. Rejected: not needed while the fixes are inside the ranges.
  - Leave the wrong answer as a known gap of C3 and C4. Rejected: this upgrade causes it, and reaches production before them.
  - Answer 502 already, as the backend standards ask. Rejected: that changes the answer to every failed call, which C3 and C4 do together with the message and the log.
  - Replace only the statuses from 200 to 299. Rejected: two bounds in place of one, to keep passing on a status that is no error.
  - For a package that only the lockfile names:
    - compare with the base in every pull request, without names, as the audit proposed. Rejected: it accepts whatever a new version says that it needs;
    - `npm audit signatures`. Rejected: it reads the installed packages, so it comes after the installation, and a signature covers the name, the version and the integrity, not what the entry says that the package needs;
    - `npm ls`. Rejected: it believes the lockfile.

### D8. The audit gate: zero runtime advisories, no unapproved development advisory

- **Choice:** `scripts/quality/audit/audit-gate.mjs`, the npm script `audit:gate`, and its tests, which feed it recorded `npm audit` output and never call the network. It runs `npm audit --json` twice, for every package and without the development ones (`--omit=dev`), and fails when:
  - `npm audit` itself fails or returns output it cannot read;
  - a runtime advisory has no waiver;
  - a development advisory is missing from `scripts/quality/audit/audit-baseline.json`;
  - a baseline entry or a waiver matches no reported advisory any more, so both lists only shrink;
  - a baseline entry or a waiver has expired, or the owner has not approved it yet.
- **What it counts:** advisories, each one a package and a GHSA id.
  - A runtime advisory is one that the audit without the development packages reports, even when a development package brings it too. Every other one is a development advisory.
  - A package that only depends on a vulnerable one adds nothing: the advisory it leads to is counted. An entry of the report that leads to no advisory makes the report unreadable.
  - The output decides, not the exit code: npm exits with 1 for advisories and for its own errors alike.
- **The gate runs npm itself,** at the path that npm gives its scripts (`npm_execpath`), and sets on the command line every setting that could hide an advisory. Otherwise the environment or an `.npmrc` decides what the plain commands report (npm 11.21.3, tried on 2026-12-24):
  - `offline`: npm asks nobody, reports zero advisories and exits with 0;
  - `package-lock=false`: it judges the versions that it would install today, not the locked ones;
  - `omit=dev`, `only=prod`, `production` and `NODE_ENV=production`: the development advisories are missing;
  - `registry`: npm asks another registry than its own, which serves every locked package.
- **What npm obeys first** (`npm-files.mjs`). The command line cannot answer it, so the gate fails when the repository has any of it, before it asks npm anything:
  - an `.npmrc` can name the shell of `npm run`. With one that does nothing, `npm run audit:gate` exits with 0 and no gate runs (npm 11.21.3, tried on 2026-12-24). It can also name a proxy that answers for the registry;
  - with an `npm-shrinkwrap.json`, npm does not read `package-lock.json`, which the gates judge;
  - a `node_modules` folder that git tracks. npm looks for the programs of its scripts in `node_modules/.bin` first, so a `node` there would run in the place of the gate. And `npm install` keeps the packages that it finds: one that was altered by hand stayed, and `npm ls` exited with 0, while `npm ci` put the published one back (npm 11.21.3, tried on 2026-12-25). So production could run code that no suite of CI ever ran, and GitHub shows that folder closed (D6).
  - A gate that never runs reports nothing. So a test applies the rule to this repository too, and `ci-required` runs that test with `node`, not with npm, in every run (D6).
- **The registry:** one file with two lists, `development` and `waivers`, whose entries are keyed by package and GHSA id. Each holds the owning change, the last day on which it holds (`expires`, in UTC), and the owner's approval with the fields of the other registries: who, the day and the reference. A waiver also states its risk (constitution, Article 8).
  - Adding an advisory to the baseline accepts it, and agents never waive a gate (constitution, Article 8).
  - So the owner approves the first baseline and every new entry, and a runtime advisory gets only a dated waiver.
  - Until the owner approves an entry, the three fields of its approval are empty and the gate fails on it. A gate that passed would let an agent accept an advisory alone. So the first CI run (task 11.6) needs the answer to question 6 of task 0.4, as the workflow needs the approval of its actions.
  - The first baseline has 2027-03-24 as its last day, 90 days after it was written. The owner approved its 23 entries, with that day, on 2026-12-24. Seven left it on 2026-12-31 ("Request after apply (2026-12-31)").
- **Limits:**
  - While a list has an entry, a report that wrongly says "no advisory" fails, because the entry matches nothing. With both lists empty, the gate trusts a clean answer of npm's registry.
  - The gate cannot prove who approved an entry. The reviewer follows the approval's reference, and the pull-request template asks to flag every change to the registry (D6).
- **Why a baseline for development packages:** they serve only the owner's CV scripts, which no suite covers and which `fix-cv-generation` decides about. Six of the fourteen have fixes inside their ranges, and eight need new major versions of Puppeteer or jsdom. Without a suite, neither kind of upgrade can be proven. The baseline keeps new advisories out without blocking every change on that decision.
- **With Dependabot:** a pull request of Dependabot that fixes listed advisories, of its security updates included (D12), leaves stale entries, so its gate fails until they are removed. A change of its own brings the update and takes the entries out, and the pull request of the bot is closed: nobody commits on its branch (corrected by `adopt-standard-1-4-0`, design D9).
- **Trade-off:** the audit reads the registry's live advisories, so a newly published advisory can turn a pull request red with no code change. That is the gate working.

### D9. The local endpoint-check mode is retired, and live tools move under `scripts/`

- **Choice:**
  - The development guide replaces its "Local endpoint check" section with a section on the HTTP suite and its harness.
  - Step N+2 of the mandatory steps points to that suite: each branch of a changed endpoint becomes a test.
  - Every other document that names the mode follows, in the same task (17.2). In `AGENTS.md`, section 8, the harness becomes the only way in which an agent starts the server. The live demo of the skill `show-spec-working` starts it with the modules of the harness.
  - The link check of `cleanup-unused-files` moves to `scripts/quality/docs/`, with its tests, and runs in CI. Its upgrade comparison is replaced by D7's check.
  - The scripts in that change's `reports/` folder stay there as frozen evidence, and no later change runs them.
- **Why:** constitution 2.3, one canonical implementation. Every check has tests of its own (the standard's registry rules), and a change's folder moves to the archive.
- **The link check,** `link-check.mjs`, takes at most one argument, the absolute path of the repository root, with the exit codes of the trace check (D5). The rules:
  - Every run reads every Markdown document of the repository, so the check needs no base.
  - A link or an image, whether inline, by reference or in HTML, names a file or a folder that git tracks or would track, in the same letter case. A path that starts with `/` starts at the root of the repository, as on GitHub.
  - A `#fragment` names a heading of a Markdown document, by the anchor that GitHub gives it, or an explicit `id` or `name`. Any other fragment fails, such as a line of a code file, because nothing proves that the line still holds the same code.
  - A link without a target fails, and so does an address that GitHub does not link, such as `file:` or a path with a drive letter.
  - What looks like a link fails when GitHub shows it as text: a target that holds a space or never ends, and a label that the document does not define, whether it comes after a text or is the text itself (`[text][]`). One text alone in brackets is not judged, because nothing says that it is a link.
  - Code and comments hold no link. A code fence or a comment that never ends fails. So does a code fence inside another one that is not longer, or below an HTML tag without a blank line between them, because GitHub then shows code as text, or text as code.
  - No exception: a broken link is fixed or removed.
- **Why every document, and not only those that the change touches:**
  - When a file or a heading moves, the links that break are in documents that the change did not touch. The standard asks that same change to update them (C7.4; `configuration.md`, section 3), and three changes that wait for their place in the queue move files.
  - It brings no debt. On 2026-12-24 the 77 documents held 170 links to the repository, and 1 was broken: the preview image of `README.md`, which never existed. This change removes it, because an exception would be a waiver, which only the owner signs (Article 8). `content-and-accessibility-fixes`, which creates the image, can show it again. The check also reported six code fences in three skill documents, and this change corrects them.
  - The first version of this plan judged the documents that differ from the base of D14, with a list of known gaps. It would have missed those links, and the gap of `README.md` would have looked stale in every change that does not touch that file.
- **Alternative left out:** a Markdown parser. It would be a new dependency, which needs the owner's approval (constitution 5.8), and it would not give GitHub's anchors. The readers of the check find every link that GitHub shows in the project's documents (verification report, section 8.2).
- **Limits of the link check:**
  - It requests no address outside the repository, and prints how many it left out.
  - It can judge a link that GitHub shows as text, such as one in an indented block of code, in an HTML block or around another link.
  - Where a code fence never ends inside a quote or an item, GitHub ends it there. The check pairs it with the next fence that names no language, so its message can point to another line, and two fences like that could hide the text between them.
  - It knows no anchor of an underlined heading, nor of one written in HTML or inside a quote or a list, so a link to one fails.
  - It can give a heading another anchor than GitHub when the heading holds a link or an image by reference, and one that GitHub does not give when the heading is right below an HTML tag. The documents have no heading like these, nor like those of the point before.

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

- **Choice:** gitleaks and actionlint, both under the MIT licence, as their repositories state. Each is downloaded in CI from its GitHub release, and runs only after these checks pass:
  - the version is pinned, and was released more than five days before it is adopted;
  - the SHA-256 is taken from the release's checksum file and recorded in the workflow;
  - the signature or attestation is verified where the release publishes one. gitleaks publishes neither. actionlint publishes an attestation, and it is verified once, when a version is chosen, because the recorded SHA-256 is the one that it signs (task 11.3);
  - after the checksum passes, the name and SHA-256 of each licence file in the archive are printed, each hashed as a stream from the archive, and only the binary is extracted.
  - One POSIX `sh` script in `scripts/ci/`, with its tests, downloads and checks both binaries, as `project-structure.md`, section 7, asks of the scripts that CI runs. A negative control proves that a wrong checksum stops it.
  - Versions and hashes are confirmed at implementation. Each licence is read in its licence file, never in the release's metadata alone (constitution 5.8): the licence file inside the release archive at the pinned version. Nothing is downloaded to the development machine before the owner answers question 5 of task 0.4, so the agent compares each hash that CI printed with the SHA-256 of the licence file of the tool's repository at the release's tag, read through GitHub's API. Where an archive holds no licence file, the repository's file is the one read (D14). A licence that differs from this plan stops the task, and the owner decides; the step may print that licence text, which is public.
- **gitleaks:**
  - It scans the whole history of the commit that the run tests, which for a pull request is its merge into the base. It runs with `--redact`, because the CI logs of a public repository are public, and its report is never uploaded.
    - By default it reads every branch that the checkout brings (`sources/git.go` at `v8.30.1`), so a finding in one branch would turn every pull request red. The step gives it the same options for `git log`, with `HEAD` in the place of `--all`, and without the `t` of its `--diff-filter=tuxdb`. That letter leaves out a file that takes the place of a link, so a secret in it would never be read (a probe of 2026-12-25; task 14.2).
    - Two limits. A branch is scanned once it has a pull request. And `git log` shows no change for a merge commit, so a secret that only the resolution of a conflict adds is found on `main`, after the squash merge.
    - A file can hide its lines in two ways: with `-diff` in `.gitattributes`, which holds for the whole history, and with a single zero byte among its first 8,000, because git then takes it for a binary one. For both, git prints "Binary files differ" in the place of the lines, and gitleaks skips the change (`sources/git.go` at `v8.30.1`). So the step also gives `--text` to `git log`, as the coverage check does for its own comparison (`changed-lines.mjs`), and git prints the lines of every file. A probe showed both ways and the option (2026-12-25; task 14.2). The images and the PDF of the site become text too, and gitleaks leaves them out by their names.
    - Its default rules, which the project's file extends, never read some files: images, SVG ones included, fonts, PDF and Office files, lockfiles, what sits in a `node_modules` folder, and a few known libraries by their name (`config/gitleaks.toml` at `v8.30.1`). And it reads the lines that a commit adds, never its message. Of those files, the lockfile has rules of its own (D7), and git tracks no `node_modules` folder (D8).
    - The log shows the rule and the fingerprint of each finding (commit, file, rule and line), through a report template, `findings.tmpl`. The tool's own verbose output would also print the name and the e-mail of the author of each commit.
    - A line with the comment `gitleaks:allow` hides its own finding, so the step passes `--ignore-gitleaks-allow`: only the reviewed files below accept one.
  - Its files sit in `scripts/quality/secrets/`: `.gitleaks.toml` and `.gitleaksignore`. The step passes both by path, with `--config` and `--gitleaks-ignore-path`, and the template sits beside them. A repository-wide tool keeps its configuration in `scripts/quality/` (`project-structure.md`, section 2.3), so no gitleaks file sits at the root.
  - gitleaks also reads a `.gitleaksignore` at the root of the folder it scans, whatever the flag says (its `cmd/root.go` at `v8.30.1`, read on 2026-12-24). So the step fails when a `.gitleaks.toml` or a `.gitleaksignore` sits at the root, and the pull-request template flags both (D6). Once it exists, the structure check fails on such a root entry too.
  - `.gitleaks.toml` allowed the test canaries (`^canary_[a-z0-9_]+$`), and nothing else. `adopt-standard-1-4-0` takes the file away, and the option `--config` with it (its design D5), because the standard accepts only exact findings.
  - A finding is either a real secret or a false positive:
    - The owner rotates a real secret. It still needs a `.gitleaksignore` entry with its fingerprint, because the history keeps it.
    - A false positive goes to `.gitleaksignore`, under its reason, and the pull request says so.
    - An entry is the fingerprint that the step prints, `commit:file:rule:line`, which accepts that finding and no other. A line that a pull request leaves in its final files needs the form without the commit, `file:rule:line`, with its number in those files: the squash merge gives the line to a new commit, so the first form would fail on `main` and in every later pull request. gitleaks takes both (`detect/detect.go` at `v8.30.1`). The second form also hides a later finding of that rule on that line, and the reviewer weighs it.
  - Its log is public from the first run, so the rules of the pinned version were applied to the same history before it, on the development machine, by a script that prints no value (verification report, 11.3). They found one value, in two commits of `main`, and it is no secret: the id of the Airtable base that `server.js` holds (D2). `.gitleaksignore` starts with those two entries.
  - It finds a secret only after the secret is public. Prevention is GitHub's secret scanning with push protection, which is free on public repositories. That setting is on (read through GitHub's API on 2026-12-28).
  - Its README says that it is feature complete, that future releases are security patches only, and points to a successor project (read on 2026-12-23). The standard names gitleaks for CI (`project-structure.md`, section 10), so it stays. Another scanner is a question for the standard, and the pull request tells the owner.
- **actionlint:**
  - It lints `.github/workflows/`.
  - It also reads `.github/actionlint.yaml` or `.github/actionlint.yml`, which can tell it to ignore a finding (its `project.go` at `v1.7.12`, read on 2026-12-24). The step fails when one exists: the standard gives `.github/` no such entry.
  - It calls the `shellcheck` of the runner image, which is not pinned. Its version is printed in the log. It calls it with `--norc`, so a `.shellcheckrc` in the tree changes nothing.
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
  - security updates, once the owner turns them on, follow other rules than the comment of the template says (GitHub's documentation and the source of Dependabot, read on 2026-12-24):
    - the schedule, the cooldown and the ignored update types hold for version updates only, so a security pull request can bring a major. A major is a migration: that pull request is not merged as it is, and the major is planned as its own change;
    - a group holds for version updates unless it says otherwise. So npm has a second group, with `applies-to: security-updates`, and gets one pull request instead of one for each package;
    - GitHub gives no alert for an action that is pinned by commit SHA. So the monthly review reads the advisories of the four actions (`docs/infra/README.md`);
  - commit prefixes `build` and `ci`.
- `.github/pull_request_template.md` follows the standard's template, with this project's verification lines and the flag of D6. Its static-gates line names the structure check and the analyzer licence check, each with its recorded gap until `structure-check` and `analyzer-licence-check` land (D13, D14).
- `docs/infra/README.md` records the monthly review of open Dependabot alerts (the standard's configuration, section 7).
- After the merge, once `ci-required` has run on `main`, the agent makes it a required status check on `main` through the API (decision 6 of 2026-12-22). It reads the current branch protection first, because a write replaces all of it, and it ties the check to the GitHub Actions app.
  - With the owner's approval (task 0.4, question 4), the check is strict: "Require branches to be up to date before merging" (`strict` in the API), so `ci-required` must have passed on a head that holds `main`'s tip (D14).
  - By default an administrator can bypass the protection, and the owner is the repository's administrator. So question 4 also asks for "Do not allow bypassing the above settings" (`enforce_admins` in the API). With it, the same rules bind the owner, direct pushes to `main` included; without it, the owner's part never bypasses them.
- The owner approves the repository security settings:
  - Dependabot alerts;
  - Dependabot security updates;
  - secret scanning with push protection, which is on already;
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
  - The manifest's `rule` says that its approval waits for the pull request of `adopt-standard-1-2-0`. Task 2.2 adds that it waits for this pull request too, and task 18.1 records the approval. When #4's approval reaches this branch, through #5's, the two edits of `rule` meet in a plain merge, resolved by hand. That was on 2026-12-28: the owner approved the manifest with both new exceptions, and the sentence on the pending approval left `rule`.
  - `.nvmrc` is a root entry of the standard (section 2.1), so it needs no exception.
- **The structure check** does not exist yet; `structure-check` adds it (development guide, gap table). Until then, the workflow carries the skeleton's structure step, which warns (D6), and the pull-request template's static-gates line names the gap (D12).
- **Work already done:** tasks 2.1 to 3.2 wrote the test command and the harness under `tests/`. Task 2.2 moves them before the next task. The evidence in `reports/`, `mutation-check.cjs` included, keeps the old path, because it records what ran.
- **The review before code** found that the CLI's dependency tree floated (Security 12). The tool lockfile answered it then, and `--before` answers it now (D6). The review's table stays as it was written.
- **The check of this update:** `git grep -n -i -e 'reba[s]e' -e 'force-with-leas[e]' -- openspec/changes/ci-pipeline` prints only prohibitions. `git check-ignore --no-index` matches none of the versioned paths above, and matches the report paths in `artifacts/`. The brackets keep the command from matching its own text.
- **Alternatives:**
  - Keep the paths of 2026-12-22 until the app moves to `apps/landing/`. Rejected: agents apply the standard at the pinned version (`AGENTS.md`), and the structure check would fail on each of those paths once it exists.
  - The tests in `apps/landing/test/` now. Rejected: the app still sits at the root, and moving it is `move-site-to-apps-landing`.
  - The tooling's registry named `coverage-exclusions.json` inside `scripts/quality/coverage/`. Rejected: two registries with one name, for two applications, invite a mix-up. The scope names each registry (D4).

### D14. Standard 1.3.1

- **Origin:** later on 2026-12-23, pull request #5 (`adopt-standard-1-3-1`), stacked on #4, moved the project to standard 1.3.1. This branch took it with two plain merges made without a checkout: `7fff2ba`, then `de68e9c`, which brought #5's record of the first. That change's design D7 lists what this plan inherits, and constitution 2.5 puts this update before the next task, 4.1. The rules are those of the standard at tag `v1.3.1`. Between `v1.2.0` and `v1.3.1`, its CI skeleton changes only in the step `licences`, its outcome in `ci-required`, the placeholder check and two comments on SonarQube Cloud.
- **The step `licences`** (D6), from the skeleton's lines 102 to 128:
  - in the `changes` job, after the structure step, on every event: id `licences`, name `Analyzer licences`, `continue-on-error: true`;
  - while `scripts/quality/licences/check-licences.mjs` is missing, it prints the skeleton's warning and passes. Otherwise it runs `node --test scripts/quality/licences/check-licences.test.mjs`, then the check. `analyzer-licence-check` writes the check and deletes the warning block, as `structure-check` does for the structure step;
  - its outcome is the job output `licences`. `ci-required` reads it as `LICENCES_OUTCOME`, and fails with the skeleton's error line when it is not `success`;
  - its own `env` holds `EVENT_NAME`, `PR_BASE_SHA` and `PUSH_BEFORE_SHA`, as the `filter` step's does, because the check compares from the base below. The skeleton's step has none, so this is an adaptation of the skeleton, recorded here with that reason. The values are SHAs and the event name, which the hygiene rule allows (D6).
- **One module for the base commit,** `scripts/ci/base-commit.mjs`, with its tests, written in task 6.2. One rule has one implementation (`AGENTS.md`, section 1): the job selection, the coverage check and the trace check use it (D4, D5, D6), and the licence check of `analyzer-licence-check` imports it (`adopt-standard-1-3-1`, design D5).
  - The base is the merge base of the event's base commit and `HEAD`, so a commit of the base branch that the branch has not merged never counts as a change (D4, D6).
  - On a pull request, `HEAD` is the test merge commit that the default checkout takes, whose first parent is the base branch's tip. Every job checks out that commit, never the pull request's head in one job only, so the coverage report and the diff refer to the same files.
    - The base is that first parent, not `PR_BASE_SHA`, which can be older than the tip that GitHub merged. In a sample of 12 open pull requests of a public repository, read on 2026-12-24, it was 6 to 298 commits behind in 7. From it, all of those commits would count as changes of the pull request.
    - So the module also takes `GITHUB_SHA`, which names the test merge commit. It fails when `HEAD` is another commit, when `HEAD` has not exactly two parents, or when the first parent does not hold `PR_BASE_SHA`.
  - The event's base commit is `PR_BASE_SHA` on a pull request, `PUSH_BEFORE_SHA` on a push to `main`, and `origin/main` on a manual dispatch. In CI the base is never overridden. Locally it is `origin/main` unless `--base` names another; a stacked branch names its parent's branch.
  - It reads no environment itself: its callers pass `GITHUB_ACTIONS`, `GITHUB_SHA`, `EVENT_NAME`, `PR_BASE_SHA` and `PUSH_BEFORE_SHA` as one object, so its tests never depend on the environment of the machine or the runner (constitution 3.7).
  - It fails closed. In CI (`GITHUB_ACTIONS` is `true`), each of these fails with a message that names the event and the value: a base that is empty, all zeros, not a full commit SHA, or missing from the clone; an empty or unknown event; and a base that has no merge base with `HEAD`.
  - Its tests cover each event, the stacked base, a `HEAD` that is a merge commit with the base as its first parent, and each failure above.
  - Both jobs that compute a base check out the full history: `changes`, with the skeleton's `fetch-depth: 0` (line 59), and `ci-required`, where the coverage check and the trace check run.
- **A manual dispatch** runs the diff gates from `origin/main`, so a dispatch never skips a gate that a pull request runs (D4), and it selects every job (D6).
  - A dispatch is informational. GitHub does not evaluate a `workflow_dispatch` run's checks for a pull request (its documentation, "Checks from some workflow jobs are not evaluated"), and the aggregate of a dispatch has another name (D6), so a dispatch never stands in for the pull request's run. "Green" in tasks 11.6 and 18.3 means a run that a `pull_request` event started.
  - On a branch whose pull request targets `main`, the dispatch's base is that pull request's, so it runs the same comparisons.
  - On a stacked branch it also counts the parents' commits, so there a dispatch's result can differ from its pull request's.
  - On `main`, the diff is empty, and diff coverage reports "not run: no measured changed line" (D4).
- **The placeholder check** of the 1.3.1 skeleton's header (line 7) also finds a leftover `v{{` in a version comment: `grep -nE '^[^#]*[^$]\{\{|#[[:space:]]*v\{\{' .github/workflows/ci.yml` exits 1 and prints nothing. Exit 1 is `grep`'s "no match"; an error exits 2 (task 11.1).
- **SonarQube Cloud:** the skeleton's comments on its analysis job and its scope guard stay out, because the cloud is not connected (`adopt-standard-1-3-1`, design D8). If the owner connects it, that change adds the job to the `needs` of `ci-required`.
- **Licences, read in the licence file** (constitution 5.8), never in the release's metadata alone:
  - gitleaks and actionlint: the licence file inside the release archive at the pinned version, compared in CI as D11 says, because nothing is downloaded to the development machine before the owner answers question 5 of task 0.4 (task 11.3);
  - each action: the licence file at its pinned commit (task 11.1). D6 names the four actions, which the owner approves with the plan (constitution 5.8; task 0.2);
  - a licence that differs from this plan stops the task, and the owner decides.
- **The static gates of Step N+1b** follow the mandatory steps' 1.3.1 wording (task 14.1). The plan no longer gives lint rules to a Sonar plugin: linting goes to `lint-and-complexity-gates`, and the licence check to `analyzer-licence-check`. Sonar's downloadable analyzers never run, SonarQube for IDE included (constitution 5.8).
- **The pull-request template's** static-gates line names the licence check's recorded gap beside the structure check's (D12). The standard's template is the same at both tags; Step N+1b's item 3 lists the licence check.
- **The stacked merge:** #5 is this pull request's parent, and the merge order is #1, #2, #4, #5, then this pull request. Each child targets `main` before its parent merges (constitution 6.5): the agent retargets it through the API when the owner asks, or the owner does it in GitHub. The plan no longer waits for GitHub to retarget it after the parent's branch is deleted (Migration Plan; task 18.3).
- **The strict required check:** with the owner's approval (task 0.4, question 4), the protection also turns on "Require branches to be up to date before merging", so `ci-required` must have passed on a head that holds `main`'s tip (D12; task 18.4).
  - A retarget alone starts no run, and no run against the old base gives the required check (D6). So the check is missing until a push starts a run against `main`. The strict check adds that the head holds `main`'s tip: after the parent's squash merge, GitHub refuses the child's merge until it does, and the push of its guarded merge starts that run.
  - An administrator can bypass the protection unless "Do not allow bypassing the above settings" is on, so question 4 asks for it too (D12). The owner's part never bypasses it.
  - Until task 18.4 sets the check, as for this pull request, and for good if the owner answers "no", the owner's part asks for the same: before a merge, the head holds `main`'s tip and the latest `ci-required` of a `pull_request` run on it is green (Migration Plan; task 18.3).
  - When the head holds `main`'s tip, a squash merge's tree equals the merged head's tree, the first condition of the verified push (D6).
- **A run on `edited`, filtered to a change of base,** was weighed and is not taken:
  - A filter acts only inside the run, so every edit of a title or a description still starts the workflow. Either `ci-required` is skipped, and a job skipped by a condition counts as passed for a required check (GitHub's documentation, "Handling skipped but required checks"), so an edit would turn a red result green; or it runs and fails on the skipped jobs, so an edit would turn a green result red. Without a filter, every edit reruns the suites and cancels the run in progress.
  - Even a filtered run joins the workflow's concurrency group, so with `cancel-in-progress: true` a title edit would still cancel the run in progress.
  - A second workflow that dispatches the CI on a retarget would not help, because GitHub does not evaluate a dispatch's checks for a pull request.
  - In this stack a child is retargeted before its parent merges, so a run then would also judge the parent's commits.
  - The strict check, or the owner's part while it is off, already gives the evidence that matters: a run against `main` on the head that merges.
- **Code tasks:** from task 4.1 on, a task that edits code runs only in a session that `AGENTS.md`, section 8, allows for code: a folder where the development guide records, with its date, that SonarQube for IDE is off, or a session that is not connected to the editor (`adopt-standard-1-3-1`, design D4).
- **Kept:** the paths and names of D13, and the guards, the structure step and the gates of D6. Task 0.2 gains the four actions of D6, and question 4 of task 0.4 gains the strict check and the setting that keeps an administrator from bypassing it; the other questions stay. Both tasks were open again until this pull request's description listed the actions and asked for the settings, which it did on 2026-12-23 (verification report, 0.2 and 0.4).
- **The check of this update,** on the plan's three files. The brackets keep each command from matching its own text:
  - `git grep -n -i 'sonar[j]s' -- openspec/changes/ci-pipeline/{proposal,design,tasks}.md` prints nothing;
  - the old parent's phrases are gone: `git grep -n -e 'until #[4] merges' -e 'hile #[4] is open' -e "#[4]'s squash" -e "#[4]'s last update" -e "#[4]'s branch" -e "#[4]'s pull request" -e 'merging #[4]' -e 'stacked on pull request #[4]' -e 'targets .feat/adopt-standard-1-2-[0]' -- openspec/changes/ci-pipeline/{proposal,design,tasks}.md` prints nothing. Each mention of #4 that is left is a record, or #4's place in the merge order;
  - `openspec validate --all --strict` passes.
- **Alternatives:**
  - The licence check in this change. Rejected: `adopt-standard-1-3-1` gives it a change of its own (its design D5), and this change already holds 48 tasks.
  - No step `licences` until the check exists. Rejected: the skeleton carries the step with its warning, so the gap shows on every run, and the aggregate requires its success.
  - A base computed by each script. Rejected: four scripts would hold one rule, and they could drift apart.

## Risks / Trade-offs

| Risk | Mitigation |
|---|---|
| The preload wraps `http.Server.prototype.listen` | It only reports the port and stops the process; no route or response changes. It goes away when the server reports its own port (D3) |
| A provider call escapes the double | The preconditions and the positive control keep it from escaping. The process holds only canary values, so an escaped call could not read or send anything real |
| A later Node.js refuses the certificate that the double makes | The positive control stops the suites before any server starts. The certificate's own tests say what is wrong with it (D3) |
| The experimental coverage flag changes in a later Node.js | Node.js is pinned, in the workflow and then in `.nvmrc` (D10), and an upgrade repeats the probes (D4) |
| A newly published advisory turns unrelated pull requests red | Expected behavior of the audit gate (D8). Runtime advisories need a fix or the owner's dated waiver |
| npm's registry or GitHub's releases do not answer, and the run is red: the audit gate, the registry check, the installation of the packages, gitleaks, actionlint and the OpenSpec CLI need the network on every run | Nothing passes without its check. Once the service answers, the run is repeated, and the messages of `ci-required` say how (D6) |
| Once `ci-required` is required, the pull request of a revert cannot merge when a gate refuses it, not even in an emergency | The site goes back in Render, without a merge. The Migration Plan says what the owner does for the revert |
| gitleaks finds a secret in the public history | The output is redacted. The owner rotates the secret; rewriting public history is the owner's decision |
| A pull request changes its own gates | The template flags those paths, and the owner reviews every merge (D6) |
| A pull request changes something that GitHub shows closed or leaves out, and the reviewer does not see it | The registry check judges the lockfile (D7), git tracks no `node_modules` folder (D8), the template flags the lockfile and `.gitattributes`, and the reviewer opens every closed file and reads the rest with git (D6) |
| `express.static` serves `test/`, `scripts/` and `server.js` with the rest of the repository | Known gaps owned by C3. The canary values are generated for each run and live in no file |
| The upgrades change production's packages | Only inside the ranges, after the suite passes, with a five-day release age. The audit and the suite run again after the upgrade, and a comparison of the server's answers before and after explains each difference (D7) |
| The browser suite's place blocks C3 | The owner answers before C3 is planned (D1) |
| Production runs a Node.js older than the tools need: the loads guard uses `module.registerHooks`, added in Node.js 22.15 and 23.5, and the OpenSpec CLI declares Node.js 22.12 or later | The merge waits for the owner's answer (D10). An older version reopens this plan before the merge |
| A retarget starts no run, so a pull request's last result can come from its old base | With the owner's approval (task 0.4, question 4), the strict required check blocks the merge until the head holds `main`'s tip, and the push of the guarded merge starts a run against `main`. Until task 18.4 sets it, or if the owner answers "no", the owner's part asks for the same before each merge (D12, D14, Migration Plan) |
| A newer commit cancels the run in progress, so a push during a negative control could cancel the run that it needs | Every push of task 11.7 waits until the previous push's run has completed, and nothing else is pushed meanwhile. The pull request is mergeable first, because a pull request with a conflict starts no run (task 11.7) |

## Migration Plan

- **Stacked branch:** `feat/ci-pipeline` starts from `fix/cleanup-unused-files` (pull request #2), which starts from pull request #1. On 2026-12-23, pull request #4 (`adopt-standard-1-2-0`) came between them: this branch took it with plain merges (`5acf68a`, `31fc645`), and this pull request targeted `feat/adopt-standard-1-2-0`. Later that day pull request #5 (`adopt-standard-1-3-1`), stacked on #4, came between #4 and this branch: this branch took it with plain merges made without a checkout (`7fff2ba`, `de68e9c`), and this pull request targets `feat/adopt-standard-1-3-1` (D14).
  - The merge order is #1, #2, #4, #5, then this pull request. Its diff holds only this change's work, so no browser code of #2 trips the unmeasured-code rule. The gates read the same diff, from the merge base (D4, D6).
  - While #5 is open, each new commit of its branch comes here with a plain merge; #4's commits reach this branch through #5's.
  - Before #5 merges, this pull request targets `main` (constitution 6.5): the agent retargets it through the API when the owner asks, or the owner does it in GitHub. Until #5 merges, this pull request's diff against `main` also shows #5's commits. The plan does not wait for GitHub to retarget it when #5's branch is deleted.
  - After #5's squash merge, this branch takes `main` through the guarded merge of the development guide, with P and S read from #5's pull request. The verification report records P, S, `main`, the tip, the preconditions, the guards and the checks.
  - **The owner's part** (development guide, "The guarded merge"):
    - before merging #5, its head holds `main`'s tip, and this pull request targets `main`;
    - from the moment this pull request targets `main` until its guarded merge is pushed, the owner does not use "Update branch", "Resolve conflicts" or "Squash and merge" on it;
    - before merging this pull request, its head holds `main`'s tip, and the latest `ci-required` of a run that a `pull_request` event started on that head is green. If `main` moved after the guarded merge, the agent merges it with a plain merge, which is safe once S is an ancestor of this branch, and the owner waits for that push's run. Once task 18.4 sets the strict required check, GitHub enforces the same; until then, or if the owner answers "no" to it, this rule holds it (D14).
  - No commit of this branch is rewritten, never a rebase or a force push, so the commit ids that the evidence records stay valid.
- **Rollout:** the merge adds the workflow. Its first run on `main` shows the verified-push path. Then `ci-required` becomes required on `main`.
- **Rollback.** `docs/infra/README.md` holds the steps (tasks 17.3 and 17.8), in this order:
  - Two limits come first: never to a deploy from before a security release, and never to one from before the last change of a credential.
  - The site goes back first, without a merge: the owner rolls the service back to its last good deploy in Render. Render kept that build and does not make it again, and it turns automatic deploys off ([its documentation](https://render.com/docs/rollbacks), read again on 2026-12-28).
  - Then a new change repairs the fault, and passes every gate.
  - A revert of the squash commit is the second choice. It changes no data and no production setting, and the upgraded packages go back with the lockfile. But once `ci-required` is required, its pull request can wait for ever or stay red:
    - the revert of this whole change takes the workflow away. GitHub reads the workflow from the merge of the pull request, so no run starts, and the check never arrives;
    - the revert of the upgrades alone brings the runtime advisories back, and the audit gate fails unless its registry holds a waiver for each one (D8);
    - the revert of a later change that had raised a floor fails the ratchet, whichever floor it leaves.
  - Then the owner signs a waiver for each gate that is red, in the pull request (constitution, Article 8), takes the required check off for that merge, and sets it again after it. With "Do not allow bypassing the above settings" there is no other way past it, which is its purpose (D12).
  - Last, the owner deploys the repair by hand, because the rollback left automatic deploys off, checks that the live deploy is that commit, and turns them on again.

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
| **Security 7.** gitleaks detects a secret only after it is public | Major | D11: push protection, which is on already; canary allowlist; rotated secrets still need an ignore entry; no uploaded report |
| **Architecture 2.** Scenario 2 named variables that the harness refused, and D2 misstated where the keys are read | Major | Spec and D2 rewritten: canaries in every variable, with the double answering the provider calls |
| **Architecture 3.** The requirement promised more than canaries can show: they do not see an identifier written in a source file | Major | The requirement covers values read from the environment; D2 states the limits; C3 owns the gaps and their future scenario |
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

### Review of the plan update to 1.3.1 (2026-12-23)

`devops-infrastructure` reviewed the update of D14 before any further task, against the standard's copy at tag `v1.3.1` and GitHub's documentation. Each finding was checked in the files before it was folded in. It found no blocker.

| Finding | Severity | What changed |
|---|---|---|
| **G1.** The link check of the changed documents also computes a base, from an argument and with a two-dot diff, so on a dispatch it would judge `main`'s commits | Major | D14, D6, D9, tasks 8.2, 11.1 and 17.6 and the proposal made it the base module's fourth user. On 2026-12-24, task 8.2 made it read every document, so it needs no base (D9) |
| **G2.** Task 0.4 stayed ticked although question 4 gained an item that the pull request did not ask yet | Major | D14, "Kept": tasks 0.2 and 0.4 are open again until the description asks for the new items |
| **G3.** By default an administrator can bypass the protection, and the owner is the repository's administrator | Minor | D12 and D14: question 4 also asks for "Do not allow bypassing the above settings"; tasks 0.4, 17.3 and 18.4; the proposal |
| **G4.** Nothing required this pull request's own head to hold `main`'s tip when it merges, and the plan had no fallback for a "no" to the strict check | Minor | Migration Plan, the owner's part; Risks; D14; tasks 17.1 and 18.3 |
| **G5.** Task 18.3 named two targets for the same period | Minor | Task 18.3 |
| **G6.** A dispatch's checks are not evaluated for a pull request, yet a dispatch's check run could have verified a push | Minor | D6: the verified push reads only a run that a `pull_request` event started; D14: a dispatch is informational; tasks 10.1 and 18.3 |
| **G7.** The base module would read the runner's environment, and its fail-closed list missed three cases | Minor | D14: the values come in one injected object; a base that is not a full SHA, an empty event and no merge base fail; task 6.2 |
| **G8.** The plan did not say which commit `HEAD` is on a pull request | Minor | D14: the test merge commit, in every job; task 6.2 |
| **G9.** The negative controls could cancel each other's runs, a pull request with a conflict starts no run, and the expected evidence was not stated | Minor | Task 11.7; Risks |
| **G10.** The design named no action, and no task said what happens when a licence file differs from the plan | Minor | D6: the four actions and their licences; D11 and D14; tasks 0.2, 11.1 and 11.3; the proposal, row 5.8 |
| **G11.** The proposal's row 3.5 left out the static security analyzer and the problems panel's rule | Minor | The proposal, row 3.5 |
| **G12.** The check of the update read dated evidence and ignored the old parent's wording | Minor | D14, "The check of this update" |
| **G13.** Two more reasons against a run on `edited`: a filtered run still cancels the run in progress, and a dispatch's checks are not evaluated | Note | D14 |
| **G14.** D14 pointed at the design of a change that has no folder yet | Note | D14: "(`adopt-standard-1-3-1`, design D5)" |
| **G15.** D14 read as if a dispatch could override the base | Note | D14: `--base` only on a local run; in CI the base is never overridden |
| **G16.** Diff coverage had no result when no measured line changed | Note | D4 and D14: "not run: no measured changed line"; task 6.2 |
| **G17.** The archive is written to disk to be checksummed, and a licence that differs had no next step | Note | D11: only the binary is extracted, and each licence file is hashed as a stream; a licence that differs stops the task; task 11.3 |
| **G18.** Wording drift: "with its date", the change that may take the security gate, rules kept in 1.3.1 attributed to 1.2.0, and #4's approval, which now comes through #5 | Note | The introduction of `tasks.md` and task 14.1; the proposal; D13 |
| **G19.** The proposal's lists left out Step N+1b's wording, the code-session rule and the guide's new rows | Note | The proposal, "Standard 1.3.1" and "Documentation" |
| **G20.** No dispatch run was on record | Note | Task 11.6 |
| **G21.** Under strict mode, each of Dependabot's grouped pull requests goes out of date when the other merges | Note | Task 17.3: the infra notes |
| **G22.** The development guide still lists `feat/ci-pipeline` at 1.2.0, and D14 had no review section | Note | Task 17.1; this section |

## Review after code (task 14.2)

The hand checks of task 14.1 came first, and the verification report records what they found. On 2026-12-24, `application-security` and `software-architect` audited commit `3cafa53`, each on its own. They read the code, the plan and the evidence, ran probes outside the repository, and changed nothing. Neither found a blocker. Each finding was checked in the code before it was folded in, and the decisions above follow each fix.

| Finding | Severity | What changed |
|---|---|---|
| **Security 1.** npm obeys two files that no gate read. With an `.npmrc`, `npm run audit:gate` can run nothing and exit with 0, or ask another server for the advisories. With an `npm-shrinkwrap.json`, npm ignores the lockfile that the gates judge | Major | D8: the audit gate refuses both files, and a test that Node.js runs, not npm, looks for them in this repository (`b47a4d5`) |
| **Security 2.** The field `name` in an entry of the lockfile makes `npm audit` ask about another package, so a version with a critical advisory passed | Major | D7: an entry holds only the fields that npm writes for a plain package of its registry (`b47a4d5`) |
| **Security 3.** A stacked pull request selects its jobs from the branch of its parent. Its result still counted after a retarget, which starts no run, and the push of its merge then skipped the suites for files that no suite ever ran on | Major | D6 and D14: only a run against `main`, or that of a push, has a job called `ci-required` (`6208791`; task 11.1 writes it) |
| **Architecture 1.** A file that came from where nothing measured it passed the diff coverage without a test, because only its changed lines counted. A deleted test of a tool showed nowhere, because the tooling has no floor | Major | D4: such a file counts whole, and each file of the tooling reaches the minimums by itself (`42ae4da`) |
| **Architecture 2.** A skipped or a `todo` test kept its scenario covered | Major | D5: in a file with a tag, such a test fails the check, and so does a test without a function (`e3fff98`) |
| **Architecture 3.** An answer of Airtable that is no JSON reached the client as a success, although the new requirement asks for an error | Major | D2 and D5: both routes take only a JSON object, and a new scenario with its test proves it (`972d3c6`) |
| **Security 4.** The server under test listened on every address, so the network of the machine could read the files of the work tree during a test | Minor | D3: the preload binds it to 127.0.0.1 (`c4f35e2`) |
| **Security 5.** An upgrade that brings an install script passed unseen | Minor | D7: the lockfile check names each new version that has one (`b47a4d5`) |
| **Security 6.** A test of the pull request could change what the audit gate runs after it, and the template did not ask for changes to the tests or to `package.json` | Minor | D6: the audit gate comes first (`6208791`; task 11.1 writes it), and the template asks for both (`b47a4d5`) |
| **Architecture 4.** A change could lower its own floor, and no gate said so | Minor | D4 and D5: no floor goes below the one of the base (`42ae4da`) |
| **Architecture 5.** A tag counted without a test of the product behind it: in a file with no test, and in a test of the tools | Minor | D5: both fail. What the check cannot see is a recorded limit (`e3fff98`) |
| **Architecture 6.** The lists of fixtures and evidence could leave source code out in silence | Minor | D4: each list matches only files of its kind, and each run names the code in the fixtures (`42ae4da`) |
| **Architecture 7.** A scenario with nothing under it disappeared from the count | Minor | D5: it fails (`e3fff98`) |
| **Architecture 8.** A site with a wrong option left its server and its double running | Minor | D3: the cleanup is registered before anything that can throw (`c4f35e2`) |
| **Architecture 9.** The inventory had its own copy of the git rule, without the filter of the `GIT_*` variables | Minor | It uses the code of the gates (`c4f35e2`) |
| **Security 7.** A symbolic link could take a file of the app out of the job selection | Note | D6: a test fails when git tracks anything but plain files (`b47a4d5`) |
| **Security 8.** The gates print names of files and pieces of documents as they are, so a pull request can write a false annotation in the log | Note | D6, "Hygiene": a recorded limit. No step reads that text, and the exit codes decide (`6208791`) |
| **Architecture 10.** The preconditions let axios bring its own agent, socket or transport, which ignores the proxy variables | Note | D3: they refuse those options (`c4f35e2`) |
| **Architecture 11.** A carriage return without a line feed, or an opening `/*` that nothing closes, hid changed code from the coverage gates | Note | D4: the first stops the check, and the second hides nothing (`42ae4da`) |
| **Architecture 12.** The link check said nothing about a mistyped link that GitHub shows as text, nor about a code fence that never ends inside a quote or an item | Note | D9: the first fails, and the second is a recorded limit (`14d0f11`) |
| **Architecture 13.** The code that the gates share sits in `trace/`, so a change for one gate can move another | Note | Nothing yet. The standard's layout names no folder for shared code under `scripts/quality/`, so the pull request asks the owner whether to propose one |
| **Architecture 14.** A floor for the tooling was ignored in silence | Note | D4: a floor that no gate reads fails (`42ae4da`) |

On the same day, with those fixes in place, `devops-infrastructure` and `qa-test-architect` audited commit `45bd734` in the same way. They found no blocker either. Their reports have some findings in common, and those share a row.

| Finding | Severity | What changed |
|---|---|---|
| **Quality 1.** The double had one answer for each provider, so no test made only one of the two e-mails of a contact message fail. A server that lost one of those failures passed every test | Major | D2 and D3: an answer can depend on the template, and the eighth scenario refuses each e-mail in turn (`19232a1`) |
| **Infrastructure 1.** Once `ci-required` is required, the revert of this change can never merge, and neither can the revert of a change that raised a floor | Major | D8 and the Migration Plan: the site goes back first in Render, then comes a repair, and a revert that stays red needs the owner's signed waiver (`6e3b93c`, `afe236b`) |
| **Quality 2.** A new route that returns configuration passed, because the tests request a fixed list of routes | Minor | D2 and D3: the test fails when the source of the server defines a route that it does not request (`3e72b8e`) |
| **Quality 3.** A failing product test hid its cause: Node.js drops the error of a cleanup when the test has failed already, and with it went the refused calls and the error output of the server | Minor | D3: every step of the cleanup runs, and a failed test prints each problem and the server's error output, with the invented values withheld (`225f5da`) |
| **Quality 4.** No provider status of 500 or more had a test | Minor | The test of the error statuses also sends 503 (`19232a1`) |
| **Quality 5.** The double never compressed an answer, so an axios that no longer decompresses passed | Minor | D3: the double can compress, and two reads and one message ask for it (`19232a1`) |
| **Quality 6 and infrastructure 5.** The sample repositories of the tests took the git settings of the machine. A global ignore file, or the defaults of Git 3.0, turned tests red | Minor | The samples read no setting of the machine, and name their own hash and reference formats (`225f5da`) |
| **Quality 7.** Two tests failed with `FORCE_COLOR`, which CI services often set | Minor | The commands under test get their environment without it (`225f5da`) |
| **Quality 8.** A fixed wait decided a test of the server's end | Minor | A request ends the server, and the test waits for that (`225f5da`) |
| **Infrastructure 2.** A false positive of gitleaks that a pull request accepted came back after its squash merge, with another commit | Minor | D11: such a line is accepted by its file, rule and line (`6e3b93c`, `afe236b`) |
| **Infrastructure 3.** A gitleaks finding in any branch turned every pull request red | Minor | D11: each run scans the history of its own commit (`6e3b93c`, `afe236b`) |
| **Infrastructure 4.** "Re-run failed jobs" never clears a failed guard, and nothing said so | Minor | D6 and the Risks table: the message of `ci-required` names the step and asks for "Re-run all jobs" (`6e3b93c`, `afe236b`) |
| **Infrastructure 6.** Dependabot's security updates skip `ignore`, so a major version can arrive, and one pull request for each package | Minor | D12: a group for them, and the comment and the decision say what they do (`6e3b93c`) |
| **Infrastructure 7.** No test printed how long the server took to start, so CI could not measure it | Minor | D3: a test prints it, and the limit follows the slowest start seen (`225f5da`) |
| **Quality 9a.** A date format that older versions of git print in another way | Note | The sample repository prints raw dates (`225f5da`) |
| **Quality 9b.** A test compared two outputs that hold the day, so it failed at midnight | Note | It compares the first line (`225f5da`) |
| **Quality 9c.** No sample had a page, so nothing noticed when the coverage check stopped reading `.html` | Note | A sample page with an inline script changes in the test (`225f5da`) |
| **Quality 9d.** Nothing proved the day that the audit gate compares with | Note | A function of its own, with its test, and an entry that expired the day before (`225f5da`) |
| **Quality 9e.** An array of Airtable reached the client as a success | Note | D7: it is no JSON object, so it is an error (`19232a1`) |

On 2026-12-25 `application-security` audited the draft of the workflow, before a commit held it. It found no blocker. The last row was found while the first one was checked.

| Finding | Severity | What changed |
|---|---|---|
| **Workflow 1.** A package that only the lockfile names reached the installation, and no gate said so. GitHub shows that file closed in a review | Major | D7: a registry check compares the lockfile with what npm's registry publishes, before CI installs anything (`8adcf5b`) |
| **Workflow 2.** A line of `.gitattributes` took a file out of the secret scan, in silence | Minor | D11: git prints every file as text for the scan (`afe236b`), and the template flags the file (`70b8360`) |
| **Workflow 3.** The tests of the change ran before the secret scan and the lint, so one could put its own programs in their path | Minor | D6: the guards come first (`afe236b`) |
| **Workflow 4.** What gitleaks never reads was not recorded | Note | D11: a recorded limit (`70b8360`) |
| **Workflow 5.** `npm install` keeps a `node_modules` folder that git tracks, and the `npm ci` of CI replaces it, so production could run files that no suite ran | Major | D8: the audit gate refuses such a folder (`8adcf5b`) |

On the same day `software-architect` audited the documents of `70b8360`, and the design of the registry check before its code. It found no blocker.

| Finding | Severity | What changed |
|---|---|---|
| **Documents 1.** One altered copy of a version passed, because the check asked once for each version and nothing said that it compares every entry | Major | D7: it compares every entry, with a control for each of the two copies (`8adcf5b`) |
| **Documents 2.** An alias passed when its entry left out the field `name`, and a package that bundles others, when its entry did not say so | Minor | D7: a range with a `:` or a `/` fails, and `bundleDependencies` is compared (`8adcf5b`) |
| **Documents 3.** Nothing said in which form npm writes each field, so a good package could have failed for ever | Minor | D7 lists the forms, and each one has a test (`8adcf5b`) |
| **Documents 4 to 6.** The check did not fit the synchronous command line, repeated its requests without a wait, and six of its rules had no control | Minor | D7 and task 8.3 (`a99be48`, `8adcf5b`) |
| **Documents 7.** A single zero byte took a text file out of the secret scan | Minor | D11: `--text` in the place of the variable that the audit of the workflow had asked for (`afe236b`) |
| **Documents 8 to 11.** Four sentences of the design claimed more than was known, or named the wrong command | Minor, Note | D6 and D7 (`a99be48`) |
| **Documents 12 to 18.** The development guide, the proposal and the tasks said more or less than the code does | Minor, Note | Corrected (`a99be48`) |

Last, `devops-infrastructure` audited what landed: the registry check (`8adcf5b`) and the workflow (`afe236b`). It found no blocker and no major problem.

| Finding | Severity | What changed |
|---|---|---|
| **Landed 1.** The options that gitleaks gives to git leave out a file that changes type, so a secret in a file that takes the place of a link was never read | Minor | D11: the step's own filter has no `t` (`503aa61`) |
| **Landed 2.** The development guide said that the workflow runs every gate, and the lockfile check for upgrades runs by hand only | Minor | The guide says which gates it leaves out, and when (`503aa61`) |
| **Landed 3.** The rule on ranges let through two forms that npm reads as a folder or a file. The registry check catches them in every package | Note | D7: the rule refuses them too (`503aa61`) |

One more note of the first audit is about no file of this change, and the owner gets it outside the repository.

## Request after apply (2026-12-25)

`AGENTS.md`, section 7, says that a change requested after apply is a specification update first. This request changes only documents.

- **Request:** on 2026-12-25 the owner approved ("apruebo la deciciones que dependen de mi") the decision that no public document of this stack says how an open weakness can be abused, before any of its pull requests merges.
- **Rule:** a public document names the gap and the change that fixes it. The rest lives in the project's private security advisories on GitHub until the fix is in production ([base standards](../../../docs/standards/base-standards.md), section 13).
- **What changes:**
  - The rule, and the documents that the parent branches wrote, come with the merge of `feat/adopt-standard-1-3-1`. So does the owner's other decision of that day, the two deny rules on the tools that fetch the editor's diagnostics.
  - The reason for the upgrades (the proposal, and "Why now" of D7), what a canary cannot show (the proposal, D2, the row "Architecture 3", and task 17.5) and one row of the backend standards take the new wording.
- **What does not change:** the plan, the code, the tests and the gates.
- **What it does not do:** it closes no weakness. `secure-airtable-proxy` and `harden-contact-email` do that, and the upgrades of this change once they are in production.
- **Task:** 17.7.

## Request after apply (2026-12-28)

This request changes only documents too.

- **Request:** on 2026-12-28 the owner asked the project's specialist agents to review all the code, and asked for the improvements of each review.
- **Rule:** a finding goes to the change that owns the code, the setting or the decision. This change takes the ones on its own subject, which is the pipeline, the gates, the releases and the documents on them. It also writes down, as a known gap with its planned change, what the reviews found and no document said. An open weakness stays out of every public document ([base standards](../../../docs/standards/base-standards.md), section 13).
- **What changes:**
  - **Releases** (`docs/infra/README.md`): when a release is finished, how an urgent one goes, and two limits on going back to an older deploy. The repair of a fault is deployed by hand, because the rollback leaves automatic deploys off.
  - **Render** (the same file): what it does by default, from its documentation, and the build command that this project needs. The owner's answers are still pending (question 1).
  - **The monthly review** also looks at the libraries that the pages load from a CDN: neither `npm audit` nor Dependabot sees them.
  - **The pull-request template** gets a line for the files that rule the agents.
  - **Known gaps:** the frontend and backend standards, the data model and the `software-architect` agent name the faults of the CV and of the contact form that no document had.
  - **The harness:** the development guide says how to test a tree with an older axios.
- **What does not change:** the plan, the code, the tests, the gates and the workflow.
- **Task:** 17.8.

## Second request after apply (2026-12-28)

The last of the reviews ended after task 17.8. This request takes what they left for this change.

- **The harness gets a closed list of modules.** The preconditions of D3 refused thirteen network modules by name. Any other client passed, and the double never saw its calls. Today's server has none, and a test gives it only invented values. But the next changes may add a package that opens a connection of its own, and its tests would then reach a real host.
  - The check now names what the server may load, and refuses everything else: any other module, a load whose name is not a plain text, and the ways around a load (`process.getBuiltinModule`, `createRequire` and `process.loadEnvFile`).
  - It sees the options of axios that avoid the double in each form that sets them: a short or a quoted name, an assignment, a method. A setting of Express such as `app.set('trust proxy', 1)` still passes.
  - A change that needs one more module adds its name in the same pull request, and a double if the module opens a connection.
  - Rejected: a longer list of refused modules, because it is never complete.
  - Rejected: a check at run time, in the preload. It would have to tell the loads of the server from those of its packages, and the check of the source already stops a test before its server starts.
- **The evidence of a run** names the test file, and not the tree under test. The development guide says to copy it after each run against another tree. After the release of `secure-airtable-proxy` no run needs another tree, so the harness does not change for this.
- **Documents:** secret scanning with push protection is on already. The ruleset leaves the merged branches deletable. Legal research stays out of the public repository, as a lawyer's dossier does. The data model names two more places of a visitor's data. The gap tables of the standards say what the design review of the pages found: the form that tells a screen reader nothing, the menu that cannot scroll, the CV with no text, and the accessibility faults that `browser-test-suite` will register.
- **The runbook** gave a wrong proof, which the reviews of the code of `secure-airtable-proxy` found. After a credential was ended at its provider, it asked for a new CV and took an empty one as the proof. But the second CV of the same page can come out empty with a credential that works, so the owner would believe that an open door is closed. The proof is now an address of the data that answers an error twice. The runbook also says when the branch of a weakness is pushed.
- **The data review,** by `database-administrator`, ended last. It found what the documents left out: the script that fills the CV tables can leave `Profile` empty or with two records, and still ends with exit code 0; nothing checks that `Profile` holds one record; and the CV asks for no order for four of its lists.
- **Tasks:** 17.10 for the harness, and 17.11 and 17.12 for the documents.

## Request after apply (2026-12-31)

- **What happened:** npm published five new advisories, one on `js-yaml` 4.1.1 and four on `ws` 8.20.0. Only development packages bring them, and the runtime packages have none. The audit gate went red with no change of the code, as D8 says it would.
- **Decision:** both packages go to the fixed version inside the range that their parents ask for: `ws` 8.23.4 and `js-yaml` 4.3.3, both under the MIT licence and with no install script. Only the lockfile changes, and the seven baseline entries of the two packages leave the list, because npm no longer reports them. The owner approved it on 2026-12-31.
- **Rejected:** five new entries in the baseline. A fixed version exists inside the range, and it also ends seven advisories that were accepted before.
- **Against D8,** which left the upgrades of these packages to `fix-cv-generation` because no suite covers the CV scripts: that still holds for the other seven packages. For these two, the packages that load them were tried without the scripts (the report, 17.13). The two scripts themselves were not run, and `fix-cv-generation` still decides whether they stay.
- **The children of this branch,** #6 and #7, take the commit with a plain merge.
