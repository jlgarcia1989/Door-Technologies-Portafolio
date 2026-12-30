# Smoke tasks of the eight specialists, 2026-12-28

Each specialist answered one small question about this project at the start of its first review, before it read the plan (task 1.2). The answer was written down beforehand, from the code of `bc8eaf5`. Claude Code loads an agent's definition from the main checkout, which still had the old one. So the prompt named the new definition, in the reviewed tree, and the specialist read it first.

| Specialist | Question | Known answer | Its answer | Result |
|---|---|---|---|---|
| `software-architect` | Which route makes two calls to a provider, what does the browser get when only one is refused, and which test proves it? | `POST /api/send-email`. An error with the status of the refused call, although the other e-mail may have left. `test/provider-failures.test.cjs:75` | The same, with the lines of the server, and the status that it gives when the provider names none | Right |
| `devops-infrastructure` | Which name does the aggregate check have in a stacked pull request, and why? | `ci-required (informational)`, `.github/workflows/ci.yml:190`: such a pull request selects its jobs from the branch of its parent, so its result must not count once it targets `main` | The same, with the lines of the workflow | Right |
| `application-security` | Which environment variables of the server hold a secret, and what does each route do when one is missing? | `AIRTABLE_API_KEY`: both data routes answer 500 with a fixed text and call nobody. `EMAILJS_PRIVATE_KEY`: the e-mail route goes on without it | The same, with the lines of the server. It added that the pages and the fallback use neither | Right |
| `database-administrator` | How many tables does the data model list, and which one holds what the visitors write? | Seven. `Contact Form Submissions` | The same, with the line of each table | Right |
