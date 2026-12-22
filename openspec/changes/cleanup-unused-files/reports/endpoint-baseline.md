# Endpoint check: baseline

Run of design D3 at 2026-12-22T08:21:52.288Z, Node.js v26.15.1. Written by `endpoint-check.cjs`; the same data is in `endpoint-baseline.json`.

- Positive control: 2 sink connections (exactly 2 expected); axios outcomes: ECONNRESET, ECONNRESET.
- Sink connections while the server ran: 0.
- Responses scanned for canary values: 39; responses that hold one: none.
- Failures: 0.

| Method | Path | Status | Body bytes | Content-Length | SHA-256 of the body (first 16 hex digits) |
|---|---|---|---|---|---|
| GET | `/certificaciones.html` | 200 | 6082 | 6082 | `67d5648146b0235c` |
| GET | `/contacto.html` | 200 | 8435 | 8435 | `329207b674aa43e7` |
| GET | `/cv-print.html` | 200 | 14586 | 14586 | `fa70207b52254dc0` |
| GET | `/cv-template.html` | 200 | 16203 | 16203 | `b1480376fc2bdc58` |
| GET | `/experiencia.html` | 200 | 21754 | 21754 | `33a8e3f2d4217a30` |
| GET | `/filosofia.html` | 200 | 4059 | 4059 | `77c8a5885908bfbc` |
| GET | `/habilidades.html` | 200 | 6611 | 6611 | `80d28af829e3b212` |
| GET | `/index.html` | 200 | 5291 | 5291 | `fc038fae1a0d2ef8` |
| GET | `/proyectos.html` | 200 | 24011 | 24011 | `7dd9a23aa292e6a5` |
| GET | `/sobre-mi.html` | 200 | 6284 | 6284 | `036efd6cd71d545f` |
| GET | `/` | 200 | 5291 | 5291 | `fc038fae1a0d2ef8` |
| GET | `/assets/apple-touch-icon.png` | 200 | 85708 | 85708 | `001f7b37641d265f` |
| GET | `/assets/favicon.png` | 200 | 85708 | 85708 | `001f7b37641d265f` |
| GET | `/assets/og-image.png` | 200 | 5291 | 5291 | `fc038fae1a0d2ef8` |
| GET | `/assets/profile.png` | 200 | 2217961 | 2217961 | `57f03b8266130a1b` |
| GET | `/css/base.css` | 200 | 1477 | 1477 | `5baa9d935b2096ce` |
| GET | `/css/components.css` | 200 | 6312 | 6312 | `f64204bdaee7792c` |
| GET | `/css/layout.css` | 200 | 3888 | 3888 | `a070fffce84b8fd1` |
| GET | `/css/sections.css` | 200 | 8171 | 8171 | `ce3c5e4f266ee9fa` |
| GET | `/css/variables.css` | 200 | 819 | 819 | `601433f5785d236c` |
| GET | `/js/component-loader.js` | 200 | 2196 | 2196 | `2b83e4461104bba0` |
| GET | `/js/config.js` | 200 | 924 | 924 | `0277a47c3119091d` |
| GET | `/js/contact.js` | 200 | 6164 | 6164 | `e9224ba81c3df490` |
| GET | `/js/cv-generator.js` | 200 | 4291 | 4291 | `409bfd7c4910704e` |
| GET | `/js/main.js` | 200 | 1283 | 1283 | `43e49df47437a54c` |
| GET | `/js/navigation.js` | 200 | 2475 | 2475 | `f762cad879c8ea2d` |
| GET | `/js/scrollEffect.js` | 200 | 2454 | 2454 | `d1e694cbb9fa7d70` |
| GET | `/js/services/emailService.js` | 200 | 7645 | 7645 | `68feee2c9b2f9679` |
| GET | `/robots.txt` | 200 | 146 | 146 | `2636df23997923a2` |
| GET | `/sitemap.xml` | 200 | 1317 | 1317 | `018c05eb81aa7025` |
| GET | `/components/footer.html` | 200 | 2401 | 2401 | `ceeafe22afe1d1d4` |
| GET | `/components/header.html` | 200 | 1083 | 1083 | `b5459484bfd4f9b9` |
| GET | `/api/emailjs-config` | 200 | 113 | 113 | `f03e2882b497ec33` |
| HEAD | `/api/emailjs-config` | 200 | 0 | 113 | `e3b0c44298fc1c14` |
| GET | `/js/services/airtableService.js` | 200 | 1868 | 1868 | `e11de63e2a6920cf` |
| GET | `/skills-lock.json` | 200 | 446 | 446 | `f630e0e0521a04e9` |
| GET | `/assets/antigravity_platform_mockup.png` | 200 | 609101 | 609101 | `90c8ba1a97e748fb` |
| GET | `/assets/securefin_system_mockup.png` | 200 | 640846 | 640846 | `1cc84d13e5be423a` |
| GET | `/assets/signature.png` | 200 | 37 | 37 | `fb94172e4648fbc1` |
