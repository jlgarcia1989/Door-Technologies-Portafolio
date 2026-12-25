# Infrastructure

What DoorPortafolio runs on, who controls each part, and where its configuration lives. Changes to any of it follow [AGENTS.md](../../AGENTS.md), section 8: agents never change Render, never touch the Airtable base and never send e-mail.

## Components

| Component | What | Configuration | Who changes it |
|---|---|---|---|
| Hosting | A Render web service that serves `main`. Every merge is treated as a release; whether auto-deploy is on is an open question. Its build and start commands live only in Render's settings (the repository has no Render file); the project's start script is `npm start` (`node server.js`) | Render's settings and environment variables | The owner only |
| Data | One Airtable base: the CV content and the contact submissions ([data model](../reference/data-model.md)) | `AIRTABLE_BASE_ID`, `AIRTABLE_API_KEY` | The owner; schema changes through an OpenSpec change |
| E-mail | EmailJS: one service and one or two templates (the notification template and, when `EMAILJS_AUTOREPLY_TEMPLATE_ID` is set, an auto-reply template), called from the server | `EMAILJS_*` variables | The owner |
| Source | GitHub, `jlgarcia1989/Door-Technologies-Portafolio` (public): squash merges only, branch deleted after merge (set on 2026-12-22) | Repository settings | The owner |
| Browser libraries | cdnjs (html2pdf.js, Font Awesome), jsDelivr (EmailJS SDK), Google Fonts | The pages' `<head>` (styles and fonts) and the end of their `<body>` (scripts) | An OpenSpec change |
| Domain | `juliangarcia-portfolio.com`, used by the canonical URLs, Open Graph tags and `sitemap.xml` | DNS, outside the repository | The owner |

## Environment variables

`server.js` reads these; [.env.example](../../.env.example) lists the names, never the values.

| Name | Required | Purpose |
|---|---|---|
| `PORT` | No (3000) | Listening port; Render sets it |
| `AIRTABLE_API_KEY` | Yes | Airtable personal access token |
| `AIRTABLE_BASE_ID` | Yes | The Airtable base (today the code also has a hard-coded fallback) |
| `EMAILJS_SERVICE_ID` | Yes | EmailJS service |
| `EMAILJS_TEMPLATE_ID` | Yes | Notification template |
| `EMAILJS_AUTOREPLY_TEMPLATE_ID` | No | Confirmation template; falls back to the notification template |
| `EMAILJS_PUBLIC_KEY` | Yes | EmailJS public key (`user_id`) |
| `EMAILJS_PRIVATE_KEY` | No | EmailJS private key (`accessToken`) for sends from the server |

Express itself also reads `NODE_ENV`: unless it is `production`, Express's default error pages include the stack trace. Whether Render sets it is an open question.

## Continuous integration

No workflow runs yet. The change `ci-pipeline` adds one, with a single aggregate check. The owner approved the actions and tools that it uses on 2026-12-24. Until it lands, the gates run by hand ([development guide](../standards/development-guide.md#the-gates)).

`.github/dependabot.yml` is in place, and acts once it reaches `main`. Every month it opens one pull request with the updates of the GitHub actions, and one with npm's minor and patch updates. It takes no version younger than five days, and no major version. Its security updates, once the owner turns them on, come at any time, in one pull request for all the packages of npm that have an alert, and they can bring a major version.

## Reviewing a pull request

GitHub shows the changes of some files closed, with only their name, because it takes them for generated ones:

- `package-lock.json`;
- anything in a `node_modules` folder, which this repository never holds;
- what `.gitattributes` marks with `linguist-generated`;
- a file whose name or text looks generated, such as a minified one.

Open each closed file before you approve the pull request. What it holds reaches production like the rest.

Some changes are not there at all, or only in part:

- of a long change in one file, GitHub loads the first 400 lines or 20 KB by itself. Ask it for the rest;
- it leaves out what is over its [limits](https://docs.github.com/en/repositories/creating-and-managing-repositories/repository-limits): 20,000 lines or 1 MB in a pull request, 20,000 lines or 500 KB in a file, and 300 files (read on 2026-12-25). Review such a pull request commit by commit;
- git shows no lines of a file that it takes for a binary one, and a single zero byte among the first 8,000 of a text is enough for that. Read that file on your machine: `git diff --text origin/main...origin/<branch> -- <file>`.

## Open questions

Render's build command, Node.js version, time zone, `NODE_ENV` and auto-deploy setting, and whether the domain points at it, are recorded in the [development guide](../standards/development-guide.md#open-questions). Only the owner checks them.

## Documents in this folder

This index is the only document so far. Each new infrastructure document is listed here when it is added.
