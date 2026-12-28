# Proposal

## Why

The repository carries code, files and packages that nothing uses: an API route, a browser service, a method, a CV template page, configuration keys, imports, three files under `assets/`, a development server and a lock file from another tool. They add noise to every review, to the coverage baseline that `ci-pipeline` (C2) records next, and to every production install. One of them, `GET /api/emailjs-config`, serves EmailJS settings that no page asks for. It has been on `main` since 2026-04-24: removing it stops further disclosure, but revokes nothing that was already read (see Impact).

The owner asked for unused files to be removed, and approved this cleanup as the first Phase 2 change on 2026-12-22. On 2026-12-28 the owner added one more file, the CV PDF in `assets/`, which no page uses and which publishes personal data (design, "Second request after apply").

## What Changes

- **Removed route:** `GET /api/emailjs-config`. Nothing in the site calls it. The EmailJS identifiers stay on the server, and the path now gets the `index.html` fallback that every unknown path gets today.
- **Removed files:**
  - `js/services/airtableService.js`
  - `cv-template.html`
  - `skills-lock.json`
  - three files under `assets/` that no code references: the images `antigravity_platform_mockup.png` and `securefin_system_mockup.png`, and `signature.png`, which is not an image but a one-line text placeholder
  - `assets/Julian_Garcia_CV_Premium.pdf`, a manual export of the CV that holds personal data (Legal gate, below)

  Git history keeps all of them, and deleting them does not unpublish them: the repository is public. Their history was reviewed. Apart from the CV PDF, it holds no secret, and no personal data beyond the owner's name in an image's alternative text in `cv-template.html`. The two mockups are generated illustrations with fictional brands and people, and show no real system. So only the CV PDF raises the question of a purge, and the owner decides it (Legal gate).
- **Removed code:**
  - `EmailService._getHtmlTemplate`
  - `CONFIG.CV_CONFIG`, and `CONFIG.AIRTABLE.API_KEY` and `BASE_ID`, in `js/config.js`
  - the unused `CONFIG` imports in `cv-print.html` and `js/cv-generator.js`
  - the unused `isLocal` variable in `cv-print.html`, with the comment that describes it
  - the console banner in `js/main.js`, with its comment
- **Renamed:** `js/services/emailService.js` becomes `js/services/email-service.js`. This change edits the file, and the base standards (section 3) keep a legacy file name only until a change touches the file. The import in `js/contact.js` follows.
- **Comments in touched code:** a Spanish comment that documents code this change edits becomes English (`AGENTS.md`, section 2). A file's header comment documents its imports and exports, so it follows when they change. Other comments stay as they are.
- **Corrected instructions:**
  - The header comment of `js/config.js` tells readers to put real credentials in that file, which every visitor downloads. An English comment replaces it: the file holds validation rules and placeholders only, never a credential.
  - The local-setup section of `README.md` is wrong in all three steps. It tells readers to put the Airtable token and the EmailJS identifiers in `js/config.js`, naming two placeholders that this change removes. It also clones the repository's old URL and starts a static file server that has none of the `/api` routes. The section is rewritten in English, as `AGENTS.md` (section 2) requires of documentation, and points to the development guide. The project tree in the same file stops naming the deleted `AirtableService`.
- **Dependencies:**
  - Remove the `live-server` development dependency.
  - Move `jsdom` and `puppeteer`, which only `scripts/` uses, to the development dependencies at the same versions. A production install that leaves out development dependencies then stops downloading them, Puppeteer's browser included.
  - No package is added.
- **Documentation:**
  - The API specification, the standards and the agents drop what this change removes, and their known gaps and findings drop what it resolves.
  - Line references into the edited files are moved to the lines that now hold the same code.
  - New known gaps, each with its owner:
    - the generated CV PDF (`fix-cv-generation`, C6);
    - the EmailJS identifiers already disclosed (the owner, then `harden-contact-email`, C4);
    - the missing regression test for "no route returns provider configuration": `ci-pipeline` (C2) ports the endpoint check as an early HTTP test, and `harden-contact-email` (C4) owns the requirement;
    - the unused local variables of `js/main.js` (`lint-and-complexity-gates`, C7) and the debugging output of the contact form and the e-mail service (`harden-contact-email`, C4), whose only record was a known-gap row that this change rewrites.
  - The runtime advisories are recorded with their advisory ids and fixed versions.
  - The development guide describes the local endpoint-check mode of design D3, the test-double mode that the mandatory steps ask for before an endpoint check, with its preconditions. A later change gives the driver its own plan file instead of copying it, until `ci-pipeline` (C2) retires the mode.
  - Two legacy documents get a short English banner, because they repeat defects that this change corrects elsewhere. `DOCUMENTACION.md` tells readers to put API keys in `js/config.js`. The Spanish security section of `README.md` calls the CORS setting adequate and says the DOM is rendered safely, which the code contradicts. The banners do not settle whether the legacy documents are kept, translated or replaced (Out of scope).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None. This change sets `skip_specs: true`. No behavior that a visitor or the owner relies on changes. The one HTTP change removes a route that no code calls and no spec describes. The requirement that provider configuration never leaves the server belongs to the `contact-email` capability, which `harden-contact-email` (C4) creates with its tests; a known-gap row hands it that test. Here an endpoint check verifies the removal, and its driver and results stay in this change's `reports/` folder.

## Impact

- **Code:** `server.js` (one route), `js/config.js`, `js/main.js`, `js/cv-generator.js`, `js/contact.js` (one import path and its header), `js/services/emailService.js` (renamed) and `cv-print.html`. No page changes how it looks or behaves.
- **API:** `GET /api/emailjs-config` is removed from `docs/reference/api-spec.yml`, with its `EmailJsConfig` schema, and the document's version becomes 2.0.0 (design D6).
- **Dependencies:** `package.json` and `package-lock.json`.
- **Documentation and agents:** `README.md` (local setup, project tree and a banner on the security section), `DOCUMENTACION.md` (a banner), the base, backend and frontend standards, the development guide, the data model, and the `software-architect`, `backend-developer`, `application-security` and `devops-infrastructure` agents. The infrastructure notes (`docs/infra/README.md`) change only when the owner answers the Render question (task 7.1).
- **Configuration already disclosed:**
  - The route came with commit `429cfbf` on 2026-04-24. If production holds the three EmailJS variables, which `/api/send-email` needs, the service id, the template id and the public key count as disclosed since then.
  - What those identifiers allow is in the project's private security advisory on the contact e-mail, because this repository is public (finding AS-9 of the `application-security` agent).
  - Removing the route revokes nothing. Only the owner can act, in the EmailJS account and in Render, and the order matters (task 7.2):
    1. Before the merge, require the private key in EmailJS, unless it is already required. The private key was never served. This is safe only if Render already holds `EMAILJS_PRIVATE_KEY`; otherwise production e-mail stops. Then confirm that the next contact notification still arrives. A lead, not proof: commit `429cfbf` also added the server's `accessToken` with the comment "Requerido con 'Use Private Key' activo".
    2. After the release, once Render shows that the deploy without the route succeeded, decide whether to regenerate the public key, and update `EMAILJS_PUBLIC_KEY` in Render if so.
    3. Review EmailJS's send history since 2026-04-24, if the account keeps one, for e-mails the site did not send.
  - The owner's answer to step 1 is recorded before the merge, and `harden-contact-email` (C4) starts only after it. The backend standards record the gap until it is closed.
  - A search of the whole history, with values masked, found the identifiers never committed, so the route was the only channel.
- **Hosting:**
  - If Render's build leaves out development dependencies, the production install gets lighter.
  - If Render's build ran a script of `scripts/` (an open question in the development guide), that script would lose its packages. The owner is asked for Render's build and start commands at the start of this change, and answers before the merge (tasks 0.4 and 7.1).
- **Out of scope:**
  - Where the PDF of `npm run generate-cv` lives. The script writes `assets/Julian_Garcia_CV_Premium.pdf`, inside the folder that the site serves, although today it always times out. `fix-cv-generation` (C6) decides it; the backend standards record it as a known gap.
  - The unused local variables in `js/main.js`. Dropping the bindings would leave bare `new X()` statements, which SonarJS rule S1848 flags, so the fix is a start function per module: a design change for `lint-and-complexity-gates` (C7), which turns on those rules. A known-gap row in the frontend standards records it.
  - The other `console` calls in the browser modules. The base standards allow `console.error` for real errors, which the CV modules, the component loader and parts of the contact form use. The `console.log` and `console.warn` calls are debugging output, and all of them sit in the contact form and the e-mail service, which `harden-contact-email` (C4) rewrites. A known-gap row in the frontend standards records them.
  - The legacy Spanish documents: `DOCUMENTACION.md` (it names `cv-template.html` and the configuration keys this change removes), `CHANGELOG.md` (history) and the Spanish sections of `README.md`. Whether they are kept, translated or replaced is an open question for the owner (development guide); this change adds only the two banners above, and lists the documents' remaining mentions in its pull request.

## Constitution check

| Article | How this change meets it |
|---|---|
| 2.1 Small steps | One concern: removing what nothing uses. Each removal is verified by a reference search before it is made |
| 2.3 One canonical implementation | Removes the second e-mail template and the unused Airtable client |
| 2.4 Evidence | The safeguard of the endpoint check is proven by running it: a positive control sends requests through the repository's own axios, and the sink must count each one; a probe shows why the server may use no other client (design D3). Every negative control of the check scripts is rebuilt by a script and must fail |
| 2.5 Spec first | This plan comes before code. `skip_specs` is declared because no requirement changes (see Capabilities) |
| 2.7 Findings | Every defect found and not fixed here is a known-gap row with the change that owns it |
| 3.2, 3.3 TDD and BDD | No behavior is added or changed, so no scenario and no new test. The removed route is checked against the local server instead, once before the removals, where the check must detect the route, and once after (design D3) |
| 3.5 Static analysis | No linter is installed yet (C7). Every changed JavaScript file passes a syntax check, and a module-graph check confirms that every import resolves to a file that git tracks, with the exact letter case, and to an existing export |
| 3.10 Documentation | The API specification, the standards, the guides and the agents change in this pull request |
| 5.3 Secrets | The EmailJS configuration is no longer served, and no file tells readers to put a credential in the browser's configuration. What was served since 2026-04-24 is not revoked: the owner decides (Impact; tasks, section 7) |
| 5.8 Dependencies | No package added; one removed; two moved to development at the same versions; every retained lockfile entry keeps its version, source and integrity. The runtime advisories that remain are recorded in the verification report; `ci-pipeline` upgrades them within the current ranges once its suites run, before any change sets `trust proxy` |
| 6.1–6.5 Git | Branch `fix/cleanup-unused-files`, stacked on pull request #1; Conventional Commits; staging by explicit path; the pull request is retargeted to `main` before #1 merges; no merge without the owner's approval. The merge rule also asks for the CI aggregate green, and no CI exists before `ci-pipeline`: the owner decides on a dated exception (task 7.5) |
| AGENTS.md, section 8 | The local server runs outside the repository with an environment built from scratch: canary values, no Airtable key and no private key. Outbound HTTP and HTTPS go to a port that the check itself holds, where any connection fails the run, and the check stops first if the server uses a client that would not go through that port. Only paths that call no provider are requested (design D3) |

## Legal gate (constitution 4.1)

No personal data is collected, stored or sent differently, and one file with personal data is no longer published (below). The removed `assets/signature.png` holds no signature: it is one line of text, "(Binary Content of Signature Image)", and the CV takes the signature from Airtable. Ley 1581 de 2012 is not affected by this change.

One pre-existing point was found while reviewing it: the CV PDF in `assets/` holds personal data. Scans that masked every digit found it; no value was printed or recorded, and which data it is was told to the owner, not written here. On 2026-12-28 the owner decided to delete the file instead of replacing it, so the site stops serving it with this release. The deletion does not undo what is already public: the file stays in the history of this public repository until the owner decides whether to rewrite that history. Finding AS-10 of the `application-security` agent and a known-gap row of the backend standards record what is left.

## Role gate (constitution 4.2)

Roles: the visitor and the owner. Neither uses anything this change removes, except a visitor who follows a direct link to the CV PDF: no page of the site has one, and that address now gives the home page. The button that downloads the CV makes its own PDF and does not change. A visitor can no longer read the EmailJS identifiers from `/api/emailjs-config`; identifiers read before stay valid until the owner acts (Impact). The owner's tools (`npm run generate-cv` and `npm run sync-cv`) keep their packages as development dependencies.
