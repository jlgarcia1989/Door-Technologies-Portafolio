# Proposal

## Why

The repository carries code, files and packages that nothing uses: an API route, a browser service, a method, a CV template page, configuration keys, imports, three images, a development server and a lock file from another tool. They add noise to every review, to the coverage baseline that `ci-pipeline` (C2) records next, and to every production install. One of them, `GET /api/emailjs-config`, returns the EmailJS service id, template id and public key to anyone who asks whenever the server has them configured, although no page calls it.

The owner asked for unused files to be removed, and approved this cleanup as the first Phase 2 change on 2026-12-22.

## What Changes

- **Removed route:** `GET /api/emailjs-config`. Nothing in the site calls it. The EmailJS identifiers stay on the server, and the path now gets the `index.html` fallback that every unknown path gets today.
- **Removed files:**
  - `js/services/airtableService.js`
  - `cv-template.html`
  - `skills-lock.json`
  - three files under `assets/` that no code references: the images `antigravity_platform_mockup.png` and `securefin_system_mockup.png`, and `signature.png`, which is not an image but a 37-byte text placeholder

  Git history keeps all of them.
- **Removed code:**
  - `EmailService._getHtmlTemplate`
  - `CONFIG.CV_CONFIG`, and `CONFIG.AIRTABLE.API_KEY` and `BASE_ID`, in `js/config.js`
  - the unused `CONFIG` imports in `cv-print.html` and `js/cv-generator.js`
  - the unused `isLocal` variable in `cv-print.html`
  - the console banner in `js/main.js`
- **Dependencies:**
  - Remove the `live-server` development dependency.
  - Move `jsdom` and `puppeteer`, which only `scripts/` uses, to the development dependencies at the same versions. A production install that leaves out development dependencies then stops downloading them, Puppeteer's browser included.
  - No package is added.
- **Documentation:**
  - The API specification, the standards and the agents' context drop what this change removes, and their known gaps and findings drop what it resolves.
  - Line references into the edited files are moved to the lines that now hold the same code.
  - The generated CV PDF that this change leaves out of scope becomes a known gap of `fix-cv-generation` (C6).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None. This change sets `skip_specs: true`. No behavior that a visitor or the owner relies on changes. The one HTTP change removes a route that no code calls and no spec describes. The requirement that provider configuration never leaves the server belongs to the `contact-email` capability, which `harden-contact-email` (C4) creates with its tests. An endpoint check verifies the removal here.

## Impact

- **Code:** `server.js` (one route), `js/config.js`, `js/main.js`, `js/cv-generator.js`, `js/services/emailService.js` and `cv-print.html`. No page changes how it looks or behaves.
- **API:** `GET /api/emailjs-config` is removed from `docs/reference/api-spec.yml`, with its `EmailJsConfig` schema.
- **Dependencies:** `package.json` and `package-lock.json`.
- **Documentation and agents:** the base, backend and frontend standards, and the `software-architect`, `application-security` and `devops-infrastructure` agents.
- **Hosting:**
  - If Render's build leaves out development dependencies, the production install gets lighter.
  - If Render's build ran a script of `scripts/` (an open question in the development guide), that script would lose its packages. The owner confirms Render's build command before the merge.
- **Out of scope:**
  - `assets/Julian_Garcia_CV_Premium.pdf`: no page links it, but it is the output of `npm run generate-cv`, and its public URL may be shared outside the site. `fix-cv-generation` (C6) decides where the generated CV lives; the backend standards record it as a known gap.
  - The unused local variables in `js/main.js`, and every other linter finding: `lint-and-complexity-gates` (C7) installs the linter that reports them.
  - The other `console` calls in the browser modules belong to the changes that own those modules: `harden-contact-email` (C4) for the contact form and e-mail service, and `fix-cv-generation` (C6) for the CV.
  - The mentions of `cv-template.html` in the legacy Spanish documents (`DOCUMENTACION.md`, `CHANGELOG.md`). Whether those documents are kept, translated or replaced is an open question for the owner (development guide).

## Constitution check

| Article | How this change meets it |
|---|---|
| 2.1 Small steps | One concern: removing what nothing uses. Each removal is verified by a reference search before it is made |
| 2.3 One canonical implementation | Removes the second e-mail template and the unused Airtable client |
| 2.5 Spec first | This plan comes before code. `skip_specs` is declared because no requirement changes (see Capabilities) |
| 3.2, 3.3 TDD and BDD | No behavior is added or changed, so no scenario and no new test. The removed route is checked against the local server instead, once before the removals, where the check must detect the route, and once after (design D3) |
| 3.5 Static analysis | No linter is installed yet (C7). Every changed JavaScript file passes a syntax check, and a module-graph check confirms that every import resolves |
| 3.10 Documentation | The API specification, the standards and the agents change in this pull request |
| 5.3 Secrets | The EmailJS configuration is no longer served |
| 5.8 Dependencies | No package added; one removed; two moved to development at the same versions |
| 6.1–6.4 Git | Branch `fix/cleanup-unused-files`, Conventional Commits, staging by explicit path, no merge without the owner's approval |
| AGENTS.md, section 8 | The local server runs with dummy configuration, without `.env`, and with outbound HTTPS sent to a closed local port, so it cannot reach Airtable or EmailJS. Only routes that call no provider are requested |

## Legal gate (constitution 4.1)

No personal data is collected, stored, shown or sent differently. The removed `assets/signature.png` holds no signature: its 37 bytes are the text "(Binary Content of Signature Image)", and the CV takes the signature from Airtable. Ley 1581 de 2012 is not affected.

## Role gate (constitution 4.2)

Roles: the visitor and the owner. Neither uses anything this change removes. A visitor can no longer read the EmailJS identifiers from `/api/emailjs-config`. The owner's tools (`npm run generate-cv` and `npm run sync-cv`) keep their packages as development dependencies.
