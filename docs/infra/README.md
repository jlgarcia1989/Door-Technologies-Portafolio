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
| `changes` | Its first guards: the secret scan (gitleaks) and the lint of the workflow (actionlint). Then the tests of `scripts/ci/`, and the selection of the jobs that the change needs. Then the structure check and the analyzer licence check, which only warn until the changes `structure-check` and `analyzer-licence-check` add them. Last, "Mandatory reviews": the tests of the review check, and the check itself | Always |
| `landing` | The audit gate, the comparison of the lockfile with npm's registry, the installation of the production packages, and the suites with coverage | When the change touches anything but documents, specifications and agent files. Always on a run by hand |
| `ci-required` | Fails when a job or a guard failed, and when the job `landing` ran without being selected or was selected and did not run. Then it tests the gates, and runs the coverage check, the trace check, the link check and `openspec validate --all --strict`. Its last step reads the result of "Mandatory reviews" | Always |

- **Permissions:** none by default. Each job can read the repository, and `changes` can also read pull requests and runs. No job has a secret, and none can write.
- **What it uses:** four actions of GitHub, each pinned to a commit, and gitleaks and actionlint, each pinned to a version and a SHA-256. The owner approved the six on 2026-12-24.
- **The check that decides a merge** is `ci-required`. Only a run of a pull request that targets `main`, or of a push to `main`, has a check of that name. In the run of a stacked pull request, or in a run by hand, it is called `ci-required (informational)`.
  - A pull request that changes its target gets no new run. Push to it, or close it and open it again, and the run that starts gives the check.
- **"Mandatory reviews"** says which review of the change is missing ([the review record](../standards/development-guide.md#the-review-record)). A draft stays red on it until its record is complete. Every other gate reports first, so a missing review hides no other problem. It compares a pull request with the branch that it targets, from the base that the selection of the jobs found, so a stacked one is read against its parent. A push to `main` passes at once, because its files are already there.
- **The secret scan** reads the final files, and then the whole history. gitleaks judges each piece of each commit alone, so a name and its value that arrive in two commits are together only in the file. Of each merge it reads what it changed against its first parent, so a line that somebody writes while resolving a conflict is read before the squash. It reads a file that only gets another name as a new one, because gitleaks skips some files by their name.
  - An accepted line that is still in a file shows again in the scan of the files, and in each merge that brings it, under the commit of that merge. So `.gitleaksignore` accepts it as `file:rule:line`, without a commit. Such an entry accepts whatever is on that line, so `ignored-lines.test.mjs`, beside it, fails when the line holds anything but the id of the Airtable base. Whoever moves the line writes its new number. When a commit of the history adds the line at its old one, the old entry stays, and takes the id of that commit as the step prints it.
- **A push to `main`** runs no suite when the files are those that the merged pull request already proved. The job `changes` prints the reason in either case.
- **After a network error,** "Re-run failed jobs" repeats a failed job. A failed guard needs "Re-run all jobs", because its job stays green and keeps the result. The message of `ci-required` says which step failed.
- **The coverage report** of each run is kept for seven days, as the artifact `coverage-landing`.
- **Node.js:** `NODE_VERSION`, in the workflow, until the owner states the version that production runs. Then `.nvmrc` holds it for both.

### Dependabot

[dependabot.yml](../../.github/dependabot.yml) opens at most two pull requests each month: one for the GitHub actions, and one for npm's minor and patch updates. It takes no version younger than five days, and no major version. It reads its configuration from `main` only.

- Nobody else commits, amends or merges on its branches, and nobody uses GitHub's "Update branch" there: the review check accepts its pull request without a record only while the bot wrote every commit. The comment `@dependabot rebase` brings the branch up to date, and `@dependabot recreate` makes it again when somebody already did.
- When the first of the two merges, the second one is out of date and needs that comment.
- Its code review is a comment on the pull request, which names the commit that was read. The reviewer looks for the mark `Verified` on every commit, and at the licences (the next point). The owner looks for that comment before the merge, and merges only while its commit is the head of the pull request. A rebase of the bot replaces the commit: the reviewer then reads what changed, and writes it with the new one.
- **The licences.** No tool of this project shows one that changed. For npm, `git diff -U0 origin/main...origin/<branch> -- package-lock.json | grep -E '^[+-] *"license"'` prints each licence that changed, went away or came with a new package. It prints nothing for a new package that declares none, so the reviewer looks for that line in each package that the lockfile check shows as new. For an action, the reviewer compares its licence file at the old commit and at the new one. `legal-compliance` is called when a licence changed or went away, and when a new package brings none, or one that the lockfile did not hold.
- When its update closes an advisory of the audit baseline, the entry has to go too. A change of its own, with its record, brings the update and takes the entry out, and the bot's pull request is closed.
- Its security updates, once the owner turns them on, come at any time, in one pull request for all the packages of npm that have an alert. They skip the five days, and they can bring a major version. A pull request with a major is not merged as it is: the major is planned as its own change.
- The packages of the audit baseline have alerts too, so the first of those pull requests brings them. The change `fix-cv-generation` decides about them, and the pull request waits for it.

### The monthly review

Whoever reviews Dependabot's pull requests also looks at what Dependabot does not see:

1. the open Dependabot alerts of the repository;
2. new releases of gitleaks and of actionlint. A new version is a change to the workflow: its version, its address and its SHA-256, with the licence read again;
3. the security advisories of the four actions, in their repositories. GitHub gives no alert for an action that is pinned to a commit, and Dependabot leaves out a fix that comes only in a new major;
4. the packages that the OpenSpec CLI brings. In a new folder outside the repository, with a `package.json` that asks for the pinned CLI: `npm install --package-lock-only --ignore-scripts --before=2026-12-20`, then `npm audit`. A finding with a fix moves the date of `--before` in the workflow, or the pin of the CLI. GitHub's advisory database gives the advisories of Playwright, which is on the machine too, without installing anything: `/advisories?ecosystem=npm&affects=playwright@1.66.1,playwright-core@1.66.1`;
5. the advisories of the libraries that the pages load from a CDN, in GitHub's advisory database: html2pdf.js 0.10.1, with the jsPDF 2.3.1, the DOMPurify 2.3.0 and the html2canvas inside it, and version 3 of the EmailJS SDK. `npm audit` and Dependabot see neither. On 2026-12-28 html2pdf.js has one, [GHSA-w8x4-x68c-m6fc](https://github.com/advisories/GHSA-w8x4-x68c-m6fc), about a source that is a text. The CV button gives it an element of the page, so the advisory does not reach the site. The jsPDF and the DOMPurify inside it have 12 and 26 advisories, some of them critical, and a review of that day found no way from this site to any of them. `fix-cv-generation` moves to a version with the fix, and `harden-contact-email` takes the SDK away;
6. the export of each release whose last day has passed ([before a release](#before-a-release)): the owner says that both copies are deleted, and that the private note holds the date;
7. once, after the first monthly run: Dependabot's log for `/.github/actions/*`, a folder that does not exist yet.

### Settings of the repository

They wait for the owner's answers (pull request #3, question 4). Once `ci-required` has run on `main`, the agent makes it a required check there through GitHub's API, as the owner decided on 2026-12-22, with the options that the owner approves. The owner changes the rest.

- For the required check:
  - "Require branches to be up to date before merging", so that it has judged the files that the merge gives;
  - "Do not allow bypassing the above settings", because an administrator can bypass the protection otherwise.
- Dependabot alerts, and Dependabot security updates.
- Done on 2026-12-31, with the owner's approval: the ruleset "Protect main" blocks force pushes to `main` and its deletion, and nobody can bypass it (read back through GitHub's API).
- A wider ruleset, that blocks force pushes on every branch except `dependabot/**`, whose bot rebases with one. The other branches stay deletable, because GitHub deletes a branch here once it is merged.
- Secret scanning with push protection is on already (read through GitHub's API on 2026-12-28).
- An approval before the workflow of an outside contributor runs.

### Before a release

The merge to `main` is the release here, so each one has its own go/no-go in its pull request (constitution C6.7). The agent lists every point below with its evidence. The owner's approval of that merge, by its number, is the go. A no-go names the point that failed.

1. **The gates are green** on the commit that merges, in the check `ci-required` of a run against `main`.
2. **What no tool checks yet** is written as missing, with the change that brings it ([gap table](../standards/development-guide.md#project-structure)).
3. **No open defect is critical or high.** The agent counts them from four places:
   - the review records, archived ones included: `git grep -A 1 '"finding":' -- '*review-record.json'` prints each finding that a change left open, with its severity;
   - the known findings of every definition in [ai-specs/agents/](../../ai-specs/agents/);
   - what is still open from the audit of the whole product: `artifacts/.audit/open-findings.md`, in the owner's working copy. It has one line for each open defect, with the ids of its findings, its severity and the change that closes it. When that change is in production and its checks are written, the agent moves the line to the closed ones, with the date and the pull request. Only the open ones count;
   - the project's private security advisories on GitHub.

   Otherwise the release waits, or the owner signs a dated waiver for each one, with its risk, the change that closes it ([constitution](../constitution.md), Article 8) and the last day on which it holds. It ends before that day when its change reaches production. It also ends when the severity of its finding goes up, or when another change makes its risk greater, because the owner signed a smaller one. Each go/no-go reads the four places again, and asks for a signature only where no waiver holds. When the finding is public, the pull request holds the waiver, which never says how the finding can be abused, and the next ones name that pull request. When it is private, the waiver is written where the finding is kept. A waiver of a duty that the law gives the owner is written in `artifacts/.audit/` also when its finding is public. It names the pull request of the one release that it lets out. The merges that change nothing of the site need no other one until the next release that changes it, which asks for a new signature. It says that it does not lift the duty, and `legal-compliance` reads it before the owner signs it. The pull request, and the file of a public release, say the same in every release, with such a waiver or without one: "The four places were read on <date>, and what this release needs is written in them." They give no list of ids and no count.
4. **A licensed lawyer approved every legal text** that the product shows, or a waiver of the owner names the text. The pull request names the text, its version and the date of the approval, and never the lawyer. A text that the law asks for and the product does not show is an open defect, and counts in the point above.
5. **What the base needs is known.** The report of `database-administrator` on the diff says whether the release needs an export of the Airtable base, or a change of it.
   - **An export comes first** when the release changes what the site writes in Airtable, or needs a change of the base. The other releases go without one, by an exception of the owner ([AGENTS.md](../../AGENTS.md), section 8).
   - **The owner makes it and checks it,** because no agent opens the base. It holds one file for each table, from a view that hides no record and no field, and the files that the records carry when that file leaves them out. Each file has as many records as its table. The number at the foot of a view counts only what that view shows, so the owner looks first that it has no filter and no hidden field. The SHA-256 of each file is written beside it. When the release does not touch the table of the messages, neither its fields nor what the site writes there, that one stays out, by the same exception, so that no copy of them is made without need: the owner only counts its records.
   - **It lives in two places that the owner chooses, and in no repository,** a private one included, because git keeps what is deleted. What harms one of them, such as a theft or a broken disk, does not harm the other, and the second one opens only for its own step. Both copies are encrypted, and the key is kept apart from them. That protects a place only while it is closed: open, every program of that machine can read it, an agent too. So no agent runs from the first download until both are closed and the plain files are deleted. No plain file stays, not even in the recycle bin. Those that the browser downloads for the export are deleted once both copies were opened and their SHA-256 compared. Those that come out of a copy later, and each table that is downloaded again to compare it, are deleted when that work ends. A place that another company keeps receives the visitors' data, so `legal-compliance` reads its contract first. No file of this repository names the places. Until the owner says that both exist, and whether another company keeps one of them ([open questions](../standards/development-guide.md#open-questions)), no release that needs an export goes out.
   - **It has a last day:** at most thirty days after the day on which it was made, and never before the second round of checks. When a release does not go out, or is not merged by the last day of its export, the owner first brings back by hand what the change took out of the base, and what the data check found missing, and then compares again: each difference that is left is one that the owner knows. Only then is the export deleted, on that same day. A release that still goes out makes a new one. The pull request says that the export exists and until which day the owner keeps it, and never what it holds. The owner deletes both copies, and writes the date in a private note with the number of records and the SHA-256 of each file. The note stays, and the monthly review asks for it.
   - **A person who asks to be deleted** goes from it on the same day as from the base, and always within the term of the law (Ley 1581 de 2012, article 15). The owner writes the new number of records, also of a table that was only counted, and the new SHA-256.
   - **What the law obliges the owner to keep** follows the term of that obligation, and not the two points above (Decreto 1074 de 2015, article 2.2.2.25.2.8). It is kept apart from the exports, and a lawyer says until when. No public text says whether there is one.
   - **It is not the backup of the base.** Nothing proves yet that an export can be brought back. The change `backup-and-restore` brings the procedure and that proof, before the first release that needs an export ([gap table](../standards/development-guide.md#project-structure)).
   - **A change of the base,** such as a new field, is made by the owner, by hand, before the merge, because here the merge deploys. The version in service has to tolerate it. What it does not tolerate, such as a field that goes out or gets another name, takes two releases: the new one comes in beside the old one, and the old one goes out when no deploy that the owner could go back to uses it. The design of the change holds a table: what changes, its name letter by letter, its type, its value today or "not seen yet", and its way back.
6. **The way back is known.** The owner reads in Render which deploy is live, and that "Rollback" can put it back. The pull request holds its commit. When the release changes the site, the owner also notes the errors that its log already repeats, and downloads one CV from a page that was just loaded, and looks at it, so that a new fault can be told apart from an old one. When its six parts came out empty, that CV compares nothing, because an error of the provider does that with good data: the owner takes another one, and the release waits for one with text, unless it is urgent or repairs that fault. The note and that CV stay with the owner. When the first of [the two limits](#when-a-release-has-a-fault) names the change, or a credential or `AIRTABLE_BASE_ID` changes with it, that deploy is no way back: the pull request says so, and says what the owner does instead. A change of the base, such as a new field, leaves that way back open: the live version tolerates it, and `database-administrator` says whether it runs on the base of that day. The plan of a change that repairs another weakness says whether the first limit has to name it too. It does when the old version in service does more harm than the fault, now that everybody can read what the repair changed. `cleanup-unused-files` is not named: a site that lacks a page or a style does more harm than what would come back. That holds until the owner changes the public key of EmailJS, a step of that change: from then on, the site goes back no further than its release.
7. **The proof of a delivery,** when the release touches the contact form, its two routes or their variables. No check sends a message, and the page says that all went well when only the e-mail left. So the pull request says that the owner proves a delivery, or that the release goes out without that proof. The proof is one message that the owner sends from the page, with invented data and an e-mail address of their own, so that nobody else receives one. All that the form sends has to arrive: the row in the table, the notification, and the confirmation at that address while the site sends one. The owner deletes that row afterwards, and sees that the table has one record less. Only the owner sends the message, and deletes its row without an export before it, by an exception of [AGENTS.md](../../AGENTS.md), section 8. A change of those variables in the host, such as a new key, has no go/no-go. So once a deploy that took the new value is live, the owner makes [the check of a finished release](#when-a-release-is-finished) once, and proves a delivery in the same way. After a change of `AIRTABLE_BASE_ID`, the row has to be in the new base, because the one that the site left can have a table of the same name.
8. **What the change taught** ([constitution](../constitution.md), Article 9): a defect that a gate let through, a rule that cost more than it caught, and how many readings the reviews took, with how many of them changed something. When there is nothing to tell, the pull request says so.

### The release itself

A step that fails stops the release. No other change merges before the second round of step 7 is written, except the one that repairs this release.

| Step | Who |
|---|---|
| 1. The go: approve the merge, by its number | The owner |
| 2. When the release needs an export: make it and check it | The owner |
| 3. When it needs a change of the base: read its table again on the final commit, and then make the change. After it, the names and the types are those of that table. Each table of the base, also one whose file stays out, has at least the records that were counted before. And between its export and each table that the change touched there are only differences that the owner knows (the comparison of `backup-and-restore` shows them) | `database-administrator` reads. The owner makes the change and checks it |
| 4. Merge the pull request, once it says that steps 2 and 3 are done | The owner |
| 5. Put the tag `release-<year>-<month>-<day>-pr<number>` on the commit of the merge. The number keeps two releases of one day apart | The agent |
| 6. Wait for the deploy, or start it when automatic deploys are off | The owner, in Render |
| 7. Make [the check of a finished release](#when-a-release-is-finished) when the deploy is live, and again one hour later. Each time, look also for new errors in Render's log, with the note of those that it already repeated before the go | The owner |
| 8. Write the result of both rounds, with their hours, in a comment of the pull request. It says whether the log has a new error, and copies no line of it | The agent, with the owner's words |

- **What orders the way back:** a page does not load, opens another one, or comes without its content, its styles, its header or its footer; in a narrow window, the button of the menu does not show the links, or the one that is tried does not open its page; on a computer, the CV does not download, or comes out of a page that was just loaded with an empty part, or an `undefined`, that the one from before the go did not have, and when all six are empty, a second one says the same; the empty form does not show its errors; or the log repeats an error that is not in the owner's note. The owner decides it, and follows [When a release has a fault](#when-a-release-has-a-fault). None of these signs proves that a message arrives: the log tells only about one that a visitor sent and a provider refused.
- **A merge that changes nothing of the site** owes only the first point of that check, and no second round: the live deploy is the one of its commit. It changes no page, nothing in `components/`, `js/`, `css/` or `assets/`, neither `robots.txt` nor `sitemap.xml`, neither `package.json` nor `package-lock.json`, not the server, and not `.nvmrc`, from which Render can take the version of Node.js.
- **The site has no health check yet.** An address that does not exist answers with the home page, so only the pages themselves say that the site works. The change `harden-web-server` adds one.
- **The report.** For most releases, the pull request and its comment are the report. A major version, which the owner names, and the first deployment of a new app are public releases (constitution C3.9). The proposal of each change says whether its release is one, and the owner answers with the approval of the plan. The numbers in `package.json` and `CHANGELOG.md` do not decide it: no rule moves them. The eight specialists audit the whole product again before a public release, and it has a file, `docs/infra/releases/<date>.md`. The agent writes that file before the go/no-go. The result of the release goes in the comment, and the next change with a review record takes it into the file, because the pull request of an archive may not touch `docs/`. The file holds the commit, each gate with its evidence, one line of the audit for each specialist, the waivers that may be public with the sentence of point 3 above, the reviews that are still missing, the declared gaps, and the lessons. The lines of the audit leave out how many findings there were until the changes that close them are in production, by an exception of the owner ([AGENTS.md](../../AGENTS.md), section 8).

### When a release is finished

A merge to `main` does not finish a release. Render builds it first, and when a build or a start fails, the version before it stays in service ([Render's documentation](https://render.com/docs/deploys), read on 2026-12-28). Nothing in this repository shows that. After a merge that changes the site, the owner checks four things:

1. On the Deploys page of the service in Render, the live deploy is the one of the merge's commit. If none started, "Manual Deploy" and then "Deploy latest commit" start it.
2. The site shows what the release changed, as its pull request says. And each page of the menu opens by its link, and shows its own heading and its content, with its styles, between its header and its footer. A page that is gone gives no error, because the server answers with the home page. A header or a footer that is gone gives none either: the home page appears in its place. When one of the two answers with an error, the page opens without it, and only the browser's console says so. Then make the window narrower, to 968 px or less, and at least 533 px high, or take a phone and hold it upright: the links are behind a button, which shows them, and one of them opens its page. Three of the eight pages have no other link there. With the phone on its side, the last links are out of reach: that is a known fault, and no sign ([frontend standards](../standards/frontend-standards.md), section 10).
3. The CV downloads, and each of its six parts has text: the name, the role, the summary and the data under "Contacto"; "Trayectoria Profesional"; "Formación"; "Proyectos Estratégicos"; "Laboratorio de Metodologías"; and "Stack Técnico".
   - No part has an `undefined`, the word that the page writes in place of most fields that are missing. What was already empty while other parts had text, or already said `undefined`, in the CV that the owner downloaded before the go is a fault of the data, and no sign.
   - This needs a computer, with a window wider than 968 px and without zoom: below that width the button of the CV is hidden.
   - Every CV of these checks stays with the owner, because it holds personal data: none goes to the pull request, and no agent asks for one. The result says only which part was empty or had an `undefined`.
   - The page fills the parts in that order, so a fault half way leaves the last ones empty. The headings and the block "Perfil Senior" are fixed text, and prove nothing.
   - When all six parts come out empty, an error of the provider can be the cause, and not the release. Load the page again a minute later and take another CV: that one decides.
   - The page is loaded again before each CV: the second one of the same page can come out empty although everything works. An empty page at the end is a known fault too, and no sign ([frontend standards](../standards/frontend-standards.md), section 10).
4. On the contact page, the fields are empty, and then "Enviar" shows the error of each one. The page checks the fields before it sends anything, so no message goes out. If the browser filled a field by itself, empty it first.

### An urgent release

For a fault or a weakness that cannot wait for the queue:

1. The branch starts from `main` and holds the repair only. Its pull request does not say how an open weakness can be abused ([base standards](../standards/base-standards.md), section 13). The branch of a weakness reaches this repository only when the owner is ready to finish the release: its difference shows what it repairs, and until the deploy the version before it is still in service. Until then it is written in a clone that cannot push here, with a copy in a private repository, and it arrives here as one commit ([mandatory steps](../standards/openspec-tasks-mandatory-steps.md), Step 0). The export, the change of the base and the reading of the live deploy come before that push, because from then until the deploy everybody can read what the branch repairs. What the law asks the owner to tell an authority or a person does not wait for the release (the same step).
2. No gate is skipped. The owner approves the plan, and later the merge by its number.
3. It ends with the check above.
4. The open branches take `main` after it, in the order of the stack.
5. The repair is a change like any other, with its folder and its review record. When a review cannot wait, only the owner waives it, by its name and in writing, and the record says so.

### When a release has a fault

Two limits on going back come first:

- **Never to a deploy that is older than `secure-airtable-proxy` or than `harden-contact-email`,** once each one is released. It brings back the finding that the change closed. When one of these two has a fault, the owner ends its credential at the provider instead: in Airtable, the server's token, for the data of the CV and the messages of the form; in EmailJS, the public key, for the e-mail. That reaches every version in service and needs no deploy, which taking the variable out of the host does. The owner then proves that the credential no longer works. For Airtable, one address of the CV's data has to answer an error twice, a minute apart; for EmailJS, the form has to give its error. A CV without its data proves nothing, because it can come out empty with a credential that works. The pages go on, the routes of that provider answer an error, and step 2 follows. The repair needs a new credential in the host.
- **Never to a deploy that is older than the last change of a credential or of the base.** It comes back with its old variables. With a revoked value, the CV and the form fail. With an old `AIRTABLE_BASE_ID`, nothing may fail: when the token opens both bases, the site reads and writes in the one that it left. "Manual Deploy" and then "Deploy a specific commit" build the good version again with the variables of today.

**The base does not go back with the site.** No export is brought back over it, because that loses what was written since. When the release brought a change of the base, `database-administrator` says first whether the deploy that would come back runs on the base of today. The owner repairs a record that the bad version wrote wrong, with a verified export first. While the server has no valid token, no message is stored and the form does not say so: the e-mail of each one is its only copy, and the owner adds those rows after the repair.

Then:

1. **The site first.** In Render, the owner opens the Deploys page of the service and uses "Rollback" on the last good deploy. Render puts that build back without making it again, with the environment variables of that deploy, and turns automatic deploys off ([Render's documentation](https://render.com/docs/rollbacks), read on 2026-12-28). It keeps the live build and the last 5, 15 or 30, by plan, and those of a free service for seven days.
2. **Then a repair.** A new change repairs the fault and passes every gate. Nothing else merges before it, because `main` still holds the fault.
3. **A revert is the second choice,** because its pull request can stay red, or wait for a check that never arrives:
   - the coverage check fails when the reverted change had raised a floor. The revert then lowers the floor to what the suites measure, so that only its own runs are red;
   - the coverage check also fails on every changed line of browser code, because no suite measures that code yet. A repair of a page stays red for the same reason;
   - the audit gate fails when a package with an advisory comes back. A dated waiver in `audit-baseline.json`, approved by the owner, makes it pass;
   - no run starts at all when the revert takes the workflow away, as the one of `ci-pipeline` does;
   - "Mandatory reviews" fails on every pull request that GitHub's button "Revert" makes, because it brings no record. A revert is a change too, with its folder and its record. When the change that it undoes is not archived yet, the same pull request takes out the folder of that change and its entry of the release scope. A change that the first limit names is not reverted: a new change repairs its fault.
4. **For a revert or a repair that stays red,** the owner signs a waiver for each red gate, in the pull request ([constitution](../constitution.md), Article 8). Then the owner takes the required check off `main` for that merge, and sets it again after it. An agent does neither.
5. **Last, the repair reaches the site.** Automatic deploys are off since step 1, so the merge publishes nothing by itself. The owner starts the deploy ("Manual Deploy", then "Deploy latest commit"), makes the check of a finished release, and turns automatic deploys on again, in Render's settings.

## Reviewing a pull request

A change under `scripts/quality/reviews/`, or to the [workflow](../../.github/workflows/ci.yml), changes the gate that judges every pull request, its own included. The code reviewer, `qa-test-architect` and `devops-infrastructure` read it line by line.

GitHub shows the changes of some files closed, with only their name, because it takes them for generated ones:

- `package-lock.json`. The command in "[Dependabot](#dependabot)" shows the licences that changed in it, with the branch of the pull request;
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

This index is the only document so far. Each new infrastructure document is listed here when it is added:

- `releases/<date>.md`, the report of a public release;
- one file for each provider whose console an assisted browser session changed ([AGENTS.md](../../AGENTS.md), section 8), with what is needed to set it up again.
