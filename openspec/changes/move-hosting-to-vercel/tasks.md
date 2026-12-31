# Tasks

## 0. Setup and approvals (Step 0, Step 0b)

- [x] 0.1 The plan's branch `feat/move-hosting-to-vercel`, stacked on `feat/ci-pipeline` for the review. Verify: the pull request holds only this folder and the entry of `openspec/release-scope.json`.
- [x] 0.2 The owner approves the plan in the pull request, the sentence of design D7 included. Verify: the date and how it was given are recorded here. Approved on 2026-12-28, in the chat: "sí, apruebo el plan de Vercel y la hora de Bogotá".
- [ ] 0.3 `secure-airtable-proxy` and `harden-contact-email` are released, and this branch holds `main`. Read again design D2, D4 and D9 against what they brought, and correct the plan first. Verify: `git merge-base --is-ancestor origin/main HEAD` exits 0; the entry of the release scope says `in`; `openspec validate move-hosting-to-vercel --strict` passes.
- [ ] 0.4 Design review before code by `software-architect`, `devops-infrastructure`, `application-security` and `legal-compliance`. Verify: each finding is in the design with what changed, and none is open.
- [ ] 0.5 Record the owner's approval of the exceptions `vercel.json` and `api` (2026-12-28) in `project-structure.json`, each with the change that removes it, `move-site-to-apps-landing`. Verify: the file parses and both entries name the approval's date.
- [x] 0.6 The owner approves what the plan gained after 0.2: design D10, D11 and D12, the permissions of D6, and the certificate before the switch (Migration Plan, step 7). Verify: the date and the owner's words are recorded here. Approved on 2026-12-31, in the chat: "si, continua con la cola de pendientes", the answer to a question that asked for a yes to every recommendation of the owner's decision sheet, these points among them.

## 1. The application starts in two ways (design D1)

- [ ] 1.1 The harness starts the server directly or through `api/index.js`, with the same environment, test double and safeguards. No test process loads either file. Verify: its tests fail first, then pass; the loads guard refuses `api/index.js` too.
- [ ] 1.2 Tests of `site-hosting/every-address-keeps-its-answer/an-api-address-answers-the-same-through-the-host-s-function`: the requests of the two provider suites, through both ways. Verify: red, because `api/index.js` does not exist.
- [ ] 1.3 `server.js` exports the application and listens only when it is started directly; `api/index.js` hands it over. Verify: 1.2 passes, and so does every older test, unchanged.
- [ ] 1.4 `api/index.js` enters `coverage-scope.json`. Verify: the coverage gate measures it, and no floor goes down.

## 2. The year of the e-mails (design D7)

- [ ] 2.1 The harness can give the server a fixed instant and time zone. Test of `site-hosting/dates-in-e-mails-follow-the-owner-s-time-zone/the-last-evening-of-the-year`, on both e-mails. Verify: red, with the year that begins.
- [ ] 2.2 The year is computed in America/Bogota. Verify: 2.1 passes.

## 3. What is published (design D2, D4)

- [ ] 3.1 Tests of `site-hosting/only-the-site-s-files-are-published/every-file-that-the-pages-use-is-published` and of `site-hosting/only-the-site-s-files-are-published/nothing-else-of-the-repository-is-published`: they run the build command of `vercel.json` on a clean copy. Verify: red with no `vercel.json`; a planted private file at the root is not published; a page taken out of the command fails the test.
- [ ] 3.2 `vercel.json` with the build, its folder, the installation and the preset. Verify: 3.1 passes on Windows and in CI.
- [ ] 3.3 Test and configuration of `site-hosting/every-address-keeps-its-answer/an-unknown-address-answers-the-same-on-the-host`. Verify: red first; the status and the page are those of the server.
- [ ] 3.4 The rewrite of `/api/`, the function's files and its 30 seconds (design D3). The headers that the server sets, if the changes before this one brought any, with a test that compares both. Verify: the tests read `vercel.json`, and fail when a rule is taken out.

## 4. Only `main` (design D5)

- [ ] 4.1 Tests of `site-hosting/only-the-release-branch-is-published/another-branch-is-not-published` and of `site-hosting/only-the-release-branch-is-published/the-release-branch-is-published`: they run `ignoreCommand` with `VERCEL_ENV` as `preview`, `development`, empty, missing and `production`. Verify: red first; only `production` continues.
- [ ] 4.2 `ignoreCommand` and `git.deploymentEnabled`. Verify: 4.1 passes, and a test compares the branch rules with those of design D5.

## 5. Rules, documents and gates

- [ ] 5.1 `engines.node` as `26.x` (design D8). If Render runs another major, CI runs the suites on both. Verify: the lockfile check passes, and `ci-required` is green.
- [ ] 5.2 `.claude/settings.json` denies Vercel's API host and its command-line tool, in both shells. `AGENTS.md`, section 8, names Vercel next to Render. The pull request shows both to the owner. Verify: the file parses, with no duplicate rule.
- [ ] 5.3 `docs/infra/README.md`: the two hosts during the switch, the owner's steps, the way back, and a release with a fault on Vercel. `.env.example`, the constitution's adaptation (hosting and time zone), the standards and the agents that name Render. Verify: `git grep -n Render` returns only lines that are true during the switch, each one listed in the report.
- [ ] 5.4 `contact-data-consent` is told that its notice names Vercel: a row in the known gaps. Verify: the row names that change.
- [ ] 5.5 Every suite and gate, and what the missing linters would check, by hand (Step N, N+1, N+1b). Verify: counts in the report.
- [ ] 5.6 Audit of the diff by the four specialists of 0.4 and `qa-test-architect`. Verify: no finding is open.
- [ ] 5.7 The browser: no page, style or module changes. Verify: `git diff --name-only` lists none, so no visual check is needed before the merge.

## 6. The trial, with no credential and no domain (Step N+2)

These steps come after the merge, because the first deployment is a production one.

- [ ] 6.1 The owner approves the merge by its number, with `ci-required` green. Verify: Render still serves the site after its own deploy.
- [ ] 6.2 The owner creates the project (Migration Plan, step 3) and gives its default domain in the chat. Verify: the owner confirms each setting of that step, and accepts the permissions of the GitHub application (design D6).
- [ ] 6.3 With the owner's permission to read that address, the agent compares it with the repository: the bytes of each published file; a private file and an unknown address; the API's configuration error on each route; a malformed body; and the function's list of files, which the owner reads. Verify: the report has each request with its status and SHA-256, and no provider was called, because no credential exists.
- [ ] 6.4 A push to a branch whose name has a slash, and one whose name has none. Verify: the owner sees no deployment for either.
- [ ] 6.5 The rate limit of `/api/` (design D12), and the budget as the owner decided. Verify: with no credential in the project, one request over the limit is refused, and the pages still answer.

## 7. The switch (the owner's steps, in a joint session)

- [ ] 7.1 The legal review of 0.4 has no open point, and the addendum is accepted. Verify: the date is recorded.
- [ ] 7.2 New credentials, for production only, and a new deployment that holds them. The owner downloads the CV and sends one message (manual check). Verify: the owner confirms that both work and finds the record of the message, because the form hides a failed save; and the report names that deployment as the oldest one to go back to.
- [ ] 7.3 The certificate of both names, before any DNS change (Migration Plan, step 7). Verify: `curl --resolve` gives a valid certificate from Vercel for each name, and the report holds the date on which Render's expires.
- [ ] 7.4 The DNS records are copied, and those of the site change. Verify: the mail records are equal before and after; HTTPS answers 200 on the main name and a redirect on `www`; and the owner checks the site on a phone.
- [ ] 7.5 On the first merge after the switch, the release waits for `ci-required` (design D10). Verify: the owner sees the check in that deployment, and the domain moves to it only once the check has passed.
- [ ] 7.6 After the days that the owner decides, Render is closed and its credentials are revoked. Verify: the owner confirms both.
- [ ] 7.7 A second pull request: the documents name Vercel only, `.nvmrc` goes, CI reads the newest `26.x` from `package.json`, and `vercel.json` redirects the project's default domain to the main address (design D11). Verify: `git grep -n Render` returns history only, `ci-required` is green, and after the merge `curl -I` on that domain shows the redirect.

## 8. Archive readiness (Step N+5)

- [ ] 8.1 Every task has its evidence, and the release scope is current. Verify: `openspec validate move-hosting-to-vercel --strict` exits 0.

## Workflow follow-up

- Archive the change, take its entry out of the release scope, and run `openspec validate --specs --strict`.
