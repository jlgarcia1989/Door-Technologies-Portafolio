# Frontend standards

Rules for the static pages, the shared fragments, the CSS layers and the browser modules. The cross-layer rules are in [base standards](base-standards.md); the routes the browser calls are in the [API specification](../reference/api-spec.yml).

## 1. Stack

- Static HTML5 pages at the repository root, CSS in five layers, and Vanilla JavaScript ES modules that the browser loads natively (`<script type="module">`). No framework, bundler or transpiler.
- Third-party browser code, loaded from CDNs at an exact version: html2pdf.js 0.10.1 (cdnjs), Font Awesome 6.5.1 (cdnjs; `cv-print.html` loads 6.0.0), and the Inter and Montserrat fonts (Google Fonts, linked only by `index.html`, `experiencia.html` and `cv-print.html`, although `css/base.css` uses them on every page). `contacto.html` also loads the EmailJS browser SDK (`@emailjs/browser@3`, jsDelivr), whose version floats within major 3. html2pdf.js and the EmailJS SDK load at the end of `<body>`.

## 2. Pages

- **Public pages:** `index.html`, `sobre-mi.html`, `experiencia.html`, `habilidades.html`, `proyectos.html`, `certificaciones.html`, `filosofia.html` and `contacto.html`. Their Spanish file names are public URLs; a rename needs redirects and an update of `sitemap.xml`.
- **CV:** `cv-print.html` lays out the CV and fills it from Airtable through the server's proxy. `js/cv-generator.js` loads it into a hidden container and saves it as a PDF with html2pdf.js.
- **Every public page** declares `lang="es"`, a description, a canonical URL, Open Graph tags and a schema.org `Person` in JSON-LD; links the five CSS layers in order; and loads `js/main.js` as a module. Its `.navbar` and `.footer` containers are filled at run time from `components/header.html` and `components/footer.html`.
- `sitemap.xml` lists the eight public pages, and `robots.txt` allows every path and points to the sitemap. Update the sitemap when a page is added or removed.

## 3. Modules

- `js/main.js` is the entry point of every public page. On `DOMContentLoaded` it loads the shared fragments (`ComponentLoader`) and then starts `Navigation`, `ScrollEffect`, `CVGenerator` and `ContactForm`; each one is meant to do nothing on a page that lacks its elements (section 10 has an exception). `cv-print.html` has its own inline module, which `js/cv-generator.js` runs again inside the current page to build the PDF.
- One responsibility per module, exported by name. A class only when it holds state; otherwise functions.
- API clients live in `js/services/`. The browser calls only the server's `/api` routes, never a provider.
- `js/config.js` holds the validation rules and placeholders. It never holds a real key. The server must apply the same validation rules; today it checks only that the fields are present ([base standards](base-standards.md), section 13).
- No inline scripts and no inline event handlers in new code: behavior lives in modules, so a Content Security Policy can forbid inline code.

## 4. CSS

- Layers, linked in this order: `variables.css` (tokens), `base.css`, `layout.css`, `components.css`, `sections.css`. A rule goes in the first layer that fits its scope.
- Colors, spacing, radii and transitions come from the tokens in `css/variables.css`; a new value is a new token, never a literal in a rule.
- The layout is desktop-first today: media queries use `max-width` breakpoints at 1024, 968, 768, 600 and 480 px. New rules reuse those breakpoints.
- Class names describe the component, in kebab-case (`.timeline-item`, `.cv-download-trigger`).

## 5. Safe DOM

- Data reaches the page through `textContent` or created elements, never through `innerHTML` built from data.
- `innerHTML` is acceptable only for static markup that the code itself owns, such as the shared fragments from `components/` or a fixed spinner icon.

## 6. Forms

- The contact form (`contacto.html`) has a `<label>` for every field and an error element per field (`error-<field>`), which nothing ties to its field yet (section 10). `js/contact.js` validates with the rules in `js/config.js` before sending: name (letters and spaces, 2 to 80), e-mail, phone (7 to 15 digits) and message (required, at most 500 characters).
- The server must repeat every rule (C4.3); today it checks only that name, e-mail and message are present. Messages to the user are short, cordial Spanish (C4.4).

## 7. Accessibility

- WCAG 2.2 AA: semantic HTML, a label for every control, visible focus, a keyboard path to everything, focus moved into a dialog and back out of it, 44 px targets, enough contrast, and no information carried by color alone.
- Motion respects `prefers-reduced-motion`.
- The axe scan reports zero violations on every touched page.

## 8. Performance

- Load a third-party script only on the pages that use it, and heavy ones only when they are needed.
- Images are sized for their slot and compressed; decorative images have an empty `alt`.

## 9. Testing

- `node:test` for pure modules (validation, formatting).
- Playwright with playwright-bdd and page objects for behavior in a real browser, at desktop and mobile widths, against the local server with Airtable and EmailJS replaced at the network boundary. One worker locally, one heavy suite at a time.
- `@axe-core/playwright` on every touched page.
- Each test carries its scenario key: `// spec: <key>` before a `node:test` test, `@spec:<key>` on a Gherkin scenario.

## 10. Known gaps in the current front end

Besides the cross-layer gaps in [base standards](base-standards.md), section 13:

| Gap | Planned change |
|---|---|
| html2pdf.js loads on every page before anyone asks for the CV (the CV button sits in the shared header). Its script tag comes before `js/main.js`, so the header, the menu, the footer and the contact form wait for a server of a third party | `fix-cv-generation` |
| A CV failure is silent: a failed read, an empty `Profile` or a record without `Period` still marks the data ready, so the PDF is saved empty or partial with no message; `window.cvDataReady` is never reset, so a second download can print before its data loads | `fix-cv-generation` |
| When html2pdf.js is missing or fails, the overlay of the CV stays over the page until the visitor loads it again. A second key press on the button, while the first download runs, leaves an overlay too | `fix-cv-generation` |
| The CV lists the positions by the last word of `Period`. In the texts of the site that word is a place, so the order is not by date ([data model](../reference/data-model.md#experience)). For the studies, the skills, the projects and the methodologies the page asks for no order, so they come as Airtable returns them | `fix-cv-generation` |
| Phones and tablets have no way to the CV: `css/layout.css` hides its only button at 968 px or less, and the mobile menu has none. Zoom does the same on a computer: a window of 1920 px at 200 % is 960 px wide | `fix-cv-generation` |
| The mobile menu hangs from a fixed header and has no scroll of its own. In a window lower than 533 px, such as a phone on its side or a computer with zoom, its last links are out of reach (WCAG 1.4.4 and 1.4.10). The footer links to only five of the eight pages | `fix-cv-generation`, with the new link to the CV or before it |
| The PDF of the CV is a picture: the library draws the page on a canvas, so the file has no text to search, to copy or to read aloud (WCAG 1.1.1 and 1.4.5). No option of the library changes that. The print engine of a browser writes real text | `fix-cv-generation` |
| The PDF of the CV ends with an empty page when its data fits in two (seen on 2026-12-28 in Chrome 159, with invented data). The sheet is exactly two pages high (`cv-print.html`, lines 49 and 61). Drawn at double scale, its height is rounded up, and the library starts another page for the two pixels that are left | `fix-cv-generation` |
| No Subresource Integrity on CDN resources. The EmailJS SDK (`contacto.html`, line 148) floats within major 3 and serves only a fallback in `js/services/email-service.js` (line 52) that can never work: `js/config.js` holds placeholders, no file may hold the real keys, and no route serves them any more | `harden-contact-email`, which deletes the EmailJS script and its fallback instead of pinning them |
| `js/main.js` keeps four unused local variables (lines 21-24: `nav`, `scroll`, `cv`, `contact`). Dropping only the bindings would leave bare `new X()` statements, which ESLint's core rule `no-new` reports; the fix is a start function per module | `lint-and-complexity-gates` |
| Browser code still writes debugging output, against the base standards (section 6): `console.log` and `console.warn` in `js/contact.js` (lines 105 and 109) and in `js/services/email-service.js` (lines 41, 46, 48 and 60). The other `console` calls report real errors with `console.error`, which section 6 allows when they carry no personal data | `harden-contact-email` |
| The rules of the contact form refuse real names (an apostrophe, a hyphen, a dot, a letter outside Latin-1) and phones with a country code or a space, so those visitors cannot send their message ([data model](../reference/data-model.md#validation-rules)) | `contact-data-consent`, in the form and in the server at once |
| A message that is sent before `js/main.js` has started, or with no JavaScript, is lost: the browser posts the form to the page, and nothing reads it | `contact-data-consent` |
| The contact form tells a screen reader nothing: no error, no failure and no success is announced, no error is tied to its field, the dialog has no name, and the focus stays behind it (WCAG 4.1.3, 1.3.1, 4.1.2 and 2.4.3) | `harden-contact-email` for the attributes of the markup, and `contact-data-consent` for the module |
| `Navigation` throws a `TypeError` at each click on a link when the header did not load, because `closeMenu` uses the menu without a check. It only fills the console | `content-and-accessibility-fixes` |
| Six public pages do not load the Inter and Montserrat fonts that `css/base.css` uses, so they fall back to the browser's sans-serif. At 320 px two headings of `certificaciones.html` are already cut, and Montserrat is wider, so both are repaired together | `content-and-accessibility-fixes` |
| `og:image` and `twitter:image` point to `assets/og-image.png`, which does not exist (the server answers a missing file with `index.html`). Once it exists, `README.md` can show it as its preview again | `content-and-accessibility-fixes` |
| `proyectos.html` has an inline script that defines globals for its slider, inline `onclick` handlers, and an inline `<style>` with literal colors | `content-and-accessibility-fixes` |
| No `prefers-reduced-motion` support | `content-and-accessibility-fixes` |
| The pages miss other rules of section 7: contrast in three places, seven pages with no `h1`, two buttons with no name, information that only an icon or its `title` gives, and targets under 44 px | `content-and-accessibility-fixes`. `browser-test-suite` registers each fault that its rules find |
| `assets/profile.png` weighs about 2.2 MB, and the CV loads it too, for a circle of 100 px. `favicon.png` and `apple-touch-icon.png` are one same JPEG of 1024 px and 86 kB, named as PNG | `content-and-accessibility-fixes` |
| Nothing measures the browser code: the modules of `js/` and the scripts inside the pages have no test. The coverage check fails a change that touches that code ([development guide](development-guide.md#the-gates)) | The browser suite ([development guide](development-guide.md#web-gates)), which comes before any change to browser code |
