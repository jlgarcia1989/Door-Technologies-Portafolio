# Proposal

## Why

The owner wants the site on Vercel instead of Render (2026-12-25, confirmed on 2026-12-28). Today the way the site is built and started lives only in Render's settings, so nobody can review it. This change moves the hosting, keeps the technology, and puts that configuration in the repository.

## What Changes

- **Two parts on one host:** Vercel serves the pages, styles, modules and images as static files, and runs the same Express application as one function for `/api/` (design D1).
- **`vercel.json`**, new at the root: what is published, how the API is reached, and which branch is released (design D2, D3, D5).
- **`api/index.js`**, new: the function's entry. It hands over the application of `server.js` and holds no logic.
- **`server.js`:** it exports its application, and listens only when it is started directly. `node server.js` keeps working, so Render serves the site until the switch.
- **The year in the e-mails** is computed in the America/Bogota time zone, because Vercel reserves `TZ` and its clock is not the owner's (design D7).
- **Only the site's files are published.** Source, tests, documents and configuration are not.
- **No previews:** only `main` is published, and only production holds provider credentials (design D5, D6).
- **Node.js:** `engines.node` names the major version, the only thing that Vercel lets a project choose. After the switch, CI tests the newest release of that major (design D8).
- **Documents and rules:** every document that names Render follows, and `AGENTS.md` and `.claude/settings.json` protect Vercel as they protect Render today.
- **The switch of the domain,** in steps that the owner takes, with a way back at each one (design, Migration Plan).

No page, style, browser module or address changes, and no package is added.

## Capabilities

### New Capabilities

- `site-hosting`: what the public site publishes, from which branch, and that its addresses keep their answers whatever the host is.

### Modified Capabilities

None. `openspec/specs/` is empty. The scenarios of `provider-configuration` and `provider-failures` (change `ci-pipeline`) keep their text, and their tests also run through the function's entry.

## Impact

- **New files:** `vercel.json`, `api/index.js`, and their tests.
- **Changed files:** `server.js`, `package.json` (`engines`), the test harness, `coverage-scope.json`, `project-structure.json` (two exceptions), `.github/workflows/ci.yml` (Node.js version), `.claude/settings.json`, `AGENTS.md`, `.env.example`, the constitution's project adaptation, the infrastructure notes, the standards and the agents that name Render.
- **Production:** the merge changes nothing that a visitor sees, because Render keeps serving the site. Vercel serves it once the owner moves the DNS records.
- **Services:** Vercel becomes a processor of the contact data. Render stops being one when it is closed.
- **Cost:** Vercel Pro, 20 dollars a month with 20 dollars of usage included ([plan page](https://vercel.com/docs/plans/pro-plan), read on 2026-12-28).
- **Order:** the owner decided on 2026-12-28 that the API's known gaps close before the domain moves. So this change starts after `secure-airtable-proxy` and `harden-contact-email` are released, and is classified `out` of the release until then.
- **Out of scope:**
  - moving the site's files into another folder (`move-site-to-apps-landing`);
  - the answer to an unknown address, which `secure-airtable-proxy` defines and this change keeps;
  - rate limits and security headers, which belong to `secure-airtable-proxy` and `harden-contact-email`. Design D9 tells them what this host needs;
  - the consent and the privacy notice (`contact-data-consent`), which has to name Vercel.

## Constitution check

| Article | How this change meets it |
|---|---|
| 2.1 Small steps | One concern, the hosting. No file moves |
| 2.3 One canonical implementation | One Express application for both ways of starting it. A test compares what is published with what the server serves |
| 2.5 Spec first | This plan comes before code. The owner approves it in its pull request |
| 3.2, 3.3 Tests first, trace | Each scenario has a tagged test that fails first |
| 3.6 Coverage | `api/index.js` enters the measured scope |
| 4.1 Legal gate | Applies: a new processor of personal data, outside Colombia. `legal-compliance` reviews it (design, Legal and roles) |
| 4.2 Role gate | Does not apply: the site has no accounts |
| 5.1, 5.2 Real data | Tests keep the test double. The first checks on Vercel run with no provider credential |
| 5.3 Secrets | New credentials for Vercel, stored by the owner as write-only values for production only. No secret in `vercel.json` |
| 5.4 Personal data | Only a plan with a data processing agreement: Pro (design D6) |
| 5.8 Dependencies | No package. Vercel is the new service, approved by the owner on 2026-12-28 |
| 6.1 to 6.5 Git | A branch and a pull request of its own, stacked on #3 for the review of the plan. No merge without the owner's approval |
| 7.6 Structure | `vercel.json` and `api/` are exceptions that the owner approved on 2026-12-28 |
