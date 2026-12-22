# Verification report: cleanup-unused-files

The evidence for each task of [tasks.md](../tasks.md), in task order. The commands ran on 2026-12-22 in Git Bash on Windows 11, with Node 26.15.1, npm 11.21.3, Git 2.56.1 and OpenSpec 2.0.0. The check scripts sit next to this file.

## 0. Setup

- **0.1** `git branch --show-current` prints `fix/cleanup-unused-files`, and `git merge-base --is-ancestor feat/bootstrap-spec-toolchain HEAD` exits 0.
- **0.2** The owner approved the adoption plan and its Phase 2 queue, which names this change first, on 2026-12-22, in the session that planned the adoption, after asking for unused files to be removed. Pull request #1 records the plan. The owner reviews this plan in pull request #2 before the merge.
- **0.3** `openspec/release-scope.json` parses as JSON and holds `{ "change": "cleanup-unused-files", "scope": "in" }`.
- **0.4** Pull request #2, section "Questions for the owner", asks for Render's build and start commands, whether `NODE_ENV` or another setting leaves out development dependencies, and whether the build installs from the lockfile. The Render open question of the development guide asks the last two as well since task 2.5. The answer is task 7.1.

## 1. Design review before code

- **1.1** Two reviews ran on 2026-12-22, each in its own session: `application-security`, and `software-architect` together with `devops-infrastructure`. Both read the code and the plan at commit `5b25f66` and changed nothing. Their 15 findings, 5 of them major and none blocking, were checked against the code and folded into the artifacts before any change to code or packages. [design.md](../design.md), section "Review before code", lists each finding and what changed. Facts checked again here before they were written down:
  - The route came with commit `429cfbf` (2026-04-24), which `origin/main` contains.
  - A scan of all 24 commits, with values masked, found no EmailJS service or template id and no key value. The only environment file ever committed is `.env.example`, with empty values.
  - `assets/signature.png` is 36 bytes in git; the working copy has 37 because it was checked out with CRLF before `.gitattributes` existed.
  - The two mockups were inspected: generated illustrations, fictional brands and people, garbled text, no real system.
  - `README.md` (local setup) tells readers to put the Airtable token and the EmailJS identifiers in `js/config.js`.

## 2. Dependencies

No command ran `npm audit fix`, and every install passed `--ignore-scripts`.

- **2.1** Both audits ran on the lockfile of commit `21a17ce`, before any package change. Their counts are in the table of 2.4.
- **2.2** `package.json` no longer lists `live-server`, and lists `jsdom` (`^22.1.0`) and `puppeteer` (`^24.15.0`) under `devDependencies`, with the same ranges. `npm install --package-lock-only --ignore-scripts --no-audit --no-fund` exited 0. The gate passed:
  - `node lockfile-compare.cjs <lockfile of 21a17ce> package-lock.json live-server` exited 0 and reported no problem:
    - 409 entries before and 241 after;
    - none added;
    - 168 removed, exactly the packages that only `live-server` needed;
    - every retained entry kept its `version`, `resolved` and `integrity`, and 149 of them changed only a `dev`, `devOptional` or `optional` flag;
    - the flags match reachability: 92 runtime entries and 149 development-only ones.
  - Controls of the script itself:
    - compared with itself, the old lockfile reports only the 168 entries that only `live-server` needed, as still present, and no flag problem. So the script's reachability agrees with npm's own flags;
    - a copy with a changed `express` version is reported.
  - `npm ls --package-lock-only` and `npm ls --package-lock-only --omit=dev` exit 0. The second lists axios 1.15.2, cors 2.8.6, dotenv 17.4.2 and express 5.2.1.
- **2.3** `npm ci --omit=dev --ignore-scripts --no-audit --no-fund` added 92 packages and exited 0. `npm ls --omit=dev` exited 0 and listed axios@1.15.2, cors@2.8.6, dotenv@17.4.2 and express@5.2.1. `node_modules` holds no `jsdom`, `puppeteer` or `live-server`.
- **2.4** Both audits ran again on the new lockfile. `node audit-compare.cjs <before> <after>` compared each with its run of 2.1 and exited 0: no advisory is new, by package and advisory URL. Its control: run with the reports in reverse order, it reports the advisories that are gone and exits 1.

  | Audit | Critical | High | Moderate | Low | Total |
  |---|---|---|---|---|---|
  | `npm audit`, before (2.1) | 2 | 22 | 7 | 1 | 32 |
  | `npm audit`, after | 1 | 16 | 2 | 1 | 20 |
  | `npm audit --omit=dev`, before (2.1) | 1 | 16 | 2 | 1 | 20 |
  | `npm audit --omit=dev`, after | 1 | 4 | 1 | 0 | 6 |

  No longer flagged:
  - in the full audit, the 12 packages of `live-server`'s tree: anymatch, braces, chokidar, decode-uri-component, http-auth, live-server, micromatch, morgan, readdirp, source-map-resolve, uuid and websocket-driver. None is left in the lockfile;
  - in the production audit, the 14 packages that only the scripts load.

  What remains, and the change that owns it. The backend standards record the same split in two known-gap rows (section 9).

  | Packages | Loaded by | Severity | Fix | Owner |
  |---|---|---|---|---|
  | `proxy-addr` | the server (Express) | critical | within the current version ranges | `ci-pipeline` |
  | `axios` (28 advisories: 12 high, 15 moderate, 1 low), `body-parser`, `follow-redirects`, `form-data` | the server | high | within the current version ranges | `ci-pipeline` |
  | `qs` | the server (Express) | moderate | within the current version ranges | `ci-pipeline` |
  | `basic-ftp`, `ip-address`, `js-yaml` and `ws` (high), `semver` (moderate), `@tootallnate/once` (low) | the scripts only | as listed | within the current version ranges | `fix-cv-generation` |
  | `puppeteer`, `puppeteer-core`, `@puppeteer/browsers`, `chromium-bidi`, `extract-zip`, `zod` | the scripts only | high | Puppeteer 26.3.0, a new major version | `fix-cv-generation`; the upgrade is its own planned change |
  | `jsdom`, `parse5` | the scripts only | high | jsdom 31.3.0, a new major version | `fix-cv-generation`; the upgrade is its own planned change |

  The critical `proxy-addr` advisory is IP spoofing through a trusted IPv4-mapped IPv6 subnet. `server.js` sets no `trust proxy`, so it configures no trusted subnet. Nothing is upgraded in this change: constitution 5.8 lands an upgrade as a reviewed change with green suites, and no suite exists yet. `ci-pipeline`, next in the queue, adds the suites and the audit gate. `fix-cv-generation` owns both scripts and decides whether they stay; no suite covers them.
- **2.5** The backend standards' stack table names jsdom and Puppeteer as development dependencies. Their known-gap row for the runtime dependencies is replaced by the two advisory rows of 2.4. The `devops-infrastructure` agent says the same. The Render open question of the development guide now also asks whether the build installs from the lockfile and whether it leaves out development dependencies. The task's text was widened to cover these records before it was ticked.
