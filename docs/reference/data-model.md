# Data model

DoorPortafolio has no database of its own. Its data lives in one Airtable base, the production database set by `AIRTABLE_BASE_ID`, and the browser reaches it only through the server's proxy ([API specification](api-spec.yml)).

This document lists the tables and fields **as the code uses them**. It was written from the code alone: nobody reads the base to document it ([AGENTS.md](../../AGENTS.md), section 8). Field types are therefore inferred from use, and the base may hold fields the code does not touch.

## Tables

The code addresses the CV tables by id in `cv-print.html` and by name in `scripts/scrape-to-airtable.js`; Airtable accepts either. Whether each id and name refer to the same table cannot be confirmed from the code.

### Profile

Id `tbljXD6t94CrciNfY`, name `Profile`. One record: the CV uses the first one returned.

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
| `Period` | Text such as a date range; the CV sorts by its last word, as text, newest first | `cv-print.html` | scraper |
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
| `TechStack` | Technologies | `cv-print.html` | scraper |
| `Description` | Summary | `cv-print.html` | scraper |
| `Link` | URL | — | scraper |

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
| Visitors | Name, e-mail, phone, message | `Contact Form Submissions`; the notification e-mail to the owner; the confirmation e-mail to the visitor (both through EmailJS) |
| The owner | E-mail, phone, identity document type and number, signature | `Profile`; the CV that any visitor can download |

Not defined yet: the consent text, the retention period and the deletion process for submissions (`contact-data-consent`). The proxy lets any visitor read any table today, contact submissions included (`secure-airtable-proxy`).

## Validation rules

The contact form's contract, defined once in `js/config.js` (`CONFIG.VALIDATION`) and applied by `js/contact.js`. The server must apply the same rules (C4.3); today it checks only that name, e-mail and message are present.

| Field | Rule |
|---|---|
| Name | `^[A-Za-zÀ-ÿñÑ\s]{2,80}$`: letters, accented letters and spaces, 2 to 80 characters |
| E-mail | `^[^\s@]+@[^\s@]+\.[^\s@]{2,}$` |
| Phone | `^\d{7,15}$`: 7 to 15 digits, required in the browser |
| Message | Required, at most 500 characters |
