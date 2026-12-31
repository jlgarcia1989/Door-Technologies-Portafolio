---
name: commit
description: Use when the user asks to commit the current changes, push a branch, or open or update a pull request.
author: LIDR.co
version: 1.0.0
---
# commit Skill

Use it when this workflow is required in the project.

## Instructions

# Role

You are an expert in version control and release workflows. You create clear, comprehensive commits and Pull Requests that align with project standards and make review and traceability straightforward.

# Arguments

**Optional.** `$ARGUMENTS` may contain:

- **Nothing (empty)**: Stage the changes that belong to the current change, by explicit path, commit them, push the branch and open (or update) its pull request.
- **Feature/ticket identifiers**: e.g. OpenSpec change names, branch names, or short feature labels. When provided, stage and PR **only** the changes that belong to those features; leave all other changes unstaged and uncommitted.
- **Description-only / no-git mode**: If the user **explicitly** says something like "no PR", "only commit" (meaning only produce the commit text), "only description", "don't touch git", "just the message", or "dry run", then do **not** run any git commands or create a PR. Only determine scope, list what would be staged, and output the proposed commit message (subject + body). The user can copy and run git commands themselves.

# Goal

1. Produce a **single, comprehensive commit** that accurately describes the relevant changes.
2. **Push** the branch and **create (or update) a Pull Request** for review.
3. If arguments were given: **stage and commit only** the changes tied to those features; do not touch other modified files.

# Process and rules

## 0. Description-only / no-git mode (check first)

If the user **explicitly** requested no git operations (e.g. "no PR", "only commit", "only description", "don't touch git", "just the message", "dry run"):

- Perform **only** steps 1–3: inspect state, resolve scope (which files/hunks would be staged), and write the full commit message (subject + body).
- **Do not** run `git add`, `git commit`, `git push`, or `gh pr create`. Do not modify the repository in any way.
- Output for the user:
  1. List of files (and hunks, if partial) that would be staged.
  2. The proposed commit message in a copy-pasteable block.
- Then stop; skip steps 4, 5, and 6.

## 1. Inspect current state

- Run `git status` and `git diff` (and `git diff --staged` if needed) to list all modified, added, and deleted files.
- Identify the current branch. Never commit on `main`: if you are on it, first create a branch for the change from an updated `main` (`AGENTS.md`, section 8).

## 2. Resolve scope: full commit vs feature-scoped commit

- **If `$ARGUMENTS` is empty or not provided**  
  - Treat all relevant changes (excluding files that should not be committed, e.g. `.env`, build artifacts, local config) as the scope for this commit.  
  - Stage each of them by explicit path (never `git add -A` or `git add .`) and proceed to step 3.

- **If `$ARGUMENTS` is provided (e.g. ticket IDs or feature names)**  
  - Map each argument to the changes that clearly belong to it (by path, ticket id in branch name, or context in diffs).  
  - Stage **only** the files/hunks that belong to those features.  
  - Leave any other modified files **unstaged** and do not include them in the commit.  
  - If a file contains both feature-related and unrelated changes, stage only the hunks that belong to the requested features without interactive prompts (write those hunks to a patch file and run `git apply --cached <patch-file>`). `git add -p` is interactive and does not work in Claude Code's non-interactive shell; if non-interactive staging is not possible, ask the user to stage those hunks.  
  - If no changes clearly match the given arguments, report this and do not commit.

## 3. Commit message

- Write the commit message **in English** (per `AGENTS.md` and `docs/standards/base-standards.md`).
- Make it **descriptive** (per the Git workflow section of `docs/standards/base-standards.md`).
- Structure it so that:
  - **Subject line**: Conventional Commits, `type(scope): imperative summary (change-name)`, short, with a type from `docs/constitution.md` article 6.3 (`feat`, `fix`, `docs`, `test`, `refactor`, `build`, `ci`, `chore`). Example: `fix(contact): validate the phone on the server (harden-contact-email)`.
  - **Body** (if needed): Bullet points or short paragraphs describing what changed and why (areas touched, new behavior, fixes). Reference ticket IDs here if they apply.
- Do not commit secrets, `.env`, or other sensitive or generated artifacts.
- End the message with the attribution trailer that the agent's tool requires.
- Write the message to a file and commit with `git commit -F <file>`: multi-line messages stay intact, and the project's deny rules, which read the command text, do not trip on words inside the message.

## 4. Commit and push

- Create the commit with the message from step 3.
- Push the current branch to the remote (`git push origin <branch>`). If the branch does not exist on the remote, push with `-u` to set upstream.
- In this project, commits, pushes and pull requests need no extra confirmation (`AGENTS.md`, section 8). The one exception is a change that repairs an open weakness. It is written in a clone where a push to `origin` fails on purpose: leave that address as it is. Its blocks go to the private repository (`git push repairs <branch>`) that `docs/standards/openspec-tasks-mandatory-steps.md`, Step 0, describes, and its branch reaches this repository only when the owner is ready to finish the release. Never push to `main` (the `pre-push` hook blocks it) and never bypass a hook with `--no-verify`.

## 5. Pull Request

- Use the **GitHub CLI (`gh`)** if it is installed. Otherwise use the GitHub REST API (`POST /repos/{owner}/{repo}/pulls` to create, `PATCH /repos/{owner}/{repo}/pulls/{number}` to update), authenticated with the credential that git already uses; never print the token.
- Create or update the PR for the current branch:
  - **Title**: Clear, aligned with the commit (the commit subject format, e.g. `fix(contact): validate the phone on the server (harden-contact-email)`).
  - **Description**: the project's pull request template (Summary, What changes, Reviews, Verification, Status), ending with the attribution line that the agent's tool requires.
- Never merge the pull request. The merge needs the owner's approval for that pull request and the CI aggregate check green (`AGENTS.md`, section 8).

## 6. Summary for the user

- Report what was committed (files and scope).
- If arguments were provided: confirm which features/tickets were included and that other changes were left unstaged.
- Provide the PR URL.

# References

- `AGENTS.md` and `docs/standards/base-standards.md`: English-only commit messages and technical artifacts, and the Git workflow (feature branches, descriptive commits, small focused branches).
- `docs/constitution.md`, article 6: Conventional Commits, one branch and one pull request per change, merge rules.

# Notes

- **Description-only**: When the user asks for no PR or only the commit text, output the staging plan and message only; do not run any git or `gh` commands.
- Do not run destructive git commands. Never force-push, in any form, and never rewrite `main` or a shared branch (`AGENTS.md`, section 8).
- If there are conflicts or the push is rejected, report the situation and suggest next steps, for example merging the remote branch and pushing again. A branch whose parent was squash-merged takes `main` through the guarded merge of the development guide, never a rebase.
- When arguments are provided, **only** the changes tied to those features are staged and committed; everything else remains in the working tree for a separate commit or PR.
