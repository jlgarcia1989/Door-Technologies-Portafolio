# Endpoint check: after

Run of design D3 at 2026-12-22T08:34:27.924Z, Node.js v26.15.1. Written by `endpoint-check.cjs`; the same data is in `endpoint-after.json`.

- Positive control: 2 sink connections (exactly 2 expected); axios outcomes: ECONNRESET, ECONNRESET.
- Sink connections while the server ran: 0.
- Responses scanned for canary values: 40; responses that hold one: none.
- Failures: 0.

| Method | Path | Status | Body bytes | Content-Length | SHA-256 of the body (first 16 hex digits) |
|---|---|---|---|---|---|
| GET | `/certificaciones.html` | 200 | 6082 | 6082 | `67d5648146b0235c` |
| GET | `/contacto.html` | 200 | 8435 | 8435 | `329207b674aa43e7` |
| GET | `/cv-print.html` | 200 | 14352 | 14352 | `32e54e0fd860baae` |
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
| GET | `/js/config.js` | 200 | 597 | 597 | `a819cadac8c0ca6b` |
| GET | `/js/contact.js` | 200 | 6166 | 6166 | `34e5931e36172723` |
| GET | `/js/cv-generator.js` | 200 | 4261 | 4261 | `cba0875ee04aa99d` |
| GET | `/js/main.js` | 200 | 893 | 893 | `566d9381b3f33749` |
| GET | `/js/navigation.js` | 200 | 2475 | 2475 | `f762cad879c8ea2d` |
| GET | `/js/scrollEffect.js` | 200 | 2454 | 2454 | `d1e694cbb9fa7d70` |
| GET | `/js/services/email-service.js` | 200 | 2613 | 2613 | `1904af64c306e5b2` |
| GET | `/robots.txt` | 200 | 146 | 146 | `2636df23997923a2` |
| GET | `/sitemap.xml` | 200 | 1317 | 1317 | `018c05eb81aa7025` |
| GET | `/components/footer.html` | 200 | 2401 | 2401 | `ceeafe22afe1d1d4` |
| GET | `/components/header.html` | 200 | 1083 | 1083 | `b5459484bfd4f9b9` |
| GET | `/api/emailjs-config` | 200 | 5291 | 5291 | `fc038fae1a0d2ef8` |
| HEAD | `/api/emailjs-config` | 200 | 0 | 5291 | `e3b0c44298fc1c14` |
| GET | `/js/services/emailService.js` | 200 | 5291 | 5291 | `fc038fae1a0d2ef8` |
| GET | `/js/services/airtableService.js` | 200 | 5291 | 5291 | `fc038fae1a0d2ef8` |
| GET | `/cv-template.html` | 200 | 5291 | 5291 | `fc038fae1a0d2ef8` |
| GET | `/skills-lock.json` | 200 | 5291 | 5291 | `fc038fae1a0d2ef8` |
| GET | `/assets/antigravity_platform_mockup.png` | 200 | 5291 | 5291 | `fc038fae1a0d2ef8` |
| GET | `/assets/securefin_system_mockup.png` | 200 | 5291 | 5291 | `fc038fae1a0d2ef8` |
| GET | `/assets/signature.png` | 200 | 5291 | 5291 | `fc038fae1a0d2ef8` |
