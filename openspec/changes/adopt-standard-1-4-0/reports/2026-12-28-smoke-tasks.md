# Smoke tasks of the eight specialists, 2026-12-28

Each specialist answered one small question about this project at the start of its first review, before it read the plan (task 1.2). The answer was written down beforehand, from the code of `bc8eaf5`. Claude Code loads an agent's definition from the main checkout, which still had the old one. So the prompt named the new definition, in the reviewed tree, and the specialist read it first.

| Specialist | Question | Known answer | Its answer | Result |
|---|---|---|---|---|
| `software-architect` | Which route makes two calls to a provider, what does the browser get when only one is refused, and which test proves it? | `POST /api/send-email`. An error with the status of the refused call, although the other e-mail may have left. `test/provider-failures.test.cjs:75` | The same, with the lines of the server, and the status that it gives when the provider names none | Right |
