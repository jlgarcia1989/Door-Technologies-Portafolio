# Proposal

## Why

The project follows version 1.3.1 of the Door Technologies Engineering Standard. Version 1.4.0 (tag `v1.4.0`, commit `3109e57`) was released on 2026-12-28, and the owner asked for it the same day: "Revisa en github el estandar porque se actualizo para que lo apliques a tu trabajo". Article 9 makes the move a reviewed change.

It is a minor version: it adds rules, makes others stricter, and loosens none. It records two decisions of the owner:

- **Every review is mandatory, in every change** (constitution 3.9):
  - the eight specialists review the design before the first test, and audit the diff at the end;
  - somebody who did not write the change reads its code;
  - every scenario has its test, seen failing first (3.2, 3.3);
  - a record in the change's folder holds all of it, and CI fails while a line is missing.
- **Playwright on every machine** (5.9). Some settings exist only in a provider's web console. There the agent can work in a visible browser window, under a plan that the owner approved. The owner signs in, and does every step with a secret.

It comes now because every change of the queue starts after it, so each one is delivered under these rules from its first review.

## What changes

- **The specialists** (`ai-specs/agents/`): the eight definitions take the section on the mandatory review and one scale of severities, and four stop sending a long report to a public folder. Each one answers a small known question, its smoke task (design D3).
- **The review check** (`scripts/quality/reviews/`): the standard's program, its tests and the template of the record, copied word for word, with the list of the paths that only this project has (design D4).
- **CI** (`.github/workflows/ci.yml`, design D5):
  - the guard step "Mandatory reviews", which `ci-required` reads last;
  - `ci-required` also fails when the job of a selected app did not run;
  - new tests read the workflow and the manifest and run the scripts of the steps, so an app without its job fails, and so does a gate that is gone, that judges nothing, or whose failure would be lost;
  - the guard compares with the base that the selection of the jobs already found, and not with the one that the event names;
  - the secret scan also reads the final files, what a merge commit changed, and the files that only got another name. A test reads each line that the scan accepts by its number, because such an entry accepts whatever is there. Its settings file, which accepted a pattern, goes.
- **The trace check** (`scripts/quality/trace/`, design D6): the scenarios of a change that has brought only its plan are listed and not counted, and each scenario with a recorded red run needs its tagged test. Its keys take the form that the review check gives them. The list of the release scope is sorted by name, and its order stops meaning anything.
- **The link check** (`scripts/quality/docs/`, design D13): it also judges each active change as it will be once archived. Under 1.4.0 the pull request of an archive may not repair a link, so the seven that would break are written from the root now.
- **Permission rules** (`.claude/settings.json`, design D7): the template's 16 deny rules and 35 ask rules for the browser commands, and seven deny rules of this project, with their PowerShell twins. No browser that an agent drives opens the deployed site, nor the one that the owner starts on this machine: their pages read the real base. No rule goes away.
- **Assisted browser sessions** (design D8): `AGENTS.md` takes the rule and the development guide the pin. No provider's console is opened by this change, and the rules that keep agents out of Airtable, EmailJS and Render stay as they are.
- **How a change is planned and delivered** (design D9): the mandatory task steps, `AGENTS.md` sections 6, 7 and 10, `openspec/config.yaml`, the pull-request template, Dependabot's settings, `.gitignore`, and the skill `bootstrap-spec-toolchain`. A change that repairs an open weakness keeps its plan and its evidence out of the public repository until its release.
- **The release** (`docs/infra/README.md`, design D10): what comes before a release, the go/no-go, which counts every open defect, when an export of the store comes first, what makes it a verified one and how long it lives, the order of its steps, what orders the way back, and the report.
- **The audit of the whole product** that 1.4.0 asks from a product already in production. The eight specialists made it on 2026-12-28, and a report says which change owns each group of findings (design D11).
- **The version** (design D12), last and in one commit: the `standard` field, the constitution's copy and the texts that name the version.

Not in this change:
- Product code: no page, script, style, server line or package of the site changes.
- Installing Playwright on the machine. The owner approves it first (design D8), and `browser-test-suite` brings `@playwright/test`, at the same version.
- Any session on a provider's console, and any change to the rules that forbid one.
- The records of other changes: each one completes its own (design D13).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None. No behavior of the product changes, so the change declares `skip_specs` and has no delta spec. What its scripts do has red runs of its own, recorded with `code` in place of a scenario.

## Impact

- **Files:**
  - new: `scripts/quality/reviews/` (the check, its tests, the template, `own-paths.json` and two tests of this project), `scripts/ci/workflow.test.mjs`, a helper of `test/support/` that runs a script of the workflow, the reader of the records in `scripts/quality/trace/`, the test of the accepted lines in `scripts/quality/secrets/`, and the reports of this change;
  - changed: the eight definitions of `ai-specs/agents/`, the skills `bootstrap-spec-toolchain` and `commit`, `.github/workflows/ci.yml`, `.github/dependabot.yml`, `.github/pull_request_template.md`, the trace check, the link check, `.gitleaksignore` (its header and two entries), `scripts/ci/ci-changes.mjs`, tests of `scripts/ci/`, `.claude/settings.json`, `.gitignore`, `AGENTS.md`, `docs/constitution.md`, `docs/infra/README.md`, `docs/reference/data-model.md` (one row), the development guide, the base standards, the mandatory task steps, `openspec/config.yaml`, `openspec/release-scope.json` and `project-structure.json`;
  - deleted: `scripts/quality/secrets/.gitleaks.toml` (design D5);
  - changed only in the form of their links: the documents of `ci-pipeline` and `cleanup-unused-files`. The design of `ci-pipeline` also corrects what it says on Dependabot (design D9) and on that deleted file.
- **Every later change costs more:** a design review by eight specialists, the author's own, a code review, and eight audits of the diff, two agents at a time. Those are eighteen reviews at least, and the documents name 18 changes that wait (design, "Risks"). Architecture, security and infrastructure always read it in a session of their own. The other five may answer in one shared session when their domain looks untouched.
- **The owner:**
  - approves this plan and the merge;
  - approves by its name, or refuses, one exception to constitution C6.2: a change that repairs an open weakness stays out of the public repository until its release, with a copy in a private repository of the owner or on one machine only (design D9);
  - approves by its name, or refuses, one exception to `methodology.md`, section 9, in two parts, each with its own answer (design D10). A release that changes neither what the site writes in the store nor the base goes out without a backup. And the export of a release that does not touch the table of the messages leaves that table out. Without the first part nothing merges, this change first, until an export was made and brought back once, in a scratch base, never in the real one, and without the messages of the visitors;
  - approves by its name, or refuses, one exception to the same section: the counts of the audit stay out of public files until the changes that close its findings are in production (design D10, D11);
  - approves by its name, or refuses, one case beside two rules, that no manual check sends an e-mail and that a write in the base needs an export first: the message with which the owner proves a delivery, and its row, which the owner deletes by hand without an export before it (design D10);
  - chooses two encrypted places for the exports of the store, in no repository, and says that both exist, and whether another company keeps one of them (design D10). Says also where the second copy of the audit's folder goes, and where the lawyer's dossier lives (design D11);
  - decides whether Playwright is installed on the machine, for its two jobs or only to draw pages (design D8);
  - decides whether, and for which provider, an assisted session is ever used (design D8);
  - decides whether Claude Code's PowerShell tool stays on (design D7);
  - says where `backup-and-restore` and `harden-web-server`, both new, go in the queue (design D13);
  - does more in each release (design D10). Before the go, reads the live deploy. When the release changes the site, also notes the errors that the log repeats and downloads one CV, to compare; and after its deploy makes four checks and looks at the log, and does the same an hour later. After any other merge, one look in Render is enough. Only when a release needs them, the owner also makes an export, changes the base by hand, or proves a delivery;
  - says, with the approval of each plan, whether its release is a major version (design D10);
  - signs a dated waiver for each critical or high defect that is still open when a release goes out, or the release waits. Each one says until which day it holds, and none lifts a duty of the law (design D10).
- **Open pull requests:** #2, #4, #5 and #3 merge before this one and need no record. #6 takes `main` after this merge and completes its own (design D13).
- **Production:** this release is not a major version, because no file of the site changes (design D10). Render's build and start do not change, and no route changes. The site serves the repository's root as static files, a known gap, so the changed documents change at their addresses. The repository is public, so nothing new is exposed.

## Constitution check

| Article | How this change meets it |
|---|---|
| Precedence | Where 1.4.0 speaks, it is applied as written. A rule that waits for the owner is a row of the gap table (design D8) |
| 2.1 Small steps | One concern: moving from 1.3.1 to 1.4.0, in the order that its changelog gives. Each task names its check |
| 2.4 Evidence | The 63 files of the tag were compared with its tree by blob hash. The copied files are compared again, byte by byte, and the adapted ones by a diff that shows only adaptation lines |
| 2.5 Spec first | This plan and its reviews come before every other file, except the definitions of the specialists and the record's template, which the reviews need (the changelog's first two steps) |
| 3.2, 3.3 Tests first | Each change to a script or to the workflow has its red run, recorded with `code`. No scenario is added or modified |
| 3.9 Every review | This is the first change with a review record. No review is waived |
| 5.1, 5.7 Real data, private folders | No agent opens the base, and none makes an export. The owner makes each one, and no file here names where it lives (design D10) |
| 5.3 Secrets | The standard was read through GitHub's API with the credential that git uses, which went only into curl's authorization header. No secret is read or written |
| 5.8 Dependencies and licences | No package enters `package.json`. Playwright 1.66.1 is Apache-2.0, and it is installed only with the owner's yes. Design D8 holds what was checked of it |
| 5.9 Browser sessions | The rule comes in, and no session takes place (design D8) |
| 6.1–6.5 Git | Branch `feat/adopt-standard-1-4-0`, stacked on #3; Conventional Commits; no rewrite and no force push; no merge without the owner's approval. One exception to 6.2 waits for the owner (design D9) |
| 7.4 Artifact integrity | No canonical artifact moves. Every link and anchor is checked |
| 7.6 One project structure | `scripts/quality/reviews/` is a folder of the standard's layout, so the manifest needs no exception |
| 9 Versions | The version moves last, with the constitution's copy (design D12) |

## Legal gate (constitution 4.1)

This change touches no personal data. One of its rules creates a new copy of it: the export that the owner makes before some releases, which can hold the messages of visitors, and after a change of the base a second download of each table that it touched, to compare it. The law asks for a time that is reasonable and necessary, for its deletion afterwards and for a written procedure (Decreto 1074 de 2015, article 2.2.2.25.2.8). Design D10 holds the three, and makes fewer exports than the standard asks for. The rule on browser sessions limits a new risk: what an agent reads in a window stays in the conversation, with the provider of its model. No session is opened here, and the rule never lets an agent open a page that lists people unless the plan names it and `legal-compliance` has read it.

## Role gate (constitution 4.2)

Roles: the visitor and the owner. Nothing that a visitor sees changes. The owner reads a review record before each merge, and approves each plan after its reviews, not before.
