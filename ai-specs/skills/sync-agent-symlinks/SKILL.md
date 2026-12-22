---
name: sync-agent-symlinks
description: Use when skills or subagents are added, removed, renamed or moved under ai-specs, or when links in .claude/skills or .claude/agents look stale or broken.
author: LIDR.co
version: 1.0.0
---

# sync-agent-symlinks Skill

Keep agent-facing skill structures synchronized with `ai-specs/skills` as the canonical source.

Use this skill after any change in `ai-specs/skills` (new skill, removed skill, renamed skill, moved skill), especially when you need to avoid stale or broken symlinks.

## Scope and Safety Rules

- Canonical sources are `ai-specs/skills` and `ai-specs/agents`.
- Mirror targets are:
  - `.claude/skills`
  - `.claude/agents`
- Create, fix and check links only with `scripts/link-agent-artifacts.sh`. Do not run `ln -s`, `mklink` or `rm` by hand: in Git Bash `ln -s` copies unless native symlinks are enabled, and a recursive delete through a directory junction can delete the canonical files.
- Manage only entries that resolve to the canonical sources. Windows junctions store absolute targets, so compare resolved paths, not link text.
- Do not delete non-link entries in mirror targets unless the user explicitly asks.
- Never overwrite a real directory automatically; report it as a conflict.

## Workflow

### Step 1 - Build inventories

Collect three inventories:

1. Canonical skills from `ai-specs/skills/*/SKILL.md` and subagents from `ai-specs/agents/*.md`
2. Mirror entries in `.claude/skills` and `.claude/agents`
3. The output of `bash scripts/link-agent-artifacts.sh --check` (read-only)

From mirror entries, classify:
- `linked`: valid symlink pointing to existing canonical skill
- `broken`: symlink target missing
- `orphan`: symlink points to canonical namespace but skill no longer exists
- `conflict`: non-symlink entry with same name as canonical skill
- `external`: entry not managed by canonical symlink policy (leave unchanged)

### Step 2 - Compute sync plan

For each mirror target:

- `to_add`: canonical skills missing in mirror target
- `to_fix`: broken canonical symlinks that should be recreated
- `to_remove`: orphan canonical symlinks with no canonical source
- `to_skip`: conflicts and external entries (report only)

### Step 3 - Apply sync safely

Show the sync plan and wait for the user's approval. Then:

1. Run `bash scripts/link-agent-artifacts.sh` to add missing links and fix broken ones.
2. If orphan links remain, list them and remove each one only after the user approves it.

Never remove:
- non-symlink directories
- files not under canonical symlink policy

### Step 4 - Verify integrity

After changes:

- Run `bash scripts/link-agent-artifacts.sh --check` again: every canonical skill and subagent must be linked in its mirror, or be listed as a conflict.
- Confirm no broken canonical symlinks remain.
- Confirm external entries remain untouched.

### Step 5 - Report results

Return a concise sync report:

- Canonical skills count
- Per mirror target:
  - added
  - fixed
  - removed
  - conflicts
  - skipped external entries
- Remaining blockers (if any)

## Add/Remove Scenarios

### Scenario A - New skill or subagent added in ai-specs

Expected behavior:
- Run the script to add the missing link in `.claude/skills` or `.claude/agents`
- Verify with `--check` that the link resolves to the canonical source

### Scenario B - Skill or subagent removed from ai-specs

Expected behavior:
- Remove the orphan link from `.claude/skills` or `.claude/agents`, after approval
- Keep non-canonical entries untouched and report them

## Command Patterns (Reference)

```bash
# read-only check: missing, broken and orphan links
bash scripts/link-agent-artifacts.sh --check

# create or fix links (after approval)
bash scripts/link-agent-artifacts.sh
```

## Red Flags

Never:
- treat `ai-specs` as non-canonical
- auto-delete real directories in mirror targets
- leave broken canonical symlinks after sync
- silently skip conflicts without reporting

Always:
- analyze before changing
- apply minimal safe changes
- preserve non-canonical entries
- provide a final sync report with blockers
