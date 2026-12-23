# Backend standards

Rules for the Express server (`server.js`) and the maintenance scripts (`scripts/`). The cross-layer rules are in [base standards](base-standards.md); every route is described in the [API specification](../reference/api-spec.yml), and every Airtable table and field in the [data model](../reference/data-model.md).

## 1. Stack

| Part | Choice |
|---|---|
| Runtime | Node.js (the version Render runs is an open question in the [development guide](development-guide.md)) |
| Framework | Express 5.2, CommonJS modules (`require`) |
| Outbound HTTP | axios 1.x |
| Middleware | `cors`, `express.json()`, `express.static` |
| Configuration | dotenv 17 loads `.env` on a development machine; Render injects the variables in production |
| Scripts only | jsdom 22 and Puppeteer 24, as development dependencies |

`npm start` and `npm run dev` both run `node server.js`, which listens on `PORT` or 3000.

## 2. Structure

Today the whole server is one file, in this order: middleware, the static files, the two Airtable routes, an HTML e-mail builder, `/api/send-email`, a fallback that answers `index.html` for every other path, and `listen`.

When a change grows the server, it splits it by responsibility:

- the application is built in a module that does not call `listen`, so tests can start it on a free port;
- route handlers stay thin: validate, call one gateway, map the result;
- each provider (Airtable, EmailJS) has one gateway module ([base standards](base-standards.md), section 8);
- validation rules live in one module that the tests exercise directly, with the same rules as the browser.

## 3. Routes

- API routes live under `/api/`, take and return JSON, and are documented in the [API specification](../reference/api-spec.yml) in the same change that adds or changes them (C3.10).
- **Validate at the boundary** (C4.3): every route parameter and body field is checked for type, length and format with the browser's rules. A request that fails gets `400` and a generic message.
- **Status codes:** `400` for invalid input, `404` for an unknown API path, `500` for missing server configuration, `502` when a provider fails. The response body is `{ "error": "<generic English message>" }`; the browser turns it into Spanish text.
- **Authorization by construction** (C5.5): tables, records and e-mail recipients come from server configuration, never from the request.

## 4. Outbound calls

- **Airtable:** the REST API with the personal access token in the `Authorization` header. The gateway allows only the tables and fields the [data model](../reference/data-model.md) lists, and reads every page of a list (Airtable returns at most 100 records per page, with an `offset` for the next one).
- **EmailJS:** the REST API's send endpoint, with the public key as `user_id` and the private key as `accessToken` when it is set. Every value placed in the e-mail HTML is escaped first.
- **Every call** has a timeout, maps failures to `502` with a generic message, and logs the provider's status without its body.

## 5. Static files and HTTP hardening

- Serve only the public site: the pages, `components/`, `css/`, `js/`, `assets/`, `robots.txt` and `sitemap.xml`. Source, documentation and configuration files are not part of the site.
- Same-origin by design: the site and its API share one origin, so CORS stays closed unless a change needs another origin.
- Security headers (Content Security Policy, `X-Content-Type-Options`, `Referrer-Policy`, frame protection) and rate limits on the routes that write or send e-mail are added through approved changes, and their behavior is tested.
- `express.json()` keeps a body limit sized to the largest valid request.

## 6. Errors and logging

- The route catches, logs one line that names the route and the provider's status, and answers the generic message. Request bodies, provider bodies and personal data are never logged ([base standards](base-standards.md), section 6).
- Missing configuration answers `500` and logs which variable is missing, never its value.

## 7. Testing

- `node:test` with `node:assert/strict`. HTTP-level tests start the application on a free port and call it with `fetch`.
- Airtable and EmailJS are replaced at the HTTP boundary (an injected client or request interception); no test reads `.env` or reaches a provider.
- Each test carries its scenario key: `// spec: <capability>/<requirement>/<scenario>` on the line before it.
- Every branch of a route is covered: success, each kind of invalid input, missing configuration and provider failure.

## 8. Scripts

- `scripts/` holds tools that a person runs by hand. No CI runs them; whether Render's build runs any of them is an open question in the [development guide](development-guide.md#open-questions).
- `npm run sync-cv` runs `scripts/scrape-to-airtable.js`, written to **delete and rewrite** the CV records in the real Airtable base, and then `scripts/generate-pdf.js`. Run with real credentials, the scraper would replace the `Profile` record with one that lacks the location, the identity document and the signature ([data model](../reference/data-model.md)). Only the owner runs it, after a verified export (AGENTS.md, section 8); the project's deny rules block agents from it. Today neither script works (section 9).
- `npm run generate-cv` runs `scripts/generate-pdf.js` (Puppeteer), written to print `cv-print.html` to `assets/Julian_Garcia_CV_Premium.pdf`; today it always times out (section 9).
- `scripts/git-hooks/pre-push` is the standard's hook, installed as the [development guide](development-guide.md#after-every-clone) describes.

## 9. Known gaps in the current server

Besides the cross-layer gaps in [base standards](base-standards.md), section 13:

| Gap | Planned change |
|---|---|
| `express.static` serves the whole repository root, so source, docs and configuration files are downloadable from the site (dotfiles excepted) | `secure-airtable-proxy` |
| `cors()` allows every origin; no security headers; no rate limits | `secure-airtable-proxy`, `harden-contact-email` |
| An unknown `/api/` path answers `index.html` with `200` | `secure-airtable-proxy` |
| The fallback at the end of `server.js` answers every unknown path, not only an `/api/` one, with `index.html` and `200`. That is a soft 404, so web gate W5 (technical SEO) of the standard's stack profiles fails ([development guide](development-guide.md#web-gates)) | `secure-airtable-proxy`, which already owns the static serving of the root |
| The Airtable proxy returns only the first page of a table | `secure-airtable-proxy` |
| Outbound calls have no timeout | `secure-airtable-proxy`, `harden-contact-email` |
| Missing configuration answers `500` without logging which variable is missing (section 6) | `secure-airtable-proxy`, `harden-contact-email` |
| When `AIRTABLE_BASE_ID` is unset, both Airtable routes fall back to a base id written in `server.js` (lines 21 and 45), so a missing variable goes unnoticed and the configuration lives in two places | `secure-airtable-proxy` |
| No error handler, and `express.json()` keeps its default limit: a malformed JSON body and a body over 100 kB get Express's HTML error page, with a stack trace unless `NODE_ENV` is `production`; a request without a JSON body, or with a `from_name` that is not a string, makes `/api/send-email` answer `500` with the JavaScript error message (sections 3 and 5) | `harden-contact-email` |
| `/api/send-email` sends both e-mails in one `Promise.all`: when one fails, the caller gets an error although the other may already have been delivered, and a retry sends it again | `harden-contact-email` |
| From 2026-04-24 (commit `429cfbf`) until `cleanup-unused-files` removed it, `GET /api/emailjs-config` gave anyone the EmailJS service id, template id and public key, from any site. Removing the route revokes nothing: unless the EmailJS account requires the private key, whoever holds them can call EmailJS directly, and both e-mails take their recipient from the `to_email` template parameter and their body from `message_html` (`server.js`, lines 167 and 183), so any HTML can go to any address from the owner's service | The owner, in the order of finding AS-9 of the `application-security` agent: require the private key before the release (safe only if Render holds `EMAILJS_PRIVATE_KEY`) and confirm the next notification; regenerate the public key only after the deploy without the route; review the send history. Then `harden-contact-email`, which starts only after the first step |
| No automated test checks that no route returns provider configuration; `cleanup-unused-files` verified the removal of `/api/emailjs-config` with a scripted endpoint check, which later changes reuse through their own plan file until this row closes | `ci-pipeline` ports the endpoint check's canary scan as an early HTTP test, with canaries for both providers, so that `secure-airtable-proxy` runs under it; `harden-contact-email` owns the requirement |
| `npm audit --omit=dev` (2026-12-22) reports advisories in six runtime packages, each with a fix within the current version ranges. Reachable today: `body-parser` (high, a denial of service through a compressed body, which the global `express.json()` accepts on every path) and `axios` (28 advisories, 12 of them high; the server calls it on every Airtable and e-mail request, with a path that the request controls, and the advisories were not analysed one by one, so all of them count as reachable). Not reachable today: `proxy-addr` (critical, IP spoofing through a trusted subnet; `trust proxy` is off and `req.ip` is unused), `qs` (moderate; the query parser is Express's simple one and no URL-encoded body parser runs), `form-data` (high; no multipart body is built) and `follow-redirects` (high; only on a cross-origin redirect from a provider). The verification report of `cleanup-unused-files` lists every advisory id and fixed version. An upgrade lands as a reviewed change with green suites (constitution 5.8), and no suite exists yet | `ci-pipeline` upgrades within the current ranges once its suites run, and before any change sets `trust proxy` (the rate limits of `harden-contact-email` will likely need it behind Render), which would make the `proxy-addr` advisory reachable; its audit gate cannot start green without the upgrades |
| `npm audit` (2026-12-22) also reports advisories in 14 packages that only `scripts/` loads. Six have a fix within the current version ranges; the other eight need Puppeteer 26 or jsdom 31, new major versions. No suite covers the scripts | `fix-cv-generation`, which decides whether the scripts stay; a major upgrade is its own planned change (constitution 5.8) |
| `generate-pdf.js` opens the page from `file://` (where the proxy does not exist) and waits for `window.cvDataLoaded`, which the page never sets (it sets `cvDataReady`), so it always times out | `fix-cv-generation` |
| `assets/Julian_Garcia_CV_Premium.pdf` is the path that `npm run generate-cv` writes (the script's header comment names another file), but the script always times out (previous row), and the file's metadata names Microsoft Word: it is a manual export. It shows the owner's identity document number (finding AS-10 of the `application-security` agent). No page links it, but its public URL may be shared outside the site, so `cleanup-unused-files` kept it | The owner decides whether the number stays public; `fix-cv-generation` decides where the CV lives |
| `scrape-to-airtable.js` uses placeholders for its credentials and reads no environment variable, and its Experience step reads `items` before the variable exists, so it throws. Run with real credentials, it would first replace the `Profile` record with six fields; its `clearTable` deletes only the first 100 records of a table, and each table is emptied before its new records are sent | `fix-cv-generation` |
