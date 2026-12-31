# Infrastructure

What DoorPortafolio runs on, who controls each part, and where its configuration lives. Changes to any of it follow [AGENTS.md](../../AGENTS.md), section 8: agents never change Render, never touch the Airtable base and never send e-mail.

## Components

| Component | What | Configuration | Who changes it |
|---|---|---|---|
| Hosting | A Render web service that serves `main`. Every merge is treated as a release, which ends with [its check](#when-a-release-is-finished); whether auto-deploy is on is an open question. Its build and start commands live only in Render's settings (the repository has no Render file); the project's start script is `npm start` (`node server.js`) | Render's settings and environment variables | The owner only |
| Data | One Airtable base: the CV content and the contact submissions ([data model](../reference/data-model.md)) | `AIRTABLE_BASE_ID`, `AIRTABLE_API_KEY` | The owner; schema changes through an OpenSpec change |
| E-mail | EmailJS: one service and one or two templates (the notification template and, when `EMAILJS_AUTOREPLY_TEMPLATE_ID` is set, an auto-reply template), called from the server | `EMAILJS_*` variables | The owner |
| Source | GitHub, `jlgarcia1989/Door-Technologies-Portafolio` (public): squash merges only, branch deleted after merge (set on 2026-12-22) | Repository settings | The owner |
| Browser libraries | cdnjs (html2pdf.js, Font Awesome), jsDelivr (EmailJS SDK), Google Fonts | The pages' `<head>` (styles and fonts) and the end of their `<body>` (scripts) | An OpenSpec change |
| Domain | `juliangarcia-portfolio.com`, used by the canonical URLs, Open Graph tags and `sitemap.xml` | DNS, outside the repository | The owner |

## Environment variables

`server.js` reads these; [.env.example](../../.env.example) lists the names, never the values.

| Name | Required | Purpose |
|---|---|---|
| `PORT` | No (3000) | Listening port; Render sets it |
| `AIRTABLE_API_KEY` | Yes | Airtable personal access token |
| `AIRTABLE_BASE_ID` | Yes | The Airtable base (today the code also has a hard-coded fallback) |
| `EMAILJS_SERVICE_ID` | Yes | EmailJS service |
| `EMAILJS_TEMPLATE_ID` | Yes | Notification template |
| `EMAILJS_AUTOREPLY_TEMPLATE_ID` | No | Confirmation template; falls back to the notification template |
| `EMAILJS_PUBLIC_KEY` | Yes | EmailJS public key (`user_id`) |
| `EMAILJS_PRIVATE_KEY` | No. Yes once the account requires it (finding AS-9 of the `application-security` agent) | EmailJS private key (`accessToken`) for sends from the server |

Express itself also reads `NODE_ENV`: unless it is `production`, Express's default error pages include the stack trace. Render sets it to `production` for the running server, unless a variable of the service says something else ([open questions](#open-questions)).

## Continuous integration

[ci.yml](../../.github/workflows/ci.yml) tests every change and never deploys. It runs on every pull request, on every push to `main` and on demand. The designs D6, D7, D11 and D14 of the change `ci-pipeline` hold its rules with their reasons.

| Job | What it does | When |
|---|---|---|
| `changes` | Its first guards: the secret scan (gitleaks) and the lint of the workflow (actionlint). Then the tests of `scripts/ci/`, and the selection of the jobs that the change needs. Last, the structure check and the analyzer licence check, which only warn until the changes `structure-check` and `analyzer-licence-check` add them | Always |
| `landing` | The audit gate, the comparison of the lockfile with npm's registry, the installation of the production packages, and the suites with coverage | When the change touches anything but documents, specifications and agent files. Always on a run by hand |
| `ci-required` | Fails when a job or a guard failed. Then it tests the gates, and runs the coverage check, the trace check, the link check and `openspec validate --all --strict` | Always |

- **Permissions:** none by default. Each job can read the repository, and `changes` can also read pull requests and runs. No job has a secret, and none can write.
- **What it uses:** four actions of GitHub, each pinned to a commit, and gitleaks and actionlint, each pinned to a version and a SHA-256. The owner approved the six on 2026-12-24.
- **The check that decides a merge** is `ci-required`. Only a run of a pull request that targets `main`, or of a push to `main`, has a check of that name. In the run of a stacked pull request, or in a run by hand, it is called `ci-required (informational)`.
  - A pull request that changes its target gets no new run. Push to it, or close it and open it again, and the run that starts gives the check.
- **A push to `main`** runs no suite when the files are those that the merged pull request already proved. The job `changes` prints the reason in either case.
- **After a network error,** "Re-run failed jobs" repeats a failed job. A failed guard needs "Re-run all jobs", because its job stays green and keeps the result. The message of `ci-required` says which step failed.
- **The coverage report** of each run is kept for seven days, as the artifact `coverage-landing`.
- **Node.js:** `NODE_VERSION`, in the workflow, until the owner states the version that production runs. Then `.nvmrc` holds it for both.

### Dependabot

[dependabot.yml](../../.github/dependabot.yml) opens at most two pull requests each month: one for the GitHub actions, and one for npm's minor and patch updates. It takes no version younger than five days, and no major version. It reads its configuration from `main` only.

- Its branches start from `main`, so GitHub's "Update branch" is safe on them. The restriction of [the guarded merge](../standards/development-guide.md#the-guarded-merge) is only for a stacked branch.
- When the first of the two merges, the second one is out of date. With the strict check it needs that update and a new run.
- Its security updates, once the owner turns them on, come at any time, in one pull request for all the packages of npm that have an alert. They skip the five days, and they can bring a major version. A pull request with a major is not merged as it is: the major is planned as its own change.
- The packages of the audit baseline have alerts too, so the first of those pull requests brings them. The change `fix-cv-generation` decides about them, and the pull request waits for it.

### The monthly review

Whoever reviews Dependabot's pull requests also looks at what Dependabot does not see:

1. the open Dependabot alerts of the repository;
2. new releases of gitleaks and of actionlint. A new version is a change to the workflow: its version, its address and its SHA-256, with the licence read again;
3. the security advisories of the four actions, in their repositories. GitHub gives no alert for an action that is pinned to a commit, and Dependabot leaves out a fix that comes only in a new major;
4. the packages that the OpenSpec CLI brings. In a new folder outside the repository, with a `package.json` that asks for the pinned CLI: `npm install --package-lock-only --ignore-scripts --before=2026-12-20`, then `npm audit`. A finding with a fix moves the date of `--before` in the workflow, or the pin of the CLI;
5. the advisories of the libraries that the pages load from a CDN, in GitHub's advisory database: html2pdf.js 0.10.1, with the jsPDF 2.3.1, the DOMPurify 2.3.0 and the html2canvas inside it, and version 3 of the EmailJS SDK. `npm audit` and Dependabot see neither. On 2026-12-28 html2pdf.js has one, [GHSA-w8x4-x68c-m6fc](https://github.com/advisories/GHSA-w8x4-x68c-m6fc), about a source that is a text. The CV button gives it an element of the page, so the advisory does not reach the site. The jsPDF and the DOMPurify inside it have 12 and 26 advisories, some of them critical, and a review of that day found no way from this site to any of them. `fix-cv-generation` moves to a version with the fix, and `harden-contact-email` takes the SDK away;
6. once, after the first monthly run: Dependabot's log for `/.github/actions/*`, a folder that does not exist yet.

### Settings of the repository

They wait for the owner's answers (pull request #3, question 4). Once `ci-required` has run on `main`, the agent makes it a required check there through GitHub's API, as the owner decided on 2026-12-22, with the options that the owner approves. The owner changes the rest.

- For the required check:
  - "Require branches to be up to date before merging", so that it has judged the files that the merge gives;
  - "Do not allow bypassing the above settings", because an administrator can bypass the protection otherwise.
- Dependabot alerts, and Dependabot security updates.
- A ruleset that blocks force pushes on every branch and the deletion of `main`. The other branches stay deletable, because GitHub deletes a branch here once it is merged.
- Secret scanning with push protection is on already (read through GitHub's API on 2026-12-28).
- An approval before the workflow of an outside contributor runs.

### When a release is finished

A merge to `main` does not finish a release. Render builds it first, and when a build or a start fails, the version before it stays in service ([Render's documentation](https://render.com/docs/deploys), read on 2026-12-28). Nothing in this repository shows that. After a merge that changes the site, the owner checks three things:

1. On the Deploys page of the service in Render, the live deploy is the one of the merge's commit. If none started, "Manual Deploy" and then "Deploy latest commit" start it.
2. The site shows what the release changed, as its pull request says.
3. The CV downloads, with its data. The page is loaded again before each CV: the second one of the same page can come out empty although everything works ([frontend standards](../standards/frontend-standards.md), section 10).

### An urgent release

For a fault or a weakness that cannot wait for the queue:

1. The branch starts from `main` and holds the repair only. Its pull request does not say how an open weakness can be abused ([base standards](../standards/base-standards.md), section 13). The branch of a weakness is pushed only when the owner is ready to finish the release: its difference shows what it repairs, and until the deploy the version before it is still in service.
2. No gate is skipped. The owner approves the plan, and later the merge by its number.
3. It ends with the check above.
4. The open branches take `main` after it, in the order of the stack.

### When a release has a fault

Two limits on going back come first:

- **Never to a deploy that is older than `secure-airtable-proxy` or than `harden-contact-email`,** once each one is released. It brings back the finding that the change closed. When one of these two has a fault, the owner ends its credential at the provider instead: in Airtable, the server's token, for the data of the CV and the messages of the form; in EmailJS, the public key, for the e-mail. That reaches every version in service and needs no deploy, which taking the variable out of the host does. The owner then proves that the credential no longer works. For Airtable, one address of the CV's data has to answer an error twice, a minute apart; for EmailJS, the form has to give its error. A CV without its data proves nothing, because it can come out empty with a credential that works. The pages go on, the routes of that provider answer an error, and step 2 follows. The repair needs a new credential in the host.
- **Never to a deploy that is older than the last change of a credential.** It comes back with its old variables, so the revoked value returns, and the CV and the form fail. "Manual Deploy" and then "Deploy a specific commit" build the good version again with the variables of today.

Then:

1. **The site first.** In Render, the owner opens the Deploys page of the service and uses "Rollback" on the last good deploy. Render puts that build back without making it again, with the environment variables of that deploy, and turns automatic deploys off ([Render's documentation](https://render.com/docs/rollbacks), read on 2026-12-28). It keeps the live build and the last 5, 15 or 30, by plan, and those of a free service for seven days.
2. **Then a repair.** A new change repairs the fault and passes every gate. Nothing else merges before it, because `main` still holds the fault.
3. **A revert is the second choice,** because its pull request can stay red, or wait for a check that never arrives:
   - the coverage check fails when the reverted change had raised a floor. The revert then lowers the floor to what the suites measure, so that only its own runs are red;
   - the coverage check also fails on every changed line of browser code, because no suite measures that code yet. A repair of a page stays red for the same reason;
   - the audit gate fails when a package with an advisory comes back. A dated waiver in `audit-baseline.json`, approved by the owner, makes it pass;
   - no run starts at all when the revert takes the workflow away, as the one of `ci-pipeline` does.
4. **For a revert or a repair that stays red,** the owner signs a waiver for each red gate, in the pull request ([constitution](../constitution.md), Article 8). Then the owner takes the required check off `main` for that merge, and sets it again after it. An agent does neither.
5. **Last, the repair reaches the site.** Automatic deploys are off since step 1, so the merge publishes nothing by itself. The owner starts the deploy ("Manual Deploy", then "Deploy latest commit"), makes the check of a finished release, and turns automatic deploys on again, in Render's settings.

## Reviewing a pull request

GitHub shows the changes of some files closed, with only their name, because it takes them for generated ones:

- `package-lock.json`;
- anything in a `node_modules` folder, which this repository never holds;
- what `.gitattributes` marks with `linguist-generated`;
- a file whose name or text looks generated, such as a minified one.

Open each closed file before you approve the pull request. What it holds reaches production like the rest.

Some changes are not there at all, or only in part:

- of a long change in one file, GitHub loads the first 400 lines or 20 KB by itself. Ask it for the rest;
- it leaves out what is over its [limits](https://docs.github.com/en/repositories/creating-and-managing-repositories/repository-limits): 20,000 lines or 1 MB in a pull request, 20,000 lines or 500 KB in a file, and 300 files (read on 2026-12-25). Review such a pull request commit by commit;
- git shows no lines of a file that it takes for a binary one, and a single zero byte among the first 8,000 of a text is enough for that. Read that file on your machine: `git diff --text origin/main...origin/<branch> -- <file>`.

## Open questions

Render's build command, Node.js version, time zone, `NODE_ENV` and auto-deploy setting, and whether the domain points at it, are recorded in the [development guide](../standards/development-guide.md#open-questions). Only the owner checks them. Render's documentation says what holds while nobody has changed a setting (read on 2026-12-28):

- **Deploys:** they start by themselves, at each commit of `main` ([deploys](https://render.com/docs/deploys)).
- **Node.js:** the version that was the default on the day the service was created. It is 26.15.1 only for services made since 2026-12-21. The variable `NODE_VERSION` wins over `.node-version`, `.nvmrc` and `engines.node`, in that order, so `.nvmrc` decides nothing while that variable exists ([Node.js version](https://render.com/docs/node-version)).
- **`NODE_ENV`:** `production` while the server runs, and not while the build runs ([variables](https://render.com/docs/environment-variables)). So a plain `npm install` or `npm ci` also installs the development packages.
- **Logs:** kept for 7, 14 or 30 days, by plan. The log of each request exists only from the Pro plan on ([logging](https://render.com/docs/logging)).

**The build command that this project needs** is `npm ci --omit=dev --ignore-scripts`. It installs from the lockfile what CI tests, and no production package needs its install script. Without it the build also installs Puppeteer, whose script downloads a browser that the server never uses, and ends the build with an error when that download fails.

## Documents in this folder

This index is the only document so far. Each new infrastructure document is listed here when it is added.
