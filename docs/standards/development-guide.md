# Development guide

Tools, pinned versions, commands and the origin of imported artifacts for this project. The rules live in [AGENTS.md](../../AGENTS.md) and [docs/constitution.md](../constitution.md); this guide holds the setup facts they point to.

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
| `code-auditing` | Audit of existing code: quality, security, debt, dead code, dependencies | New description. knip runs only as a pinned development dependency (`npx --no-install`). Python and plugin-only steps removed; the TypeScript checks became the project's JSDoc and boundary-validation rules. Network lookups and fixes need approval; the report stays in chat |
| `commit` | Commits, pushes and pull requests | Follows `AGENTS.md` section 8 and constitution article 6: staging by explicit path, Conventional Commits, never merge, never push to `main`, REST API when `gh` is missing |
| `enrich-us` | Refine a user story before an OpenSpec proposal | Jira mode removed; the result stays in chat |
| `explain` | Teach a concept | New description |
| `meta-prompt` | Rewrite a prompt | New description; `$ARGUMENTS` placeholder |
| `show-spec-working` | Live local demo of a change | `localhost` only, with Airtable and EmailJS replaced by test doubles; the plan needs approval first |
| `sync-agent-symlinks` | Maintain the links in `.claude/skills/` and `.claude/agents/` | Uses only `scripts/link-agent-artifacts.sh`; Cursor removed; covers subagents |
| `update-docs` | Update the documentation a change affects | Path to `docs/standards/documentation-standards.md` |
| `using-git-worktrees` | Isolated worktrees for parallel work | `npm ci` or a `node_modules` junction; copies only `.claude/settings.json`; `ExitWorktree`; recreates the links in the worktree |
| `writing-skills` | Write, edit or test a skill | `superpowers` dependencies removed; no deletion without approval; project paths; links to Anthropic's official guide instead of a copy |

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
