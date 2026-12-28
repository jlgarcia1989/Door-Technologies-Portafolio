# Design

## Context

See [proposal.md](proposal.md) for the motivation. This design rests on the following facts, each checked on this branch.

- **References:**
  - `git grep` and a reading of every page, fragment, module and stylesheet find no caller, in any page, module, stylesheet, script or `package.json` script, of any of these: `/api/emailjs-config`, `airtableService`, `_getHtmlTemplate`, `cv-template.html`, `CONFIG.CV_CONFIG`, `CONFIG.AIRTABLE.API_KEY` or `BASE_ID`, and the three files under `assets/`.
  - `cv-print.html` and `js/cv-generator.js` import `CONFIG` but never read it; `isLocal` is declared and never read.
  - Some references are built at run time and stay: `js/component-loader.js` fetches `components/header.html` and `components/footer.html`, `js/cv-generator.js` fetches `cv-print.html` and re-runs its inline scripts in the current page, and `js/contact.js` names `index.html`.
- **Data:** no code builds an asset path from Airtable data, and the only attachment the CV shows is `SignatureAttachment`, a file that Airtable serves. The CV does not escape record text yet (finding AS-3 of the `application-security` agent), so a text field could hold markup that names a file under `assets/`. Nobody may read the base to rule that out (`AGENTS.md`, section 8); see Risks.
- **Packages:**
  - `jsdom` and `puppeteer` are required only by `scripts/scrape-to-airtable.js` and `scripts/generate-pdf.js`. Nothing requires `live-server`.
  - `package-lock.json` (lockfile version 3) pins jsdom 22.1.0 and puppeteer 24.42.0. Only puppeteer has an install script.
  - Some packages are shared by the runtime tree and the moved ones (for example `form-data`, used by axios and jsdom), and axios keeps its own nested `proxy-from-env` 2.1.0.
- **Hosting:** Render's build and start commands are not in the repository (an open question in the development guide).

## Goals / Non-Goals

**Goals:**

- Remove every item of the proposal, with no change to what a visitor sees or does.
- Keep every remaining package at its locked version.

**Non-Goals:**

- The defects in the touched files that belong to other changes (the proxy, the e-mail, the CV). The known-gap tables list each one with its change.
- Restructuring `js/main.js` beyond removing the banner.

## Decisions

### D1. Declare `skip_specs` instead of a requirement for the removed route

- **Choice:** no spec delta. A recorded endpoint check verifies the removal (D3). A known-gap row hands `harden-contact-email` (C4) the requirement "no route returns provider configuration", and `ci-pipeline` (C2) its first automated test: the canary scan of D3, ported as an early HTTP test with canaries for both providers, so that `secure-airtable-proxy` (C3), which rewrites the routes before C4, already runs under it.
- **Alternatives:**
  - A requirement "provider configuration stays on the server" in a new `contact-email` capability, with an HTTP test. Rejected for this change. That capability belongs to `harden-contact-email` (C4), which specifies the whole contact e-mail behavior with its tests. Creating it here would make this change answer for every open defect of `/api/send-email` (constitution 2.7), or leave a capability with a single negative requirement.
  - A requirement in a new capability for server configuration. Rejected: it would invent a capability only to satisfy validation, which OpenSpec's instructions forbid.

### D2. Move `jsdom` and `puppeteer` to the development dependencies instead of removing them

- **Choice:** keep the same version ranges and locked versions, under `devDependencies`.
- **Alternatives:**
  - Leave them as runtime dependencies. Rejected: a production install would keep downloading a headless browser that the server never uses.
  - Remove them together with the scripts. Rejected: the scripts are the owner's tools, and `fix-cv-generation` (C6) decides their future.
- **Lockfile:** `npm install --package-lock-only --ignore-scripts` rewrites only `package-lock.json` and runs no install script. It keeps every locked version that still satisfies its range.
- **Check, before anything is installed:**
  - A script compares both lockfiles. The removed entries are exactly the packages that only `live-server` needed; no entry is added; every retained entry keeps its `version`, `resolved` and `integrity`. The `dev` flag must match reachability: an entry reachable from a runtime dependency has none (so `form-data` stays runtime), and every other entry has it.
  - `npm ls --package-lock-only` and `npm ls --package-lock-only --omit=dev` exit 0, which proves both trees without installing Chromium.
  - Never `npm audit fix`: it rewrites versions and runs install scripts.

### D3. Verify on a local server whose providers are replaced by a sink

- **Which rule this meets:** the mandatory steps (Step N+2) allow a local endpoint check only with Airtable and EmailJS replaced by test doubles, never with the real credentials of `.env`. This mode is that test double: a sink replaces both providers at the HTTP boundary and lets nothing through, and no real credential exists in the process. The development guide describes the mode for later changes, until the automated tests of `ci-pipeline` (C2) replace it.
- **Choice:**
  - **Process:** a Node driver spawns `node <repo>/server.js` with its working directory outside the repository. dotenv looks for `.env` in the working directory, so it finds none. Never `npm start`: npm runs the script from the package root, where dotenv would load the real `.env` and fill the two keys the check leaves unset.
  - **Environment:** built from scratch, never inherited, because dotenv never overrides a variable that is already set. It holds only `SystemRoot`, `PATH`, `PORT`, `HTTPS_PROXY` and `HTTP_PROXY`, plus distinct canary values for `AIRTABLE_BASE_ID`, `EMAILJS_SERVICE_ID`, `EMAILJS_TEMPLATE_ID` and `EMAILJS_PUBLIC_KEY`. `AIRTABLE_API_KEY` and `EMAILJS_PRIVATE_KEY` stay unset, so both Airtable routes answer 500 before any outbound call.
  - **Sink:** both proxy variables point at a local port on which the driver itself listens. Any connection to it fails the run, which turns "no outbound call" into evidence. Because the driver holds the port, no other program can listen there and receive what a request would carry.
  - **Which clients the sink sees:** axios honors the proxy variables. Node's own clients (`fetch`, `WebSocket`, `EventSource`, `http`, `https`) ignore them unless `NODE_USE_ENV_PROXY=1` is set, and with that flag Node refuses every axios request before it connects, because axios's `Host` header does not match the proxy. A probe in `reports/` (`env-proxy-probe.cjs`) shows both on Node 26. No environment lets the sink see both kinds of client, so the environment leaves the flag unset and the preconditions keep the server to axios.
  - **Preconditions, checked before anything starts:** `server.js` loads dotenv with no path, so the working directory decides; it loads no network module, uses none of Node's own clients, and sets neither of the axios options `proxy` and `adapter`, which can route a request around the proxy variables. A server that breaks one of them stops the run, because the sink could no longer prove "no outbound call".
  - **Positive control (constitution 2.4):** before the server starts, a child process with the same environment sends a request to `https://positive-control.invalid/` and one to `http://positive-control.invalid/` through the repository's own axios, the server's only outbound client. The sink must count exactly two connections; otherwise the run stops, because a count of zero would prove nothing. The reserved `.invalid` name never resolves, so a request that skipped the proxy could reach no one.
  - **Requests:** only paths that call no provider: `GET` and `HEAD` of `/api/emailjs-config`, the pages, the local files that pages, fragments, stylesheets and modules reference (including the run-time references listed in Context), the removed files and the renamed module's old path. The driver stops before the first request if its list holds any other `/api/` path, in any letter case, because Express routing ignores case.
  - **Bodies, not only status codes:** the fallback answers every unknown path with `index.html` and status 200. A page or a local file passes only when its body equals the file on disk; a removed file passes only when its body equals `index.html`.
  - **The files Render would serve:** a referenced file counts as present only if git tracks it with exactly that letter case, because Render runs Linux and Windows ignores case. A served file's bytes on disk must also equal its git blob, so the recorded hashes are those of the committed files, not of a working copy with other line endings.
  - **Missing files fail:** a reference whose file is not tracked fails the run, unless it is a pre-existing gap listed in the plan file with its owning change (today only `assets/og-image.png`, `content-and-accessibility-fixes`). A file name in a script that is not tracked fails too, unless the plan file says why it is not a URL (html2pdf's download file name).
  - **Two runs:** once before any removal, where the check must report the route serving the EmailJS canary values (proof that it can fail), and once after the removals, where it must pass and no response body may contain a canary. The second condition shows that no requested response reflects the provider variables. It says nothing about files that were not requested, and a static file cannot hold a value that exists only in the driver's environment; the history scan covers committed files instead (Review before code, Security 2).
  - **Plan and evidence:** the driver takes its lists from a plan file (the route under check, the canaries, the removed paths, the run-time references and the pre-existing gaps) and writes its evidence to a folder it is given. Both stay in this change's `reports/` folder: per URL, the method, path, status, length and SHA-256 of the body, the commit checked, and the control, sink and canary counts. Never environment values or server logs. The pull request summarizes them. A later change writes its own plan file and output folder, and never copies the driver (constitution 2.3).
- **Alternatives:**
  - Code reading alone. Rejected: the fallback's answer is observable and cheap to check.
  - An automated HTTP test. Not in this change, for the reason in D1. `ci-pipeline` (C2) sets up the test runner and ports this check as an early HTTP test, which retires the mode; `harden-contact-email` (C4) adds the scenario and owns the requirement.
- **Packages for the check:** `npm ci --omit=dev --ignore-scripts` after D2. It fills the gitignored `node_modules/` with the runtime packages only, and runs no install script.

### D4. Remove the console banner, and no other `console` call

- **Choice:** delete the `console.group` banner in `js/main.js`, with the comment that introduces it.
- **Alternative:** remove every `console` call in the browser modules. Rejected: the others sit in modules that C4 and C6 rewrite. The base standards already require that browser code write no debugging output.

### D5. Rename `emailService.js` to `email-service.js` in this change

- **Choice:** rename the file with `git mv`, update the one import (`js/contact.js`) and the documents that name it. The class `EmailService` and the exported instance `emailService` keep their names, which already follow the naming table.
- **Why now:** the base standards (section 3) keep `emailService.js`'s legacy name only until a change touches the file, and this change edits it.
- **Alternatives:**
  - Leave `_getHtmlTemplate` to `harden-contact-email` (C4), so that this change does not touch the file. Rejected: the method is unused code, which is this change's concern, and the known-gap table already assigns it here.
  - Edit the file and keep its name. Rejected: it breaks the rule as written.

### D6. Mark the removal in the API document's version

- **Choice:** `info.version` of `docs/reference/api-spec.yml` goes from 1.0.0 to 2.0.0. In OpenAPI 3.1 it is the version of the document, and removing an operation breaks the documented contract.
- **No deprecation period:** the standard's research asks for one when an API has consumers. This route has none: no page calls it, and no outside consumer was ever documented. Keeping it any longer would extend the disclosure.

## Risks / Trade-offs

- [Render's build runs a script of `scripts/` and leaves out development dependencies] → that build fails, and Render keeps the previous deploy. Mitigation: the owner is asked for the build and start commands at the start (task 0.4) and answers before the merge (task 7.1).
- [A CV text field in Airtable holds markup that names a removed file under `assets/`] → the CV shows a broken image. Nobody may read the base to rule it out. Mitigation: the owner's CV check before the merge (task 6.5) would show it.
- [A page loaded the old `js/contact.js` just before a deploy and asks for the module's old path after it] → it gets `index.html` and loses its module graph until the next load. Accepted: the window is short, because Express sends static files with `Cache-Control: public, max-age=0` and validators, so the next load revalidates `js/contact.js` (the endpoint check records the header).
- [An outside link points at a removed file, such as `/cv-template.html`] → it now gets the home page. Accepted: the site, the sitemap and the CV link none of these files.
- [Someone holds a direct link to the CV PDF] → it now gets the home page. Accepted by the owner on 2026-12-28: the file publishes personal data, no page links it, and the button that downloads the CV does not use it.
- [The removed mockups were meant for a future page] → the change that uses them restores them from git history.

## Migration Plan

- **Stacked branch:** this branch starts from `feat/bootstrap-spec-toolchain` (pull request #1). Before #1 merges, this pull request is retargeted to `main` (constitution 6.5), and #1's head must hold `main`'s tip (`git merge-base --is-ancestor origin/main <#1's head>` exits 0).
  - The repository squash-merges. After #1 merges, this branch takes `main` through a guarded merge, never a rebase or a force push ("Plan update after apply", below). The merge names two commits, both read from #1's pull request once it is merged into `main` (`merged` is true): P, its head when it merged (`head.sha`, `33ab28c` today), and S, its squash commit on `main` (`merge_commit_sha`, which names a test merge commit until then):
    1. `git fetch origin`, then `main=$(git rev-parse origin/main)` and `tip=$(git rev-parse HEAD)`; every later step uses them. S is on `main` (`git merge-base --is-ancestor "$S" "$main"` exits 0), and S is not yet in this branch (`git merge-base --is-ancestor "$S" HEAD` exits 1). If S is already here, `main` was merged in before the recipe, and the branch stops and reports.
    2. Guard A: `git merge-base --is-ancestor "$P" HEAD` exits 0. If #1 gained a commit before it merged, this branch merges P first and starts again.
    3. Guard B: `git rev-parse "$S^{tree}"` equals `git rev-parse "$P^{tree}"`, so the squash holds exactly #1's content. If `main` gained a commit before the squash (`git merge-base --is-ancestor "$S^1" "$P"` exits 1), this branch merges `"$S^1"`, which holds none of #1's content, and starts again; guard B then compares S's tree with `git merge-tree --write-tree "$P" "$S^1"`. In any other case, the branch stops and reports.
    4. `git merge -s ours "$S"`. S becomes a parent, and this branch's tree stays as it is.
    5. Guard C: `git rev-parse 'HEAD^{tree}'` equals `git rev-parse "$tip^{tree}"`.
    6. `git merge "$main"`, whose base is now S, so it brings only what `main` gained after the squash. Two checks compare patch ids through `git patch-id --verbatim`, which counts whitespace: `git diff -U0 "$tip" HEAD` against `git diff -U0 "$S" "$main"`, and `git diff -U0 "$main" HEAD` against `git diff -U0 "$S" "$tip"`.
    7. A normal push, only when guard C and both checks hold. A check that differs without a conflict ends the attempt: `git reset --keep "$tip"` removes the local merges, and the branch reports. After a conflict resolved by hand, both checks must hold with the conflicted paths left out, and the report shows each conflicted path's two diffs. A conflict that cannot be resolved ends the attempt with `git merge --abort` and `git reset --keep "$tip"`.
  - A plain `git merge origin/main` never runs before step 4. Against the old base, it conflicts wherever this branch re-edited #1's lines, and it brings back, with no conflict, any line or file that #1 added and this branch removed. GitHub's "Update branch", "Resolve conflicts" and "Squash and merge" do the same merge, so the owner does not use them on this pull request until the guarded merge is pushed.
  - This is the recipe of design D1 of `adopt-standard-1-2-0`, which that change also writes into the development guide. If the two ever differ, D1 wins, and this copy is updated before the merge.
- **Evidence:** the merge leaves every commit id as it is, so the verification report needs no map of ids.
  - Guard B proves that S's tree equals P's, or, after the merge of S's first parent, the merge of P and that parent. When `main` gained nothing before or after the squash, steps 3 and 6 change nothing, and every check that used `33ab28c` as its base gives the same result against `origin/main`. Otherwise the checks of section 6 run again on the merged tree.
  - After this pull request is squash-merged, its commits stay reachable through the pull request's ref, `refs/pull/2/head`.
- **Deploy:** the merge to `main` is the release on Render. No data and no configuration change.
- **Rollback:** revert the squash commit. Nothing outside the repository changes.

## Review before code (Step 0b)

Reviewed on 2026-12-22 by `application-security`, and by `software-architect` together with `devops-infrastructure`. Each review ran in its own session, read the code and this plan, and changed nothing. Neither found a blocker, and both found every removal safe. Every finding was verified against the code before it was folded in.

| Finding | Severity | What changed |
|---|---|---|
| **Security 1.** The endpoint check relied on the inherited environment and left no evidence | Major | D3: environment built from scratch, no Airtable key and no private key, a sink on the proxy port, a guard against other `/api/` paths, per-URL evidence |
| **Security 2.** The route has disclosed the identifiers since 2026-04-24; removing it revokes nothing | Major | Proposal (Why, Impact, gates), a known-gap row, and task 7.2 for the owner. The history scan was repeated here: the identifiers were never committed |
| **Security 3.** `js/config.js` and `README.md` still tell readers to put credentials in a downloaded file | Minor | Both corrected (tasks 5.1 and 5.5) |
| **Security 4.** The npm commands lacked guardrails | Minor | Section 2: no `npm audit fix`; task 2.2 is a gate, with a scripted lockfile comparison |
| **Security 5.** Deleting files does not unpublish them | Minor | The proposal records the history review. The two mockups were inspected here instead of being left to the owner: they are generated illustrations with fictional brands and people |
| **Architecture 1.** The endpoint check meets Step N+2 only if the sink counts as a test double, which the plan did not say, and the sink was not proven | Major | D3 states which rule it meets; positive control (task 3.1); the development guide describes the mode |
| **Architecture 2.** The manual CV check came after the release; the claim that no record can show a removed asset was false | Major | Task 6.5 runs before the merge, or the owner waives it with a date; Context corrected; risk added |
| **Architecture 3.** Some checks named no tool or would not prove their claim | Major | The OpenAPI check uses the `yaml` package of the pinned OpenSpec install; per-file searches and a check of every `CONFIG` read; the lockfile comparison and `npm ls --package-lock-only` (D2); run-time references listed; missing files fail (D3) |
| **Architecture 4.** The rename had no task, and several documents named the old path | Minor | Task 5.2 lists every document; a risk for the deploy window |
| **Architecture 5.** Stale mentions the plan missed | Minor | The `backend-developer` agent, the frontend standards (section 1) and the project tree in `README.md` join the edits; the legacy documents' remaining mentions are listed in the pull request |
| **Architecture 6.** The Render question came last | Minor | Asked at the start (task 0.4), answered before the merge (task 7.1), recorded in `docs/infra/README.md` and the development guide |
| **Architecture 7.** Stacked-branch mechanics | Minor | Migration Plan, and tasks 0.1 and 7.3 |
| **Architecture 8.** Rules for touched code | Minor | Comments that describe removed code go; Spanish comments in edited code become English; the real reason for deferring the unused locals (SonarJS S1848); a known-gap row hands C4 the regression test |
| **Architecture 9.** Mandatory steps not stated | Minor | Task 6.1 records that no test exists; task 2.4 assigns each advisory to a change; `qa-test-architect` joins the diff audit (task 6.3), where Step N+1b names it for changes that touch test strategy. Step 0b does not name it, so no third review ran before code |
| **Architecture 10.** `signature.png` is 36 bytes in git; 37 is the CRLF copy of this checkout | Nit | The proposal no longer counts its bytes |

## Review after code (task 6.3)

Reviewed on 2026-12-22, on the range `33ab28c..b300297`, in two sessions: `application-security` together with `qa-test-architect`, and `software-architect` together with `devops-infrastructure`. Both read the code, the plan and the evidence, re-ran the checks, and changed nothing. Neither found a blocker, and both found every removal safe. Every finding was verified against the code before it was folded in, and the artifacts above were updated before the scripts and documents changed.

| Finding | Severity | What changed |
|---|---|---|
| **Security 1.** The owner's actions for the disclosed identifiers were in the wrong order. No step checked for misuse or confirmed that notifications still arrive, and the impact was incomplete | Major | Proposal (Impact) and task 7.2: require the private key before the merge and confirm the next notification; regenerate the public key only after the deploy; review the send history. `harden-contact-email` starts only after the first step. Finding AS-9 and the known-gap row say the same |
| **Security 2.** Nobody analysed whether the server can reach the runtime advisories, and no change planned the upgrade | Minor | The verification report (2.4) records each advisory id and fixed version. The known-gap row says that `ci-pipeline` upgrades within the current ranges once its suites run, and before any change sets `trust proxy`. The analysis was done on 2026-12-22 and is not published while the advisories are open (request after apply, below) |
| **Security 3.** D3 gave a wrong reason for avoiding `npm start`, claimed more than the check shows, and the sink sees only clients that read the proxy variables | Minor | D3 and the development guide: the real reason (dotenv and the package root), the reworded claim, and the preconditions, which the driver now checks before it starts anything (see Architecture 2) |
| **Security 4.** Evidence promised in `reports/` was missing: the raw audit reports, the link checker and the negative controls | Minor | The four audit reports, `link-check.cjs` and `controls.cjs` are committed; `controls.cjs` rebuilds every negative control and expects each to fail. Task 5.5's Verify clause excludes the gaps that the link check lists |
| **Security 5.** The regression test for provider configuration would land after `secure-airtable-proxy` rewrites the routes | Minor | D1 and the known-gap row: `ci-pipeline` ports the canary scan as an early HTTP test with canaries for both providers; `harden-contact-email` keeps the requirement |
| **Security, notes.** The `/api/` guard was case-sensitive; a folder named `..x` passed the work-folder test; the guide told later changes to copy the driver; the CV PDF may carry personal data of the owner; the EmailJS SDK fallback can never work | Note | Both guards fixed; the driver takes a plan file and an output folder. A scan that masked every digit confirmed it, and that the file is a Word export rather than the output of `npm run generate-cv`: a new finding AS-10, the CV PDF row and the data model record it for the owner (proposal, Legal gate). The frontend row hands `harden-contact-email` the deletion of the SDK script and its fallback instead of Subresource Integrity |
| **Architecture 1.** The module-graph and endpoint checks could not see a file name in the wrong letter case, the likeliest failure of the D5 rename on Render's Linux | Minor | Both checks compare every path with `git ls-files`, letter case included; a negative control proves it |
| **Architecture 2.** The sink did not see Node's built-in `fetch` | Minor | The suggested fix, `NODE_USE_ENV_PROXY=1`, was tried and rejected: `fetch` then reaches the sink, but Node refuses every axios request before it connects, so the sink would no longer see the server's real client. `env-proxy-probe.cjs` records both behaviors. Instead, the driver stops before it starts anything if `server.js` uses `fetch`, another Node client or network module, or the axios options `proxy` or `adapter`; the positive control covers axios, the only client left |
| **Architecture 3.** D3 overclaimed what the canary scan proves | Minor | Reworded, as in Security 3 |
| **Architecture 4.** Two deferred defects had no known-gap row: the unused locals of `js/main.js` and the browser debugging output | Minor | Two rows in the frontend standards (section 10) |
| **Architecture 5.** Task 0.2 was ticked, but the pull request had lost the approval line its Verify clause needs | Minor | The line is back in pull request #2 |
| **Architecture 6.** After the rebase, the evidence would cite commits that a clone of `main` cannot show | Minor | Migration Plan and task 7.3: a map of old to new commit ids, and the line-map check re-run on the new base. Superseded by the plan update of 2026-12-23: the branch takes `main` through a merge, so the ids do not change |
| **Architecture 7.** The merge rule asks for the CI aggregate green, and no CI exists before `ci-pipeline` | Minor | Task 7.5: the owner decides on a dated exception; pull requests #1 and #2 ask |
| **Architecture 8.** The credential instruction this change corrected survives in `DOCUMENTACION.md`, and `README.md` still calls the open CORS setting adequate | Minor | A banner on each; the decision on the legacy documents stays open |
| **Architecture, notes.** The driver's lists were hard-coded and its evidence was written next to it; the evidence hashes came from CRLF working copies; the audit reports lived outside the repository; the proposal listed the infrastructure notes among the changed files; `ci-pipeline` must include the upgrades | Note | Plan file and output folder; the 34 CRLF working copies were rewritten from git with LF, and the driver now checks that every served file equals its git blob; reports committed; proposal corrected; known-gap row |

## Plan update after apply (2026-12-23)

`AGENTS.md`, section 7, says that a change requested after apply is a specification update first. This update changes only the delivery plan. No code, script behavior or product document changes.

- **Why:** on 2026-12-23 the owner asked for version 1.2.0 of the standard to be applied before the queue continues (change `adopt-standard-1-2-0`). Its settings template denies force pushes in every form, a push with a lease included, so the rebase of task 7.3 could no longer be pushed.
- **Why the merge is guarded:** the design review of `adopt-standard-1-2-0` found that a plain `git merge origin/main` after #1's squash merge conflicts wherever this branch re-edited #1's lines. A read-only simulation (`git merge-tree`) showed 24 conflict hunks. Guards A and B make `git merge -s ours` safe, and guard C proves that the tree did not change.
- **What changed:**
  - the Migration Plan's "Stacked branch" and "Evidence" bullets;
  - task 7.3;
  - the row "Architecture 6" of the review after code, now marked as superseded;
  - in a separate commit, the preamble line of the verification report and the comment of `controls.cjs`, which named the rebase.
- **Verification:**
  - `openspec validate cleanup-unused-files --strict` exits 0;
  - `node --check` passes on `controls.cjs`, and its diff changes comment lines only;
  - the update touches only this change's folder.
- **Second update, the same day:** the review after code of `adopt-standard-1-2-0` (its task 6.4) found two flaws in the recipe above. That change fixes them in the recipe it writes into the development guide, and this update fixes them here.
  - Guards A and B named two different commits, so a late commit of #1 that this branch never merged would pass both and be lost. Both guards now use P, #1's head when it merged.
  - The fallback for a failed guard B was a plain `git merge origin/main`. Against the old base, it can bring back, with no conflict, a line or a file that #1 added and this branch removed. A scratch repository showed it. Guard B now compares the squash commit S with P, and a failure stops the merge. The plain merge runs only after `git merge -s ours S`, when its base is S, and two patch-id checks prove what it brought.
  - What changed: the Migration Plan's "Stacked branch" and "Evidence" bullets, and task 7.3.
  - Verification: `openspec validate cleanup-unused-files --strict` exits 0, and the update touches only this change's folder.
- **Third update, the same day:** `devops-infrastructure`, the last review of that task, found more gaps in the recipe, and a scratch repository confirmed each one.
  - Once this pull request targets `main`, GitHub's "Update branch", "Resolve conflicts" and "Squash and merge" do the plain merge, and the recipe could not detect it afterwards. The recipe now stops when S is already in this branch, and the owner leaves those buttons alone here until the guarded merge is pushed.
  - Guard B stopped with no way forward when `main` gained a commit before the squash. This branch now merges S's first parent and starts again, and the owner merges #1 only when its head holds `main`'s tip.
  - Nothing said what to do when a check failed, and the checks became advisory after a conflict. The push now waits for every check, a failed check ends the attempt with `git reset --keep`, and after a conflict both checks hold outside the conflicted paths.
  - `git patch-id --stable` ignores whitespace, so the checks use `--verbatim`. The recipe also reads S only once #1's pull request is merged, records `main` once, and compares tree ids in guard C.
  - What changed: the Migration Plan's "Stacked branch" and "Evidence" bullets, and task 7.3.
  - Verification: `openspec validate cleanup-unused-files --strict` exits 0, and the update touches only this change's folder.

## Request after apply (2026-12-25)

`AGENTS.md`, section 7, says that a change requested after apply is a specification update first. This request changes only documents.

- **Request:** on 2026-12-25 the owner approved ("apruebo la deciciones que dependen de mi") the decision that no public document of this stack says how an open weakness can be abused, before any of its pull requests merges.
- **Rule:** a public document names the gap and the change that fixes it. The rest lives in the project's private security advisories on GitHub until the fix is in production ([base standards](../../../docs/standards/base-standards.md), section 13).
- **What changes:**
  - The rule, and the documents that pull request #1 wrote, come with the merge of its branch.
  - Findings AS-9 and AS-10 of the `application-security` agent, three rows of the backend standards and one row of the data model take the new wording.
  - The records of this change take it too, because a record in a public file publishes the same detail. Advisory ids, versions, counts and results stay. Each record that lost a detail says so, with the date.
- **What does not change:** the plan, the evidence scripts and their output, and the owner's steps of task 7.2.
- **What it does not do:** it closes no weakness. That is the work of `secure-airtable-proxy`, `harden-contact-email` and `fix-cv-generation`, of the upgrades of `ci-pipeline`, and of the owner's steps of task 7.2.
- **Task:** 6.6.

## Second request after apply (2026-12-28)

`AGENTS.md`, section 7, says that a change requested after apply is a specification update first. This request deletes one file and updates the documents that describe it.

- **Request:** on 2026-12-28 the owner approved in the chat ("Aprobado", on the condition that nothing breaks) the deletion of `assets/Julian_Garcia_CV_Premium.pdf` in this pull request. The question named the file and the pull request. It replaces the earlier decision of the same day, which was to put another file in its place.
- **Why here:** no page, module, stylesheet or sitemap uses the file, and this change removes what nothing uses. It had stayed out of scope for two reasons: its public address may be shared outside the site, and `npm run generate-cv` writes that path. A second scan, with every digit masked, showed that the file publishes more personal data than the review of task 6.3 had recorded. The owner was told which.
- **What changes:**
  - the file goes;
  - the proposal (removed files, scope, legal and role gates) and one risk of this design;
  - finding AS-10 of the `application-security` agent, a row of the backend standards, the table of personal data of the data model, and the line of `AGENTS.md` that describes `assets/`.
- **What does not change:** `js/cv-generator.js`, which gives the same name to the PDF that it makes in the browser, and `scripts/generate-pdf.js`, which writes that path when somebody runs it by hand. `fix-cv-generation` decides where that output lives.
- **What it does not do:** it does not take the file out of the public history. Only a rewrite of the history does that, and agents never rewrite `main` or a shared branch. The owner decides whether to do it; the best moment is when no pull request is open, because a rewrite changes every commit id.
- **Task:** 6.7.
