# Semver bump policy for a 0.x project (#654)

Part of the map in #649. Question: how does a merged PR (or a grouped release, #653) map to a
semver increment while the app is at 0.x? This document records the decision. It changes no
workflow and picks no tool, but it states the executable shape any tool must reproduce.

## Decision

The policy has three rules. Together they fix the bump for every group, with no hand-edits.

1. **Per-PR rule at 0.x.** A releasable PR (`feat`, `fix`, `perf`, or breaking) that touches
   the shipped package under `app/` contributes one increment:

   | PR type | Increment at 0.x | Increment at ≥1.0.0 |
   |---|---|---|
   | `feat` | minor | minor |
   | `fix`, `perf`, `revert` | patch | patch |
   | breaking (`!` or `BREAKING CHANGE:`) | minor | major |

   Breaking at 0.x bumps minor, not major, and not patch. The minor says the change is
   incompatible with earlier 0.x behaviour without claiming the stability a 1.0.0 would
   claim. Breaking is a flag on any type, not a fifth type: `feat(app)!:` contributes what
   breaking contributes in the table.

2. **Grouped rule.** The group's increment is the highest increment any PR in the group
   contributes. Increments do not stack and do not count: ten `feat`s move one minor, exactly
   as one `feat` does. If no PR in the group contributes an increment, there is no release.

3. **Non-releasable types.** `chore`, `docs`, `test`, `refactor`, `ci`, `build`, and `style`
   never contribute an increment, alone or in a group. They ship inside the next release that
   a releasable PR triggers, or not at all.

A PR of a releasable type that does not touch `app/` contributes nothing. Type is the squash
title's Conventional-Commit type, which is how PRs already land on `master` (#649). The
policy trusts the title: a `refactor:` that removes shipped behaviour is an authoring error
in the title, and fixing it there is cheaper than asking a tool to sniff intent.

## When 0.x ends

1.0.0 is a deliberate maintainer act, never a derived increment. No accumulation of bumps,
breaking footers, or elapsed time produces it. While the app is at 0.x, the breaking → major
cell in the table stays dormant.

The act itself is an explicit version set at release preparation time, under the human
trigger from #653: the maintainer asks for 1.0.0 specifically, preparation writes that exact
version, and the tag push publishes it. From 1.0.0 on, the third column applies: breaking →
major, `feat` → minor, `fix`/`perf`/`revert` → patch.

## Examples from this repo's history

Current version is 0.0.2 (`app/package.json` at `17595b2`). Applying the policy to ranges in
recent history:

- `feat(app): AppButton, AppField, AppAlert and AppBadge (#601)` (#626) alone: one small
  `feat` → minor. 0.0.2 → **0.1.0**. A button and a rewrite integration are the same increment.
- The renderer sequence #621–#644 as one group: many `feat(app):` PRs (#622–#640, #644),
  plus `refactor(app):` (#621, #631), `test(app):` (#620, #641–#643), and `chore(app):`
  (#637, #645). Highest wins, non-releasable types contribute nothing → one minor.
  0.0.2 → **0.1.0**, not one minor per `feat`.
- `feat(app): integrate and verify the rewrite (#617)` (#644) in that group adds nothing the
  earlier `feat`s did not already contribute. Size of a `feat` does not change its increment.
- `fix(ci): send SonarCloud the generic test execution format (#547)`: releasable type, but
  it touches CI only, not `app/` → contributes nothing, alone or grouped.
- `refactor(app): the clipboard chain leaves (#596)` (#621) alone: no increment, no release.
  It ships when a later releasable PR triggers one.
- `chore(release): 0.0.2 (#648)`: no increment. It is the bump commit a release itself
  produced, so counting it would make every release trigger the next one.
- One `fix(app):` PR alone (no instance since the Java era, e.g. `fix(backend):` #522):
  → patch. 0.0.2 → **0.0.3**.
- A hypothetical `feat(app)!:` alone at 0.x: → minor, 0.0.2 → **0.1.0**, with the breaking
  change called out in the notes. The same PR after a deliberate 1.0.0: → major, 1.0.0 → **2.0.0**.

No breaking title (`!:` or a `BREAKING CHANGE:` footer) exists in the recent `app/` history,
so the breaking cells are prospective. They bind the tool choice now, before the first
breaking PR makes them urgent.

## Executability by candidate tools

The policy must be expressible without hand-edits at release time. Against the research in
#650 and #651:

- **git-cliff** expresses it directly: `features_always_bump_minor` kept true so `feat` bumps
  minor at major 0, and `breaking_always_bump_major` set false so breaking bumps minor at
  major 0 (#651). Leaving 0.x is flipping the breaking toggle, which matches "deliberate act"
  above. The type exclusions and the `app/` path rule are template/config filters.
- **release-please** expresses it with both pre-major flags set against the semver-spec
  defaults: `bump-patch-for-minor-pre-major` and `bump-minor-pre-major` (#650, per maintainer
  note on this ticket). Its per-package path split also implements the `app/` touch rule.
- **semantic-release** cannot express it. It has no pre-major mode, so a first breaking footer
  at 0.0.2 produces 1.0.0 (#651). That is a second, independent reason it was dropped as
  release owner in #651, beyond its automatic per-merge grouping rejected in #653.

The `app/` path rule and the non-releasable list are the parts a prototype (#656) must prove
against this history, not assume.

## Terms settled

See `GLOSSARY.md`: **version bump**. (The other two terms the map named, **release** and
**grouped release**, were settled in #653.)
