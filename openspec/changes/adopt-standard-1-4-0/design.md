# Design

## Context

See proposal.md, "Why". The facts that shape the approach:

- **The standard's diff.** Between `v1.3.1` and `v1.4.0` the standard changes 37 files, four of them new, and removes none. Its changelog gives the order for "Moving a product from 1.3.1" in seven steps, and this plan follows it.
- **Every piece was compared with this project** on 2026-12-28. Nothing here contradicts the new version: what follows is only what is missing.
- **This branch** starts at `4748cce`, the tip of `feat/ci-pipeline` (pull request #3). The review check needs the workflow that #3 brings, and the trace check that changes here is part of #3 too.
- **The project already does part of it:**
  - `ci.yml` scans the whole history for secrets, stricter than the skeleton in most of what it reads. It leaves out what a merge commit itself changed;
  - the trace check fails a tagged file that holds a skipped, to-do or empty test, which is stricter than the new rule;
  - the eight specialists exist, with no placeholder left;
  - `docs/infra/README.md` holds how a release ends, the urgent release and the way back.
- **The program that the standard ships** (`check-reviews.mjs`, 517 lines, and its tests, 987 lines) was run on this machine on 2026-12-28, with this project's loads guard: its 103 tests pass. They cover 100 % of its lines and 98.68 % of its branches. They took 130 seconds, because they start many git processes and the machine had little free memory.
- **The scan of the merges was simulated** over the history of `4748cce` with the rules of gitleaks: reading what each merge changed gives no finding beyond the two that `.gitleaksignore` accepts.
- **The product is in production.** Version 1.4.0 asks such a product for an audit of the whole product by the eight specialists, right after its setup.
- **No page, route, style, script of the site or package changes.** Nothing here touches Airtable, EmailJS or Render.

## Goals / Non-Goals

**Goals:**
- Every rule of 1.4.0 is applied, or is a row of the gap table with the change that closes it and the owner's decision.
- From this change on, no pull request merges without its reviews recorded, and CI says which one is missing.
- The copied program stays the standard's: the next version replaces it whole.

**Non-Goals:**
- Installing Playwright, or opening a window on any account of the owner.
- Writing the structure check, the licence check or the browser suite, which have changes of their own.
- Completing the record of another change.

## Decisions

### D1. A change of its own, stacked on #3

`feat/adopt-standard-1-4-0` starts at `4748cce`, and its pull request targets `feat/ci-pipeline`. The merge order becomes #2, #4, #5, #3, then this one. Each child is retargeted to `main` before its parent merges, and takes `main` right after through the guarded merge of the development guide. That is what C6.5 now asks for: only that push starts a run against `main`.

The changes below this one follow the version that each of them pins. Their code reaches `main` before the review check does, so they need no record: their next pull request only archives them.

Alternatives:
- **Fold it into #5 or #3.** Rejected: both are applied and wait for the owner, and their name and evidence say 1.3.1.
- **Start from `main`.** Rejected: the workflow, the trace check and the manifest exist only in the stack.
- **Wait until the stack merges.** Rejected: the owner asked for it now, and every change behind it is planned under the new rules.

### D2. What is copied, what is adapted and what stays

| Source in the standard | Here | How |
|---|---|---|
| `templates/reviews/` (3 files) | `scripts/quality/reviews/` | Byte for byte (D4) |
| `skills/bootstrap-spec-toolchain/SKILL.md` | `ai-specs/skills/bootstrap-spec-toolchain/SKILL.md` | Byte for byte |
| `templates/pre-push` | `scripts/git-hooks/pre-push` | Unchanged between the versions |
| `agents/*.md`, the eight | `ai-specs/agents/*.md` | The new section word for word; the rest keeps this project's facts (D3) |
| `templates/ci-skeleton.yml` | `.github/workflows/ci.yml` | Its new parts, in this workflow's own style (D5) |
| `templates/registries/README.md`, sections 4 and 7 | `scripts/quality/trace/`, the development guide | The trace check's rules 6 and 7 (D6), and the record |
| `templates/claude-settings.json` | `.claude/settings.json` | Every rule, with a PowerShell twin (D7) |
| `templates/tasks-mandatory-steps.md` | `docs/standards/openspec-tasks-mandatory-steps.md` | Its new text with this project's facts (D9) |
| `templates/project-instructions.md` | `AGENTS.md`, sections 6, 7, 8 and 10 | The same (D8, D9) |
| `templates/openspec-config.yaml` | `openspec/config.yaml` | The same (D9) |
| `templates/pull-request-template.md`, `templates/dependabot.yml` | `.github/` | The same (D9) |
| `constitution.md` | `docs/constitution.md` | The tag's text, with its links written as text (D12) |
| `methodology.md`, section 9 | `docs/infra/README.md` | The parts of the release that are missing (D10) |

Where this project is stricter than the new text, its rule stays: it never force-pushes, it scans the whole history, and an idle test in a tagged file fails the trace check.

### D3. The specialists come first

The reviews of this change need the definitions that 1.4.0 asks for, so they come before the design review. That is the changelog's own order.

- **Each of the eight definitions takes:**
  - in its description, the sentence "Mandatory on every change: it reviews the design and the diff (constitution C3.9).";
  - before "Output", the standard's section "Mandatory review of a change (constitution C3.9)", word for word, with the extra lines that the standard gives to `legal-compliance`, `qa-test-architect` and `ui-ux-designer`;
  - one scale of severities: critical, high, medium and low. Four definitions said "Blocker" or wrote the scale with capitals.
- **Three take one thing more:** `product-strategy-analyst` gets `Bash`, to read the diff. `devops-infrastructure` gets the providers' consoles. `qa-test-architect` gets the version of `@playwright/test`.
- **The smoke task** is a small question whose answer is known beforehand, asked at the start of each specialist's first review of this change. The report holds the question, the answer and whether it was right.
- **Which session answers for whom, in this change:**

| Specialist | Session | Why |
|---|---|---|
| `software-architect` | Its own | Always. The trace check and the workflow's tests are code that runs |
| `application-security` | Its own | Always. The agents' settings, the secret scan and the rule on browser windows |
| `devops-infrastructure` | Its own | Always. The workflow, the checks and the release |
| `qa-test-architect` | Its own | Tests, the trace rules and `scripts/quality/` |
| `legal-compliance` | Its own | The licence of Playwright, and what a session on a provider's console does with personal data and terms |
| `database-administrator` | Its own | The release says when an export of the store comes first |
| `ui-ux-designer`, `product-strategy-analyst` | One shared, fresh session | No screen, text or behavior of the product changes. A doubt gives the domain a session of its own |

Alternative: **update the definitions at the end, with the version.** Rejected: the design review would run with definitions that do not name it.

### D4. The review check, as the standard ships it

`scripts/quality/reviews/` gets `check-reviews.mjs`, `check-reviews.test.mjs` and `review-record.json`, byte for byte. Nobody edits them here: a task compares their git blob hashes with the tag's tree, and the next version replaces them whole.

- **What in them departs from this project's own rules** is recorded and not repaired: their functions have no JSDoc type signature (`AGENTS.md`, section 1), and no complexity tool has judged them (`lint-and-complexity-gates`). The coverage gate of the tooling asks each file for 90 % of its lines and 80 % of its branches, and they meet it without an exception.
- **`own-paths.json`** holds the paths that only this project has, because the program cannot guess them. A specialist cannot answer "not touched" when one of them changed:

| Specialist | Paths | Why |
|---|---|---|
| `software-architect` | `cv-print.html`, `proyectos.html` | They hold inline scripts, which the program takes for screens only |
| `application-security` | `server.js`, `js/contact.js`, `js/services/`, `cv-print.html`, the script that fills the CV tables | Input from outside, personal data, calls to the providers, and what the store's texts do in a page |
| `database-administrator` | `server.js`, `cv-print.html`, the script that fills the CV tables, `docs/reference/data-model.md` | They name the tables and fields of the store |
| `devops-infrastructure` | `server.js`, `docs/infra/` | Its environment variables, its start, and the release |
| `ui-ux-designer` | `js/` | The browser modules draw what a visitor sees |
| `legal-compliance` | the pages at the root, `components/`, `assets/`, `server.js`, `js/contact.js` | The texts and images that a visitor sees, and what happens with personal data |

  `product-strategy-analyst` has none: whether a visitor notices a new behavior is not a matter of paths. `qa-test-architect` has none, because the program already knows the folders of the tests.
- **Its own test,** `own-paths.test.mjs`, fails when a pattern matches no tracked file. A pattern that a renamed file leaves behind would protect nothing, in silence. `move-site-to-apps-landing` therefore has to move the patterns too.
- **Where its tests run:** in the guard step of CI, before the check judges anything; in the suites with coverage; and with the tests of the other gates. The repetition costs seconds on a runner of CI, where git starts faster. If a job comes near half of its ten minutes, the third run leaves them out.

Alternatives:
- **Write the check again in the style of this project.** Rejected: two programs for one rule, and every new version would be translated by hand.
- **Leave the tests of the copy out of `npm test`.** Rejected: the coverage gate would then find a program that nothing measures.

### D5. CI

Four parts, each with its test seen failing first. The tests read the text of the workflow, because this project has no YAML parser and actionlint already judges the syntax in CI. They live in `scripts/ci/workflow.test.mjs`.

1. **The guard step "Mandatory reviews"** is the last step of the job `changes`:
   - it gives the program the base, the head and the author of the pull request. It passes at once when the commit is already in `main`, as in a push;
   - it runs the tests of `scripts/quality/reviews/` first, with the flags of the other test steps;
   - `ci-required` reads its outcome in its last step, which also runs when an earlier one failed. So every other gate reports first, and a missing review never hides another problem;
   - a step that somebody deletes leaves its outcome empty, and an empty outcome fails.
2. **What ran against what was selected.** `ci-required` compares the output `landing` of the job `changes` with the result of the job `landing`, and accepts only `true:success` and `false:skipped`. Today a job that is skipped by mistake passes.
3. **No app, job or guard is left out.** The tests fail when:
   - an app of `project-structure.json` has no output, no job, or no place in `ci-required`;
   - a job of the workflow is not among the needs of `ci-required`;
   - the outcome of a guard step is an output that `ci-required` does not read.
4. **The secret scan reads the merges.** Its options for git gain `--diff-merges=first-parent`, the skeleton's own. Without it, git shows no change of a merge commit, so a line written while a conflict is resolved is read only after the squash, in `main`. The test makes a repository whose merge adds a line of its own, takes the options from the workflow, and looks for that line in what git prints.

What a run judges, by event:

| Event | The review check compares with | Result while the record is incomplete |
|---|---|---|
| Pull request to `main` | `main` | Red, in `ci-required` |
| Stacked pull request | The branch of its parent | Red, in `ci-required (informational)` |
| Push to `main` | Nothing: the commit is already there | Passes |
| By hand, on a branch | `main` | Red; on a stacked branch it also sees the parent's work, so it says nothing useful there |

A draft stays red until its record is complete. That is wanted: the red names each review that is missing.

Not taken from the skeleton:
- **`gitleaks dir .`,** the scan of the final files. The scan of the whole history reads every line that a commit ever added, and with part 4 also those of the merges, so the final files hold nothing that it has not read.
- **Pull requests to `main` only.** This workflow also runs on stacked ones (`ci-pipeline`, design D6).

### D6. The trace check

It reads the `review-record.json` of each active change, in a new module, `review-records.mjs`.

- **A field counts as written** when it is a text without a placeholder of the template (`{{…}}`). So an untouched copy of the template says nothing.
- **Rule 6, a change that has brought only its plan:** its record has neither a written red run nor a written `noRedRun`. Its scenarios are listed in the report, in a section of their own, and not counted. Their keys are known, so a first tagged test is not a stale tag.
- **A change without a record** counts as it does today. Such a change began before 1.4.0, and its code is in `main` or on its way there. A new change without a record would fail the review check anyway.
- **Rule 7, a red run without its test:** each entry of `redRuns` that names a scenario needs a tagged test with that key. An entry that names a whole requirement needs one test with the requirement's key, or one for each of its scenarios. An entry with `code` is left out. The rule holds for every active change, in scope or not. No floor and no manual mark excuses it.
- **A red run that names no known scenario** fails too, with a message of its own: a renamed scenario leaves its entry behind.
- **A record that cannot be read** fails the check, and its change is counted.
- **The keys.** The review check exports `slug`, and the trace check imports it in place of its own function, so both give a scenario the same key. The two differ in one thing: `slug` keeps the letters of any alphabet. A written key is valid when it has two or three parts and each one equals its own slug.

Alternatives:
- **Treat a change without a record as a plan.** Rejected: the scenarios of the changes that this stack already built would leave the count.
- **Let a test tagged with the requirement stand for one of its scenarios.** Rejected: this check has always asked for the scenario's own key, and the floors are at 100 %.
- **Keep both slug functions, with a test that compares them.** Rejected: one canonical implementation per rule (constitution 2.3).

### D7. The permission rules

`.claude/settings.json` gains the template's 16 deny rules and 35 ask rules on the commands of the browser tool. They deny saving a profile, reading cookies, storage or a session, and attaching to an open browser. They ask before a visible window opens, and before any command that reads the network, runs code in the page, gives it a file, records it or serves it.

- **PowerShell.** The standard says to keep Claude Code's PowerShell tool off on Windows, and that a `PowerShell(...)` rule turns it on. A machine that needs the tool repeats every `Bash` rule for it. Here each `Bash` rule has had its twin since the first settings file, and the tool is on in the owner's sessions. So the new `Bash` rules get their twins too: 32 deny rules and 69 ask rules come in, and the file ends with 257 and 72.
- **Turning the tool off is the owner's decision.** It would take the 123 `PowerShell` deny rules out of the file. If the tool stayed on for another reason, such as a personal setting, that shell would have no rule at all. So this change removes none, and asks the question in the development guide.
- **The rules are a reminder and not a boundary.** They match the text that an agent usually writes.

Alternative: **add only the `Bash` rules.** Rejected: while the tool is on, the same command in the other shell would meet no rule.

### D8. Browser windows on the owner's accounts: the rule, and no session yet

- **The rule** enters `AGENTS.md`, section 8, with the template's text, and the constitution's copy brings C5.9.
- **This project's own rules come before it, and none changes:** no agent touches the Airtable base, sends e-mail, or changes Render's settings or variables. So no assisted session takes place on the consoles of those three. The bullet says so. Whoever wants one changes the rule first, in a pull request, with the owner's words and the date.
- **Which provider could use one,** for the owner's decision:

| Provider | What does the work first | An assisted session |
|---|---|---|
| GitHub | Its REST API, as today | Not needed |
| Vercel | Its command-line tool and `vercel.json` | Only for what they cannot do; `move-hosting-to-vercel` plans it |
| Render | Nothing: the site leaves it | Only with the owner's change of the rule |
| EmailJS | The owner, in their own browser | The same. Its history of e-mails lists people |
| Airtable | The owner, in their own browser | Not proposed: its tables hold other people's messages |
| The domain's registrar | The owner | Only with a plan, which `move-hosting-to-vercel` writes |

- **Playwright 1.66.1 on the machine** needs the owner's yes, like every tool (constitution 5.8). Until then the development guide records the gap in its table, and no window opens. With the yes, the guide's steps are the standard's: compare both integrities first, install, check the version, and open and close one empty window.
- **`@playwright/test` comes with `browser-test-suite`,** at the same version. Dependabot is told now to leave both packages alone, so that nobody forgets it then.
- **The monthly review** also looks for advisories of the tools that are installed on the machine and that no manifest names: OpenSpec today, and Playwright once it is there.

### D9. How a change is planned and delivered

- **`docs/standards/openspec-tasks-mandatory-steps.md`** takes the template's new text. What it keeps of this project: no real database and no QA backend, the HTTP suite as the endpoint check, the gates whose tool is missing, and who starts the server. What changes most:
  - Step 0 copies the template of the record;
  - Step 0b is the review by the eight, and then the owner's approval of the plan;
  - the red runs are recorded;
  - Step N+1b gains the secret scan and the dependency audit, and loses the audit by the specialists;
  - Step N+3 gains the class "Assisted", within the limits of D8;
  - the new Step N+5 holds the reviews of the diff, and archiving becomes Step N+6.
- **The code review.** The skill `adversarial-review`, or the agent tool's own review, runs in a fresh session. The skill's severities are written in the record's scale: a blocker is critical and a major is high. A minor is medium or low, as the reviewer says. Step N+5 holds that sentence, and the skill stays as it is.
- **`AGENTS.md`:** section 6 names the pin of Playwright. Section 7 reaches until the merge, and sends the new part of a plan back to its specialists. Section 10 is new, "Mandatory tests and reviews".
- **`openspec/config.yaml`, the pull-request template, `docs/standards/base-standards.md` and the skill `commit`** name the reviews as the new texts do.
- **`.gitignore`** gets `.playwright-cli/`, the folder of the tool's captures.

### D10. The release

`docs/infra/README.md` already says when a release is finished, how an urgent one goes, and how to go back. It gains, before them, what `methodology.md`, section 9, asks for and it lacks:

- **Before the merge, which is the release here:**
  - what must be green, and what no tool checks yet, named as missing;
  - every open finding of a review record, archived ones included: none critical or high, unless the owner waived it;
  - every legal text that the release shows, approved by a licensed lawyer;
  - the export of the store, when the release changes what the server writes there.
- **The go/no-go,** in the pull request: the agent lists each gate with its evidence, and the owner's approval of the merge is the go.
- **The order:** the merge; the tag `release-<date>` on its commit; the deploy; the three checks that the section on a finished release already names, once when the deploy is live and again an hour later; and the sign that orders the way back, which the owner decides.
- **The report.** For each release, the pull request holds the evidence, and a comment after it holds the result of the checks. A file `docs/infra/releases/<date>.md` is written for a public release or a major version, which the owner names.

Alternative: **a file of its own for the runbook,** with the three sections moved there. Rejected for now: the branches below this one still edit those sections, and moving them would turn each of those edits into a conflict.

### D11. The audit of the whole product

The eight specialists audited the whole product on 2026-12-28, on the code that production will have once the open pull requests merge. The report of this change holds one line for each: who, when, on which commit, and which change owns each group of its findings.

The findings themselves, and how many of each severity are open, stay in the owner's private folder until the changes that close them are in production ([base standards](../../../docs/standards/base-standards.md), section 13). The report says so.

### D12. The version, last

One commit moves the `standard` field of `project-structure.json`, `docs/constitution.md`, the version in `openspec/config.yaml` and the development guide's text on the local copy. Until that commit, the project follows 1.3.1.

- **The constitution's copy** takes the tag's text of C3.2, C3.3, C3.9, C3.11, C5.9, C6.1, C6.5, C6.7, C6.8, C7.1, C7.2 and Articles 8 and 9, with its links written as text, as before. "Project adaptation" gains two facts: the review record, and that no session on a console takes place yet.
- **The local copy** in `.door-standard/`, ignored, takes the 63 files of the tag, each one compared by its blob hash. It moves when this change is the one checked out, because the branches below read their own tag.

### D13. What the open changes owe after this merge

| Change | After this one merges |
|---|---|
| `cleanup-unused-files`, `adopt-standard-1-2-0`, `adopt-standard-1-3-1`, `ci-pipeline`, and any repair that reached `main` before | Nothing: a pull request archives each one, whole and unchanged |
| `move-hosting-to-vercel` (#6), only a plan | Merges `main` in, starts its record, and takes its design to the eight specialists. It stays a draft, red on that step, until its code comes. Its scenarios are listed and not counted |
| Every change still to start | Begins with the record |

### D14. Who writes what

The rule on editor diagnostics (`AGENTS.md`, section 8) still holds: in a session connected to the editor, agents edit no code file. So the copied program, the trace check, the workflow and their tests are written in a session that is not connected to it. Documents, JSON and `openspec/config.yaml` may be edited in either.

## Risks and how it goes back

- **The gate stops everything.** A fault in the review check would keep every pull request red. The program is the standard's, with 103 tests, and it says what is missing. The owner can waive one named review in writing, never the check itself.
- **A false record.** The program cannot tell whether a review took place. The owner reads the record before each merge, and a line for a review that did not happen is a false report (constitution 2.8).
- **The cost.** About eighteen reviews for each change, two agents at a time. The queue goes slower, and no urgency lifts it: the urgent release skips no review either, unless the owner waives one by its name.
- **The way back** is a revert of this pull request, which takes the check, its step and the version away together. No data, route or setting outside the repository changes, so nothing else has to be undone. A revert is a change with its own reviews.
