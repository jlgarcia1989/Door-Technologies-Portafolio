# OpenSpec tasks: mandatory steps

From the Door Technologies Engineering Standard, at the version in the `standard` field of [project-structure.json](../../project-structure.json) (`templates/tasks-mandatory-steps.md`), filled from this project's code and its [constitution](../constitution.md) (project adaptation). The agent executes unit, static, API and automatable UI verification; the owner runs only the genuinely manual checks.

When creating or updating a `tasks.md`, include these steps in this order.

## Step 0: Setup (first step)

- Start from an up-to-date `main` with a clean working tree and green baselines, and create the change's branch before writing its artifacts.
- Copy the template of the review record, `scripts/quality/reviews/review-record.json`, to the change's folder. A pull request that brings only the plan has no red run: it takes the example entries and `noRedRun` out of its record, so the trace check lists its scenarios and does not count them.
- Write a link that leaves the change's folder from the root of the repository (`/docs/…`). The archive moves the folder one level deeper, where a relative link would break, and its pull request may not repair it.
- Work on a branch named after the change: `feat/`, `fix/` or `docs/` plus the change name. `main` is protected (server-side where the plan allows it, otherwise by the local `pre-push` hook); every change reaches it through a pull request, squash-merged once the CI aggregate check is green.
- **Keep the branch on the remote.** Commit each verified block of work, push it, and open or update the pull request without waiting to be asked: at every milestone and at the end of every session. The next point is the exception.
- **A change that repairs an open weakness** keeps its branch out of this repository on GitHub until the owner is ready to finish the release, as "[An urgent release](../infra/README.md#an-urgent-release)" says. Until then its plan, its record and its reports are local commits, and the reviewers read those. This is an exception to constitution C6.2, which [AGENTS.md](../../AGENTS.md), section 8, records.
  - **It is written in a clone of its own, which cannot push here.** The clone lives in `.worktrees/`, which git ignores, and gets the setup of "[After every clone](development-guide.md#after-every-clone)". It is never a worktree, which shares its addresses and its branches with the main checkout: in the clone, `git rev-parse --git-common-dir` has to answer `.git`. `git remote set-url --push origin no-push` takes its push address away, and before the first commit `git remote get-url --push origin` has to print `no-push`. A push would publish the repair, and nobody can take that back. So that address stays as it is, and no push from there writes the address of this repository.
  - **Each verified block also goes to a private repository** (`git push repairs <branch>`), so the work is never on one disk only. The owner creates it, or lets the agent create it, with a README, so that its default branch is not the one of a repair. It is not a fork of this one, its Actions are off, nothing is merged from it, and it never becomes public. Before the first push, the agent reads back from GitHub that it is private, and the owner looks at who else reaches it: its collaborators, and the installed apps that have all the repositories of the account.
  - **It arrives here as one commit.** Once the owner is ready, and the steps of the release that need no run of CI are done ([an urgent release](../infra/README.md#an-urgent-release)), the clone takes today's `main`, and every gate that runs on the machine passes there. Then the main checkout makes a new branch from the same `main`, takes the one of the clone with `git fetch <clone> <branch>` and `git merge --squash FETCH_HEAD`, and commits with a message of its own, because the one that git proposes repeats every earlier message. Before the push, four checks have to pass. `git -C <clone> status --porcelain --ignored` names only what the setup of the clone and the gates make (`node_modules/`, `artifacts/` and the links of `.claude/`), before the gates run there and again before the fetch, and nothing is committed after the gates: they read the folder, and a file that nobody committed, or that git ignores, is there and not in the commit. `git diff --quiet FETCH_HEAD HEAD`: the commit holds the files that the gates read, and no other. `git rev-parse 'HEAD^@'`, which names every parent of the commit, prints one id, the one that `git -C <clone> rev-parse origin/main` prints: it is one commit, on the same `main`. And `git ls-files --cached --ignored --exclude-standard` prints nothing: no file that git ignores came in by force. No check reads the message, so the agent reads it once more. When one of the four fails, nothing is pushed, and the step starts again. The earlier commits are never pushed here, because they still hold what a review took out. So the push sends the commit that the checks read, and never a branch by its name: `git push origin HEAD:refs/heads/<branch>`. A branch of the same name from before can still hold the earlier commits. From then on the work goes on in the main checkout. After the release, the clone and its branch in the private repository are deleted. The temporary private fork that GitHub offers with an advisory is not the place either: the data of a repository may be read from any other one of its network of forks ([GitHub's documentation](https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/working-with-forks/about-permissions-and-visibility-of-forks), read on 2026-12-28).
  - **Its texts do not tell the weakness.** A red run names the right behavior, and what was expected and received, never the request. An open finding uses the words of the table in section 13 of the [base standards](base-standards.md), and its `reason` names the private advisory. A report holds counts and what changed. Where the weakness is and how it can be abused go to the advisory, which only the owner publishes, after the release.
  - **It is a rule on what the public reads.** It never delays what the law asks the owner to tell an authority, or a person who asks about their own data (Ley 1581 de 2012, articles 14, 15 and 17). When the weakness can reach personal data, `legal-compliance` reads it on its first day, and says in private whether there is such a duty and until which day. That term does not wait for the release. The same day, the private plan says what closes the weakness sooner, or why nothing can. No public text says what the answer was.
  - **The dates stay in private:** when it was found, what was decided and when it was closed. They are in the advisory before the clone and its branch are deleted, and `legal-compliance` reads the advisory before the owner publishes it.
- **Merges to `main` happen only with the owner's explicit approval for that pull request,** and only with the CI aggregate green.

## Step 0b: Design review before code

The eight specialists of [ai-specs/agents/](../../ai-specs/agents/) review the plan, `software-architect` first. One whose domain the change does not touch says so, with its reason. Findings are folded into the artifacts before the first test is written. Each review is a line in `design` of the change's `review-record.json` (the standard's `templates/registries/README.md`, section 7).

**Anything visual brings its prototype to this review** (constitution 4.7), saved in the change's folder. The owner approves it together with the plan, and the design names the approved version and its date, because the reviewers never see the chat.

In this project the folder `prototype/` of the change keeps pictures of the approved version, one for each screen and width, and the design names the commit that holds them. The page that the owner tries stays on the machine, in `artifacts/`, which git ignores: while the site serves the repository's root, an HTML page in the folder of a change would open as one more page of the site. The texts of a prototype are those that the pages of this repository hold, or those that the change proposes. Everything else in it is invented, in words that show it (such as "Empresa de ejemplo"), above all what the site reads from the base and what a visitor writes. It calls no route of the site. A legal text that no lawyer has approved is only in the page that stays on the machine, and says there that it is a draft: in the pictures, a block of the same size says that the legal text goes there.

**The proposal says whether the release is a major version,** and the owner answers with the approval of the plan. The eight specialists audit the whole product before one, so at the go/no-go it is late to ask ([the release itself](../infra/README.md#the-release-itself)).

**Then the owner approves the plan** (proposal, specs, design, tasks), with those findings already folded in. Record the date and how it was given, in `tasks.md`.

A plan that changes later goes back to the specialists whose domain the new part touches, before its code.

## Implementation steps

- Red tests first, each tagged with the scenario key it proves: `// spec: <capability>/<requirement>/<scenario>` on the line before a `node:test` test, and `@spec:<key>` on a Gherkin scenario. Record each red run in `redRuns` of the review record: the scenario (or, for code that no scenario covers, such as a script, its path in `code`), the test, the command and the failure. A change that adds no behavior leaves the list empty and says why in `noRedRun`.
- Every scenario that the change adds or modifies has its tagged test, or its registered manual case when only a person can check it. The trace floor excuses none.
- Then the implementation, one small task at a time, each turned green.

## Step N: Review and update existing tests

Find every existing test the change affects (grep for the touched symbols and their consumers) and update it. A test that forces a state the real code never produces is not allowed.

## Step N+1: Full suites and data state

1. **No real data:** tests replace Airtable and EmailJS at the HTTP boundary and never call either service ([AGENTS.md](../../AGENTS.md), section 8). There is no database state to capture or restore; a test that needs one is a defect.
2. **Run every relevant suite,** not only the touched files: the `node:test` suites and the Playwright end-to-end suite, with the commands in the [development guide](development-guide.md). One heavy suite at a time, and no headless browser in parallel with anything else. While the project has no suite, record that fact instead of a count.
3. **Report:** commands, counts and status (in the change folder, `reports/YYYY-MM-DD-step-N+1-tests-and-data.md`, or in the pull request).

## Step N+1b: Static quality gates (the agent executes them)

1. Linters at 0 errors and 0 warnings, and the static security analyzer at 0 findings, on every touched file (constitution C3.5). The analyzer comes with `static-security-analysis`, or with the change that connects SonarQube Cloud if the owner takes the gate from its security rules; until then it is reported as missing, and the `application-security` audit of Step N+5 holds it.
2. Framework doctors: none applies to this stack (Vanilla JS modules and Express).
3. This project has no build step. The cognitive-complexity and other lint tools (Biome's cognitive-complexity rule, ESLint's core `complexity` and eslint-plugin-regexp) come with `lint-and-complexity-gates`, and the analyzer licence check (`node scripts/quality/licences/check-licences.mjs`) with `analyzer-licence-check`. Until each lands, its gate is reported as missing, and the audits of Step N+5 check by hand, in every file the change touches: every function against a cognitive complexity of 15, every regular expression for super-linear backtracking, and each item that the standard's `stack-profiles.md`, section 10.1, gives the licence check. Never Sonar's downloadable analyzers, SonarQube for IDE included (the standard's `stack-profiles.md`, section 10.1): agents read editor diagnostics only in a folder where the development guide records that SonarQube for IDE is off ([development guide](development-guide.md#sonars-analyzers)). SonarQube Cloud's gate and rule check on the pull request too, for the parts in its scope, unless the owner's dated exception sets a weekly cadence (the standard's `stack-profiles.md`, section 10.3, steps 7 and 12). Under a weekly cadence, or until the product has the rule check, the reviewer checks the gates that only the cloud measures in every file the change touches, pre-existing findings included. No part of this project is in SonarQube Cloud's scope yet ([development guide](development-guide.md#project-structure), gap table).
4. Secret scan of the whole diff: CI's step "No secret in the files or the history" reads the final files and every commit, merges included ([infrastructure notes](../infra/README.md#continuous-integration)). Dependency audit: `npm run audit:gate`. A finding is fixed, or it gets its own change (constitution 2.7).
5. Cognitive complexity at or under 15, coverage gates (ratchet and diff), trace check, and the structure check with the link script's check mode (the standard's `project-structure.md`, section 10). Until the change `structure-check` adds the structure check, its absence is reported as a gap ([development guide](development-guide.md#project-structure)), and `bash scripts/link-agent-artifacts.sh --check` still runs.
6. Engineering standard: clean code, SOLID, one canonical implementation per rule; decisions researched in official documentation, library source or measurements.

A gate whose tool is not installed yet (see the development guide) is reported as missing, never as passed.

## Step N+2: Endpoint verification (the agent executes it)

1. The HTTP suite is the endpoint check. Its harness starts the local server on its own port, with a test double for Airtable and EmailJS ([development guide](development-guide.md#the-http-suite-and-its-harness)). Never start the server in another way, and never with the real credentials of `.env`: Airtable is the production database and EmailJS delivers to real people.
2. Cover **every branch** of the changed behavior (success, each refusal, each role) with a test, not one example. The test double gives the provider's answer that each branch needs.
3. Run the suite, and record the command, its counts, and each request with its response. The harness lists them in `artifacts/http/`, with the length and SHA-256 of each body and never the body, because the repository is public.

## Step N+3: UI verification

**Classify every check first.** Each UI task names its class and its tool.

- **Genuinely manual** (the owner, in one joint session grouped by page): how the pages look and feel on the owner's own phone, screen-reader speech, and a visual check of the generated CV PDF.
- **Assisted:** a setting that exists only in a provider's web console. The agent opens a visible browser window and does the work of an approved plan; the owner signs in and does every step that involves a secret, the terms, a declaration in the company's name or payment data (the standard's `configuration.md`, section 16). In this project only the consoles that [AGENTS.md](../../AGENTS.md), section 8, opens take such a session, each one with its own approved plan. In every other console the owner changes the setting, and the agent guides.
- **Automatable:** everything else, run by the agent with Playwright against the local server with the test doubles (desktop and responsive viewports, with `@axe-core/playwright` for accessibility), or with curl against the same server.
- **Split** a task that mixes both; each part follows its class.

**The agent** runs each automatable flow, writes the automated test tagged with its scenario, confirms the right service calls from the test doubles' records, diagnoses failures from logs and code before changing anything, and ticks the task with the evidence.

**The owner** runs the genuinely manual checks in the joint session, after the reviews of Step N+5 and their fixes, so the owner tests reviewed code; the task stays open until the owner confirms. The agent starts the local server with the test doubles, only when the pre-build pillars of the standard's `methodology.md`, section 9 (all except the audit of the whole product), are green on that commit, and records what was confirmed. The agent never operates a physical device outside a session the owner starts.

## Step N+4: Documentation

- API changes in `docs/reference/api-spec.yml`; data changes (Airtable tables and fields) in `docs/reference/data-model.md`.
- Standards, infrastructure (`docs/infra/` plus its index) and user-facing help affected by the change.
- Every setting changed in a provider's web console, with its old and new value and how to undo it (the standard's `configuration.md`, section 16).

## Step N+5: Reviews of the diff

All of them are mandatory in every change, whatever its size (constitution 3.9). They start when the agent's own steps above are done, so they read a finished diff. The owner's joint session comes after them. What that session finds is fixed and read again.

1. **The author** reads the whole diff, line by line, against the artifacts.
2. **Independent code review:** somebody who did not write the change reads the whole diff, line by line, tests included. A fresh agent session or a person, never a fork of the author's session. What the author and this reviewer find is fixed before the audit starts, so the specialists read a diff that is not about to change.
   - The skill `adversarial-review`, or the review of the agent tool, serves. It gets the artifacts and the diff, and never the author's conclusions.
   - The skill's words are written in the scale of the record: a Blocker is `critical` and a Major is `high`. A Minor is `medium` or `low`, as the reviewer says.
3. **The eight specialists** audit the diff, each for its own domain. `software-architect`, `application-security` and `devops-infrastructure` always read it in a session of their own. Of the other five, those whose domain looks untouched may share one fresh session that answers for each one with its reason. `legal-compliance` also says what the lawyer's dossier needs.
4. **Findings are fixed in the same pass,** with the red test first and the full suites again. The code reviewer reads the fixes, and so does each specialist whose domain a fix touches. A finding stays open only when it is blocked or belongs to another capability, with its own change created.
5. **The record is completed last.** After a joint session, the owner's signed results are committed first, and the code reviewer and `qa-test-architect` read them. Then one line per review, written after it took place, and the fingerprint of the final commit (`node scripts/quality/reviews/check-reviews.mjs --fingerprint`). Then `node scripts/quality/reviews/check-reviews.mjs` passes. On a stacked branch, both commands take `--base origin/<parent branch>`, after `git fetch origin`. Push the record together with the last fixes: each push runs the suites again. The pull request says how many readings the reviews took, and how many of them changed something ([before a release](../infra/README.md#before-a-release), point 8).
6. **The last look.** The fingerprint does not cover the record, `tasks.md` and `reports/`. After the last review the author reads the three once more: no capture, no secret, no personal data, and nothing on how an open weakness can be abused.

## Step N+6: Archive readiness

- Every task ticked with evidence; the release-scope entry current.
- A change of the Airtable base that the release needs, such as a new field: the design holds a table of what changes, and `database-administrator` reads it in the design review, and again on the final commit after the last review of the diff. The owner makes the change by hand, after the go and a verified export and **before the merge**, because here the merge deploys. The version in service has to tolerate it, and what it does not tolerate takes two releases ([before a release](../infra/README.md#before-a-release)).
- A script that writes to the real Airtable base: before it runs there, `database-administrator` reads the final script, from the merged commit. The runbook in `docs/infra/`, which the change brought, holds the procedure and the way back. That reading, the verified export, the data check and the owner's approval for that run go in the change's `reports/`, which the pull request that archives it brings, or in the release report when it was archived before (constitution 5.1 and 6.8). The reports hold no personal data.
- After the merge: archive the change (removing its release-scope entry), then run `openspec validate --specs --strict` (in CI, where the project has that step; until then locally, as the development guide records).
