<!--
This project's pull-request template, from the Door Technologies Engineering Standard
(templates/pull-request-template.md) at the version in the "standard" field of
project-structure.json. Write in English, short sentences, one idea per bullet.
Delete the comments.
-->

## Summary

<!-- Why this change exists, in two or three sentences: the problem, the decision (with its date if the owner took it), the effect. -->

## What changes

<!-- Grouped by artifact: spec (capability, requirements, scenarios, design decisions), then each file or module, then docs. Name what was found and fixed on the way, with its task. -->

- **Spec** (`<change-name>`, capability `<capability>`):
- **`<path>`:**
- **Docs:**

## Reviews

<!-- All of them are mandatory (constitution 3.9). One line each: the result, how many findings and how they were fixed (commit), or why the domain is not touched. The same data is in the change's review-record.json. -->

- **Design, by the eight specialists, before the first test:**
- **Author's review of the diff:**
- **Independent code review** (an agent session, or the person's account name):
- **Specialist audits of the diff:**
  - `software-architect`:
  - `application-security`:
  - `database-administrator`:
  - `devops-infrastructure`:
  - `qa-test-architect`:
  - `ui-ux-designer`:
  - `legal-compliance`:
  - `product-strategy-analyst`:
- **Waived by the owner:** <each review, with the link to the owner's words, or "none">
- **Review check:** `node scripts/quality/reviews/check-reviews.mjs`, on a stacked branch with `--base origin/<parent branch>` → <result>

## Verification

<!-- Evidence, not claims: commands and counts. A gate whose tool is not installed yet is reported as missing, never as passed (docs/standards/openspec-tasks-mandatory-steps.md). -->

- **Red first:** <failing tests before the code, as recorded in `redRuns`, or why the change needs none, as recorded in `noRedRun`>
- **Suites:** <`npm test` → passed / failed / skipped (0), against main's count>
- **Static gates:** linters 0, static security analyzer 0, framework doctor (none applies), cognitive complexity ≤ 15, structure check, analyzer licence check, secret scan (CI), `npm run audit:gate`, and `bash scripts/link-agent-artifacts.sh --check`. Until a gate's tool lands, report it as missing, with the hand checks of Step N+1b: linters and complexity (`lint-and-complexity-gates`), the analyzer (`static-security-analysis`), the structure check (its recorded gap, `structure-check`) and the analyzer licence check (its recorded gap, `analyzer-licence-check`).
- **Coverage:** ratchet <PASS/FAIL>, diff <lines % / branches %>
- **Trace:** <scenarios that this change adds or modifies: traced / total, which must be equal; in-scope requirements and scenarios, against the floor>
- **Endpoints:** <the HTTP suite's cases per branch, with Airtable and EmailJS replaced by the test double, or "not applicable">
- **UI:** <automated checks run by the agent; settings changed in a provider's console, with their record; manual checks left for the owner, or "not applicable">
- **OpenSpec:** `openspec validate <change> --strict` → <result>; after an archive, `openspec validate --specs --strict` → <result>

## Status

- **Ready / Draft.** The merge waits for the owner's approval and a green `ci-required`.
- **Go/no-go:** <each point of "Before a release" in `docs/infra/README.md`, with its evidence, and what the change taught: how many readings its reviews took, and how many of them changed something>
- **CI and its gates:** <"untouched", or each changed path: under `.github/`, `scripts/ci/`, `test/` or `scripts/quality/` (the gates, their registries, the audit baseline and the gitleaks files), `package.json`, `package-lock.json`, `.gitattributes`, the app's `coverage-exclusions.json`, `.nvmrc`, and any `.gitleaks.toml` or `.gitleaksignore` in the tree>
- **Rules of the agents:** <"untouched", or each changed path: `AGENTS.md`, `CLAUDE.md`, `docs/constitution.md`, `.claude/settings.json`, `scripts/git-hooks/`, or under `ai-specs/` or `.agents/`>
- **Gates:** legal <applies: how / does not apply: why>; roles <which roles and how each is covered>.
- **Out of scope / follow-ups:** <each with the change created for it>

<!-- A pull request can change its own workflow and gates, so the "CI and its gates" line names every such path for the owner's review (ci-pipeline, design D6). -->
<!-- When an AI agent wrote this description, end it with the attribution line its tool requires, for example: -->
🤖 Generated with [Claude Code](https://claude.com/claude-code)
