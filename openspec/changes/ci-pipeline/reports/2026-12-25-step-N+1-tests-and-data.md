# Step N+1: full suites and data state

On 2026-12-25, on the code of `503aa61`, on Windows 11 with Node.js 26.15.1. The commands ran one at a time, with nothing else heavy running.

| Command | Tests | Pass | Fail | Skipped | Time | Status |
|---|---|---|---|---|---|---|
| `npm test` | 1,348 | 1,348 | 0 | 0 | 35 s | 0 |
| `npm run test:coverage` | 1,348 | 1,348 | 0 | 0 | 41 s | 0 |

- **Coverage:** 59.68 % of the lines of the app and 89.13 % of its branches, over their floors of 59 % and 89 %. All 85 files of the tooling reach their minimums.
- **Data:** no test reached Airtable or EmailJS. A test double answers for both, and the server gets invented values and no `.env`. There is no database state to restore.
- **In CI:** the same suites pass on Linux ([verification report](2026-12-22-verification.md), 11.6).
- **Missing:** the browser suite, which waits for the owner's answer to question 2 of the pull request.
