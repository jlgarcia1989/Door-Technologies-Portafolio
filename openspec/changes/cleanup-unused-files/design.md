# Design

## Context

See [proposal.md](proposal.md) for the motivation. This design rests on the following facts, each checked on this branch.

- **References:**
  - `git grep` finds no caller, in any page, module, stylesheet, script or `package.json` script, of any of these: `/api/emailjs-config`, `airtableService`, `_getHtmlTemplate`, `cv-template.html`, `CONFIG.CV_CONFIG`, `CONFIG.AIRTABLE.API_KEY` or `BASE_ID`, and the three files under `assets/`.
  - `cv-print.html` and `js/cv-generator.js` import `CONFIG` but never read it; `isLocal` is declared and never read.
- **Data:** no code takes an image path from Airtable. The only attachment the CV shows is `SignatureAttachment`, a file that Airtable serves. No record in the base can therefore make the site show a removed asset.
- **Packages:**
  - `jsdom` and `puppeteer` are required only by `scripts/scrape-to-airtable.js` and `scripts/generate-pdf.js`. Nothing requires `live-server`.
  - `package-lock.json` (lockfile version 3) pins jsdom 22.1.0 and puppeteer 24.42.0.
- **Hosting:** Render's build command is not in the repository (an open question in the development guide).

## Goals / Non-Goals

**Goals:**

- Remove every item of the proposal, with no change to what a visitor sees or does.
- Keep every remaining package at its locked version.

**Non-Goals:**

- The defects in the touched files that belong to other changes (the proxy, the e-mail, the CV). The known-gap tables list each one with its change.
- Restructuring `js/main.js` beyond removing the banner.

## Decisions

### D1. Declare `skip_specs` instead of a requirement for the removed route

- **Choice:** no spec delta. A recorded endpoint check verifies the removal (D3).
- **Alternatives:**
  - A requirement "provider configuration stays on the server" in a new `contact-email` capability, with an HTTP test. Rejected for this change. That capability belongs to `harden-contact-email` (C4), which specifies the whole contact e-mail behavior with its tests. Creating it here would make this change answer for every open defect of `/api/send-email` (constitution 2.7), or leave a capability with a single negative requirement.
  - A requirement in a new capability for server configuration. Rejected: it would invent a capability only to satisfy validation, which OpenSpec's instructions forbid.

### D2. Move `jsdom` and `puppeteer` to the development dependencies instead of removing them

- **Choice:** keep the same version ranges and locked versions, under `devDependencies`.
- **Alternatives:**
  - Leave them as runtime dependencies. Rejected: a production install would keep downloading a headless browser that the server never uses.
  - Remove them together with the scripts. Rejected: the scripts are the owner's tools, and `fix-cv-generation` (C6) decides their future.
- **Lockfile:** `npm install --package-lock-only --ignore-scripts` rewrites only `package-lock.json` and runs no install script. It keeps every locked version that still satisfies its range. The diff must show only the removal of `live-server`'s packages and the change of the moved packages to development.

### D3. Verify on a local server that cannot reach a provider

- **Choice:**
  - Run `node server.js` from a scratch folder, so dotenv finds no `.env`.
  - Use dummy configuration values, a free local port, and `HTTPS_PROXY` and `HTTP_PROXY` pointing at a closed local port. axios honors those variables, so any outbound call would fail at once.
  - Request only what calls no provider: `/api/emailjs-config`, the pages, the local files that pages, fragments, stylesheets and modules reference, and the removed files.
  - Compare bodies, not only status codes. The fallback answers every unknown path with `index.html` and status 200, so a page or a local file passes only when its body equals the file on disk, and a removed file passes only when its body equals `index.html`.
  - Run the check twice: once before any removal, where it must report the route serving the dummy EmailJS values (proof that the check can fail), and once after the removals, where it must pass. A failure that the first run already shows is pre-existing; it is recorded with the change that owns it.
- **Alternatives:**
  - Code reading alone. Rejected: the fallback's answer is observable and cheap to check.
  - An automated HTTP test. Not in this change, for the reason in D1. `ci-pipeline` (C2) sets up the test runner, and `harden-contact-email` (C4) adds the scenario and its test.
- **Packages for the check:** `npm ci --omit=dev --ignore-scripts` after D2. It fills the gitignored `node_modules/` with the runtime packages only, and runs no install script.

### D4. Remove the console banner, and no other `console` call

- **Choice:** delete the `console.group` banner in `js/main.js`.
- **Alternative:** remove every `console` call in the browser modules. Rejected: the others sit in modules that C4 and C6 rewrite. The base standards already require that browser code write no debugging output.

## Risks / Trade-offs

- [Render's build runs a script of `scripts/` and leaves out development dependencies] → that build fails, and Render keeps the previous deploy. Mitigation: the owner confirms Render's build command before the merge (tasks, section 6).
- [An outside link points at a removed file, such as `/cv-template.html`] → it now gets the home page. Accepted: the site, the sitemap and the CV link none of these files.
- [The removed mockups were meant for a future page] → the change that uses them restores them from git history.

## Migration Plan

- **Deploy:** the merge to `main` is the release on Render. No data and no configuration change.
- **Rollback:** revert the squash commit. Nothing outside the repository changes.

## Review before code (Step 0b)

Filled in by the design review (tasks, section 1).
