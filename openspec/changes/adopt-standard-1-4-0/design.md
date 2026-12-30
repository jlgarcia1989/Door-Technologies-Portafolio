# Design

## Context

See proposal.md, "Why". The facts that shape the approach:

- **The standard's diff.** Between `v1.3.1` and `v1.4.0` the standard changes 37 files, four of them new, and removes none. Its changelog gives the order for "Moving a product from 1.3.1" in seven steps, and this plan follows it.
- **Every piece was compared with this project** on 2026-12-28. One thing contradicts the new version, the pattern that the secret scan accepts (D5). The rest of what follows is only missing.
- **This branch** starts at `4748cce`, the tip of `feat/ci-pipeline` (pull request #3). The review check needs the workflow that #3 brings, and the trace check that changes here is part of #3 too.
- **The project already does part of it:**
  - `ci.yml` scans the whole history for secrets, stricter than the skeleton in most of what it reads. It leaves out what a merge commit itself changed, it judges each piece of each commit alone, and its settings accept a pattern, which 1.4.0 no longer allows;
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

The reviews of the diff start when this branch holds the tip of its parent. A commit that comes down the stack later, such as a repair that reached `main` first, can bring a conflict into a file that this change edits. It can also change a line within three lines of one of this change's, which merges clean. In both cases the fingerprint is another one: that part goes back to the code reviewer and to the specialists whose domain the file touches, and the record takes the new fingerprint. The architecture review rehearsed the whole stack in a throwaway repository: with no other commit, the fingerprint is the same at every step, the squash of the parent and the guarded merge included.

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
| `templates/registries/README.md`, section 1 | `openspec/release-scope.json` | Its list sorted by name, and a trace check that takes no meaning from that order (D6) |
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
- **Four stop sending a long report to a folder of `docs/`,** where an open finding would be public: `database-administrator`, `devops-infrastructure`, `product-strategy-analyst` and `software-architect`. What may not be public goes to `artifacts/.audit/` (D11). `legal-compliance` names that folder too, in place of `artifacts/legal/`, which does not exist.
- **The smoke task** is a small question whose answer is known beforehand, asked at the start of each specialist's first review of this change. The report holds the question, the answer and whether it was right. Claude Code takes an agent's definition from the main checkout, which still has the old one. So the prompt of each review names the file of this branch, and the reviewer reads it first.
- **Which session answers for whom, in this change:**

| Specialist | Session | Why |
|---|---|---|
| `software-architect` | Its own | Always. The trace check and the workflow's tests are code that runs |
| `application-security` | Its own | Always. The agents' settings, the secret scan and the rule on browser windows |
| `devops-infrastructure` | Its own | Always. The workflow, the checks and the release |
| `qa-test-architect` | Its own | Tests, the trace rules and `scripts/quality/` |
| `legal-compliance` | Its own | The licence of Playwright, the exports of the store, and what a session on a provider's console does with personal data and terms |
| `database-administrator` | Its own | The release says when an export of the store comes first, and who reads a change of the base |
| `ui-ux-designer`, `product-strategy-analyst` | One shared, fresh session | No screen, text or behavior of the product changes. A doubt gives the domain a session of its own |

Alternative: **update the definitions at the end, with the version.** Rejected: the design review would run with definitions that do not name it.

### D4. The review check, as the standard ships it

`scripts/quality/reviews/` gets `check-reviews.mjs`, `check-reviews.test.mjs` and `review-record.json`, byte for byte. Nobody edits them here, and the next version replaces them whole.

- **A test holds their three git blob hashes,** `copied-files.test.mjs`. Otherwise a later change could repair a false alarm in the program, adapt its test, and pass its own gate. The test stops an accident, and not somebody who means it. So "Reviewing a pull request" (`docs/infra/README.md`) says that a change under `scripts/quality/reviews/`, or to the workflow, changes the gate itself, and that the code reviewer, `qa-test-architect` and `devops-infrastructure` read it line by line.
- **What in them departs from this project's own rules** is recorded and not repaired: their functions have no JSDoc type signature (`AGENTS.md`, section 1), and no complexity tool has judged them (`lint-and-complexity-gates`). The coverage gate of the tooling asks each file for 90 % of its lines and 80 % of its branches, and they meet it without an exception.
- **`own-paths.json`** holds the paths that only this project has, because the program cannot guess them. A specialist cannot answer "not touched" when one of them changed:

| Specialist | Patterns | Why |
|---|---|---|
| `software-architect` | `^cv-print\.html$`, `^proyectos\.html$`, `^\.github/workflows/`, `^scripts/git-hooks/`, `^project-structure\.json$` | Code that runs, in files that the program does not take for code: two pages with inline scripts, the workflow and the hook. And the apps with their folders |
| `application-security` | `^server\.js$`, `^js/`, `^components/`, `^[^/]+\.html$`, the script that fills the CV tables, `^scripts/generate-pdf\.js$` | Input from outside, personal data, calls to a service, what goes into a page, and the scripts that a page takes from other hosts |
| `application-security`, also | `^test/support/`, `^scripts/quality/audit/`, `^(?:.*/)?\.gitignore$`, `^(?:.*/)?\.gitattributes$`, `^AGENTS\.md$` | What keeps the project safe: the harness that keeps the tests away from the real services, the list of accepted advisories, the file that keeps `.env` out of git, the one that can close a file to its reviewers on GitHub, and the safety rules. Git reads its two files in any folder |
| `database-administrator` | `^server\.js$`, `^js/contact\.js$`, `^js/config\.js$`, `^cv-print\.html$`, the script that fills the CV tables, `^docs/reference/data-model\.md$`, `^docs/reference/api-spec\.yml$`, `^docs/infra/`, `^AGENTS\.md$` | They name the tables and the fields of the store, or hold the rules on it and on its copies |
| `devops-infrastructure` | `^server\.js$`, `^docs/infra/`, `^(?:.*/)?\.gitattributes$`, `^project-structure\.json$` | Its environment variables, its start, and the release. The line endings of the hook and of the scripts, and the apps that the tests of the workflow read |
| `ui-ux-designer` | `^js/`, `^server\.js$`, `^docs/standards/frontend-standards\.md$`, the script that fills the CV tables, `^scripts/generate-pdf\.js$` | The browser modules draw what a visitor sees, and the server holds the design and the texts of the two e-mails. The frontend standards hold the rules of every screen, and the two scripts hold a text and the sheet of the CV |
| `legal-compliance` | `^[^/]+\.html$`, `^components/`, `^assets/`, `^server\.js$`, `^js/`, `^scripts/generate-pdf\.js$` | The texts and images that a visitor sees, and what happens with personal data |
| `legal-compliance`, also | the script that fills the CV tables, `^docs/infra/`, `^docs/reference/data-model\.md$`, `^AGENTS\.md$`, `^package\.json$`, `^package-lock\.json$` | The rules on personal data and on its copies, who receives it, and the licence of a package |
| `qa-test-architect` | `^\.github/workflows/`, `^scripts/ci/`, `^package\.json$` | Which tests run, with which flags, and which job reads their result. The standard has this specialist read every line of a change to the workflow (its registries, section 7) |

  That makes 49 patterns. `product-strategy-analyst` has none: whether a visitor notices a new behavior is not a matter of paths. The list is only a net: each reviewer still applies the full table of the standard (`agents/README.md`). A change that brings a file of this kind, such as `vercel.json`, brings its pattern in the same pull request, because the test refuses a pattern without a file.
- **One pattern of `ui-ux-designer` serves the prototype of every change** (D9), in its folder and in the archive: `^openspec/changes/(?:archive/)?[^/]+/prototype/`. The first change with a prototype adds it, in the pull request that brings its code. One that brings only its plan never does, because the check would then ask it for the red run of every scenario. The pictures of that change stay in the archive, so the pattern always finds a file, and no archive and no drop of a change has to edit this list.
- **Its own test,** `own-paths.test.mjs`, fails in four cases:
  - a pattern matches no tracked file. A pattern that a renamed file leaves behind would protect nothing, in silence, so `move-site-to-apps-landing` has to move the patterns too;
  - a pattern does not start with `^`, or holds a `|`. With one path in each pattern, or one name in any folder, no path that is still there hides one that is gone. The pattern of a folder, or of a kind of file, says only that something is left there, so a change that moves files out of it brings their new pattern;
  - the check accepts "not touched" for a specialist when a path of the table changed: a pattern can match its file and belong to another specialist;
  - the check refuses the form of the file. The function that reads it is not exported, so the test runs the exported `main` in a throwaway repository. First it takes `GITHUB_STEP_SUMMARY` and every `GIT_*` out of its environment, as the copied tests do. Otherwise a green job would show in its summary that the reviews are not complete.
- **Where its tests run:** in the guard step of CI, before the check judges anything; in the suites with coverage; and with the tests of the other gates. The repetition costs seconds on a runner of CI, where git starts faster. If a job comes near half of its ten minutes, the third run leaves them out.

Alternatives:
- **Write the check again in the style of this project.** Rejected: two programs for one rule, and every new version would be translated by hand.
- **Leave the tests of the copy out of `npm test`.** Rejected: the coverage gate would then find a program that nothing measures.

### D5. CI

Four parts, each with its test seen failing first. The tests live in `scripts/ci/workflow.test.mjs`, except the one of the accepted lines (part 4). This project has no YAML parser, and actionlint already judges the syntax in CI. So they read the text of the workflow without its comments, and they run the scripts of its steps.

1. **The guard step "Mandatory reviews"** is the last step of the job `changes`:
   - it gives the program the base, the head and the author of the pull request. The base is the one that the step "Select the jobs" found with `scripts/ci/base-commit.mjs`, in a new output, `base`, so every gate compares with the same commit. On a pull request that is the first parent of GitHub's test merge. The skeleton takes the one that the event names, which can be older (`ci-pipeline`, D14): the work of a parent would then count as this change's, and a complete record would be red;
   - it passes at once when the commit is already in `main`, as in a push. It asks for `refs/remotes/origin/main` by its full name, because a tag called `origin/main` would come first;
   - it runs the three test files of `scripts/quality/reviews/` first, each one by its path, as the skeleton does, and with the flags of the other test steps. `node --test` passes with no test when a pattern finds no file, and fails when a path does not exist;
   - `ci-required` reads its outcome in its last step, which also runs when an earlier one failed. So every other gate reports first, and a missing review never hides another problem;
   - a step that somebody deletes leaves its outcome empty, and an empty outcome fails.
2. **What ran against what was selected.** `ci-required` compares the output `landing` of the job `changes` with the result of the job `landing`, and accepts only `true:success` and `false:skipped`. Today a job that is skipped by mistake passes.
3. **No app, job, gate or guard is left out.** The tests fail when:
   - an app of `project-structure.json` has no output, no job, or no place in `ci-required`;
   - a job of the workflow is not among the needs of `ci-required`;
   - a step with `continue-on-error` is outside the job `changes`, has no `id`, or does not give its outcome to an output written exactly `${{ steps.<id>.outcome }}`; or a job has that key;
   - `ci-required` does not read one of those outputs;
   - a step has an `if`, apart from two that are written exactly: `needs.landing.result == 'success'` on "Take the coverage report", and `${{ !cancelled() }}` on the last step of `ci-required`;
   - the `if` of `ci-required` is not exactly `always()`, or its `name` is not exactly the expression of today, which gives the name of the required check only to a run that judges the whole change against `main`;
   - the guard takes its base from another place than the output `base`;
   - a step sets `shell`, or a `defaults` of the workflow or of a job does, because the tests run every script with the default one;
   - a job has an `env`, or the one of the workflow is not word for word the one of today, because every script reads it. With `NODE_OPTIONS: --test-only` there, each test step passes and runs no test;
   - the block `on:` is not word for word the one of today, or the pattern of a test step finds no file;
   - the steps that have a script are not the ones that the test holds, line by line and with their indentation. The rules above compare the parts with each other, so when a gate goes whole nothing is left to disagree. This one holds a list with the job and the whole text of each step that has a script: its name, its `env`, every other key, and the script. So it also fails when such a step goes or comes in. What stands around a command counts as much as the command: an `if`, an `exit`, a `set +e`, a refusal that is gone, or a variable that the script reads. Without its line `LANDING_RESULT`, the coverage step says that the change touches no file of the app, and judges nothing. The list has:
     - in `changes`: the scan for secrets, actionlint, the tests of `scripts/ci/`, the selection of the jobs, the structure check, the licence check, and "Mandatory reviews";
     - in `landing`: `npm run audit:gate`, whose command in `package.json` has to be the one of today, the comparison with npm's registry, the installation of the packages, and the suites with coverage;
     - in `ci-required`: the two steps that read what the others gave, the tests of the gates, the coverage check, the trace check, the link check, and the one of OpenSpec.

     So a change of such a step changes this list too. That is wanted: the difference shows what the gate does now, and three readers judge it line by line (D4).
4. **The secret scan also reads the final files, the merges and the files that change their name.** Its step is now called "No secret in the files or the history", and every text that names it takes the new name. `gitleaks dir .` comes first, as in the skeleton, with the options of the scan of the history, except the one for git. The history comes in pieces, and the scan judges each one alone: a name and its value that arrive in two commits are never together there, and in the final file they are. The options for git gain two:
   - `--diff-merges=first-parent`, the skeleton's own. Without it, git shows no change of a merge commit, so a line written while a conflict is resolved is read only after the squash, in `main`;
   - `--no-renames`. gitleaks skips some files by their name, such as a lock file or a picture. When one of them only gets another name, git shows a rename and none of its lines, so nobody would ever read them.
   - The test makes a repository whose merge adds a line of its own, and where a lock file gets another name. It takes the options from the workflow, and looks for both lines in what git prints. Part 3 holds both commands word for word, the folder and each option with its value, so an option that is gone fails like one that came in. Without `--ignore-gitleaks-allow`, which the skeleton does not have, a comment on a line would hide a key. Part 3 also holds every variable that the workflow sets, so none can give gitleaks other settings (`GITLEAKS_CONFIG`, `GITLEAKS_CONFIG_TOML`). The test also runs the step with each of the two files at the root, and the step has to refuse both. Its message takes the words of the skeleton, because today's sends the settings file to a folder where nothing would read it. Without those files it runs the step to its end, with doubles of the fetch script and of gitleaks: the step fails when only the scan of the files fails, and when only the one of the history does.
   - **An accepted line that is still in a file** shows again in each merge that brings it, under the id of that merge. In a pull request, GitHub even checks out a merge of its own, whose id changes in every run. `.gitleaksignore` already asks for the form without a commit, `file:rule:line`, for such a line, because of the squash. Its header takes this second reason. The scan of the files names no commit either, so two entries of that form come in: the id of the base, at the two lines of `server.js` that hold it today. The two entries that are there already name lines that no merge of this history shows again.
   - **An entry without a commit accepts a line, and not a value:** whatever its rule finds there, a key included. So a test of this project, `ignored-lines.test.mjs` in `scripts/quality/secrets/`, reads each line that such an entry names. It fails when the line does not hold the id of a base (`app` and 14 letters or digits), when it also holds another text of 17 letters or digits, and when the entry is of another rule. It reads the final files only, so it does not see a key that one commit writes on that line and a later one takes out. The line never reaches an assertion, because the runner prints what it compares, and the log of CI is public. The test builds a list of problems, each with the file, the number of the line and the reason, and compares that list with an empty one. The tokens that Airtable gives today have a rule of their own, which no entry names.
   - **A change that moves such a line, or takes the id out of it,** writes the entries again. Until then that test fails for the number that is left behind, and the scan of the files for a new one. The scan of the history also shows each commit that adds the line at a number that is not the one of the file. Each has an entry of its own, with the id of the commit, as the step prints it. So an old entry takes that form when a commit adds the line at its number, and goes when none does. The merge that brings `secure-airtable-proxy` is the first such change.
   - **The settings file of the scan goes.** `scripts/quality/secrets/.gitleaks.toml` holds the default rules and one pattern: it accepts any value of the form `^canary_[a-z0-9_]+$`, in every file and every commit, for the invented values of the HTTP tests. The standard accepts only exact findings. A script ran the rules of gitleaks without that pattern over the final files and the history of this branch, and found nothing more than the id of the base. So the pattern goes, and no entry takes its place. Without it the file says only what gitleaks does by itself, and gitleaks does not scan the file of its own settings. So the file and its option go too, as in the skeleton, and the step still refuses one at the root. gitleaks itself has to say the same in the first run on GitHub (task 4.6). The design of `ci-pipeline` describes that file, so it gains a sentence that says where it went.

**The scripts run as GitHub runs them,** with `bash -e`. With `sh`, a script goes on after a command that fails, and a test would judge another behavior. On Windows the test starts `usr/bin/bash.exe` of the Git that `git --exec-path` names, by its full path, because a plain `bash` can be another system's. One helper in `test/support/` holds this, and takes the name of the shell. `fetch-pinned-tool.test.mjs` asks it for `sh`, because the workflow starts that script so, and on the runner `sh` is another program. With `bash`, a comparison that only bash knows would pass the tests, and there an archive with a wrong checksum would be installed.
- **The guard's script** runs in a throwaway repository, with a `node` of the test first in the path. On a child of `origin/main`, it calls the tests of the check, and then the check with the base, the head and the author. With a commit beside `origin/main` in its place, two swapped commits would not show. A failure of either one fails the step. On a commit of `origin/main` it calls nothing and passes. A tag called `origin/main` on a commit that the branch lacks changes nothing.
- **The scripts of `ci-required`** run with the variables that their own `env` names, and with a temporary file as the summary of the job. For each guard, a run where only its outcome is `failure`, `skipped` or empty fails.

Each of these faults, in a copy of the workflow, has to fail a test:

| Fault | What it would do |
|---|---|
| The two commits of `--is-ancestor` swapped | The check never runs in a pull request to `main` |
| `\|\| true` or a pipe after the check | Its failure is lost |
| `conclusion` in place of `outcome` | With `continue-on-error`, a conclusion is always success |
| `continue-on-error` on a step of `ci-required` or `landing` | The step fails and its job is green |
| `ci-required` without `if: always()` | It is skipped when `changes` fails, and GitHub reports a skipped job as a success |
| The outcome of another step in the output of this one | The output is read, and says nothing of the reviews |
| An `if` on a step that reads an outcome, or `failure()` in the one of the last step | The step is skipped, and its job is green |
| A condition more after the `always()` of `ci-required` | The job is skipped in a pull request, and GitHub reports a success |
| The fixed name `ci-required` | A stacked pull request gets the required check in green before it targets `main`, and a change of target starts no run |
| The base that the event names, in the guard | It can be an older commit, and a complete record is red |
| The right line inside a comment | A search in the raw text finds it |
| A gate that is gone whole: its step, and for a guard its output and its line in `ci-required` | Nothing is left to disagree, and `ci-required` is green without the gate |
| `\|\| true`, a pipe or `set +e` in the script of any other gate | Its failure is lost |
| `set +e` before the two scans for secrets | Only the last one counts, and a key in the final files passes |
| An `exit` before the command of a gate, or an `if` around it | The step passes, and the gate never runs |
| The lines that protect a gate gone from its step: the refusal of a settings file, or the comparison of a tool's integrity | The gate runs, and a file or another program decides what it says |
| A line of the `env` of a gate that is gone | The coverage step says that the change touches no file of the app, and judges nothing |
| `NODE_OPTIONS` in the `env` of the workflow or of a job | Every test step passes, and can run no test |
| A filter under `pull_request`, such as `paths-ignore` or `types` | The run does not start, and nothing is red |
| A pattern of tests that finds no file | The step passes with no test |

What a run judges, by event:

| Event | The review check compares with | Result while the record is incomplete |
|---|---|---|
| Pull request to `main` | `main` | Red, in `ci-required` |
| Stacked pull request | The branch of its parent | Red, in `ci-required (informational)` |
| Push to `main` | Nothing: the commit is already there | Passes |
| By hand, on a branch | `main` | Red; on a stacked branch it also sees the parent's work, so it says nothing useful there |

A draft stays red until its record is complete. That is wanted: the red names each review that is missing.

Not taken from the skeleton: **pull requests to `main` only.** This workflow also runs on stacked ones (`ci-pipeline`, design D6).

Alternative: **accept the id of the base by its form, in `.gitleaks.toml`.** Rejected: that is an exception with a pattern, and the standard accepts only exact findings, one in each line of `.gitleaksignore` (its `configuration.md`, section 8).

### D6. The trace check

It reads the `review-record.json` of each active change, in a new module, `review-records.mjs`. The scope comes first: a change that is out of the release is listed and never counted, whatever its state, and rule 7 holds for it too. The record puts the change in one of four states:

| The record | The state | What the check does |
|---|---|---|
| There is none | As today | The change counts. It began before 1.4.0, and its code is in `main` or on its way there. A new change without a record would fail the review check anyway |
| It has neither a written red run nor a written `noRedRun` | Only a plan | Rule 6 |
| It has one of them | Built | The change counts, and rule 7 holds |
| It is not JSON, it is not an object, or its `redRuns` is not a list of objects | It cannot be read | The check fails, and the change counts |

- **Written** means a text that is not empty and holds no placeholder of the template. The review check lets an expression of GitHub pass (`${{ … }}`), and so does this one: a red run of a workflow quotes such texts. The program does not export its expression, so a test gives the same texts to both and compares the answers. A red run is written as soon as its `scenario` or its `code` is.
- **Rule 6, a change that has brought only its plan:**
  - its delta is not applied to what is counted. A plan that modifies a requirement repeats its old scenarios, and those stay counted, with the text that the main specs and the built changes give them;
  - for the list, the deltas of the plans are applied to a copy, after those of the built changes. The report lists, in a section of its own, what the copy has and the count does not. Those keys are known, so a first tagged test is not a stale tag;
  - a delta that OpenSpec would refuse fails, as today;
  - a plan that the release scope puts out of the release is listed there, as today.
- **Rule 7, a red run without its test:** each entry of `redRuns` that names a scenario needs a tagged test with that key. An entry that names a whole requirement needs one test with the requirement's key, or one for each of its scenarios. An entry with `code` is left out. The rule holds for every active change, in scope or not. No floor and no manual mark excuses it.
- **A red run that names no known scenario** fails too: a renamed scenario leaves its entry behind. A change that is merged and not archived cannot be corrected from another pull request, because the review check would judge its record there too. So the message ends with "If the change is merged, archive it first."
- **The report shows each active change** with its scope, its state and what gave it: "built, by its red runs" or "built, by its `noRedRun`". So a plan whose author filled `noRedRun` by mistake shows why its scenarios count.
- **The order of `changes[]` means nothing.** Version 1.4.0 keeps that list sorted by name, and until now this check applied the deltas in its order: a change that builds on one with a later name would fail. It now takes the changes by name, wherever their entries are, so its report never depends on the list. It tries every order of the changes that share a capability, directly or through another one. Each change goes whole, because an archive applies all its deltas or none, and an order counts only when OpenSpec accepts every delta of every change in it:
  - when they all have the same keys, the first one is the result, because the archives cannot give other keys, whatever their order;
  - when they do not, the check fails, names the changes, and ends with "Archive first the one that is merged." That happens when a change removes what another one adds: OpenSpec accepts a removal that finds nothing, so the removed requirement could come back;
  - when OpenSpec accepts no order, the check reports the refusals of the order by name.

  The orders stay few, because each change is archived after its merge: no capability has two active changes today.
- **The limit of 500 characters holds for every text that an active change gives,** in any scope and state, and not only for the last one applied. Otherwise a long text passes behind the shorter one of another change, and OpenSpec refuses it after the archive.
- **The keys.** The review check exports `slug`, and the trace check imports it in place of its own function, so both give a scenario the same key. The two differ in one thing: `slug` keeps the letters of any alphabet. A written key is valid when it has two or three parts and each one equals its own slug.

Alternatives:
- **Treat a change without a record as a plan.** Rejected: the scenarios of the changes that this stack already built would leave the count.
- **Let a test tagged with the requirement stand for one of its scenarios.** Rejected: the standard lets it only when that one test asserts the THEN of each scenario (its registries, section 7), and no script sees that. This check has always asked for the scenario's own key, and the floors are at 100 %.
- **Keep both slug functions, with a test that compares them.** Rejected: one canonical implementation per rule (constitution 2.3). The expression of the placeholders is the exception, because the program keeps it to itself.
- **Leave the list of changes in the order of the merges.** Rejected: 1.4.0 asks for the order by name, so that two open pull requests seldom edit neighbouring lines.
- **Take the first order that OpenSpec accepts.** Rejected: it was the rule of this plan until its second reading. With a removal, that order can bring back what the change removed, and the name of the change decides whether it does.
- **Try the orders of each capability by itself.** Rejected: it was the rule of this plan until the review of `qa-test-architect`. Two changes that each need the other first, in two capabilities, would pass, although neither can be archived. And two changes with one order that works could fail, because in one of the capabilities both orders do.
- **Repeat passes over the deltas until nothing more applies.** Rejected: it fails when two changes modify the same requirement and the first name builds on the second.

### D7. The permission rules

`.claude/settings.json` gains the template's 16 deny rules and 35 ask rules on the commands of the browser tool. They deny saving a profile, reading cookies, storage or a session, and attaching to an open browser. They ask before a visible window opens, and before any command that reads the network, runs code in the page, gives it a file, records it or serves it.

- **Seven deny rules of this project come with them,** because the template's ask only before a visible window, and the package brings more commands than they name:
  - no browser that an agent drives opens the deployed site, whose pages read the real base, nor an address of Render, its console included;
  - none opens port 3000 of this machine, by either of its names, `localhost` and `127.0.0.1`. A server that the owner starts there with the real `.env` reads the same base. The test harness takes a free port, so no test meets these two rules;
  - `playwright codegen`, `playwright open` and `playwright mcp` are denied. The first two open a browser outside the rules above, and the last one starts an MCP server, which no agent uses here (`AGENTS.md`, section 8).
- **PowerShell.** The standard says to keep Claude Code's PowerShell tool off on Windows, and that a `PowerShell(...)` rule turns it on. A machine that needs the tool repeats every `Bash` rule for it. Here each `Bash` rule has had its twin since the first settings file, and the tool is on in the owner's sessions. So the new `Bash` rules get their twins too. Two more ask rules stand in that shell for the template's rule on reading the captured console files, because a `Read` rule does not reach it. In all, 46 deny rules and 71 ask rules come in, and the file ends with 271 and 74.
- **Turning the tool off is the owner's decision,** and it is what the standard asks for. One deny rule that holds only the name of the tool, `PowerShell`, takes it out of every session of this project, whatever another setting says ([Claude Code's documentation](https://code.claude.com/docs/en/permissions)). The rules of that shell then have no effect, and a later change removes them. Until the owner answers, the tool stays on with all its rules.
- **The rules are a reminder and not a boundary.** They match the text that an agent usually writes.

Alternative: **add only the `Bash` rules.** Rejected: while the tool is on, the same command in the other shell would meet no rule.

### D8. Browser windows on the owner's accounts: the rule, and no session yet

- **The rule** enters `AGENTS.md`, section 8, with the template's text, and the constitution's copy brings C5.9. The bullet says one thing more, which the standard leaves to its `configuration.md`: "No agent opens a page that lists people, and the log of a host counts as one, unless the plan names it, says whose data it shows, and `legal-compliance` has read it."
- **This project's own rules come before it, and none changes:** no agent touches the Airtable base, sends e-mail, or changes Render's settings or variables. So no assisted session takes place on the consoles of those three. The bullet says so. Whoever wants one changes the rule first, in a pull request, with the owner's words and the date.
- **The deployed site is off limits for a browser too,** visible or hidden. So is the site's server on this machine, unless the test harness started it: with the owner's `.env` it is as real as the other one. The bullet says: "No browser that an agent drives opens the deployed site, nor the site's server on this machine unless the test harness started it: their pages read the real base, and their form writes there and sends e-mail."
- **Which provider could use one,** for the owner's decision:

| Provider | What does the work first | An assisted session |
|---|---|---|
| GitHub | Its REST API, as today | Not needed |
| Vercel | Its command-line tool and `vercel.json` | Only for what they cannot do; `move-hosting-to-vercel` plans it |
| Render | The owner, in their own browser, until the site leaves it | Only with the owner's change of the rule. Its log can show personal data |
| EmailJS | The owner, in their own browser | The same. Its history of e-mails lists people |
| Airtable | The owner, in their own browser | Not proposed: its tables hold other people's messages |
| The domain's registrar | The owner | Only with a plan, which `move-hosting-to-vercel` writes |

- **Playwright 1.66.1 on the machine** needs the owner's yes, like every tool (constitution 5.8). It has two jobs (the standard's `methodology.md`, section 4.3):
  - the windows on the consoles;
  - the checks that an agent runs on a page. One of them is to draw it for the review of `ui-ux-designer`, which reads no screen in a diff, and for Step N+3.

  The owner can say yes to the second job only, and then no window opens on an account. Until a yes, the development guide records the gap in its table, and no window opens. A page is then drawn with the Puppeteer that the project already has and the Chrome of this machine, as for the comparison of the CV in `cleanup-unused-files`, so no review waits for this answer. With a yes, the guide's steps are the standard's: compare both integrities first, install, check the version, and open and close one empty window. The rules of D7 are in the branch before that.
- **What was checked of it** (constitution 5.8), on 2026-12-28: `playwright` 1.66.1, published on 2026-12-17 by Microsoft under Apache-2.0. It brings one package, `playwright-core` of the same version, and neither has an installation script. The standard read the licence in the unpacked package, and found no telemetry and no search for updates in its code (its research 14, source B10). No advisory of GitHub's database reaches this version of either one: the known high one, [GHSA-7mvr-c777-76hp](https://github.com/advisories/GHSA-7mvr-c777-76hp), is for versions before 1.55.1. On 2026-12-30 the licence files inside both packages were read too, those of the software that they bundle in `lib/` included. They name 165 packages, under MIT, ISC, BSD, Blue Oak and Apache-2.0, one table of data under CC-BY-4.0, and a picture codec under BSD. One package declares MIT without its text. None leaves its use with AI out, and none limits commercial use. They ask nothing of a project that only runs the tool. Copying is another matter: no file of the packages enters this repository, the agent skills that one of them brings included. One open issue names this version, [#45107](https://github.com/microsoft/playwright/issues/45107): after a `test.skip()` in a fixture of a worker, later tests count as passed and never run. It concerns the suite of `browser-test-suite`, and not the tool, so the development guide names it beside that suite (task 7.4).
- **`@playwright/test` comes with `browser-test-suite`,** at the same version. Dependabot is told now to leave both packages alone, so that nobody forgets it then.
- **The monthly review** also looks for advisories of the tools that are installed on the machine and that no manifest names: OpenSpec today, and Playwright once it is there.

### D9. How a change is planned and delivered

- **`docs/standards/openspec-tasks-mandatory-steps.md`** takes the template's new text. What it keeps of this project: no real database and no QA backend, the HTTP suite as the endpoint check, the gates whose tool is missing, and who starts the server. What changes most:
  - Step 0 copies the template of the record;
  - Step 0b is the review by the eight, and then the owner's approval of the plan. It brings the prototype of anything visual, below;
  - the red runs are recorded;
  - Step N+1b gains the secret scan and the dependency audit, and loses the audit by the specialists;
  - Step N+3 gains the class "Assisted", within the limits of D8;
  - the new Step N+5 holds the reviews of the diff, and archiving becomes Step N+6.
- **The prototype of anything visual** (constitution 4.7) comes to that review, and the template saves it in the change's folder, whatever its form. Here its form matters, so Step 0b says, after the template's text:
  > In this project the folder `prototype/` of the change keeps pictures of the approved version, one for each screen and width, and the design names the commit that holds them. The page that the owner tries stays on the machine, in `artifacts/`, which git ignores: while the site serves the repository's root, an HTML page in the folder of a change would open as one more page of the site. The texts of a prototype are those that the pages of this repository hold, or those that the change proposes. Everything else in it is invented, above all what the site reads from the base and what a visitor writes. It calls no route of the site. A legal text that no lawyer has approved is only in the page that stays on the machine, and says there that it is a draft: in the pictures, a block of the same size says that the legal text goes there.
- **A change that repairs an open weakness** needs a rule that the template does not have. From now on each change publishes its plan, the failure of each test and its open findings, and Step 0 sends each verified block to GitHub at once. For such a change, that would tell the public what is broken while production still runs it. So the document says:
  > **A change that repairs an open weakness** keeps its branch out of this repository on GitHub until the owner is ready to finish the release, as "An urgent release" says. Until then its plan, its record and its reports are local commits, and the reviewers read those.
  > - **It is written in a clone of its own, which cannot push here.** The clone lives in `.worktrees/`, which git ignores, and gets the setup of "After every clone" in the development guide. It is never a worktree, which shares its addresses and its branches with the main checkout: in the clone, `git rev-parse --git-common-dir` has to answer `.git`. `git remote set-url --push origin no-push` takes its push address away, and before the first commit `git remote get-url --push origin` has to print `no-push`. A push would publish the repair, and nobody can take that back. So that address stays as it is, and no push from there writes the address of this repository.
  > - **Each verified block also goes to a private repository** (`git push repairs <branch>`), so the work is never on one disk only. The owner creates it, or lets the agent create it, with a README, so that its default branch is not the one of a repair. It is not a fork of this one, its Actions are off, nothing is merged from it, and it never becomes public. Before the first push, the agent reads back from GitHub that it is private, and the owner looks at who else reaches it: its collaborators, and the installed apps that have all the repositories of the account.
  > - **It arrives here as one commit.** Once the owner is ready, and the steps of the release that need no run of CI are done, the clone takes today's `main`, and every gate that runs on the machine passes there. Then the main checkout makes a new branch from the same `main`, takes the one of the clone with `git fetch <clone> <branch>` and `git merge --squash FETCH_HEAD`, and commits with a message of its own, because the one that git proposes repeats every earlier message. Before the push, four checks have to pass. `git -C <clone> status --porcelain --ignored` names only what the setup of the clone and the gates make (`node_modules/`, `artifacts/` and the links of `.claude/`), before the gates run there and again before the fetch, and nothing is committed after the gates: they read the folder, and a file that nobody committed, or that git ignores, is there and not in the commit. `git diff --quiet FETCH_HEAD HEAD`: the commit holds the files that the gates read, and no other. `git rev-parse 'HEAD^@'`, which names every parent of the commit, prints one id, the one that `git -C <clone> rev-parse origin/main` prints: it is one commit, on the same `main`. And `git ls-files --cached --ignored --exclude-standard` prints nothing: no file that git ignores came in by force. No check reads the message, so the agent reads it once more. When one of the four fails, nothing is pushed, and the step starts again. The earlier commits are never pushed here, because they still hold what a review took out. So the push sends the commit that the checks read, and never a branch by its name: `git push origin HEAD:refs/heads/<branch>`. A branch of the same name from before can still hold the earlier commits. From then on the work goes on in the main checkout. After the release, the clone and its branch in the private repository are deleted.
  > - **Its texts do not tell the weakness.** A red run names the right behavior, and what was expected and received, never the request. An open finding uses the words of the table in section 13 of the base standards, and its `reason` names the private advisory. A report holds counts and what changed. Where the weakness is and how it can be abused go to the advisory, which only the owner publishes, after the release.
  > - **It is a rule on what the public reads.** It never delays what the law asks the owner to tell an authority, or a person who asks about their own data (Ley 1581 de 2012, articles 14, 15 and 17). When the weakness can reach personal data, `legal-compliance` reads it on its first day, and says in private whether there is such a duty and until which day. That term does not wait for the release. The same day, the private plan says what closes the weakness sooner, or why nothing can. No public text says what the answer was.
  > - **The dates stay in private:** when it was found, what was decided and when it was closed. They are in the advisory before the clone and its branch are deleted, and `legal-compliance` reads the advisory before the owner publishes it.

  It is an exception to constitution C6.2, "Always pushed", which stands above that document. So the owner approves it by its name (task 2.6), with the private copy or on one machine only, and `AGENTS.md`, section 8, records it with its date. The other texts that tell an agent to push name it too: the bullet of `AGENTS.md` on commits, the base standards and the skill `commit`. Without that approval, such a branch is pushed like any other, and "An urgent release" loses its sentence on that push. Of the rule, only its last three points enter then: section 13 asks for the first of them in any case, and the other two hold with any branch.

  **The copy does not go to the temporary private fork of the advisory,** which GitHub offers for this work. [Its documentation](https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/working-with-forks/about-permissions-and-visibility-of-forks), read on 2026-12-28, says that the data of a repository may be read from any other one of its network of forks, the original included. Its pages on these private forks do not call them an exception. Publishing the advisory also deletes the fork. The private repository has a price: GitHub keeps every integration out of that fork, and not out of a common repository, so somebody has to look at who reaches it.

  **What this costs:** the secret scan and the lint of the workflow run only in CI, so their first run on a repair is a public one.
- **The last look of the author.** The fingerprint does not cover the record, `tasks.md` and `reports/`. So in every change, after the last review, the author reads the three once more: no capture, no secret, no personal data, and nothing on how an open weakness can be abused.
- **A pull request of Dependabot** has no record. The review check accepts it only while the bot wrote every commit, and today's documents send a person or an agent to its branch. So `docs/infra/README.md` says that nobody commits, amends or merges there, "Update branch" included, that the comments `@dependabot rebase` and `@dependabot recreate` do that work, and that its code review is a comment that the owner looks for before the merge. The comment names the commit that was read, because the bot replaces its commits when it rebases. The owner merges only while that commit is the head of the pull request. When it is not, the reviewer reads what changed, and writes it with the new commit. The reviewer looks for GitHub's `Verified` mark on every commit, because the check reads only the author that a commit declares. The reviewer also looks at the licences, which no tool of this project shows. The document gives the command for the packages of npm, and for an action it asks to compare the licence file at both commits. `legal-compliance` is called when a licence changed or went away (C3.9), and when a new package brings none, or one that the lockfile did not hold. When its update closes an accepted advisory, a change of its own brings the update and takes the entry out, and the bot's pull request is closed. The design of `ci-pipeline` says otherwise in one sentence, which this change corrects, because agents read it until it is archived. The ruleset that the same document proposes to the owner, against force pushes on every branch, leaves `dependabot/**` out: the bot rebases with a force push.
- **The code review.** The skill `adversarial-review`, or the agent tool's own review, runs in a fresh session. The skill's severities are written in the record's scale: a blocker is critical and a major is high. A minor is medium or low, as the reviewer says. Step N+5 holds that sentence, and the skill stays as it is.
- **`AGENTS.md`:** section 6 names the pin of Playwright. Section 7 reaches until the merge, and sends the new part of a plan back to its specialists. Section 10 is new, "Mandatory tests and reviews".
- **`openspec/config.yaml`, the pull-request template, `docs/standards/base-standards.md` and the skill `commit`** name the reviews as the new texts do. The first one also takes a new rule of `methodology.md`, section 4, which its template lacks: when the text of a MODIFIED requirement changes the behavior, at least one of its scenarios changes too and shows it. And it asks for the pictures of a prototype, and whether a release is a major version (D10). The template of the pull request gets a line for the go/no-go.
- **`.gitignore`** gets `.playwright-cli/`, the folder of the tool's captures.

### D10. The release

`docs/infra/README.md` already says when a release is finished, how an urgent one goes, and how to go back. It gains, before them, what `methodology.md`, section 9, asks for and it lacks:

- **Before the merge, which is the release here,** the pull request shows:
  - what must be green, and what no tool checks yet, named as missing;
  - every open defect, from four places: the review records, archived ones included; the known findings of every definition in `ai-specs/agents/`; the list of what is open from the audit of the whole product (D11); and the private advisories. None is critical or high. Otherwise the release waits, or the owner signs a dated waiver for each one, with its risk, the change that closes it (constitution, Article 8) and the last day on which it holds. It ends before that day when its change reaches production. It also ends when the severity of its finding goes up, or when another change makes its risk greater, because the owner signed a smaller one. Each go/no-go reads the four places again, and asks for a signature only where no waiver holds: here each merge is a release, and nobody has to sign the same one twice. When the finding is public, the pull request holds the waiver, which never says how the finding can be abused, and the next ones name that pull request. When it is not, the waiver is written where the finding is kept. A waiver of a duty that the law gives the owner is written in `artifacts/.audit/` also when its finding is public. It names the pull request of the one release that it lets out. The merges that change nothing of the site need no other one until the next release that changes it, which asks for a new signature. It says that it does not lift the duty, and `legal-compliance` reads it before the owner signs it. The pull request, and the file of a public release, say the same in every release, with such a waiver or without one: "The four places were read on <date>, and what this release needs is written in them." A sentence that only some releases had would tell that a serious finding is open, and a list of ids would tell how many (D11);
  - every legal text that the product shows, approved by a licensed lawyer or named in such a waiver. The pull request names the text, its version and the date of the approval, and never the lawyer: the approval itself is in the dossier (D11). A text that the law asks for and the product does not show is an open defect, and counts with the others;
  - whether it needs an export of the store, or a change of the base ("The store", below);
  - the deploy that is live, and that Render can put it back. The owner reads both in Render, and the pull request holds its commit, so that nobody looks for it with the site down. When the first limit of "When a release has a fault" names the change, or a credential or `AIRTABLE_BASE_ID` changes with it, that deploy is no way back, because the two limits forbid it: the pull request says so, and says what the owner does instead. A change of the base, such as a new field, does not take that way back: the live version tolerates it ("The store"), and `database-administrator` says whether it runs on the base of that day. The plan of a change that repairs another weakness says whether the first limit has to name it too: it does when the old version in service does more harm than the fault, now that everybody can read what the repair changed. `cleanup-unused-files`, whose plan is finished, is not named: what each version holds was compared, in the order of the queue, and a site that lacks a page or a style does more harm than what would come back. That holds until the owner changes the public key of EmailJS, a step of that change: from then on, the site goes back no further than its release.
- **The store:**
  - **An export comes first** when the release changes what the site writes in the store, or needs a change of the base. The report of `database-administrator` on the diff says whether it does. The standard takes a backup in every release (step 2 of its list). In the others the site only reads the store and adds records, so a bad release damages nothing that is there, and each export would be one more copy of the visitors' messages. To go without it loosens a rule, so the owner approves this exception by its name (task 2.6), and `AGENTS.md`, section 8, records it (constitution, Article 9). Without that approval, every release takes its export, a merge of documents or of an archive included, and the merge of this change is the first one.
  - **The export is verified,** and the owner makes it, because no agent opens the base. It holds one file for each table, from a view that hides no record and no field, and the files that the records carry when that file leaves them out. Each file has as many records as its table, and its SHA-256 is written beside it. When the release does not touch the table of the messages, that one stays out, so that no copy of them is made without need, and the owner only counts its records. That loosens the standard too, so it is the second part of the exception (task 2.6). No article of the law orders it. Its reason is a principle: the processing of personal data is kept to what its purpose needs (Ley 1581 de 2012, article 4 b, and judgment C-748 of 2011 of the Constitutional Court, section 2.6.5.2.2). Without that part the messages go into each export, and the law allows it, because it also asks for measures against their loss (article 17 d).
  - **It lives in two places that the owner chooses, and in no repository,** a private one included, because git keeps what is deleted. Both copies are encrypted, and the key is kept apart from them. No plain file stays, not even in the recycle bin: those that the browser downloads are deleted once both copies were opened and their SHA-256 compared, and those that come out of a copy later, when that work ends. A place that another company keeps receives the visitors' data, so `legal-compliance` reads its contract first. No file of this repository names the places. Until the owner says that both exist, and whether another company keeps one of them (task 2.6), no release that needs an export goes out.
  - **It has a last day:** at most thirty days after the day on which it was made, and never before the second round of checks. When a release does not go out, or is not merged by the last day of its export, the owner first brings back by hand what the change took out of the base, and what the data check found missing. Only then is the export deleted, on that same day. A release that still goes out makes a new one. The pull request says that the export exists and until which day the owner keeps it, and never what it holds. The owner deletes both copies, and writes the date in a private note with the number of records and the SHA-256 of each file. The note stays, and the monthly review asks for it.
  - **A person who asks to be deleted** goes from it on the same day as from the store, and always within the term of the law (Ley 1581 de 2012, article 15). The owner writes the new number of records and the new SHA-256.
  - **What the law obliges the owner to keep** follows the term of that obligation, and not the two rules above (Decreto 1074 de 2015, article 2.2.2.25.2.8). It is kept apart from the exports, and a lawyer says until when. No public text says whether there is one.
  - **It is not the backup of the store.** No record says that an export was ever brought back, so nothing proves that one can be (known finding DB-3). The change `backup-and-restore`, new and proposed, brings the procedure and that proof before the first release that needs an export, and the gap table names it. Without the approval above, that release is the merge of this change. Then nothing merges until the two places exist, and the owner has made an export and brought it back once as the reviewed plan of `backup-and-restore` says: in a scratch base, never in the real one, and without the messages of the visitors. That change becomes the first one after this one.
  - **A change of the base,** such as a new field (step 3 of that list), is made by the owner, by hand, before the merge, because here the merge deploys. The version in service has to tolerate it. What it does not tolerate, such as a field that goes out or gets another name, takes two releases: the new one comes in beside the old one, and the old one goes out when no deploy that the owner could go back to uses it. The design of that change holds a table: what changes, its name letter by letter, its type, its value today or "not seen yet", and its way back. After the last review of the diff, and before the base changes, `database-administrator` reads that table again on the final commit.
- **The go/no-go,** in the pull request: the agent lists each gate with its evidence, and what the change taught (constitution, Article 9). That is a defect that a gate let through, a rule that cost more than it caught, and how many readings the reviews took, with how many of them changed something. The owner's approval of the merge is the go.
- **The order:** the go; the export and its check; the change of the base and its data check, which finds the names and the types that the table of that change gives, and in each table of the base, also in one whose file stays out, at least the records that were counted before; the merge, once the pull request says that both are done; the tag `release-<date>-pr<number>` on its commit, which does not repeat when two changes merge on one day; the deploy; and the checks that the section on a finished release names, once when the deploy is live and again an hour later. The site has no health check yet, and the document names it as missing (`harden-web-server`). The document has three checks today. The first one, on the live deploy, stays as it is. This change completes the other two and adds a fourth:
  - each page of the menu opens by its link, and shows its own heading and its content, with its styles, between its header and its footer. A page that is gone gives no error, because the server answers with the home page. A header or a footer that is gone gives none either: the home page appears in its place. When one of the two answers with an error, the page opens without it, and only the browser's console says so. In a window that is 968 px wide or less and at least 533 px high, such as a phone held upright, the links are behind a button: it shows them, and one of them opens its page. Three of the eight pages have no other link there. In a lower window the last links are out of reach, which is a known fault and no sign;
  - the CV downloads, and each of its six parts has text: the name, the role, the summary and the data under "Contacto"; "Trayectoria Profesional"; "Formación"; "Proyectos Estratégicos"; "Laboratorio de Metodologías"; and "Stack Técnico". The page fills them in that order, so a fault half way leaves the last ones empty. The headings and the block "Perfil Senior" are fixed text and prove nothing, and an empty page at the end is a known fault and no sign. No part has an `undefined`, the word that the page writes in place of most fields that are missing. The owner downloads the CV of the live version once before the go, and looks: what was already empty there, or already said `undefined`, is a fault of the data and no sign. This check needs a computer, with a window wider than 968 px and without zoom, because the button of the CV is hidden below that width;
  - on the contact page, the owner looks that the fields are empty, and then "Enviar" shows the error of each one. The page checks the fields before it sends anything, so no message goes out;
  - each time, the owner looks for new errors in the log. Before the go, the owner noted those that the log of the live version already repeats. The note stays with the owner.
- **A repair of an open weakness takes those steps earlier.** The export, the change of the base and the reading of the live deploy come before the push of its branch (D9), when the owner says that the release can be finished, because from that push until the deploy everybody can read what it repairs.
- **What stops it.** A step that fails stops the release, and no other change merges before the second round of checks is written, except the one that repairs this release. A merge that owes only the first check has no second round. The way back is ordered by any of these: a page does not load, opens another one, or comes without its content, its styles, its header or its footer; in a narrow window, the button of the menu does not show the links, or the one that is tried does not open its page; on a computer, the CV does not download, or comes out of a page that was just loaded with an empty part, or an `undefined`, that the one from before the go did not have; the empty form does not show its errors; or the log repeats an error that is not in the owner's note. The owner decides it.
- **What no check proves is that a message arrives.** None sends one, and the log tells only about a message that a visitor sent and a provider refused. The page says that all went well when only the e-mail left (known finding SA-3 of `software-architect`). So a release that touches the form, its two routes or their variables says in its go/no-go that the owner proves a delivery, or that it goes out without that proof. The proof is one message that the owner sends from the page, with invented data and an e-mail address of their own, so that nobody else receives one. All that the form sends has to arrive: the row in the table, the notification, and the confirmation at that address while the site sends one. The owner deletes that row afterwards, and sees that the table has one record less. `AGENTS.md`, section 8, says that no manual check sends an e-mail, and that a write in the base needs a verified export first (constitution 5.1). So the owner approves this one case by its name, with the deletion of its row without an export (task 2.6), and both bullets name it. Without that approval, such a release goes out without the proof, and says so.
- **A merge that changes nothing of the site** owes only the first check: the live deploy is the one of its commit. It changes no page, nothing in `components/`, `js/`, `css/` or `assets/`, neither `robots.txt` nor `sitemap.xml`, neither `package.json` nor `package-lock.json`, not the server, and not `.nvmrc`, from which Render can take the version of Node.js.
- **The report.** For each release, the pull request holds the evidence, and a comment after it holds the result of the checks. The comment says whether the log has a new error, and copies no line of it: the log holds what the providers answered. A file `docs/infra/releases/<date>.md` is written for a public release only. For this product, that is a major version, which the owner names, or the first deployment of a new app. The proposal of each change says whether its release is one, and the owner answers with the approval of the plan, because the audit of the whole product and its repairs come before the go/no-go. The numbers in `package.json` and `CHANGELOG.md` do not decide it: no rule moves them. The agent writes the file before the go/no-go. Its lines on the audit of the whole product leave out the counts, which the standard asks for, until the changes that close those findings are in production (D11). That loosens the standard too, so the owner approves it by its name (task 2.6), and `AGENTS.md`, section 8, records it. With a no, the counts go in that file and in the report of D11. The result comes in a comment, and the next change with a record takes it into the file, because the pull request of an archive may not touch `docs/`.
- **An urgent release and a fault** gain these:
  - A repair is a change like any other, with its folder and its record.
  - What GitHub's button "Revert" makes has neither, so it is always red for the reviews: a revert is a change too, and it takes out the folder of a change that is not archived yet (the standard's registries, section 7). A change that the first limit names is not reverted: a new change repairs its fault.
  - The second limit names the base beside the credentials. A deploy that is older than the last change of `AIRTABLE_BASE_ID` comes back with the old one. When the token opens both bases nothing fails, and the site reads and writes in the base that it left.
  - The base does not go back with the site (the same section of the registries). No export is brought back over it, because that loses what was written since. When the release brought a change of the base, `database-administrator` says first whether the deploy that would come back runs on the base of today. The owner repairs a record that the bad version wrote wrong, with a verified export first. While the server has no valid token, no message is stored and the form does not say so: the e-mail of each one is its only copy, and the owner adds those rows after the repair.

Alternative: **a file of its own for the runbook,** with the three sections moved there. Rejected for now: the branches below this one still edit those sections, and moving them would turn each of those edits into a conflict.

### D11. The audit of the whole product

The eight specialists audited the whole product on 2026-12-28, on the code that production will have once the open pull requests merge: six of them on the tip of the stack, and two on a trial merge that also holds the release of `secure-airtable-proxy`. The report of this change holds one line for each: who, when, on which code, and which change owns each group of its findings.

Neither the findings nor how many of each severity are open appear in a public file until the changes that close them are in production ([base standards](/docs/standards/base-standards.md), section 13). Those of security go to draft security advisories of this repository, which that section names as their place, before this change merges (task 7.6). The others are in `artifacts/.audit/`, in the folder that git ignores, in the owner's working copy, where agents may read them. The report says so.

**One list says what is still open.** The audits are eight reports of one day, seven of them in another scale of severities, and nobody takes out of them what a change has closed. So `artifacts/.audit/open-findings.md` holds one line for each open defect of the audit or of a definition: the id of every finding that names it, its severity in the scale of the record, and the change that closes it. A blocker is written as critical, a major as high, a minor as medium and a note as low. The line of a security finding names its advisory. When the change that closes a defect is in production and its checks are written, the agent moves its line to the closed ones, with the date and the pull request, so that the owner can show what was done and when. The go/no-go counts the open ones (D10).

**A second copy of that folder** goes where the owner says (task 2.6): beside the second copy of the exports, or in the private repository of D9. There it is committed only in a clone of that repository itself, on its default branch. It is never committed in a clone of this repository, nor on the branch of a repair: that branch ends here, in public, and is deleted after the release. Until then its findings, and the waivers that are written there, are on one disk. What `legal-compliance` writes there, and each waiver of a duty of the law, go to no repository, a private one included (constitution 4.1). Their second copy is the one beside the exports, which the owner makes, because no agent opens that place.

**The lawyer's dossier has no place yet.** Constitution 4.1 adds to it every change with legal impact and keeps it out of every repository, and `AGENTS.md` authorizes no folder outside this one. Task 2.6 asks the owner where it lives. Until then its part is in `artifacts/.audit/`, and a row of the gap table says so.

### D12. The version, last

One commit moves the `standard` field of `project-structure.json`, `docs/constitution.md`, the version in `openspec/config.yaml` and the development guide's text on the local copy. Until that commit, the project follows 1.3.1.

- **The constitution's copy** takes the tag's text of C3.2, C3.3, C3.9, C3.11, C5.9, C6.1, C6.5, C6.7, C6.8, C7.1, C7.2 and Articles 8 and 9, with its links written as text, as before. "Project adaptation" gains two facts: the review record, and that no session on a console takes place yet.
- **The local copy** in `.door-standard/`, ignored, takes the 63 files of the tag, each one compared by its blob hash. It moves when this change is the one checked out, because the branches below read their own tag.

### D13. What the open changes owe after this merge

| Change | After this one merges |
|---|---|
| `cleanup-unused-files`, `adopt-standard-1-2-0`, `adopt-standard-1-3-1`, `ci-pipeline`, and any repair that reached `main` before | Nothing: a pull request archives each one, whole and unchanged. The links that this would break are written from the root in this change |
| `move-hosting-to-vercel` (#6), only a plan | Merges `main` in, starts its record, and takes its design to the eight specialists. It stays a draft, red on that step, until its code comes. Its scenarios are listed and not counted. It also adds the addresses of the new host to the rules on the deployed site (D7), and asks the owner whether its first deployment there counts as a public release, which the standard does not say |
| `backup-and-restore` and `harden-web-server`, both new | Proposed here, each with its row in the gap table. The first one goes before the first release that needs an export, and `contact-data-consent` may be such a release. The second one brings the health check: until then, the owner's two rounds of checks stand in for it. Both are proposed right after `harden-contact-email`. There, each one puts off by one change the form that accepts every name and the CV on a phone. The second one could also wait until `fix-cv-generation` is out, and the site would go on without a health check until then. Their place is the owner's answer (task 2.6). Without one, they go where this row proposes |
| Every change still to start | Begins with the record |

**A folder that is archived goes one level deeper.** A relative link that leaves it breaks there, and so does a link of another document into it. The pull request of the archive cannot repair either: the review check accepts no edit in it but `tasks.md`, new reports, the release scope and the main specs. The rules of the link check, run on 2026-12-28 over each folder as if it were archived, found seven such links in three open changes. So:
- **a link that leaves the folder of a change is written from the root** of the repository (`/docs/…`). GitHub documents that form, and the link check already reads it;
- **the link check also judges each active change as archived.** A link that breaks there fails in the pull request that writes it, and not months later in the one that archives the change.

Alternative: **a complete record for each archive that repairs a link.** Rejected: eighteen reviews for a path.

### D14. Who writes what

The rule on editor diagnostics (`AGENTS.md`, section 8) still holds: in a session connected to the editor, agents edit no code file. So the copied program, the trace check, the link check, the two YAML files of `.github/` and the tests are written in a session that is not connected to it. Documents, JSON and `openspec/config.yaml` may be edited in either.

## Review before code

The eight specialists read this plan before the first test (tasks 2.1 to 2.5). [The report](reports/2026-12-28-design-review.md) holds each finding, how it was checked and what changed here.

| Specialist | Read | Findings | What changed |
|---|---|---|---|
| `software-architect` | `bc8eaf5`, then what changed | 4 high, 6 medium, 4 low | D1, D2, D4, D5, D6, D9, D10, D13 and the tasks |
| `application-security` | `9674691`, then what changed | 3 high, 16 medium, 15 low | D4, D5, D7 to D11, D13, the risks and the tasks |
| `devops-infrastructure` | `734051d`, then what changed | 4 high, 14 medium, 9 low | D4, D5, D9, D10, D13 and the tasks |
| `database-administrator` | `a2a7e04` | 4 high, 6 medium, 1 low | D3, D4, D7, D8, D10, D11 and the tasks |
| `qa-test-architect` | `5516007` | 3 high, 6 medium, 3 low | D4, D5, D6, D9, D10 and the tasks |
| `legal-compliance` | `5516007` | 3 high, 7 medium, 4 low | D3, D4, D8 to D11, the legal gate of the proposal and the tasks |
| `ui-ux-designer` | `e40d49b` | 4 medium, 2 low | D4, D8 to D10, the proposal and the tasks |
| `product-strategy-analyst` | `e40d49b` | 1 high, 5 medium | D10, D13, the risks, the proposal and the tasks |

## Risks and how it goes back

- **The gate stops everything.** A fault in the review check would keep every pull request red. The program is the standard's, with 103 tests, and it says what is missing. The owner can waive one named review in writing, never the check itself.
- **Until `ci-required` is a required check of `main`, the review check only informs.** GitHub lets the owner merge with a red one. The owner looks at it before each merge, and the settings that change it wait for the owner's answer (`docs/infra/README.md`, "Settings of the repository").
- **A false record.** The program cannot tell whether a review took place. The owner reads the record before each merge, and a line for a review that did not happen is a false report (constitution 2.8).
- **The cost.** At least eighteen reviews for each change, two agents at a time, and one more each time that a finding sends a reviewer back. The design review of this plan took nineteen sessions before its closing round. The documents name 18 changes that wait, and each one goes slower. For a visitor, that means that a phone, which has no way to the CV today, waits for it behind at least four of them, and behind six with the place that D13 proposes for the two new ones. No urgency lifts the cost: the urgent release skips no review either, unless the owner waives one by its name. So each go/no-go says how many readings a change took and how many of them changed something (D10). A rule that only adds cost is proposed for removal, with that evidence (constitution, Article 9).
- **The way back** is a revert of this pull request, which takes the check, its step and the version away together. No data, route or setting outside the repository changes, so nothing else has to be undone. A revert is a change with its own reviews.
