# Development guide

Tools, pinned versions, commands and the origin of imported artifacts for this project. The rules live in [AGENTS.md](../../AGENTS.md) and [docs/constitution.md](../constitution.md); this guide holds the setup facts they point to.

## Tools and pinned versions

| Tool | Version | Where | Notes |
|---|---|---|---|
| Node.js | 26.15.1, on the development machine and in CI | `C:\Program Files\nodejs`; `NODE_VERSION` in the workflow | OpenSpec 2.0.0 needs 22.12.0 or later, and the tests need `module.registerHooks`, which came with 22.15.0 and 23.5.0. `package.json` has no `engines` field, and the version Render runs is an open question |
| npm | 11.21.3 | ships with Node.js | `package-lock.json` is versioned; install with `npm ci` |
| Git | 2.56.1 (Git for Windows) | — | Commands run in Git Bash |
| OpenSpec CLI | 2.0.0 | global npm package, `%APPDATA%\npm\openspec` | npm `@fission-ai/openspec`, integrity `sha512-TsGwEAWogMOhuI8npa3o8Y3popwqBIHLdbn80KGUv6rSExvlmY1kYNALMfSZG+qbliH9gffc+CWC4JPlkoFshw==`. Installed 2026-12-22. In CI, a step compares that integrity with the registry's, and then installs the CLI with `--ignore-scripts` and `--before=2026-12-20`, which fixes the versions of its whole tree |
| Playwright | 1.66.1, the standard's pin | 1.66.1, since 2026-12-31, approved by the owner | For assisted browser sessions ([AGENTS.md](../../AGENTS.md), section 8), and to draw a page for a review. The owner opened the consoles of Render and Vercel to such sessions on 2026-12-31, each with its own plan, and no plan has been approved yet. npm `playwright`, Apache-2.0, integrity `sha512-dc9JMi1mUPTn0lNKkxLZQBFbFV3pU2xJjjCKx6mNi20ipII36WjWGsf+Yh/J7HrL5dxl4QtR3G892K/FLabMPw==`. Its code is in `playwright-core`, the same version, integrity `sha512-lP5efAl+gYWinAxY57w9Nmrx84KG5xTxwNkMp+wygEFVXHLLjSIoVqRqW0DgJlLcTdr4qOKjyiyMb3tLHxJBAg==`. Whoever installs it compares both first, with the skill `bootstrap-spec-toolchain`. The browser suite uses `@playwright/test` at the same version |
| gitleaks | 8.30.1 | CI only | The step "No secret in the files or the history" downloads it from its release, and runs it only when its SHA-256 is the recorded one. MIT. Approved by the owner on 2026-12-24 |
| actionlint | 1.7.12 | CI only | The step "Lint the workflow" does the same with it. MIT. Approved by the owner on 2026-12-24 |
| GitHub CLI (`gh`) | not installed | — | Pull requests go through the GitHub REST API, authenticated with the credential git already uses |

Dependabot does not see gitleaks, actionlint or the OpenSpec CLI, and it is told to leave Playwright alone. So the monthly review looks at them by hand ([infrastructure notes](../infra/README.md#the-monthly-review)).

When Git Bash does not find `node` or `openspec`, put both folders on the path: `export PATH="/c/Program Files/nodejs:$(cygpath -u "$APPDATA")/npm:$PATH"`.

## After every clone

Agent links and git hooks are not versioned, so every clone needs this setup once. Run it in Git Bash from the repository root.

1. `git config core.symlinks true`
2. `bash scripts/link-agent-artifacts.sh` links the canonical agents and skills (`ai-specs/agents/`, `ai-specs/skills/` and `.agents/skills/`) into `.claude/agents/` and `.claude/skills/`, which are gitignored. Run it again in every new worktree, and whenever an agent or skill is added, renamed or removed, including by `openspec update`.
3. Install the `pre-push` hook, the standard's `templates/pre-push` at the pinned version, word for word. It blocks any push to `main`, including its deletion, and runs the structure check on the commit of each pushed ref. Until the change `structure-check` adds the check, it prints a warning for each pushed ref instead ([Project structure](#project-structure)). All the worktrees of a clone share its hooks folder. Reinstall the hook when `scripts/git-hooks/pre-push` changes:

   ```sh
   hooks_dir=$(git rev-parse --path-format=absolute --git-common-dir)/hooks
   cp scripts/git-hooks/pre-push "$hooks_dir/pre-push" && chmod +x "$hooks_dir/pre-push"
   [ "$(git rev-parse --path-format=absolute --git-path hooks)" = "$hooks_dir" ] && cmp scripts/git-hooks/pre-push "$hooks_dir/pre-push"
   ```

   The last line must exit 0. It fails when git runs hooks from another folder, because a hooks path is set in git's configuration: the copy would never run, and nothing on that machine would block a push to `main`. Stop and report then; agents never change that setting.

   To test it without pushing anything, feed it sample ref lines on standard input, as the standard's `configuration.md`, section 6, shows. `hook-cases.cjs`, in the `reports/` folder of the change `adopt-standard-1-2-0` (under `openspec/changes/archive/` once the change is archived), runs six such pushes: to `main`, to a branch, a branch deletion, a deletion of `main`, and two refs in either order. Run it on the installed hook after each install: `node hook-cases.cjs "$hooks_dir/pre-push"`.

4. `npm ci`, before running the server or any script.
5. Git's name and e-mail, which a new clone does not have. A worktree shares them already. In a clone inside `.worktrees/`, this copies them from the main checkout:

   ```sh
   git config user.name "$(git -C ../.. config user.name)"
   git config user.email "$(git -C ../.. config user.email)"
   ```

   Never set them with `--global`, which changes the whole machine. Every commit shows them in public, so another address would stay published for good.

`bash scripts/link-agent-artifacts.sh --check` changes nothing. It exits 1 when an entry in the link folders is missing, broken, stale, orphaned, duplicated or not a link; the `sync-agent-symlinks` skill explains each case. On Windows the script creates native symbolic links (`MSYS=winsymlinks:nativestrict`). They need Developer Mode or an elevated shell, and without either the script fails instead of copying the files.

## Commands

| Command | What it does | Notes |
|---|---|---|
| `npm ci` | Installs the exact versions in `package-lock.json` | The only way to set up dependencies |
| `npm test` | Runs every suite: the HTTP tests of `test/`, and the tests of the harness and of the gates | It needs no `.env` and no network ([The HTTP suite and its harness](#the-http-suite-and-its-harness)) |
| `npm run test:coverage` | Runs the same suites, and writes `artifacts/coverage/lcov.info` | The coverage check reads that report ([The gates](#the-gates)) |
| `npm start`, `npm run dev` | Run `node server.js` on `PORT` or 3000 | With a real `.env`, the server reaches the production Airtable base and sends real e-mail. Only the owner runs them; the deny rules block agents |
| `npm run generate-cv` | Prints `cv-print.html` to `assets/Julian_Garcia_CV_Premium.pdf` with Puppeteer | Broken today ([backend standards](backend-standards.md), section 9) |
| `npm run sync-cv` | Rewrites the CV tables of the real Airtable base from the pages, then runs `generate-cv` | Only the owner, after a verified export; the deny rules block agents |
| `openspec validate --specs --strict` | Validates the main specs | After every archive. CI validates the specs and the active changes on every run |
| `openspec list --json` | Lists the active changes | |
| `bash scripts/link-agent-artifacts.sh --check` | Checks the links in `.claude/agents/` and `.claude/skills/` | Part of the completion gate (`AGENTS.md`, section 6) |

### The gates

The change `ci-pipeline` brings these gates. Its design holds the rules of each one, with their reasons (decisions D4, D5, D7, D8 and D9). The agent runs them by hand before each commit. The workflow runs all of them but the lockfile check for upgrades, which only whoever upgrades can run. It leaves out the suites, the audit gate and the registry check when a change touches nothing of the app ([infrastructure notes](../infra/README.md#continuous-integration)).

| Command | What makes it fail |
|---|---|
| `node scripts/quality/coverage/coverage-check.mjs`, after `npm run test:coverage` | The app covers less than its floor; the changed lines reach less than 90 %, or less than 80 % of their branches; a file of the tooling is under those minimums; a critical module is under 100 %; an entry of an exclusion registry breaks its rules; or the change touches code that nothing measures, such as the browser code |
| `node scripts/quality/trace/trace-check.mjs` | A requirement or a scenario of the release has no test, or a tag names none. Its report goes to `artifacts/trace/` |
| `node scripts/quality/reviews/check-reviews.mjs` | A review of the change is missing, or its `review-record.json` says something that the difference contradicts ([The review record](#the-review-record)) |
| `node scripts/quality/docs/link-check.mjs` | A link between the documents leads nowhere, or would once an active change is archived. A link that leaves the folder of a change is written from the root (`/docs/…`). The check requests no outside address |
| `npm run audit:gate` | A package of production has a published advisory; a development package has one that the owner has not accepted in `scripts/quality/audit/audit-baseline.json`; an entry of that file has expired, or matches no advisory that npm still reports; or git tracks something that npm obeys first, an `.npmrc`, an `npm-shrinkwrap.json` or a `node_modules` folder. It needs the network |
| `node scripts/quality/lockfile/registry-check.mjs`, after any change of `package-lock.json` | An entry of the lockfile says something that npm's registry does not publish for that name and version, such as a dependency that the package does not have. It needs the network |
| `node scripts/quality/lockfile/lockfile-check.mjs --packages <name,name>`, after an upgrade | `package-lock.json` changed in a way that the named packages do not explain, or an entry does not come from npm's registry |
| `openspec validate --all --strict` | A main spec or an active change has a problem of form |

- **Exit codes** of the project's own gates: 0 when the gate passes, 1 when it fails and 2 when it cannot judge. Each one prints why. The audit gate also exits with 1 when npm gives it no report that it can use, as after a network error. The review check is the standard's program: it exits with 1 in both cases.
- **Floors** only go up. The coverage check and the trace check fail when a result is under its floor, and when a floor is lower than in the base. The coverage check also fails when a result beats its floor by a whole point, until somebody raises the floor.
- **The base:** the coverage check, the trace check, the review check and the lockfile check compare with `origin/main`. On a branch that is stacked on another one, name the branch of its parent: `--base origin/<parent>`.
- **The audit baseline:** on 2026-12-24 the owner accepted 23 advisories of the development packages until 2027-03-24. On 2026-12-31 the upgrade of `ws` and `js-yaml` ended seven of them, so 16 are left. The gate fails on a new one. It fails on each of these after that day, and as soon as npm no longer reports it, until its entry is removed. `fix-cv-generation` is the change that ends them.
- **The helpers of CI,** in `scripts/ci/`, are no gates, and `npm test` runs their tests. `node scripts/ci/ci-changes.mjs` prints whether a change needs the suites. By hand, it compares the last commit with `origin/main`, or with `--base`. The other modules there find the base of a change, select the jobs and read GitHub's API. `fetch-pinned-tool.sh` downloads gitleaks and actionlint in CI, and stops when a SHA-256 is not the recorded one.

### The review record

Every review of constitution C3.9 is mandatory in every change, and `openspec/changes/<change>/review-record.json` proves them. The change starts with a copy of `scripts/quality/reviews/review-record.json`. The standard's `templates/registries/README.md`, section 7, explains each field, and says what the program cannot see.

- **The order:** the design review by the eight specialists and the red runs, before the code; then the author's reading of the whole difference, the code review in a fresh session, and the eight specialists again ([mandatory steps](openspec-tasks-mandatory-steps.md)). Each line is written after its review, never before.
- **The fingerprint comes last,** when nothing else changes: `node scripts/quality/reviews/check-reviews.mjs --fingerprint` prints it. It leaves out the record, `tasks.md` and `reports/`. On a stacked branch, `--base origin/<parent>` goes with it. When the parent has merged and the branch has taken `main`, the fingerprint is the same.
- **The three files that come from the standard** (`check-reviews.mjs`, its tests and the template) are never edited here: the next version replaces them whole. `copied-files.test.mjs` holds their git blob hashes in the tag, and fails when one of them is another. The next version changes the hashes with the files.
- **`own-paths.json`** holds the paths that the program cannot know, by specialist. A specialist cannot answer "not touched" when one of them changed. The program accepts only the patterns there, so the reasons are here:

| Specialist | Paths | Why |
|---|---|---|
| `software-architect` | `cv-print.html`, `proyectos.html`, `.github/workflows/`, `scripts/git-hooks/` and `project-structure.json` | Code that runs, in files that the program does not take for code: two pages with inline scripts, the workflow and the hook. And the apps with their folders |
| `application-security` | `server.js`, `js/`, `components/`, the pages at the root, the script that fills the CV tables, and `scripts/generate-pdf.js` | Input from outside, personal data, calls to a service, what goes into a page, and the scripts that a page takes from other hosts |
| `application-security`, also | `test/support/`, `scripts/quality/audit/`, `AGENTS.md`, and the `.gitignore` and `.gitattributes` of any folder | What keeps the project safe: the harness that keeps the tests away from the real services, the list of accepted advisories, the file that keeps `.env` out of git, the one that can close a file to its reviewers on GitHub, and the safety rules |
| `database-administrator` | `server.js`, `js/contact.js`, `js/config.js`, `cv-print.html`, the script that fills the CV tables, `docs/reference/data-model.md`, `docs/reference/api-spec.yml`, `docs/infra/` and `AGENTS.md` | They name the tables and the fields of the store, or hold the rules on it and on its copies |
| `devops-infrastructure` | `server.js`, `docs/infra/`, `project-structure.json`, and the `.gitattributes` of any folder | The environment variables, the start of the server, and the release. The line endings of the hook and of the scripts, and the apps that the tests of the workflow read |
| `ui-ux-designer` | `js/`, `server.js`, `docs/standards/frontend-standards.md` and the two CV scripts | The browser modules draw what a visitor sees, and the server holds the design and the texts of the two e-mails. The frontend standards hold the rules of every screen, and the two scripts hold a text and the sheet of the CV |
| `legal-compliance` | The pages at the root, `components/`, `assets/`, `server.js`, `js/` and `scripts/generate-pdf.js` | The texts and images that a visitor sees, and what happens with personal data |
| `legal-compliance`, also | The script that fills the CV tables, `docs/infra/`, `docs/reference/data-model.md`, `AGENTS.md`, `package.json` and `package-lock.json` | The rules on personal data and on its copies, who receives it, and the licence of a package |
| `qa-test-architect` | `.github/workflows/`, `scripts/ci/` and `package.json` | Which tests run, with which flags, and which job reads their result |

  Each pattern names one path, or one file name in any folder: it starts with `^` and holds no `|`. `own-paths.test.mjs` fails when one matches no file of the repository, so whoever moves a file moves its pattern, and a change that brings a new file of this kind, such as `vercel.json`, brings its pattern with it. One pattern of `ui-ux-designer` serves the prototype of every change, in its folder and in the archive: `^openspec/changes/(?:archive/)?[^/]+/prototype/`. The first change with a prototype adds it with its code, and never a pull request that brings only a plan: this list counts as code, so the check would ask that plan for the red run of every scenario. The pattern of a folder, or of a kind of file, says only that something is left there: a change that moves files out of it brings their new pattern.

## The guarded merge

A pull request can be stacked on another one: its branch starts from the parent's branch, because the parent waits for the owner. No branch is ever rebased or force-pushed (`AGENTS.md`, section 8). While the parent is open, the child takes each new commit of the parent with a plain merge, and a grandchild then merges the child. After the parent is squash-merged, the child takes `main` through this guarded merge, in Git Bash.

**The owner's part.** Before the owner merges a parent, two things hold. Its head holds `main`'s tip: `git merge-base --is-ancestor origin/main <head>` exits 0; if not, the parent first takes `main` with a plain merge, which is safe for a branch that starts from `main`. And its child targets `main`, as constitution 6.5 asks: the agent retargets it through the API when the owner asks, or the owner does it in GitHub. Until the parent merges, the child's diff against `main` also shows the parent's commits. From the moment a child targets `main` until its guarded merge is pushed, the owner does not use GitHub's "Update branch", "Resolve conflicts" or "Squash and merge" on it. Each of them merges `main` against the old base, like the plain merge that the last paragraph forbids, and no step below can detect that afterwards.

Before the owner merges any pull request into `main`, two more things hold. Its head holds `main`'s tip, as above. And the latest check called `ci-required` on that head is green, in a run that a `pull_request` event started. The check of a stacked pull request, or of a run by hand, is called `ci-required (informational)`, and it does not count. Once the owner turns on the strict required check, GitHub asks for the same.

The merge names two commits, both read through the REST API from the parent's pull request once it is merged (`merged` is true and `base.ref` is `main`; until then, `merge_commit_sha` names a test merge commit): P, its head when it merged (`head.sha`), and S, the squash commit on `main` (`merge_commit_sha`). One commit, P, serves both guard A and guard B. With two different commits, a late commit of the parent that the child never merged would pass both guards and be lost.

1. `git fetch origin`, then record `main` and the child's tip once: `main=$(git rev-parse origin/main)` and `tip=$(git rev-parse HEAD)`. Every later step uses them. Two preconditions:
   - S is on `main`: `git merge-base --is-ancestor "$S" "$main"` exits 0;
   - S is not yet in the child: `git merge-base --is-ancestor "$S" HEAD` exits 1. If S is there, `main` was merged into the child before this recipe, for example with "Update branch", and no check can prove that tip. Stop and report.
2. Guard A: `git merge-base --is-ancestor "$P" HEAD` exits 0, so the child holds every commit that was merged. If it fails, merge P first with a plain `git merge "$P"`, and start again. If the clone lacks P, `git fetch origin pull/<number>/head` fetches it.
3. Guard B: `git rev-parse "$S^{tree}"` equals `git rev-parse "$P^{tree}"`, so the squash holds exactly the parent's content. If it fails:
   - When `main` gained a commit between the parent's last update and its squash, S's first parent is not in P: `git merge-base --is-ancestor "$S^1" "$P"` exits 1. Merge that first parent with a plain `git merge "$S^1"`. It holds none of the parent's content, so nothing that the child removed comes back. Then start again; this time guard B compares `git rev-parse "$S^{tree}"` with `git merge-tree --write-tree "$P" "$S^1"`.
   - In any other case, stop and report.
4. `git merge -s ours "$S"`: S becomes a parent of the child, and the child's tree stays as it is. Guards A and B make this safe: a three-way merge of the child and S, with base P, gives the child's own tree.
5. Guard C: `git rev-parse 'HEAD^{tree}'` equals `git rev-parse "$tip^{tree}"`.
6. `git merge "$main"`, a plain merge whose base is now S, so it brings only what `main` gained after the squash. Then two checks compare patch ids. `git patch-id --verbatim` ignores line numbers and the order of the files; unlike `--stable`, it counts whitespace, which carries meaning in YAML and in nested Markdown lists:
   - `git diff -U0 "$tip" HEAD | git patch-id --verbatim` equals `git diff -U0 "$S" "$main" | git patch-id --verbatim`: the merge brought exactly `main`'s later changes;
   - `git diff -U0 "$main" HEAD | git patch-id --verbatim` equals `git diff -U0 "$S" "$tip" | git patch-id --verbatim`: against `main`, the child differs by its own work only. This check starts from S, whose tree guard B proved: P's tree, or after the recovery the merge of P and S's first parent.

   When `main` gained nothing after the squash, the merge is already up to date, and both sides of the first check are empty.
7. Push, with a normal push, only when guard C and both checks hold. The report records P, S, `main`, the tip, the preconditions, the guards and the checks.
   - A check that differs without a conflict ends the attempt. `git reset --keep "$tip"` removes the local merges, which were never pushed, and the attempt is reported. A rename on `main` of a file that the child changed is one such case.
   - A conflict is resolved by hand, and each hunk is reviewed. Both checks must then hold with the conflicted paths left out (`-- . ':!<path>'` on each side of each check). For each conflicted path, the report shows `git diff "$S" "$main" -- <path>` and `git diff "$tip" HEAD -- <path>`. A conflict that cannot be resolved ends the attempt: `git merge --abort`, then `git reset --keep "$tip"`.

Never run a plain `git merge origin/main` before step 4, and never let GitHub's buttons do it. Its base would be the commit the parent started from, so it conflicts wherever the child edited the parent's lines again. Worse, it brings back, with no conflict, any line or file that the parent added and the child removed. A rebase is never used: it needs a force push, which the settings deny in every form, and it changes the commit ids that each change's evidence records.

## The HTTP suite and its harness

The HTTP tests (`test/*.test.cjs`) run the real `server.js` and send it requests. The harness in `test/support/` starts the server for them, and no agent starts it in any other way ([AGENTS.md](../../AGENTS.md), section 8). The suite is also the endpoint check of the mandatory steps (Step N+2). Design D3 of the change `ci-pipeline` holds each rule with its reason.

**Writing a test.** `test/provider-failures.test.cjs` is the shortest example.

- `startSite(t, options)`, in `site-under-test.cjs`, starts the server on a free port of 127.0.0.1, with a test double for Airtable and EmailJS. Both end with the test. `apiPaths` lists the `/api/` paths that the test may request, none by default. `configured` lists the provider variables that the server gets, all seven by default.
- `site.send(path, options)` is the request helper, and the only way in which a test calls the server: never `fetch` or another client.
- `site.double.answer('airtable', { status, body })` sets what a provider answers, and `cutShort: true` breaks that answer in the middle. `site.double.refuseProviderCalls()` drops the connection of each later call. `site.double.calls` holds what the server sent to the providers.
- `api-requests.cjs` holds the routes, a valid request for each of them with synthetic data, and `expectStatus`, which sends requests and checks their status.

**What the harness does in every test:**

- **Before the server starts:** once for each test file, a positive control sends two requests through the repository's axios, and the double must record both. Then the harness reads `server.js` and the local modules that it loads. It stops when one of them could call a provider without the double or read a `.env` file:
  - it loads a module that is not in the list of `test/support/preconditions.cjs` (`axios`, `cors`, `dotenv`, `express` and `path`), or loads one by a name that is not plain text. A change that needs another module adds its name to that list in the same pull request, with a double when the module opens a connection;
  - it uses one of Node.js's own clients, such as `fetch`;
  - it gives axios a proxy, an adapter, an agent, a socket or a transport of its own, or changes its defaults;
  - it loads dotenv with options.
- **No `.env` and no credential:** the server's working directory is a new temporary folder, where dotenv finds no `.env`. Its environment is built from scratch, and its provider variables hold values made up for the run.
- **No provider:** the proxy variables send every call of the server to the double, which forwards nothing. The test fails when the double refused a request, such as one to another address.
- **No leak:** the test fails when a response holds one of the values made up for the run.
- **Only the local server:** the request helper refuses every other address, and an `/api/` path that the test did not declare. It follows no redirect.

**Running it.** `npm test` runs every suite. For one file: `node --test --test-force-exit --require ./test/support/loads-guard.cjs <file>`. The first flag ends a test process that still has a server. The second keeps the test processes from loading dotenv, `server.js` or a CV script.

- Each run writes the requests of each test file to `artifacts/http/<test file>.md`, which git ignores: the method, path and status, with the length and SHA-256 of the body, never the body. A verification report copies the list that it needs. The file names the test file and not the tree under test, so copy it after each run against another repository (next point): the next run writes over it.
- `HARNESS_REPO_ROOT` names another repository to test, such as a worktree of an older commit, to see a test fail there. The axios installed in it must be 1.16.1 or later, or the positive control stops the tests. A tree with an older one, such as `main` before `ci-pipeline`, is tested with the harness of commit `1d6a8d3` of pull request #3, the last one before the upgrade: a server is proved with the packages that it is released with.

**A live demo** (the skill `show-spec-working`) starts the server with the same modules, from a script outside the repository.

## Project structure

- **The manifest:** [project-structure.json](../../project-structure.json) declares the repository's real layout, as the standard's `project-structure.md`, section 9, prescribes for an inherited product:
  - one app, `landing`: role `landing`, stack `node`, path `.` (the repository root), legacy layout;
  - no packages and no mappings;
  - 25 exceptions. Each names the rule it departs from, why the path is still there, and the change that removes it. The site's files go with `move-site-to-apps-landing`, its two CV scripts, its tests (`test`) and its `coverage-exclusions.json` included. The link script goes with `move-link-script-to-scripts-dev`, and `DOCUMENTACION.md` with `legacy-documents`.
  - The rules that no path can meet yet, such as a missing mandatory entry, are not exceptions: they are rows of the gap table below.
- **Its approval:** the owner approved the manifest on 2026-12-28, with the two exceptions that `ci-pipeline` adds, `test` and `coverage-exclusions.json`. Its `approval` fields, and each exception's `source`, `approvedBy` and `approvedOn`, record it. Every later change to apps, packages, mappings or exceptions renews that approval (section 9.1).
- **The structure check** (`scripts/quality/structure/check-structure.mjs`) does not exist yet. The change `structure-check` writes it with its tests, wires it into the `pre-push` hook and CI, and deletes their warning blocks. It starts after `ci-pipeline` and `.nvmrc`, and after the owner answers on the stack-row amendment.
- **The gap table:** the rules of the standard, at the version in the manifest, that this repository cannot apply yet, each closed by the change it names. A section number without a file name is one of the standard's `project-structure.md`. The last column holds the date on which the owner approved the row, or the change whose pull request asks for that approval. `AGENTS.md`, section 8, records the approved rows as a dated exception. That exception covers only the rows that the manifest's exceptions do not carry: the manifest records the three rows marked so, with their own approval. Each change deletes its row.

| Rule of the standard | Check item | Change that closes it | Owner's decision | Approved |
|---|---|---|---|---|
| The structure check exists and passes (C3.11, item 4; section 10) | All | `structure-check` | Its place in the queue | 2026-12-28 |
| `.nvmrc` at the root (section 2.1) | 2 | `ci-pipeline` | Production's Node.js version (pull request #3, question 1) | 2026-12-28 |
| `qa/`, the QA workspace, because the app's role is `landing` (section 2; the QA standard, section 1) | 2 | The browser suite ([Web gates](#web-gates)) | Where the browser suite goes (pull request #3, question 2) | 2026-12-28 |
| A stack row that fits the app (sections 5.2, 5.3 and 12) | 1, 4 | An amendment to the standard | Whether to propose it | 2026-12-28 |
| The app in `apps/landing/`, named by its folder (sections 2, 2.3, 3.2 and 9.2) | 2, carried by the manifest's exceptions | `move-site-to-apps-landing` | The move, and Render's root directory | 2026-12-28, with the manifest |
| No file directly in `scripts/` (section 7) | 8, carried by the manifest's exceptions | `move-site-to-apps-landing`, `move-link-script-to-scripts-dev` | The moves | 2026-12-28, with the manifest |
| Assisted sessions on the providers' consoles (constitution C5.9; the standard's `configuration.md`, section 16) | Playwright is on the machine, and no session was planned | The first change that plans a session | Given on 2026-12-31: Render and Vercel, and no other. The plan of each session is approved by itself | `move-hosting-to-vercel` |
| `DOCUMENTACION.md` at the root (section 2) | 2, carried by the manifest's exceptions | `legacy-documents` | The open question on the legacy documents | 2026-12-28, with the manifest |
| The web gates W1 to W5 (stack profiles) | None | The changes in [Web gates](#web-gates) | None | 2026-12-28 |
| The static gates of C3.5: lint at zero with ESLint, its core `complexity` and eslint-plugin-regexp, and cognitive complexity of 15 or less with Biome (stack profiles, section 10.2) | None | `lint-and-complexity-gates` | The threshold of ESLint's `complexity`, and the candidates, among them ESLint's `no-new` and Biome's `correctness` and `suspicious` groups, with their licences read | 2026-12-28 |
| Every script reaches the linters (C3.5): the inline scripts of `cv-print.html` and `proyectos.html` | None | `fix-cv-generation` and `content-and-accessibility-fixes`, which move them into modules, or `lint-and-complexity-gates`, which lints them in place | Which of the two | 2026-12-28 |
| The analyzer licence check as a CI guard step (constitution C5.8; the standard's `configuration.md`, sections 1 and 8; stack profiles, section 10.1) | None | `analyzer-licence-check`, proposed | Its place in the queue | 2026-12-28 |
| Static security analysis (stack profiles, section 2.2) | None | `static-security-analysis`, proposed, or the change that connects SonarQube Cloud if the owner takes the gate from its security rules | The tool, and the change's place in the queue | 2026-12-28 |
| SonarQube Cloud's Free plan for the parts that fit under its cap, with its rule check (the standard's `configuration.md`, section 8; stack profiles, section 10.3) | None | A change of its own, if the owner connects it | Whether to connect it: the whole product fits under the cap ([Sonar's analyzers](#sonars-analyzers)); a "no" is a standing exception in `AGENTS.md`, section 8 | 2026-12-28 |
| A formatter (stack profiles, section 2: Prettier, or the linter's formatter) | None | `lint-and-complexity-gates` | The tool, with its licence read, and whether that change reformats the existing code | 2026-12-28 |
| The API contract: [api-spec.yml](../reference/api-spec.yml) checked against the code, with OpenAPI lint and fuzzing (stack profiles, sections 2 and 2.2) | None | `api-contract-check`, proposed | Its place in the queue, and its tools with their licences read | 2026-12-28 |
| A verified backup of the store, with a proven restore and its recovery objectives (constitution C5.1; the standard's `methodology.md`, section 9) | None | `backup-and-restore`, right after `harden-contact-email` | The two encrypted places ([Open questions](#open-questions)) | `adopt-standard-1-4-0` |
| A health check of the site after each deploy (the standard's `methodology.md`, section 9) | None | `harden-web-server`, right after `backup-and-restore`. Until then, the owner's two rounds of checks stand in for it ([infrastructure notes](../infra/README.md#the-release-itself)) | None: its place was decided on 2026-12-31 | `adopt-standard-1-4-0` |
| The lawyer's dossier, private and in no repository, with every change of legal impact (constitution C4.1) | None | The owner's answer. Until then its part is in `artifacts/.audit/`, which git ignores | Where it lives ([Open questions](#open-questions)) | `adopt-standard-1-4-0` |

## Stack profile

The tool for each quality gate, from the standard's stack profiles (Node.js column, cross-stack tools, and section 10.2 for JavaScript linted with ESLint). Each tool is pinned to an exact version and added to the table of tools above by the change that installs it; that change's proposal confirms the plan below.

| Gate | Tool | Status |
|---|---|---|
| Unit and HTTP tests | `node:test` with `node:assert/strict` | Installed: `npm test` ([The HTTP suite and its harness](#the-http-suite-and-its-harness)) |
| Coverage, ratchet and diff | Node.js's built-in V8 coverage, with the registries of the standard | Installed: `npm run test:coverage` and the coverage check ([The gates](#the-gates)). The floors come with the first CI run |
| Browser behavior (BDD) | Playwright with playwright-bdd and page objects | Planned: the browser suite ([Web gates](#web-gates)) |
| Accessibility | `@axe-core/playwright` (WCAG 2.2 AA) | Planned: the browser suite ([Web gates](#web-gates)) |
| Reviews of each change | The standard's review check, over the `review-record.json` of the change | Installed: "Mandatory reviews", in CI and by hand ([The review record](#the-review-record)) |
| Trace check | A project script with its own tests, reading the OpenSpec specs, the `// spec:` tags and the red runs of the review records. The `@spec:` tags come with the browser suite | Installed: the trace check ([The gates](#the-gates)). The floors come with the first CI run |
| Structure check | `scripts/quality/structure/check-structure.mjs`, against [project-structure.json](../../project-structure.json) (the standard's `project-structure.md`, section 10) | Planned: `structure-check` ([Project structure](#project-structure)) |
| Dependency audit | `npm audit` | Installed: the audit gate, with its baseline, the comparison of the lockfile with npm's registry, and the lockfile check for upgrades ([The gates](#the-gates)) |
| Secret scan | gitleaks 8.30.1, in CI only | Installed: on every run it scans the final files, the whole history of the tested commit, and what each merge changed |
| Static security analysis | Semgrep CE or Opengrep with the Semgrep registry rules, read at run time and never copied into this repository, or SonarQube Cloud's security rules | A gap until the owner chooses the tool: `static-security-analysis`, proposed. Until then, the `application-security` audit of every change |
| Workflow lint | actionlint 1.7.12, in CI only | Installed: it runs on every run |
| API contract | [api-spec.yml](../reference/api-spec.yml) checked against the code, with OpenAPI lint and fuzzing (Spectral and Schemathesis, each marked "verify" in the stack profiles). Fuzzing runs only through `ci-pipeline`'s test harness, against the local server with Airtable and EmailJS replaced | A gap: `api-contract-check`, proposed. Until then, the reviewer of a change that touches a route checks the document against it |
| Analyzer licences | The repository check of the stack profiles, section 10.1: `scripts/quality/licences/check-licences.mjs`, a CI guard step | Planned: `analyzer-licence-check`, proposed. Until then, CI's step `licences` warns, and the specialist audit checks its items by hand |
| Lint at zero | ESLint with `--max-warnings 0`: its recommended rules, its core `complexity` rule at a threshold the owner sets at adoption, and eslint-plugin-regexp with its `recommended` config. Candidates for the owner: ESLint's core `no-new`, and the recommended rules of Biome's `correctness` and `suspicious` groups, run by `biome lint` (whether they turn on under `preset: none` is marked "verify" in the stack profiles) | Planned: `lint-and-complexity-gates`. The inline scripts of two pages are outside its reach, a row of the gap table |
| Cognitive complexity of 15 or less | Biome's `noExcessiveCognitiveComplexity` at level `error` with `maxAllowedComplexity` 15, run with `biome lint --error-on-warnings` | Planned: `lint-and-complexity-gates`. Until then, the specialist audit checks every function of each touched file |
| Dead code | knip, as a pinned development dependency | Planned: `lint-and-complexity-gates` |
| Formatter | Prettier; Biome's formatter stays off (the stack profiles, section 10.2) | A gap until the owner approves it: `lint-and-complexity-gates` |
| Static quality platform | SonarQube Cloud's Free plan, by parts (the stack profiles, section 10.3) | The owner's decision ([Sonar's analyzers](#sonars-analyzers)), a row of the gap table |
| Mutation score on critical modules | StrykerJS | Later, with the list of critical modules |
| Web performance budgets | Lighthouse CI | Planned: the browser suite ([Web gates](#web-gates)) |
| Load | k6 with a Service Object Model (the standard's `qa-standard.md`, section 9) | Later: it runs only against a QA API, which does not exist ([Open questions](#open-questions), QA data) |

The stack profiles' other gates do not apply here:
- integration on a real database engine, and migrations: the only data store is Airtable, a hosted service that tests replace at the HTTP boundary;
- the container image scan: no container image is built, and the repository holds no Dockerfile;
- OSV-Scanner: `package-lock.json` is the only lockfile, and `npm audit` reads it;
- mobile binary security: there is no mobile app.

The rest of the Node.js column holds no gate of its own. Its TypeScript tools, typescript-eslint and `tsc --noEmit`, have no TypeScript to check: the code is JavaScript with no compiler ([AGENTS.md](../../AGENTS.md), section 1). Its rows of formats go with the checks they feed, as `ci-pipeline` plans them (pull request #3, design D4 and D5): coverage is written as LCOV, and the test results that the trace check reads in release mode come with the release gate. Sonar's coverage parameter would come with the change that connects SonarQube Cloud.

### Sonar's analyzers

Constitution C5.8, since version 1.3.0 of the standard: a tool whose licence excludes use with AI never runs in a build, lint, hook, CI step or agent loop, and nobody passes its output to an agent. Sonar's downloadable analyzers are such tools: eslint-plugin-sonarjs, the `SonarAnalyzer.*` packages, and the analyzers inside SonarQube for IDE and SonarQube Community Build. Their licence, the SONAR Source-Available License v1.0, leaves the use of AI technology with the program or its output out of its licensed purposes (the standard's `stack-profiles.md`, section 10.1). How this project meets the rule:

- **No analyzer in the repository.** `package.json` and `package-lock.json` name no Sonar package, and no `.vscode/` folder exists. Outside the documents, the only tracked file that names Sonar is `openspec/config.yaml`, which forbids its analyzers. So the standard's transition for a product that loads the analyzers does not apply.
- **The open tools** take the gates those analyzers would hold, with `lint-and-complexity-gates` ([Stack profile](#stack-profile)): ESLint's core `complexity` and eslint-plugin-regexp, and Biome's cognitive-complexity rule at 15, with ESLint's `no-new` and Biome's `correctness` and `suspicious` groups as candidates for the bug-pattern net that eslint-plugin-sonarjs was to be. Each is approved by the owner with its licence read in the licence file inside the package (C5.8), measured first, and proven with a planted finding.
- **The analyzer licence check** keeps them out once `analyzer-licence-check` adds it. Until then, CI's step `licences` warns, and the specialist audit checks its items by hand ([gap table](#project-structure)).
- **SonarQube for IDE** runs the same analyzers in the editor, in connected mode too *(verify)*. Claude Code's VS Code connection sends the editor's diagnostics to the session, and an agent that receives them uses them, even when it only drops them. The owner chooses one of two ways (1.3.1) for each workspace whose diagnostics an agent can read, which here means each folder opened in a VS Code window that Claude Code connects to:
  1. turn it off for that workspace: in VS Code's Extensions view, the gear of SonarQube for IDE, Disable (Workspace), then Developer: Reload Window. VS Code keeps the setting per workspace, so a renamed or new folder (a worktree, another clone, the planned `DoorPortafolio`) needs it again;
  2. keep it on there, and no agent ever reads that workspace's diagnostics: the owner alone checks its problems panel and never passes its findings to an agent, and agents work only in sessions that are not connected to that window.

  The standing rule ([AGENTS.md](../../AGENTS.md), section 8): agents read editor diagnostics only in a folder that the confirmation below lists as off. Elsewhere they never ask the editor for diagnostics, and in a session connected to the editor they edit no code file (JavaScript, HTML, CSS, a shell script or a CI workflow, scratch scripts included); documents are still edited there until the owner decides otherwise. A diagnostic of SonarQube for IDE that arrives anyway is neither used nor quoted: the agent stops editing in that session, records only that one arrived and after which file, and that folder's confirmation is void until the owner renews it. The tools that fetch diagnostics are named under [MCP servers, plugins and connectors](#mcp-servers-plugins-and-connectors).

  **The owner's confirmation:** way 1, off in the folder `portafolio-online`, which holds this repository on the owner's machine, on 2026-12-25, given in the chat ("SonarQube apagado en portafolio-online"). It renews the one of 2026-12-24, which a diagnostic of the same day made void. **It does not hold yet.** The list of processes showed the extension at work in the window of the agent's session after the owner gave it, and again later that day, after VS Code had started anew. So no agent edits a code file there until that list shows no process of the extension under the window's extension host, a check that reads no diagnostic. Stopping the processes does not turn the extension off: later that day the owner allowed the agent to stop the two that ran, and to edit code while they stayed stopped. The extension started a new one within a minute, so that permission was never used. Since 2026-12-25, 21:41, the agent works on the code from a session in a terminal outside VS Code, in a window that the owner authorized in the chat. The list of processes shows no VS Code above that session, it is not connected to the editor, and it has no tool that fetches diagnostics. So the rule for a session connected to the editor does not reach it, while it still holds for any session inside VS Code. No other folder is confirmed: a worktree or another clone opened in VS Code, and the folder after its planned rename to `DoorPortafolio`, each need their own line here first.

  Diagnostics with Sonar rule keys reached the agent on 2026-12-23, after edits of report scripts and of a scratch script, never after a document edit. One of SonarQube for IDE arrived on 2026-12-24, after an edit of `test/support/provider-double.cjs`: the agent stopped editing until the owner renewed the confirmation. The records say so without the keys, and nothing was done because of them.
- **SonarQube Cloud** stays for the parts of a product that fit its Free plan (the standard's `configuration.md`, section 8, and `stack-profiles.md`, section 10.3). This whole product fits: 27 tracked JavaScript, HTML and CSS files, 3,903 physical lines on 2026-12-25, against a cap of 50,000 lines of private code. With the tests, the tools and the evidence of the changes it is 205 files and 26,060 lines, and it still fits.
  - The open tools hold cognitive complexity and unsafe regular expressions. The cloud would add Sonar way as a second gate (ratings of A, reviewed hotspots, at least 80 % coverage of new code, at most 3 % duplication), and it could hold the static security gate.
  - Connecting it needs the owner's account and organization, and a legal and privacy review before the first upload, because the pages carry the owner's own identifiers.
  - This repository is public, but the project in SonarQube Cloud would be private: a public project's results are visible to anyone *(verify)*, and they would list the live site's weaknesses.
  - The Free plan analyzes `main` and the pull requests into `main` only (the stack profiles, gap 22). This project stacks its pull requests, so only the one that targets `main` would be analyzed, and each other one only once it targets `main` and a new commit is pushed: a retarget alone starts no run.
  - Whether to connect it is the owner's decision, a row of the gap table; the connection would be a change of its own. A "no" leaves a rule of the standard unapplied for good, so it is a standing exception, recorded with its date in [AGENTS.md](../../AGENTS.md), section 8 (constitution, Article 9).

### Web gates

The stack profiles' web gates, each with the change that owns it or the reason it does not apply. The browser suite is `browser-test-suite` if the owner approves that split (pull request #3, question 2), and `ci-pipeline` otherwise.

| Gate | Owner | Notes |
|---|---|---|
| W1, end-to-end on three browsers | The browser suite | An open issue names the pinned Playwright, [#45107](https://github.com/microsoft/playwright/issues/45107): after a `test.skip()` in a fixture of a worker, later tests count as passed and never run. So no fixture of a worker skips a test, and the gate compares how many tests ran with how many there are |
| W2, accessibility | The browser suite, with axe | The signed manual screen-reader case is made by the owner, in the joint session of the mandatory steps |
| W3, Lighthouse CI | The browser suite, or a change of its own | It brings a large set of packages, so the owner decides with the plan of the suite |
| W4, ZAP baseline, MDN HTTP Observatory grade and CSP | `secure-airtable-proxy` and `harden-contact-email`, for the security headers and CSP | The Observatory grades a deployed URL, so the owner decides when it scans production. The ZAP baseline needs a QA environment, which does not exist: a declared gap |
| W5, technical SEO | `secure-airtable-proxy`, for the soft 404 of the fallback ([backend standards](backend-standards.md), known gaps) | The missing `og:image` stays with `content-and-accessibility-fixes` |
| W6, PWA | Does not apply | The site is not a PWA |

## OpenSpec

- **Pin:** 2.0.0, the version of the standard's spec toolchain (section 2). An upgrade is a reviewed change: read the release notes, run `openspec update --dry-run` first, and update this guide in the same pull request. At a major version, or when the release notes or the registry show a licence change, read its licence file again (constitution C5.8).
- **Known gap, advisories of its packages:** the CLI asks for exactly `cross-spawn` 7.0.6, which three advisories cover (GHSA-ghv9-86vm-4v8m, GHSA-m6qr-m48x-3xhh and GHSA-w3gc-668g-rf8f, December 2026). They affect Windows only. The CLI uses that package in `openspec config edit`, in `openspec workset open`, and in the upgrade that `openspec update` offers in a terminal, so nobody runs the first two or accepts that offer until the pin moves. OpenSpec 2.3.0 and later bring a fixed version. The owner decides when the pin moves, because the standard sets it; then it is a reviewed change, as above.
- **Machine configuration** (once per machine): `openspec config set telemetry.enabled false`; profile `custom` with the twelve workflows propose, explore, new, continue, apply, update, ff, sync, archive, bulk-archive, verify and onboard. `openspec config list` shows them as `explicit`.
- **Project:** initialized on 2026-12-22 with `openspec init --tools claude --no-animation`. Claude Code is the only agent tool.
- **Tool-managed skills:** the twelve `.agents/skills/openspec-*` folders and `.agents/skills/.openspec-target` are versioned and never edited by hand; `openspec update` regenerates them. `.claude/skills/` holds links to them.
- **Telemetry:** off in the machine configuration. CI sets `OPENSPEC_TELEMETRY: "0"` in the job's environment.
- **Checks:** `openspec validate --specs --strict` exits 0, `openspec update --dry-run` reports "No changes: skills are up to date.", and `openspec list --json` names this repository as `root`.
- **In CI:** the last step of `ci-required` installs the CLI and runs `openspec validate --all --strict`.

## Registries

- `openspec/changes/<change>/review-record.json` holds the reviews, the red runs, the open findings and the waivers of a change ([The review record](#the-review-record)). The trace check reads its red runs: one that names a scenario needs its tagged test, and a change with no red run and no reason has brought only its plan, so its scenarios are listed and not counted. Its report shows the state of each active change.
- `openspec/release-scope.json` classifies every active change as in or out of the next release; `openspec/manual-uat.json` marks the requirements that only a person can verify. The rules are in the standard's `templates/registries/README.md` and inside each file. The entries of `changes[]` stay sorted by the name of the change. That order decides nothing: the trace check fails when two orders that OpenSpec accepts give different requirements, as when a change removes what another one adds. Then the merged one is archived first.
- The standard's `project-structure.md` (sections 3.3 and 7) fixes the paths of the registries that the gates read:
  - `scripts/quality/trace/trace-floors.json` and `scripts/quality/coverage/coverage-floors.json` hold the floors, with the figures of the first CI run (2026-12-25) rounded down. No floor ever goes down;
  - `scripts/quality/coverage/critical-modules.json` holds an empty list, until the owner approves the first one;
  - the app's `coverage-exclusions.json` has no entry. It sits at the app's root, which is the repository root while the app is there, with a manifest exception.
- This project adds three more:
  - `scripts/quality/coverage/coverage-scope.json` says what the coverage gates measure, and which files are tests, fixtures or evidence. Its rule is inside the file;
  - `scripts/quality/coverage/tooling-coverage-exclusions.json` is the exclusion registry of the tooling, with no entry. It has the form and the rules of the app's `coverage-exclusions.json`;
  - `scripts/quality/audit/audit-baseline.json` holds the advisories of development packages that the owner accepts for a time. Its rule is inside the file.
- The manual checklist index (`docs/qa/manual-checklist-index.json`) is created with the first manual case.

## Imported skills

### Source

The project skills below and [documentation-standards.md](documentation-standards.md) come from Specboot, the owner's OpenSpec repository (`jlgarcia1989/Door-Technologies-OpenSpec`, private), as section 5.2 of the standard's spec toolchain prescribes.

| Item | Value |
|---|---|
| Pinned commit | `d19d286e9895bdf9be54b3e97070b9fe081c93af` |
| Licence | MIT, Copyright (c) 2026 LIDR.co. Each skill folder keeps a copy in `LICENSE` |
| Imported | 2026-12-22 |
| How | File by file through the GitHub REST API with the owner's credentials. The standard downloads the commit's archive with `gh`; `gh` is not installed here, and the owner asked that repositories be read, never downloaded |
| Integrity | The git blob hash of every file read (21 files) matched the pinned commit's tree |

### Review and adaptations

Each skill was vetted in isolation before the first commit (the standard's skills catalog, section 4) and adapted to this project:

| Skill | Use | Changes from the pinned commit |
|---|---|---|
| `adversarial-review` | Independent review of an OpenSpec change before it is archived | The ticket-id example names an OpenSpec change |
| `code-auditing` | Audit of existing code: quality, security, debt, dead code, dependencies | New description. knip runs only as a pinned development dependency (`npx --no-install`). Python and plugin-only steps removed; the TypeScript checks became the project's JSDoc and boundary-validation rules. Network lookups and fixes need approval; the report stays in chat. Four backticks around an example that holds code blocks, so GitHub shows it whole (change `ci-pipeline`) |
| `commit` | Commits, pushes and pull requests | Follows `AGENTS.md` section 8 and constitution article 6: staging by explicit path, Conventional Commits, never merge, never push to `main`, never force-push (change `adopt-standard-1-2-0`), REST API when `gh` is missing |
| `enrich-us` | Refine a user story before an OpenSpec proposal | Jira mode removed; the result stays in chat |
| `explain` | Teach a concept | New description |
| `meta-prompt` | Rewrite a prompt | New description; `$ARGUMENTS` placeholder |
| `show-spec-working` | Live local demo of a change | The local server only, never with `npm start` (change `adopt-standard-1-2-0`): the test harness starts it, and its double answers for Airtable and EmailJS (change `ci-pipeline`). The plan needs approval first |
| `sync-agent-symlinks` | Maintain the links in `.claude/skills/` and `.claude/agents/` | Uses only `scripts/link-agent-artifacts.sh` and its problem names; Cursor removed; covers subagents and OpenSpec's tool-managed skills |
| `update-docs` | Update the documentation a change affects | Path to `docs/standards/documentation-standards.md` |
| `using-git-worktrees` | Isolated worktrees for parallel work | `npm ci` or a `node_modules` junction; copies only `.claude/settings.json`; `ExitWorktree`; recreates the links in the worktree |
| `writing-skills` | Write, edit or test a skill | `superpowers` dependencies removed; no deletion without approval; project paths; links to Anthropic's official guide instead of a copy. Blank lines around the examples inside a tag, so GitHub shows them as code (change `ci-pipeline`) |

`documentation-standards.md`: frontmatter removed, references point to `docs/reference/`, user-facing text stays in Spanish, and a rule file changes only after the owner approves the proposed change.

### Files not taken

| File in `writing-skills/` | Reason |
|---|---|
| `anthropic-best-practices.md` | A copy of Anthropic's public documentation. Specboot's licence cannot cover it and this repository is public, so the skill links to the official page |
| `persuasion-principles.md` | A guide to persuasion techniques that raise a language model's compliance; no use in this project |
| `examples/CLAUDE_MD_TESTING.md` | A test campaign about `CLAUDE.md` and personal skill folders, with coercive sample prompts that must never reach the project's rules |
| `render-graphs.js` | Runs Graphviz, which is not part of the stack |

### Third-party origin inside Specboot

- `using-git-worktrees` and `writing-skills` derive from [obra/superpowers](https://github.com/obra/superpowers) (MIT, Copyright (c) 2025 Jesse Vincent): they named its `superpowers:` skills, and that repository has skills with the same names. Both folders keep its licence in `LICENSE-superpowers`. Specboot does not record which superpowers commit it took them from.
- `code-auditing` appears to come from a Claude Code plugin: it called `${CLAUDE_PLUGIN_ROOT}` scripts and a `/dead-code` command. Its original author and licence are not confirmed.

### Updating

A newer Specboot commit is a reviewed change: read the changed files, compare them with this record, vet them again, and update this section in the same pull request.

## The standard's local copy

- **Version:** 1.3.1, the `standard` field of [project-structure.json](../../project-structure.json), which records the version (constitution, Article 9). Three files state the number too: the header of the constitution copy, `openspec/config.yaml`, whose template asks for it, and this guide. Every other reference to the version names the field, except dated records, which keep the version they name. Step 4 of the refresh finds each of them. It is tag `v1.3.1`, an annotated tag on commit `5298ac5b7335e67a7a108d03a42830499002dcc5`, whose tree holds 59 files.
- **Where:** `.door-standard/` at the repository root holds the whole standard at that tag. It is gitignored and never committed: the standard's repository is private, and this one is public.
- **How it is read:** the standard's README ("For AI agents: start here") reads the tag with the GitHub CLI into `$HOME/.door-standard/<tag>`. This project departs from it by the owner's exception, recorded in [AGENTS.md](../../AGENTS.md), section 8:
  - each file is read at the tag through the GitHub REST API, with the credential git already uses, because this machine has no GitHub CLI. The repository is never cloned, and its archive is never downloaded;
  - the token comes from `git credential fill` and goes only into curl's `Authorization: Bearer` header, through a shell variable that is unset right after the requests. It is never printed, written to a file or put in a URL. A read-only token limited to the standard's repository would narrow its reach ([Open questions](#open-questions));
  - each file's git blob hash is checked at each refresh against its entry in the tag's tree, and the copy holds no other file. A copy that fails the check is never read.
- **Refresh:** a new version is a reviewed change (constitution, Article 9).
  1. Read the new tag's tree and files the same way, and check every blob hash.
  2. Replace the folder.
  3. In one pull request with this guide, update the `standard` field and every file taken from the standard:
     - byte for byte: the hook `scripts/git-hooks/pre-push` (`templates/pre-push`) and the skill `ai-specs/skills/bootstrap-spec-toolchain/SKILL.md`;
     - adapted: `docs/constitution.md`; `AGENTS.md` (`templates/project-instructions.md`); `docs/standards/openspec-tasks-mandatory-steps.md` (`templates/tasks-mandatory-steps.md`); `openspec/config.yaml` (`templates/openspec-config.yaml`); the registries (`templates/registries/`); the rules of `templates/claude-settings.json` in `.claude/settings.json`; and the eight specialists of `ai-specs/agents/` that adapt the standard's `agents/`.
  4. Search for the old version: `git grep -n -F "<old version>" -- . ':!openspec/changes/archive'` prints only dated records that name it on purpose.

  The last refresh was on 2026-12-23, to tag `v1.3.1`: 59 files, no mismatch.
- **A branch that follows an older version** reads the standard at its own tag, never from this copy: each file through GitHub's REST API, in the way above, checked against that tag's tree. On 2026-12-24 that is `feat/bootstrap-spec-toolchain` and `fix/cleanup-unused-files` at 1.1.0, and `feat/adopt-standard-1-2-0` at 1.2.0, until each takes this version or merges.
- **Protection:** the deny rule `Edit(.door-standard/**)` keeps Claude Code's file tools from editing the copy between refreshes. Claude Code applies `Edit` rules to all of its file-writing tools and matches no `Write` rule. Shell commands are not covered, so a doubt about the copy is settled by checking its hashes again.

## Claude Code deny and ask rules

[.claude/settings.json](../../.claude/settings.json) is versioned. It holds every deny and ask rule of the standard's `templates/claude-settings.json` at the pinned version, plus this project's own: 272 deny rules and 74 ask rules. Each Bash rule has a PowerShell twin. The deny rules block:

- any push to `main`, and every force push, in any form: `--force`, `-f` and its grouped forms `-fu` and `-uf`, a `+` refspec, `--force-with-lease` with or without a value, and `--mirror`;
- hook bypass: `--no-verify` on any git command, `git commit -n`, and changing `core.hooksPath`;
- `git reset --hard` and `git clean`;
- merging a pull request, from the command line or through the API;
- the clients of the real database (the standard's `configuration.md`, section 4): any command whose text names the Airtable, EmailJS or Render API hosts, `npm run sync-cv`, the Airtable scraper script, and the usual starts of the server, because it loads `.env` and reaches the base. These are `npm start`, `npm restart`, `npm run start`, `npm run dev`, `npm run-script`, npm options before `start` or `dev`, and `node` with any path or options before `server.js`, or `node server`, each bare or with arguments;
- the deployed site, whose `/api` routes reach the real base: fetching `juliangarcia-portfolio.com` or Render's hosts (`*.onrender.com`) from the agent, any command that names an `/api` path on them, and any command of Playwright that names one of those hosts or Render's console. A page of the site reads the base by itself, so its address alone is enough;
- any command of Playwright that names port 3000 of this machine, as `localhost` or as `127.0.0.1`: a server that the owner starts there with the real `.env` reads the same base. The test harness takes a free port;
- reading environment files: `.env`, and every `.env.*` except `.env.example`;
- reading signing keys and keystores anywhere on the machine: `*.jks`, `*.keystore`, `*.p12`, `*.pfx`, `*.p8` and `*.mobileprovision`;
- editing OpenSpec's tool-managed skills (`.agents/skills/`, in the repository or in any worktree inside it), Spec Kit's skills, and the standard's local copy (`.door-standard/`);
- fetching the Airtable, EmailJS or Render API hosts from the agent;
- asking the editor for its diagnostics, through either of the two tools of [the editor connection](#mcp-servers-plugins-and-connectors);
- the commands of the browser tool that keep or take a session: saving a profile or a state, reading cookies and storage, and attaching to a browser that is already open;
- `playwright codegen` and `playwright open`, which open a browser outside those rules, and `playwright mcp`, which starts an MCP server.

The ask rules are the template's, each Bash one with its twin: `gh pr merge`, Spec Kit's constitution, and the commands of the browser tool that open a visible window, read the network or the console, run code in the page, give it a file, record it or serve it. Two more stand in PowerShell for the template's `Read` rule on the console files that the tool captures. A deny rule takes precedence over an ask rule, so a merge from the command line stays denied.

**Claude Code's PowerShell tool.** On Windows the standard keeps it off (`configuration.md`, section 4), and one `PowerShell(...)` rule turns it on. A machine that needs it repeats every Bash rule for it first, which is what this file did until 2026-12-31. That day the owner decided to turn it off: one deny rule with only the name of the tool, `PowerShell`, takes it out of every session of this project, whatever another setting says ([Claude Code's documentation](https://code.claude.com/docs/en/permissions)). Its other rules have no effect now, and a later change takes them out. The owner's own PowerShell windows do not change.

Limits:
- The rules match the text of a command, so they cannot see what a script file does, and some forms (for example `env` before the command) are not unwrapped. Bash rules are not a security boundary (the standard's `configuration.md`, section 4): the `pre-push` hook, CI and the owner's approval of every merge stay the controls that hold.
- `Read` and `Edit` rules cover Claude Code's file tools and the file commands it recognizes in Bash, not PowerShell. So the environment files and the signing keys also have `Get-Content` and `Select-String` rules; other cmdlets that read a file are not covered. A PowerShell rule cannot carry an exception, so `.env.*` has no PowerShell twin, which would also deny `.env.example`.
- A path rule without a leading `/` or `**/` is anchored at the folder where the session started. That is why the tool-managed skills have a `**/` rule as well as the template's.
- `node *server.js` also denies `node --check server.js`; the tests and the linter cover the file's syntax. The only start allowed is that of the [test harness](#the-http-suite-and-its-harness), which launches the server from Node, with its working directory outside the repository.
- Claude Code reads the project's settings only when a session starts at the repository root.
- A protected word inside a commit message also trips a rule: write the message to a file and commit with `git commit -F <file>`.

### MCP servers, plugins and connectors

The standard's `configuration.md`, section 4, allow-lists MCP servers and plugins per project and reviews them like dependencies, which the owner approves (constitution C5.8). None is allow-listed for this project, so agents use none for its work. A session can still load servers from the owner's own settings, and the rules above do not reach them: only a rule on the tool's own name (`mcp__<server>__<tool>`) does. The owner decides each server: allow-list it here, with its review, or deny it with such a rule ([Open questions](#open-questions)).

Claude Code's connection to the editor is such a server too. Its tool that returns the editor's diagnostics is `mcp__ide__getDiagnostics` in the command line's IDE integration and `mcp__claude-vscode__getDiagnostics` in the VS Code extension. Agents never call either ([Sonar's analyzers](#sonars-analyzers)), and since 2026-12-25 a deny rule on each name enforces it, approved by the owner. The rules do not stop diagnostics that the connection attaches by itself, so section 8 of `AGENTS.md` still holds.

## Open questions

- **Render:** the build and start commands (including whether the build runs any script of `scripts/`, whether it installs from the lockfile, and whether it leaves out development dependencies), the Node.js version, the time zone (production should run in America/Bogota, as the [constitution](../constitution.md) states), whether `NODE_ENV` is `production` (otherwise Express's error pages show stack traces), the auto-deploy setting, and whether `juliangarcia-portfolio.com` points at the service. Only the owner checks or changes Render. The [infrastructure notes](../infra/README.md#open-questions) hold what Render does by default, and the build command that this project needs.
- **QA data:** whether to create a QA Airtable base with anonymized data (constitution 5.2). Until one exists, tests replace Airtable at the HTTP boundary.
- **Legacy documents:** whether `README.md`, `DOCUMENTACION.md` and `CHANGELOG.md`, written in Spanish before the standard, are kept, translated or replaced by `docs/`. The change `legacy-documents` carries out the answer.
- **Package name:** `package.json` is still named `julian-garcia-portfolio`.
- **SonarQube for IDE:** the confirmation of 2026-12-25 covers one folder, and each new or renamed folder that an agent connects to needs its own ([Sonar's analyzers](#sonars-analyzers)).
- **SonarQube Cloud:** whether to connect it by parts, as the standard's `stack-profiles.md`, section 10.3, describes: the owner's account, an organization made by hand, and the legal and privacy review before the first upload ([Sonar's analyzers](#sonars-analyzers)). The whole product fits under the Free plan's cap, and a row of the gap table waits for the decision. A "no" is a standing exception in `AGENTS.md`, section 8.
- **Static security analysis:** its tool, Semgrep CE or Opengrep with the registry rules read at run time, or SonarQube Cloud's security rules ([Stack profile](#stack-profile)), and with it the change that adds the gate. Also whether to propose CodeQL as an amendment to the standard: code scanning is free on a public repository, but the stack profiles do not name it as a tool of this gate.
- **The inline scripts** of `cv-print.html` and `proyectos.html`: move them into modules with the changes that own those pages, or lint them in place with `lint-and-complexity-gates` (the gap table).
- **The tools of CI on the development machine:** whether gitleaks and actionlint may be downloaded there, to run before a push. They run in CI only until the owner answers.
- **The critical modules:** the first list of `critical-modules.json`. `server.js` is proposed, because it handles personal data and sends e-mail.
- **The pin of the OpenSpec CLI:** when it moves to 2.3.0 or later, here and in the standard ([OpenSpec](#openspec)).
- **The exception for the standard's local copy:** the owner confirms its wording in `AGENTS.md`, section 8.
- **MCP servers, plugins and connectors** ([MCP servers, plugins and connectors](#mcp-servers-plugins-and-connectors)): for each server the sessions load, allow-list it for the project or deny it. The editor connection's two diagnostics tools are denied already.
- **GitHub:** a ruleset that blocks force pushes on every branch except `dependabot/**`, whose bot rebases with one, which no command rule can do fully. For `main` it is done: since 2026-12-31 the ruleset "Protect main" blocks its force pushes and its deletion. The other branches stay deletable, because GitHub deletes a branch here once it is merged. Secret scanning with push protection is on already (read through GitHub's API on 2026-12-28). Once CI has run on `main`: `ci-required` as a required check, strict, and with no bypass for administrators (pull request #3, question 4). Only the owner changes the repository's settings.
- **Backups:** the two places that hold the exports of the real database, both encrypted and neither one in a repository. What harms one of them, such as a theft or a broken disk, does not harm the other. `AGENTS.md` asks for an export before any write to the base, and so does a release that changes the base or what the site writes there ([infrastructure notes](../infra/README.md#before-a-release)). The owner chooses them, and says only that both exist and whether another company keeps one of them: then `legal-compliance` reads its contract before an export goes there. No agent opens them, and no file here names them. Until then there is no export, and no such release goes out.
- **The second copy of `artifacts/.audit/`,** the folder that git ignores: beside the second copy of the exports, where the owner makes it, or in the private repository that holds the repairs, without what `legal-compliance` writes, without the part of the lawyer's dossier and without a waiver of a duty of the law (constitution 4.1). In that repository it is committed only in a clone of its own, which lives in `.worktrees/`, on its default branch, and never on the branch of a repair, which ends here in public. Until the owner says where, it is on one disk.
- **The lawyer's dossier:** where it lives, in no repository (constitution 4.1). Until the owner says so, its part is in `artifacts/.audit/`.
- **Token for the standard:** optionally, a read-only fine-grained token limited to the standard's repository, instead of the credential git uses ([The standard's local copy](#the-standards-local-copy)).
- **Amendments proposed to the standard:**
  - the `path` of an app at the repository root (`.` is proposed), and the root `scripts/`, which is also the app's optional `scripts/`;
  - a stack row for a JavaScript server with a static front end;
  - a folder under `scripts/quality/` for the code that several gates share. The layout names none, so that code sits in `scripts/quality/trace/`;
  - the force-push wording of the constitution (Article 6) and of the project-instructions template, which allow a lease, while the settings template denies every form;
  - a check in the hook's install step, in `configuration.md`, section 6, and in the template's comment, that git runs hooks from the folder they copy to ([After every clone](#after-every-clone)).
- **The owner's part of the guarded merge** ([The guarded merge](#the-guarded-merge)): before a parent merges, its head holds `main`'s tip and its child targets `main` (constitution 6.5), and GitHub's "Update branch", "Resolve conflicts" and "Squash and merge" stay unused on a child until its guarded merge is pushed.
- **New changes:** where `structure-check`, `move-site-to-apps-landing`, `move-link-script-to-scripts-dev`, `legacy-documents` and `api-contract-check` go in the queue. The owner placed two on 2026-12-31: `backup-and-restore`, which goes before the first release that needs an export, and then `harden-web-server`, which brings the health check. Both go right after `harden-contact-email`, and each one puts off by one change `contact-data-consent`, which brings the authorization that the law asks of the form and lets it accept every name, and also the CV on a phone. `analyzer-licence-check` and `static-security-analysis` are proposed in this order after `ci-pipeline`: `secure-airtable-proxy`, `harden-contact-email`, `backup-and-restore`, `harden-web-server`, `contact-data-consent`, `fix-cv-generation`, `analyzer-licence-check`, `static-security-analysis`, `lint-and-complexity-gates`, `content-and-accessibility-fixes`, `light-theme-and-tokens`.
- **Developer Mode:** Windows Developer Mode is off (checked on 2026-12-22), so the link script needs an elevated shell until the owner turns it on ([After every clone](#after-every-clone)).
- **`code-auditing`:** its original author and licence ([Third-party origin inside Specboot](#third-party-origin-inside-specboot)).
