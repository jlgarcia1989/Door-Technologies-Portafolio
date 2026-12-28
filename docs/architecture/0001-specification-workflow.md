# ADR 0001: OpenSpec as the only specification workflow

| | |
|---|---|
| Status | Accepted |
| Date | 2026-12-22 |
| Decided by | The owner |

## Context

The portfolio was built and deployed on Render before it adopted the Door Technologies Engineering Standard 1.1.0. Section 1 of the standard's `spec-toolchain.md` gives two paths:

- an **inherited project**, whose code is already in use, specifies every change with OpenSpec;
- a **new product built from zero** uses Spec Kit and OpenSpec until its first production release.

## Decision

DoorPortafolio is an inherited project, so every change is an OpenSpec change:

- Spec Kit is not installed, and no `specs/` folder exists.
- `openspec/specs/` starts empty and grows with each change. The product is not specified backwards: a change specifies the behavior it touches (the standard's adoption guide, section 4.4).
- OpenSpec 2.0.0 runs with the custom profile of twelve workflows and `--tools claude`, because Claude Code is the only agent tool the project supports.

## Consequences

- Section 9 of [AGENTS.md](../../AGENTS.md) states "OpenSpec only".
- Behavior that no change has touched yet has no spec. The coverage and trace floors start at the measured baseline and only go up.
- Moving to Spec Kit would need a new ADR and the owner's approval.
