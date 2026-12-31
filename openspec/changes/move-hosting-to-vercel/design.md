# Design

## Context

The reasons are in [proposal.md](proposal.md). What shapes the approach:

- `server.js` is one Express 5 application (CommonJS). It serves the static files from the repository root, answers three API routes, and always calls `listen`.
- Render starts it with `node server.js`. Its build command, Node.js version and domain are not known yet (Open Questions).
- The HTTP suite starts the real server in a child process, with a test double for both providers. No test process may load `server.js` itself (`test/support/loads-guard.cjs`).
- `secure-airtable-proxy` comes first. It changes what the server serves as static files and what an unknown address answers, so the details of D2 and D4 are read again when it is released (task 0.3).

**Facts about Vercel,** read in its documentation on 2026-12-28:

| Fact | Page |
|---|---|
| Only a major version of Node.js can be chosen (26.x is the default). Vercel applies minor and patch updates by itself. `engines.node` wins over the project's setting | [Node.js versions](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions) |
| A file in `api/` that exports a `(request, response)` handler is a function | [Node.js runtime](https://vercel.com/docs/functions/runtimes/node-js) |
| Files that Express serves with `express.static()` are ignored; the static files are served apart | [Express](https://vercel.com/docs/frameworks/backend/express) |
| The first rewrite that matches wins | [Rewrites](https://vercel.com/docs/routing/rewrites) |
| `includeFiles`, `excludeFiles` and `maxDuration` are set for each function. `installCommand` is not: it is one for the project | [vercel.json](https://vercel.com/docs/project-configuration/vercel-json) |
| `ignoreCommand`: exit code 0 cancels the build, 1 continues it. It can read `VERCEL_ENV` when the project gives access to the system variables | [Project settings](https://vercel.com/docs/project-configuration/project-settings) |
| Any branch that no rule names is deployed. When several rules match, one `true` is enough to deploy | [Git configuration](https://vercel.com/docs/project-configuration/git-configuration) |
| The first deployment of a project is always a production one | [Environments](https://vercel.com/docs/deployments/environments) |
| `TZ` is reserved | [Reserved variables](https://vercel.com/docs/environment-variables/reserved-environment-variables) |
| On Pro, any earlier production deployment can come back. After that, new pushes do not go live until one is promoted | [Instant Rollback](https://vercel.com/docs/instant-rollback) |
| Pro keeps runtime logs for one day, and allows 40 rate-limit rules, billed by use | [Runtime logs](https://vercel.com/docs/logs/runtime), [Rate limiting](https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting) |
| The certificate of a domain is issued once its DNS records point to Vercel. It can be made before that, with TXT records of the name `_acme-challenge` | [Certificates](https://vercel.com/docs/domains/working-with-ssl), [before the switch](https://vercel.com/docs/domains/pre-generating-ssl-certs) |
| A custom domain gets an HSTS header of two years, for that exact name, so a browser that has visited it refuses any certificate error there | [Encryption](https://vercel.com/docs/cdn-security/encryption) |
| A budget only warns. Its option "Pause production deployments" stops the site, which then answers 503 until the owner resumes it by hand; a higher budget does not resume it. Vercel looks at the spending every few minutes, so the bill can go a little over | [Spend management](https://vercel.com/docs/spend-management) |
| A production deployment can wait for the checks of GitHub that the project names, before it gets the domain. The project has to assign its production domains by itself, which is the default | [Deployment Checks](https://vercel.com/docs/deployment-checks) |
| A deployment keeps the variables that it was made with. A changed variable needs a new deployment | [Environment variables](https://vercel.com/docs/environment-variables) |
| The address of one deployment asks for a login. The project's default domain is public | [Deployment protection](https://vercel.com/docs/deployment-protection/methods-to-protect-deployments/vercel-authentication) |
| The GitHub application asks for write access to the repository's contents, workflows and administration | [Vercel for GitHub](https://vercel.com/docs/git/vercel-for-github) |
| The data processing addendum covers "Customers who are on Enterprise and Pro plans". On a paid Pro plan, content is not used to train models by default | [Addendum](https://vercel.com/legal/dpa), [Terms](https://vercel.com/legal/terms) |

**Owner decisions of 2026-12-28:** the Pro plan; Vercel as a processor of the contact data, with its GitHub application limited to this repository; the root entries `vercel.json` and `api/`; the API's known gaps closed before the domain moves.

**After the owner approved the plan** (task 0.2), the review of `devops-infrastructure` of that same day added D10, D11 and D12, seven rows of the table above, what D5 and D6 say about branches and permissions, and the certificate before the switch. The owner approved them on 2026-12-31 (task 0.6).

## Goals / Non-Goals

**Goals:**

- The hosting's configuration in the repository, reviewed and tested like code.
- One application, two ways to start it, so that Render can serve the site until the last step and take it back.
- A mistake in the configuration publishes nothing, instead of publishing too much.

**Non-Goals:**

- Moving the site's files.
- Using Vercel's own features (image optimization, analytics, edge functions, its storage).
- A test environment on the internet.

## Decisions

### D1. Static files apart, and the Express application as one function

- **Choice:** the framework preset "Other" (`"framework": null`). Vercel serves the folder `dist/`, and `api/index.js` exports the application of `server.js`. A rewrite sends every `/api/` address to that function.
- **Why:** no file moves, the pages do not start a function, and the application stays the one that the tests exercise.
- **Rejected:**
  - *The Express preset with the files in `public/`.* It moves every page, and the coverage gate fails on moved browser code until `browser-test-suite` measures it. It can come with `move-site-to-apps-landing`.
  - *Everything through the function.* The documentation says that `express.static()` is ignored, and each image would start a function.
  - *One function for each route.* It would divide the application in two versions, one for each host.

### D2. What is published: a list of what enters, copied to `dist/`

- **Choice:** `buildCommand` creates `dist/` and copies into it the pages of the root, `components/`, `css/`, `js/`, `assets/`, `robots.txt` and `sitemap.xml`. `outputDirectory` is `dist`, which `.gitignore` already leaves out.
- **Why a list of what enters:** a new file at the root stays private until somebody adds it. With no `dist/`, Vercel would publish the root of the repository.
- **The test** runs that same command on a clean copy of the tracked files, and compares the result with the inventory of `test/support/inventory.cjs` and with what the server serves. If `secure-airtable-proxy` brings a list of the public files, the test reads that list, and no second one is written.
- **A command and not a script:** the standard's `scripts/` has no folder for a script that only publishes an app, and the command is one line.
- **Rejected:** a list of what stays out (`.vercelignore`). It fails open: a new private file is public until somebody remembers it.

### D3. How the API is reached

- **Choice:** one rewrite, from `/api/(.*)` to `/api/index`. The application reads the path that the client asked for, so its routes do not change.
- **To prove on the trial deployment** (task 6.3): that the function receives the original path, and that the application reads the body. Vercel's helpers read a JSON body on demand, and `express.json()` reads it too. A malformed body tells which one answers, with no credential and no provider call.
- **What the function holds:** the application and the production packages. `includeFiles` and `excludeFiles` leave in only the files that the application reads. Task 6.3 checks the list of files that Vercel shows for the function.
- **Installation:** `npm ci --omit=dev --ignore-scripts`, so the lockfile that CI judged is what production installs, with no installation script.

### D4. An unknown address

`secure-airtable-proxy` defines the answer to an unknown address. This change gives the same one on the static side. Vercel serves a `404.html` of the published folder with the status 404. If the answer is the home page instead, a last rewrite gives it. The test compares the configuration with the server's answer. This change writes no page and no text for visitors.

### D5. Only `main` is published, held in three places

1. `git.deploymentEnabled` turns every branch off and `main` on. `*` does not match a name with a slash in minimatch syntax, and `**` does, so both are written.
2. `ignoreCommand` stops any build whose `VERCEL_ENV` is not `production`. When the variable is missing, it stops too: a forgotten setting publishes nothing.
3. The provider credentials exist only for production (D6), so a copy that escaped the first two could not reach the real data.

- **Why three:** the documentation does not say that a pattern matches a branch name with a slash. Task 6.4 proves the first with a real branch.
- **Only the third does not depend on the branch.** The first two are in `vercel.json`, and a branch brings its own copy of that file. A branch that changes both gets published, with no credential: it reaches no real data and sends no e-mail.
- **Rejected:** previews with test credentials. There is no test base (constitution 5.2), and a public copy of the contact form would invite real messages.

### D6. Plan, access and secrets

- **Plan:** Pro. The Hobby plan is for "personal or non-commercial use", may use content to train models unless a setting says no, and the data processing addendum does not name it. The contact form collects personal data (constitution 5.4).
- **GitHub application:** access to this repository only. It asks for write access to its contents, workflows and administration, and a merge is a release. So the protection of `main` (task 18.4 of `ci-pipeline`) lets no application pass, and "Git Fork Protection" stays on. The owner accepts those permissions in task 6.2, knowing them.
- **Secrets:** the owner creates new credentials for each provider, limited to what the site needs, and stores them as write-only values for production only. Render keeps its own until it closes, so closing it revokes nothing that Vercel uses.
- **Agents** never enter the account. `AGENTS.md`, section 8, names Vercel next to Render, and `.claude/settings.json` denies Vercel's API host and its command-line tool.

### D7. The time zone is written in the code

- **Fact:** `TZ` cannot be set on Vercel, and the constitution's project adaptation asks for America/Bogota in the process. The server uses the clock once, for the year at the foot of the e-mails.
- **Choice:** that year is computed with `Intl.DateTimeFormat` and `timeZone: 'America/Bogota'`. The adaptation then says that the code names the time zone wherever a date reaches a person, and that CI keeps `TZ`. The owner approved it on 2026-12-28, because it is a rule. Task 5.3 writes the sentence.
- **Test:** the harness gives the server a fixed instant and UTC. Only the test process's preload does it, and `server.js` has no switch for tests.
- **Rejected:** setting `process.env.TZ` when the server starts. It changes a reserved name of the host, and hides the rule from whoever writes the next date.

### D8. Node.js: the major in the repository, the newest release in CI

- **Choice:** `engines.node` is `26.x`. From the switch on, CI installs the newest release of that major, read from `package.json`.
- **Why:** Vercel changes the minor and the patch by itself. A CI pinned to an exact version would test a version that production no longer runs.
- **Until the switch,** `.nvmrc` holds Render's version, as design D10 of `ci-pipeline` says. Render reads it before `engines`, so this change does not move Render's version. If Render runs another major, CI runs the suites on both until Render closes.
- **Trade-off:** a new release of Node.js can turn CI red with no change of ours. It is the same release that production receives, so the warning is wanted.

### D9. What the changes that come before need to know

- **Memory is not shared:** the host can start several copies of the function, or a new one at any time. A limit of requests that counts in memory does not hold. `secure-airtable-proxy` and `harden-contact-email` use the host's firewall, or accept and record the limit.
- **The visitor's address** arrives in `x-forwarded-for`, which Vercel overwrites. The value of `trust proxy` is decided for this host, with the upgrades of `ci-pipeline` in place.
- **Headers:** the static files do not pass through Express. A security header that the server sets must be in `vercel.json` too, and a test compares both.
- **Time:** the function stops at `maxDuration`, 30 seconds. The time limits of the calls to the providers add up to less.
- **Logs** are kept for one day. They never hold a message or an address.

### D10. A release waits for the check on `main`

- **Choice:** the project names `ci-required` as a Deployment Check. Vercel builds each push to `main`, and gives it the domain only once that check has passed on that commit.
- **Why:** without it a merge goes live while its run is still going. A commit whose message skips the run would go live with no check at all; with this setting it waits.
- **In an emergency** the owner can promote a deployment by hand.

### D11. The names of the site

- **Choice:** the main address is the one without `www`. The canonical address of the eight pages, their Open Graph tags and `sitemap.xml` use it already. `www` redirects to it, in the settings of the domain.
- **The address that Vercel gives to the project** serves the same site, so a search engine could list it twice. A rule of `vercel.json` redirects it to the main one. It comes with the second pull request (task 7.7), because the trial uses that address.
- **Rejected:** `www` as the main name, which Vercel suggests when the domain is added. Every public address of the site would then point to a redirect.

### D12. A limit that protects the site and the bill

- **First barrier:** a rate-limit rule of Vercel's firewall on `/api/`, before the domain moves (task 6.5). The pages cost little to serve; the API starts a function and calls a provider.
- **Second barrier:** a budget with its warnings. It only warns at first, as the owner chose on 2026-12-31 (Open Questions). With the pause an attack turns the site off until the owner resumes it. Without it the site stays up and the bill grows.

## Failure modes

| What fails | What happens |
|---|---|
| The configuration is wrong | The build fails or is skipped, and the last good version stays |
| The system variables are not exposed | `ignoreCommand` stops every build, production included. The owner sees a cancelled deployment and turns the setting on |
| A credential is missing | The API answers its configuration error and calls no provider. The pages work |
| A provider does not answer | As today, plus the function's own limit |
| The function is stopped after one of the two e-mails left | As today when the process ends: the message was sent once and the visitor sees an error. `harden-contact-email` owns repeated sends |
| Vercel is down | The DNS records go back to Render while it exists. Later, the site waits, as it does today with Render |

Two copies of the function running at once share nothing but the providers, so no order between requests is assumed. No Airtable table or field changes.

## Legal and roles

- **Legal:** Vercel receives what a visitor writes in the contact form, on its way to Airtable and EmailJS, and runs in the United States by default. Under Ley 1581 de 2012 that is a transmission to a processor abroad. `legal-compliance` checks the duties and the addendum before the domain moves (task 0.4). `contact-data-consent` names Vercel in its notice. Neither replaces a lawyer.
- **Region:** Washington (`iad1`), the default. No region is in Colombia. Another one is a change of one line if the measurements ask for it.
- **Roles:** no accounts, so nothing changes.

## Risks / Trade-offs

- [The function does not receive the path or the body as the server does] → The trial deployment proves it with no credential, before any DNS change (task 6.3).
- [The published list and the server's list drift apart] → A test compares both on every pull request.
- [The first deployment is a production one] → The project is imported with no provider credential and no domain.
- [Two hosts hold credentials during the switch] → Separate credentials, and Render's are revoked at the end.
- [The mail of the domain stops] → Only the records of the site change. The mail records are copied first and compared after.
- [A bill by surprise, or a site turned off by its own limit] → The rate limit of D12 comes first. The owner chooses what the budget does after it.
- [Visitors see a certificate error at the switch] → The certificate is made and tested before the DNS changes (Migration Plan, step 7).
- [Dependence on one host] → `node server.js` keeps working anywhere, and the tests start it that way.

## Migration Plan

Each step waits for the one before it. The owner takes every step in Vercel, Render, the providers and the DNS.

1. `secure-airtable-proxy` and `harden-contact-email` are released on Render.
2. This change merges. Render serves the site as before, because `node server.js` still listens.
3. The owner creates the Pro account and imports the repository: GitHub application limited to it, system variables exposed, `ci-required` as a Deployment Check, the protection of single deployments left on, no provider credential, no domain, and the budget of D12.
4. The agent compares the project's default domain with the repository: every page and file, a private file, an unknown address, and the API's configuration error (task 6.3). The address of a single deployment asks for a login, so there a private file would look unpublished for the wrong reason.
5. The owner stores the new credentials for production and publishes again, because a deployment keeps the variables that it was made with. Then the owner downloads the CV and sends one contact message.
6. The owner copies the DNS records, lowers their lifetime, and waits for the old one to pass. The copy also shows any `CAA` record that leaves out `letsencrypt.org`, and any old `A` or `AAAA` record.
7. The certificate comes before the switch: the owner adds the domain in Vercel and makes its certificate with the `_acme-challenge` records. The agent asks Vercel for both names with `curl --resolve`, which needs no DNS change, and gets a valid certificate. The date on which Render's certificate expires is written down. Only then does the owner change the records of the site.
8. Render stays for 14 days. The owner then closes it and revokes its credentials.
9. The documents and CI take their final form (task 7).

**Way back:** until step 7, nothing to undo: visitors never left Render. In steps 7 and 8, the DNS records go back. That needs a valid certificate in Render, because browsers that visited the site keep Vercel's HSTS rule for two years. After step 8, Instant Rollback brings back an earlier version, and the owner promotes one again so that new versions go live. An earlier version also brings back its variables: nobody goes back to one from before the last change of a credential.

## Open Questions

None of them changes the approach. The owner answers before the step that needs it.

- Does Render publish the site today, and with which version of Node.js? (step 2, and `ci-pipeline`)
- Who manages the domain's DNS, and does the domain receive mail? (step 6)

**Answered by the owner on 2026-12-31:**

- Render is kept for 14 days (step 8).
- When the budget is spent, Vercel only warns at first, with the rate limit in place. The owner decides again with a month of real numbers (step 3, D12).
- The write permissions of Vercel's GitHub application are accepted, limited to this repository (step 3, D6).
