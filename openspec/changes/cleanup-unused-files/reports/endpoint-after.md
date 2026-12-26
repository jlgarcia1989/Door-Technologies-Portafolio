# Endpoint check: after

Run of design D3 at 2026-12-22T09:19:34.798Z, Node.js v26.15.1, on commit `972c3f564f05f44265ae77866904f343c271c686`, with the plan `endpoint-plan.json` (SHA-256 `b34a7a1ea6f38ee2`). Written by `endpoint-check.cjs` (SHA-256 `ae129956afdcfa7a`); the same data is in `endpoint-after.json`.

- Preconditions: met (server.js loads dotenv with no path, and its only outbound client is axios).
- Positive control: 2 sink connections (exactly 2 expected); outcomes: axios https: ECONNRESET, axios http: ECONNRESET.
- Sink connections while the server ran: 0.
- Served files whose bytes on disk equal their blob in HEAD: 29 of 29.
- Responses scanned for canary values: 40; responses that hold one: none.
- Failures: 0.

| Method | Path | Status | Body bytes | Content-Length | SHA-256 of the body (first 16 hex digits) |
|---|---|---|---|---|---|
| GET | `/certificaciones.html` | 200 | 5973 | 5973 | `fb4cfd71127a71c4` |
| GET | `/contacto.html` | 200 | 8283 | 8283 | `28b1a2fd4488dba0` |
| GET | `/cv-print.html` | 200 | 14039 | 14039 | `13afbfdd5ff42576` |
| GET | `/experiencia.html` | 200 | 21461 | 21461 | `54bb54ab22256c40` |
| GET | `/filosofia.html` | 200 | 3979 | 3979 | `f8f26e534221792a` |
| GET | `/habilidades.html` | 200 | 6495 | 6495 | `a3630026a6e6609b` |
| GET | `/index.html` | 200 | 5191 | 5191 | `f06acac70601cd27` |
| GET | `/proyectos.html` | 200 | 23568 | 23568 | `7bc2cfc029532079` |
| GET | `/sobre-mi.html` | 200 | 6177 | 6177 | `ac4803e1c1eb1a47` |
| GET | `/` | 200 | 5191 | 5191 | `f06acac70601cd27` |
| GET | `/assets/apple-touch-icon.png` | 200 | 85708 | 85708 | `001f7b37641d265f` |
| GET | `/assets/favicon.png` | 200 | 85708 | 85708 | `001f7b37641d265f` |
| GET | `/assets/og-image.png` | 200 | 5191 | 5191 | `f06acac70601cd27` |
| GET | `/assets/profile.png` | 200 | 2217961 | 2217961 | `57f03b8266130a1b` |
| GET | `/css/base.css` | 200 | 1407 | 1407 | `35275cbc9ea7f17d` |
| GET | `/css/components.css` | 200 | 5988 | 5988 | `0f3bcc76467aab81` |
| GET | `/css/layout.css` | 200 | 3686 | 3686 | `68144a3d376be17b` |
| GET | `/css/sections.css` | 200 | 7722 | 7722 | `c22b9a175bf64a7b` |
| GET | `/css/variables.css` | 200 | 793 | 793 | `e3fdbae8f7d5985e` |
| GET | `/js/component-loader.js` | 200 | 2147 | 2147 | `94e1468d026e707a` |
| GET | `/js/config.js` | 200 | 577 | 577 | `21e6059ba6923493` |
| GET | `/js/contact.js` | 200 | 5992 | 5992 | `ce1c645666172512` |
| GET | `/js/cv-generator.js` | 200 | 4122 | 4122 | `190d49e32ec66e47` |
| GET | `/js/main.js` | 200 | 868 | 868 | `6c129d0c3eead876` |
| GET | `/js/navigation.js` | 200 | 2398 | 2398 | `86afb5b89f73d523` |
| GET | `/js/scrollEffect.js` | 200 | 2385 | 2385 | `8465db59c17021e8` |
| GET | `/js/services/email-service.js` | 200 | 2541 | 2541 | `591f06e1bbde2ece` |
| GET | `/robots.txt` | 200 | 140 | 140 | `065399f3e5087f07` |
| GET | `/sitemap.xml` | 200 | 1274 | 1274 | `323202d45509d1ab` |
| GET | `/components/footer.html` | 200 | 2356 | 2356 | `71f9d1724ef9f17a` |
| GET | `/components/header.html` | 200 | 1060 | 1060 | `6ce561ac7fbaca6a` |
| GET | `/api/emailjs-config` | 200 | 5191 | 5191 | `f06acac70601cd27` |
| HEAD | `/api/emailjs-config` | 200 | 0 | 5191 | `e3b0c44298fc1c14` |
| GET | `/js/services/emailService.js` | 200 | 5191 | 5191 | `f06acac70601cd27` |
| GET | `/js/services/airtableService.js` | 200 | 5191 | 5191 | `f06acac70601cd27` |
| GET | `/cv-template.html` | 200 | 5191 | 5191 | `f06acac70601cd27` |
| GET | `/skills-lock.json` | 200 | 5191 | 5191 | `f06acac70601cd27` |
| GET | `/assets/antigravity_platform_mockup.png` | 200 | 5191 | 5191 | `f06acac70601cd27` |
| GET | `/assets/securefin_system_mockup.png` | 200 | 5191 | 5191 | `f06acac70601cd27` |
| GET | `/assets/signature.png` | 200 | 5191 | 5191 | `f06acac70601cd27` |
