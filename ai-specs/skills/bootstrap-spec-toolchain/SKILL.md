---
name: bootstrap-spec-toolchain
description: Use when setting up a repository under the Door Technologies Engineering Standard - installing and configuring OpenSpec and Playwright (every project) and Spec Kit (new products built from zero) - and when checking that setup, running the first-release gate (G1) that retires Spec Kit, or moving a pinned version of any of these tools.
---

# Bootstrap the spec toolchain

The procedure lives in `spec-toolchain.md` of the Door Technologies Engineering Standard, at the tag of the version this project follows (the `standard` field of its `project-structure.json`). This skill says how to run it. Copy this folder into the project's `ai-specs/skills/` and link it like any project skill.

## Steps

1. **Read the standard at the tag this project follows,** as the standard's README says ("For AI agents: start here"): `README.md`, `constitution.md`, `project-structure.md` and `spec-toolchain.md`. A project that adopts the standard now takes the latest release and records it in the manifest's `standard` field. If you cannot reach the repository, ask the owner. Never take the procedure, the pins or the tools from any other source.
2. **Decide the project type** with section 1 of `spec-toolchain.md`:
   - inherited or already built → OpenSpec;
   - new, built from zero → Spec Kit and OpenSpec.
   If it is not clear, ask the owner. Record the decision as an ADR.
3. **Ask before installing.** Tell the owner, in the owner's language, which tools and versions will be installed on this machine (section 2), and wait for the approval. Install nothing before it.
4. **Run sections 4 to 8 in order,** one section at a time. Run every check. On a failed check, stop and report the command and its output; never work around it.
   - In section 5.1, install all eight specialists: adapted to the real code, with no `{{` left, and each one's smoke task done. They are mandatory before the product's first change (constitution C7.1).
   - In section 6, create the change `bootstrap-spec-toolchain` with its review record, and put the review check in place with its tests passing. CI fails without them.
   - The eight specialists review the plan of that change as soon as section 6 has created it, and its diff at the end.
   - In section 6.1, run the two context prompts and show the owner each result before going on. The agents need the project's real context, not a generic one.
5. **Commit at the end of each section** on the `feat/bootstrap-spec-toolchain` branch, push, and keep the pull request current. Never merge.
6. **Report** in the owner's language:
   - what was installed, with versions;
   - what each check printed;
   - what was left out on purpose, and why;
   - what waits for the owner.

## Other uses

- **Check an existing setup:** run only the checks of sections 4, 6, 7 and 8, and report every difference.
- **Gate G1:** follow section 9.2 once the owner confirms the first production release.
- **Move a pin:** follow section 10. The change starts in the standard, never in one project alone.

## Never

- `@latest`, `npx --yes`, `specify self upgrade`, or an unvetted Spec Kit extension, preset, bundle or workflow.
- Editing a tool-managed skill (`.agents/skills/openspec-*`, `.claude/skills/speckit-*`) or copying one into `ai-specs/`.
- During Phase A, an OpenSpec change for product behavior. After G1, any Spec Kit skill.
- Cloning a tool's repository to install it or to copy files from it: use the package or the pinned commit's archive (section 3).
- Leaving throwaway folders, trial installs or caches behind.
- A browser window on the owner's accounts without its approved plan, or any command in it while the owner signs in or handles a secret (`configuration.md`, section 16).
