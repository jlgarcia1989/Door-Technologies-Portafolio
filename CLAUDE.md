@AGENTS.md

## Claude Code notes

- `.claude/settings.json` holds the project's shared deny rules and is versioned. Personal allow-lists go in `.claude/settings.local.json`, which git ignores.
- `.claude/agents/` and `.claude/skills/` hold links only. Run `scripts/link-agent-artifacts.sh` after every clone. On Windows, run it from Git Bash with Developer Mode on (or from an elevated shell), so the links are real symlinks.
