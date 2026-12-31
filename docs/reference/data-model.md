# Data model

DoorPortafolio has no database of its own. Its data lives in one Airtable base, the production database set by `AIRTABLE_BASE_ID` (when the variable is unset, `server.js` falls back to a base id written in the code), and the browser reaches it only through the server's proxy ([API specification](api-spec.yml)).

This document lists the tables and fields **as the code uses them**. It was written from the code alone: nobody reads the base to document it ([AGENTS.md](../../AGENTS.md), section 8). Field types are therefore inferred from use, and the base may hold fields the code does not touch.

## Tables

The code addresses the CV tables by id in `cv-print.html` and by name in `scripts/scrape-to-airtable.js`; Airtable accepts either. Whether each id and name refer to the same table cannot be confirmed from the code.

"Written by: scraper" names the fields that `scripts/scrape-to-airtable.js` is written to fill. As committed it writes nothing: its credentials are placeholders, and its Experience step throws ([backend standards](../standards/backend-standards.md), section 9). Run with real credentials, it would delete the `Profile` record and create a new one with only the six fields it fills, losing `Location`, `DocType`, `DocNumber` and `SignatureAttachment`, and then stop at the Experience step. If Airtable refused the new record or the deletion, `Profile` would end up empty or with two records.

### Profile

Id `tbljXD6t94CrciNfY`, name `Profile`. The CV expects one record, and nothing checks it: with more, it uses the first one returned.

| Field | Use in the code | Read by | Written by |
|---|---|---|---|
| `Name` | Full name | `cv-print.html` | scraper |
| `Role` | Professional title | `cv-print.html` | scraper |
| `Summary` | Profile summary | `cv-print.html` | scraper |
| `Email` | Contact e-mail | `cv-print.html` | scraper |
| `Phone` | Contact phone | `cv-print.html` | scraper |
| `Location` | City; the CV shows "Bogotá, CO" when it is empty | `cv-print.html` | — |
| `DocType` | Identity document type, printed next to the signature | `cv-print.html` | — |
| `DocNumber` | Identity document number, printed next to the signature | `cv-print.html` | — |
| `SignatureAttachment` | Attachment; the CV shows the first file's `url` | `cv-print.html` | — |
| `LinkedIn` | Profile URL | — | scraper |

### Experience

Id `tblhfy79NxXwYR2lx`, name `Experience`. One record per position.

| Field | Use in the code | Read by | Written by |
|---|---|---|---|
| `Company` | Employer | `cv-print.html` | scraper |
| `Role` | Position | `cv-print.html` | scraper |
| `Period` | Text such as a date range. The CV sorts the records by the last space-separated word of this field, as text, in descending order; the site's values end with a place in parentheses, so that order is not by date. A record without `Period` stops the CV's rendering | `cv-print.html` | scraper |
| `Description` | Summary of the position | `cv-print.html` | scraper |
| `Order` | Display order (number) | — | scraper |

### Education

Id `tblOTJIY7nVmorarq`. One record per degree.

| Field | Use in the code | Read by | Written by |
|---|---|---|---|
| `Degree` | Title obtained | `cv-print.html` | — |
| `Institution` | School or university | `cv-print.html` | — |

### Skills

Id `tblnBsRPjjTlBzO7g`, name `Skills`. One record per category.

| Field | Use in the code | Read by | Written by |
|---|---|---|---|
| `Category` | Category title | — | scraper |
| `SkillList` | Comma-separated skills; the CV shows each one as a pill | `cv-print.html` | scraper |

### Projects

Id `tbld0xgYdNt2h2MLw`, name `Projects`. One record per project.

| Field | Use in the code | Read by | Written by |
|---|---|---|---|
| `Title` | Project name | `cv-print.html` | scraper |
| `TechStack` | Technologies; the scraper writes the same constant for every project | `cv-print.html` | scraper |
| `Description` | Summary | `cv-print.html` | scraper |
| `Link` | URL; the scraper writes the same constant for every project | — | scraper |

### Methodologies

Id `tbl7wRJ4nRr6Sf9IF` (the code calls it `METHODS`; its name in the base is not in the code). One record per methodology or lab.

| Field | Use in the code | Read by | Written by |
|---|---|---|---|
| `Title` | Name | `cv-print.html` | — |
| `Summary` | Short description | `cv-print.html` | — |
| `Stack` | Technologies | `cv-print.html` | — |

### Contact Form Submissions

Addressed by name only: `js/contact.js` writes to `Contact Form Submissions` when `CONFIG.AIRTABLE.TABLE_ID` in `js/config.js` holds its placeholder, which is the committed state. One record per submission.

| Field | Use in the code | Read by | Written by |
|---|---|---|---|
| `Name` | Visitor's name | — | `js/contact.js` |
| `Email` | Visitor's e-mail | — | `js/contact.js` |
| `Phone` | Visitor's phone | — | `js/contact.js` |
| `Message` | Visitor's message | — | `js/contact.js` |

The site writes a submission and sends the e-mails at the same time; a failed write is logged in the browser and does not stop the e-mails.

## Personal data

Colombia's Ley 1581 de 2012 applies ([constitution](../constitution.md), project adaptation).

| Whose | Data | Where it goes |
|---|---|---|
| Visitors | Name, e-mail, phone, message | `Contact Form Submissions`; the notification e-mail to the owner and the confirmation e-mail to the visitor, both through EmailJS; and the mailboxes that receive them |
| Visitors | IP address, and what a browser tells of itself in each request | The host of the site, and the hosts of the fonts, icons and libraries that a page loads |
| Visitors | What an export of the base holds | The two encrypted places of each export, until its last day ([infrastructure notes](../infra/README.md#before-a-release)) |
| The owner | E-mail, phone, identity document type and number, signature | `Profile`; the CV made from it |
| The owner | Personal data that the owner has to decide on | The public history of this repository, in a CV PDF that `cleanup-unused-files` deleted from `assets/` (finding AS-10 of the `application-security` agent) |
| The owner | E-mail, phone (as a WhatsApp link) and a street address | `components/footer.html`, shown on every page, and `contacto.html` |
| The owner | E-mail, phone and LinkedIn URL | Written in `scripts/scrape-to-airtable.js`, which copies them to `Profile` |
| The owner | Two addresses for the notification e-mail | Written in `js/services/email-service.js` and in `server.js` |

Not defined yet: the consent text, the retention period and the deletion process for submissions (`contact-data-consent`). Finding AS-1 of the `application-security` agent also affects this data (`secure-airtable-proxy`).

## Validation rules

The contact form's contract, defined in `js/config.js` (`CONFIG.VALIDATION`) and applied by `js/contact.js`; `contacto.html` repeats the 500-character limit in the field's `maxlength` and the counter's initial text. The server must apply the same rules (C4.3); today it checks only that name, e-mail and message are present. The rules refuse real names and phones ([frontend standards](../standards/frontend-standards.md#10-known-gaps-in-the-current-front-end)), so they change before the server repeats them.

| Field | Rule |
|---|---|
| Name | `^[A-Za-zÀ-ÿñÑ\s]{2,80}$`: 2 to 80 characters among ASCII letters, the Latin-1 range À to ÿ (which also holds × and ÷) and whitespace (tabs and line breaks included) |
| E-mail | `^[^\s@]+@[^\s@]+\.[^\s@]{2,}$` |
| Phone | `^\d{7,15}$`: 7 to 15 digits, required in the browser |
| Message | Required, at most 500 characters |
