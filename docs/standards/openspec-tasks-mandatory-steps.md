# OpenSpec tasks: mandatory steps

From the Door Technologies Engineering Standard, at the version in the `standard` field of [project-structure.json](../../project-structure.json) (`templates/tasks-mandatory-steps.md`), filled from this project's code and its [constitution](../constitution.md) (project adaptation). The agent executes unit, static, API and automatable UI verification; the owner runs only the genuinely manual checks.

When creating or updating a `tasks.md`, include these steps in this order.

## Step 0: Setup (first step)

- Start from an up-to-date `main` with a clean working tree and green baselines, and create the change's branch before writing its artifacts.
- Work on a branch named after the change: `feat/`, `fix/` or `docs/` plus the change name. `main` is protected (server-side where the plan allows it, otherwise by the local `pre-push` hook); every change reaches it through a pull request, squash-merged once the CI aggregate check is green.
- **Keep the branch on the remote.** Commit each verified block of work, push it, and open or update the pull request without waiting to be asked: at every milestone and at the end of every session.
- **Merges to `main` happen only with the owner's explicit approval for that pull request,** and only with the CI aggregate green.
- **The owner approves the plan** (proposal, specs, design, tasks) before the first test is written. Record the date and how it was given.

## Step 0b: Design review before code

`software-architect` reviews `design.md`, together with `application-security`, `database-administrator`, `legal-compliance` or `ui-ux-designer` when the change touches their domain. Findings are folded into the artifacts before the first test is written.

## Implementation steps

- Red tests first, each tagged with the scenario key it proves: `// spec: <capability>/<requirement>/<scenario>` on the line before a `node:test` test, and `@spec:<key>` on a Gherkin scenario. Record the red run.
- Then the implementation, one small task at a time, each turned green.

## Step N: Review and update existing tests

Find every existing test the change affects (grep for the touched symbols and their consumers) and update it. A test that forces a state the real code never produces is not allowed.

## Step N+1: Full suites and data state

1. **No real data:** tests replace Airtable and EmailJS at the HTTP boundary and never call either service ([AGENTS.md](../../AGENTS.md), section 8). There is no database state to capture or restore; a test that needs one is a defect.
2. **Run every relevant suite,** not only the touched files: the `node:test` suites and the Playwright end-to-end suite, with the commands in the [development guide](development-guide.md). One heavy suite at a time, and no headless browser in parallel with anything else. While the project has no suite, record that fact instead of a count.
3. **Report:** commands, counts and status (in the change folder, `reports/YYYY-MM-DD-step-N+1-tests-and-data.md`, or in the pull request).

## Step N+1b: Static quality gates (the agent executes them)

1. Linters at 0 errors and 0 warnings, and the static security analyzer at 0 findings, on every touched file (constitution C3.5). The analyzer comes with `static-security-analysis`, or with the change that connects SonarQube Cloud if the owner takes the gate from its security rules; until then it is reported as missing, and the `application-security` audit of item 6 holds it.
2. Framework doctors: none applies to this stack (Vanilla JS modules and Express).
3. This project has no build step. The cognitive-complexity and other lint tools (Biome's cognitive-complexity rule, ESLint's core `complexity` and eslint-plugin-regexp) come with `lint-and-complexity-gates`, and the analyzer licence check (`node scripts/quality/licences/check-licences.mjs`) with `analyzer-licence-check`. Until each lands, its gate is reported as missing, and the specialist audit checks by hand, in every file the change touches: every function against a cognitive complexity of 15, every regular expression for super-linear backtracking, and each item that the standard's `stack-profiles.md`, section 10.1, gives the licence check. Never Sonar's downloadable analyzers, SonarQube for IDE included (the standard's `stack-profiles.md`, section 10.1): agents read editor diagnostics only in a folder where the development guide records that SonarQube for IDE is off ([development guide](development-guide.md#sonars-analyzers)). SonarQube Cloud's gate and rule check on the pull request too, for the parts in its scope, unless the owner's dated exception sets a weekly cadence (the standard's `stack-profiles.md`, section 10.3, steps 7 and 12). Under a weekly cadence, or until the product has the rule check, the reviewer checks the gates that only the cloud measures in every file the change touches, pre-existing findings included. No part of this project is in SonarQube Cloud's scope yet ([development guide](development-guide.md#project-structure), gap table).
4. Cognitive complexity at or under 15, coverage gates (ratchet and diff), trace check, and the structure check with the link script's check mode (the standard's `project-structure.md`, section 10). Until the change `structure-check` adds the structure check, its absence is reported as a gap ([development guide](development-guide.md#project-structure)), and `bash scripts/link-agent-artifacts.sh --check` still runs.
5. Engineering standard: clean code, SOLID, one canonical implementation per rule; decisions researched in official documentation, library source or measurements.
6. Specialist audit of the diff: `software-architect`, `application-security` and `devops-infrastructure`, plus `database-administrator`, `legal-compliance` (and the lawyer's dossier), `ui-ux-designer` or `qa-test-architect` where the change touches their domain.

A gate whose tool is not installed yet (see the development guide) is reported as missing, never as passed.

## Step N+2: Endpoint verification (the agent executes it)

1. The HTTP suite is the endpoint check. Its harness starts the local server on its own port, with a test double for Airtable and EmailJS ([development guide](development-guide.md#the-http-suite-and-its-harness)). Never start the server in another way, and never with the real credentials of `.env`: Airtable is the production database and EmailJS delivers to real people.
2. Cover **every branch** of the changed behavior (success, each refusal, each role) with a test, not one example. The test double gives the provider's answer that each branch needs.
3. Run the suite, and record the command, its counts, and each request with its response. The harness lists them in `artifacts/http/`, with the length and SHA-256 of each body and never the body, because the repository is public.

## Step N+3: UI verification

**Classify every check first.** Each UI task names its class and its tool.

- **Genuinely manual** (the owner, in one joint session grouped by page): how the pages look and feel on the owner's own phone, screen-reader speech, and a visual check of the generated CV PDF.
- **Automatable:** everything else, run by the agent with Playwright against the local server with the test doubles (desktop and responsive viewports, with `@axe-core/playwright` for accessibility), or with curl against the same server.
- **Split** a task that mixes both; each part follows its class.

**The agent** runs each automatable flow, writes the automated test tagged with its scenario, confirms the right service calls from the test doubles' records, diagnoses failures from logs and code before changing anything, and ticks the task with the evidence.

**The owner** runs the genuinely manual checks in the joint session; the task stays open until the owner confirms. The agent starts the local server with the test doubles and records what was confirmed. The agent never operates a physical device outside a session the owner starts.

## Step N+4: Documentation

- API changes in `docs/reference/api-spec.yml`; data changes (Airtable tables and fields) in `docs/reference/data-model.md`.
- Standards, infrastructure (`docs/infra/` plus its index) and user-facing help affected by the change.

## Step N+5: Archive readiness

- Every task ticked with evidence; the release-scope entry current; manual cases signed where used.
- After the merge: archive the change (removing its release-scope entry), then run `openspec validate --specs --strict` (in CI, where the project has that step; until then locally, as the development guide records).
