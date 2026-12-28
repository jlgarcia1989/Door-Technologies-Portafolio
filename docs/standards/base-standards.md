# Base standards

Cross-layer conventions for DoorPortafolio's code: the rules that apply to the server and to the browser alike. [AGENTS.md](../../AGENTS.md) and the [constitution](../constitution.md) win on any conflict and are not repeated here; `C<article>.<section>` refers to the constitution. Layer rules: [backend standards](backend-standards.md) and [frontend standards](frontend-standards.md). Documentation rules: [documentation standards](documentation-standards.md). Tools, versions and commands: [development guide](development-guide.md). Contracts: [API specification](../reference/api-spec.yml) and [data model](../reference/data-model.md). Hosting, services and environment variables: [infrastructure index](../infra/README.md).

## 1. The system

DoorPortafolio is a static site (HTML pages, CSS layers and Vanilla JavaScript ES modules) served by one Express 5 server, `server.js` (CommonJS), on Node.js. Render serves it from `main`, and every merge is treated as a release (whether auto-deploy is on is an open question in the [development guide](development-guide.md#open-questions)). The server also proxies Airtable, which stores the CV content and the contact-form submissions, and sends e-mail through EmailJS's REST API. There is no front-end framework, no bundler or transpiler, and no database of the project's own.

## 2. Language

- Technical artifacts in English; user-facing text in Spanish ([AGENTS.md](../../AGENTS.md), section 2). Every page declares `lang="es"`.
- Legacy Spanish names and comments stay until a change touches their code; then they become English.

## 3. Naming

| Item | Convention | Example in the code |
|---|---|---|
| Classes | PascalCase, a noun | `ContactForm`, `CVGenerator` |
| Functions and methods | camelCase, a verb | `handleSubmit`, `fetchTemplate` |
| Variables | camelCase; booleans read as a question | `isAutoReply` |
| Module-level constants | UPPER_SNAKE_CASE | `CONFIG`, `PORT` |
| New JavaScript files | kebab-case | `component-loader.js`, `cv-generator.js` |
| CSS classes, HTML ids | kebab-case | `.reveal-on-scroll`, `#contact-form` |
| CSS custom properties | kebab-case, grouped by kind | `--color-primary`, `--radius-lg` |
| Airtable tables and fields | as named in the base; changed only through a data-model change | `Contact Form Submissions`, `SkillList` |

`scrollEffect.js`, `airtableService.js` and `emailService.js` keep their names until a change touches them. Page file names are Spanish because they are public URLs; renaming one breaks links and search results.

## 4. Types without a compiler

The code is JavaScript with no type checker, so types are guarded by hand ([AGENTS.md](../../AGENTS.md), section 1):

- **JSDoc** on every exported function and class: parameters, return value and the errors it throws.
- **Validate every external input at its boundary:** request bodies and route parameters on the server; form fields and API responses in the browser. Never assume the shape of a provider's response.
- **`const`** by default, `let` only when the value changes, never `var`. **Strict equality** only. **No implicit globals:** ES modules are strict by default; a new CommonJS file starts with `'use strict';`.

## 5. Errors and messages

- A `catch` handles the error, maps it or rethrows it; it never hides it.
- The server answers with a generic message and logs the detail; the browser shows a short, cordial Spanish message and never a raw error (C4.4).
- Every call to another system has a timeout.

## 6. Logging

- Logs never contain secrets, tokens, or personal data: names, e-mail addresses, phone numbers, messages, or a provider's error body that may echo them (C5.3, C5.4).
- The server logs to standard output, which Render keeps. Each line names its source, for example `[send-email]`.
- Browser code writes no debugging output; `console.error` is for real errors, without personal data.

## 7. Configuration and secrets

- The server reads its configuration from environment variables only: `.env` on a development machine (gitignored) and Render's settings in production. [.env.example](../../.env.example) lists the names, never the values.
- The browser holds no secret. It calls only the server's `/api` routes; `js/config.js` holds validation rules, display defaults and placeholders.
- No real identifier or address is a fallback in code: missing configuration is an error.

## 8. External services

- Airtable is the production database and EmailJS delivers to real people. No test, script or manual check calls either one ([AGENTS.md](../../AGENTS.md), section 8).
- Each provider has one gateway: the only code that knows its URL and key, with a timeout, an allow-list of what it may touch, and errors mapped before they leave it (C2.3).
- Authorization by construction (C5.5): no request value chooses an e-mail recipient, an Airtable table or a record; the server decides.

## 9. Testing

- **TDD** (C3.2): the failing test comes before the code. **BDD** (C3.3): behavior is specified as OpenSpec scenarios, and each automated test carries the key of the scenario it proves: `// spec: <capability>/<requirement>/<scenario>` before a `node:test` test, `@spec:<key>` on a Gherkin scenario.
- **Tools:** `node:test` with `node:assert/strict` for modules and HTTP-level tests; Playwright with playwright-bdd and page objects for behavior in a real browser; `@axe-core/playwright` for accessibility.
- **No real services:** tests replace Airtable and EmailJS at the HTTP boundary, through an injected client or request interception, and never read `.env`.
- **Deterministic** (C3.7): no dependence on the clock, the network or the order of tests.
- Test names are English sentences that state the behavior.
- Every `tasks.md` follows the [mandatory steps](openspec-tasks-mandatory-steps.md).

## 10. Code quality

- Small functions with one reason to change; cognitive complexity of 15 or less per function; SOLID where it reduces coupling, never as ceremony.
- One canonical implementation per rule (C2.3): the validation rules, the e-mail template and the Airtable client each live in one place.
- No dead code, no commented-out code.
- Zero findings from the linter and its Sonar rules (C3.5).

## 11. Dependencies

- A new runtime dependency, CDN script, font or tool needs the owner's approval and an OpenSpec change (C5.8). Prefer the platform: `fetch`, `AbortController`, `node:test`.
- `package-lock.json` is versioned; install with `npm ci`, never with an unpinned `npx` or `@latest`.
- Browser libraries from a CDN load an exact version, with a Subresource Integrity hash once the change that adds hashes lands.
- Run `npm audit` before reporting a change as done.

## 12. Git workflow

- One branch per OpenSpec change: `feat/`, `fix/` or `docs/` plus the change name (C6.1).
- Conventional Commits in English: `type(scope): imperative summary (change-name)`, with the attribution trailer of the agent tool (C6.3).
- Stage by explicit path; never stage files the change did not touch (C6.4). Write the commit message to a file and use `git commit -F <file>`.
- Small, focused commits; each verified block is committed and pushed, and its pull request opened or updated (C6.2).
- Pull-request descriptions follow the standard's template: Summary, What changes, Specialist review, Verification, Status.
- `main` changes only through a squash-merged pull request that the owner approved, with the CI aggregate green. Never push to `main` (the `pre-push` hook blocks it), never use `--no-verify`, and force-push only your own branch with `--force-with-lease=<branch>:<sha>`.
- `.gitattributes` keeps every text file in LF.

## 13. Known gaps in the current code

The code predates these standards. Each gap below is a defect to fix through its planned OpenSpec change, never a pattern to copy. The change names come from the Phase 2 order the owner approved on 2026-12-22; each change's proposal confirms its exact scope.

This repository is public, so a row names a security gap and the change that fixes it, and never says how the gap can be abused. The owner approved this rule on 2026-12-25. Until the fix is in production, that detail lives only in the project's private security advisories on GitHub (Security, Advisories). It never goes into a public file, a commit message, a pull request, a branch name or a test name.

| Gap | Where | Planned change |
|---|---|---|
| The Airtable proxy does not validate its input (C5.5) | `server.js` | `secure-airtable-proxy` |
| `/api/send-email` does not meet C5.5, does not escape the values it puts into the e-mail's HTML, and nothing limits its use | `server.js`, `js/services/emailService.js` | `harden-contact-email` |
| The server checks only that the contact fields are present, not the browser's rules | `server.js` | `harden-contact-email` |
| Logs include provider error bodies; errors forward the provider's status, and `/api/send-email` also forwards its body | `server.js` | `secure-airtable-proxy`, `harden-contact-email` |
| The Airtable base id has a hard-coded fallback | `server.js` | `secure-airtable-proxy` |
| Duplicated rules: the e-mail HTML is built in `server.js` and in the unused `EmailService._getHtmlTemplate`; the notification address is written in `server.js` and in `js/services/emailService.js`, with different values; Airtable is called from `cv-print.html`, `js/contact.js` and the unused `js/services/airtableService.js`, and the scraper calls it directly with its own credentials | `server.js`, `js/`, `cv-print.html`, `scripts/` | `harden-contact-email`, `fix-cv-generation` |
| Unused code and files: `/api/emailjs-config`, `js/services/airtableService.js`, `EmailService._getHtmlTemplate`, `cv-template.html`, `CONFIG.CV_CONFIG` and `CONFIG.AIRTABLE.API_KEY` and `BASE_ID` in `js/config.js`, the unused `CONFIG` imports in `cv-print.html` and `js/cv-generator.js`, the unused `isLocal` in `cv-print.html`, three images that no code references (`assets/antigravity_platform_mockup.png`, `assets/securefin_system_mockup.png`, `assets/signature.png`), the `live-server` development dependency, and `skills-lock.json` (two Supabase skills from an earlier tool) | several | `cleanup-unused-files` |
| CV data rendered with `innerHTML` | `cv-print.html` | `fix-cv-generation` |
| No tests, linter or CI | repository | `ci-pipeline`, `lint-and-complexity-gates` |
