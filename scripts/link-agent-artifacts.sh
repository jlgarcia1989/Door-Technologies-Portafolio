#!/usr/bin/env bash
# Links the canonical agent artifacts into Claude Code's folders, or checks those links.
#
# Usage (from anywhere inside the repository):
#   bash scripts/link-agent-artifacts.sh           create missing links and fix wrong or broken ones
#   bash scripts/link-agent-artifacts.sh --check   change nothing; exit 1 if any entry is wrong
#
# Canonical sources (versioned):
#   ai-specs/agents/<name>.md   -> .claude/agents/<name>.md
#   ai-specs/skills/<name>/     -> .claude/skills/<name>   (project skills)
#   .agents/skills/<name>/      -> .claude/skills/<name>   (OpenSpec's tool-managed skills)
# The link folders are gitignored, so every clone runs this script once (development guide).
# Every entry in the link folders must be a link to a canonical source. This project does not use
# Spec Kit, so no `speckit-*` folder is exempt. Settings files live outside the link folders.
#
# Safety: the script removes only a link that it recreates at once, and never with a recursive
# delete. A real file or folder in a link folder, or a link with no canonical source, is reported
# and left for a person to review.
# On Windows (Git Bash) the links are native symbolic links, which need Developer Mode or an
# elevated shell; without them `ln` fails instead of silently copying the files.
set -euo pipefail
shopt -s nullglob

mode="link"
case "${1:-}" in
  "") ;;
  --check) mode="check" ;;
  *) echo "usage: bash scripts/link-agent-artifacts.sh [--check]" >&2; exit 2 ;;
esac

root="$(git rev-parse --show-toplevel)"
cd "$root"
export MSYS=winsymlinks:nativestrict

problems=0
created=0
fixed=0
unchanged=0

# Prints one problem line and counts it.
problem() {
  printf '%-10s %s\n' "$1" "$2"
  problems=$((problems + 1))
}

# Expected links, as parallel arrays: link path and canonical source path, both relative to the root.
links=()
sources=()

add_expected() {
  local link="$1" source="$2" index
  for index in "${!links[@]}"; do
    if [ "${links[$index]}" = "$link" ]; then
      problem "DUPLICATE" "$link: both ${sources[$index]} and $source are canonical sources; the first is linked until one is renamed"
      return
    fi
  done
  links+=("$link")
  sources+=("$source")
}

for file in ai-specs/agents/*.md; do
  add_expected ".claude/agents/$(basename "$file")" "$file"
done
for dir in ai-specs/skills/*/ .agents/skills/*/; do
  dir="${dir%/}"
  [ -f "$dir/SKILL.md" ] || continue
  add_expected ".claude/skills/$(basename "$dir")" "$dir"
done

# True when the entry is a link that resolves to the canonical source.
resolves_to_source() {
  local link="$1" source="$2"
  [ -L "$link" ] && [ -e "$link" ] && [ "$(realpath "$link")" = "$(realpath "$source")" ]
}

for index in "${!links[@]}"; do
  link="${links[$index]}"
  source="${sources[$index]}"
  # The link sits two folders below the root, so its relative target climbs two levels.
  # A relative target keeps working when the repository folder is moved or renamed.
  target="../../$source"

  if resolves_to_source "$link" "$source"; then
    unchanged=$((unchanged + 1))
    continue
  fi

  if [ -e "$link" ] && [ ! -L "$link" ]; then
    problem "CONFLICT" "$link: a real file or folder, not a link; review it by hand (never overwritten)"
    continue
  fi

  if [ "$mode" = "check" ]; then
    if [ -L "$link" ] && [ ! -e "$link" ]; then
      problem "BROKEN" "$link -> $(readlink "$link")"
    elif [ -L "$link" ]; then
      problem "STALE" "$link -> $(readlink "$link") (expected $target)"
    else
      problem "MISSING" "$link -> $target"
    fi
    continue
  fi

  mkdir -p "$(dirname "$link")"
  action="linked"
  if [ -L "$link" ]; then
    rm -f -- "$link"
    action="fixed"
  fi
  if ! ln -s "$target" "$link"; then
    problem "FAILED" "$link: could not create the link (on Windows, turn on Developer Mode or use an elevated shell)"
    continue
  fi
  if ! resolves_to_source "$link" "$source"; then
    problem "FAILED" "$link does not resolve to $source after linking"
    continue
  fi
  printf '%-10s %s -> %s\n' "$action" "$link" "$target"
  if [ "$action" = "fixed" ]; then
    fixed=$((fixed + 1))
  else
    created=$((created + 1))
  fi
done

# Every entry in the link folders must be an expected link.
for entry in .claude/agents/* .claude/agents/.[!.]* .claude/skills/* .claude/skills/.[!.]*; do
  expected=false
  for link in "${links[@]}"; do
    if [ "$link" = "$entry" ]; then
      expected=true
      break
    fi
  done
  if [ "$expected" = false ]; then
    if [ -L "$entry" ]; then
      problem "ORPHAN" "$entry -> $(readlink "$entry"): no canonical source; remove it after review"
    else
      problem "EXTERNAL" "$entry: a real file or folder, not a link to a canonical source; review it by hand"
    fi
  fi
done

echo "links expected: ${#links[@]}, unchanged: $unchanged, created: $created, fixed: $fixed, problems: $problems"
if [ "$problems" -gt 0 ]; then
  exit 1
fi
