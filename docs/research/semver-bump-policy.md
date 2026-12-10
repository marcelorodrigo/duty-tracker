# Semver bump policy for a 0.x project (#654)

Part of the map in #649. Question: how does a merged PR (or a grouped release, #653) map to a
semver increment while the app is at 0.x? This document records the decision. It changes no
workflow and picks no tool, but it states the executable shape any tool must reproduce.

## Decision

The policy has three rules. Together they fix the bump for every group, with no hand-edits.

1. **Per-PR rule at 0.x.** A releasable PR (`feat`, `fix`, `perf`, `revert`, or breaking)
   whose scope is `app` or absent contributes one increment:

   | PR type | Increment at 0.x | Increment at ≥1.0.0 |
   |---|---|---|
   | `feat` | minor | minor |
   | `fix`, `perf`, `revert` | patch | patch |
   | breaking (`!` or `BREAKING CHANGE:`) | minor | major |

   Breaking at 0.x bumps minor, not major, and not patch. The minor says the change is
   incompatible with earlier 0.x behaviour without claiming the stability a 1.0.0 would
   claim. Breaking is a flag on any type, not a fifth type: `feat(app)!:` contributes what
   breaking contributes in the table. The flag also overrides the type gate in rule 3: a
   breaking `refactor(app)!:` contributes minor, because the flag declares shipped impact.
   Scope still gates first. A breaking PR scoped outside the app contributes nothing.

2. **Grouped rule.** The group's increment is the highest increment any PR in the group
   contributes. Increments do not stack and do not count: ten `feat`s move one minor, exactly
   as one `feat` does. If no PR in the group contributes an increment, there is no release.

3. **Non-releasable types.** `chore`, `docs`, `test`, `refactor`, `ci`, `build`, and `style`
   never contribute an increment by type alone, alone or in a group (the breaking override
   in rule 1 is the one exception). They ship inside the next release that a releasable PR
   triggers, or not at all.

   The scope gate follows from what ships: this repo has one release line, the app in
   `app/`, and every recent `feat` is `feat(app):`. A PR scoped to another area contributes
   nothing, whatever its type. Type and scope both come from the squash title, which is how
   PRs already land on `master` (#649). The policy trusts the title: a `refactor(app):` that
   removes shipped behaviour without a breaking flag is an authoring error in the title, and
   fixing it there is cheaper than asking a tool to sniff intent from the diff.

## When 0.x ends

1.0.0 is a deliberate maintainer act, never a derived increment. No accumulation of bumps,
breaking footers, or elapsed time produces it, and no checklist threshold defines when it is
warranted. The act is the criterion, as with the release trigger in #653. (Evidence the
maintainer may weigh includes the outstanding cross-version updater proof in #652 item 8.2,
but that proof is not a gate this policy sets.) While the app is at 0.x, the breaking → major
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
- The renderer sequence #620–#645 as one group: many `feat(app):` PRs (#622–#640, #644),
  plus `refactor(app):` (#621, #631), `test(app):` (#620, #641–#643), and `chore(app):`
  (#637, #645). Highest wins, non-releasable types contribute nothing → one minor.
  0.0.2 → **0.1.0**, not one minor per `feat`.
- `feat(app): integrate and verify the rewrite (#617)` (#644) in that group adds nothing the
  earlier `feat`s did not already contribute. Size of a `feat` does not change its increment.
- `fix(ci): send SonarCloud the generic test execution format (#547)`: releasable type, but
  scoped to CI, not the app → contributes nothing, alone or grouped. (Pre-window example:
  the #617–#648 window has no `fix:` PR at all, app-scoped or otherwise.)
- `refactor(app): the clipboard chain leaves (#596)` (#621) alone: no increment, no release.
  It ships when a later releasable PR triggers one.
- `chore(release): 0.0.2 (#648)`: no increment. It is the bump commit a release itself
  produced, so counting it would make every release trigger the next one.
- A hypothetical app-scoped `fix(app):` PR alone: → patch. 0.0.2 → **0.0.3**. Like the
  breaking cells, this is prospective: no app-scoped `fix:` exists in recent history.
- A hypothetical `feat(app)!:` alone at 0.x: → minor, 0.0.2 → **0.1.0**, with the breaking
  change called out in the notes. The same PR after a deliberate 1.0.0: → major, 1.0.0 → **2.0.0**.

No breaking title (`!:` or a `BREAKING CHANGE:` footer) and no app-scoped `fix:` title exist
in the recent `app/` history, so those cells are prospective. They bind the tool choice now,
before the first such PR makes them urgent. The two manual releases did not follow this
policy: 0.0.2 was a patch for a redesigned window (#650). The policy applies from the next
release on.

## Executability by candidate tools

The policy must be expressible without hand-edits at release time. Against the research in
#650 and #651:

- **git-cliff** expresses it directly: `features_always_bump_minor` kept true so `feat` bumps
  minor at major 0, and `breaking_always_bump_major` set false so breaking bumps minor at
  major 0 (#651). Leaving 0.x is flipping the breaking toggle, which matches "deliberate act"
  above. The type exclusions and the scope gate are template/config filters.
- **release-please** needs one flag against its defaults. Its default versioning already
  bumps `feat` to minor pre-1.0.0; that is `bump-patch-for-minor-pre-major` left **false**.
  Breaking → minor pre-1.0.0 is `bump-minor-pre-major: true` (#650). (An earlier note on this
  ticket said both flags were needed; #650's reading of the source shows otherwise.)
- **semantic-release** cannot express it. It has no pre-major mode, so a first breaking footer
  at 0.0.2 produces 1.0.0 (#651). That is a second, independent reason it was dropped as
  release owner in #651, beyond its automatic per-merge grouping rejected in #653.

The scope gate is a title filter, which a regex-based parser (git-cliff) expresses directly.
Release-please natively splits commits by touched paths per package (#650), so whether the
scope gate needs config or a path approximation is for the prototype (#656) to prove, not
this document to assume. The same applies to the non-releasable list in each tool.

## Terms settled

**Version bump**: the increment applied to `MAJOR.MINOR.PATCH` for one release, derived by
this policy from the highest increment any PR in the grouped release contributes. Increments
never stack. This term joins `GLOSSARY.md` with the release terms settled in #653
(`release`, `grouped release`), whose glossary file lives on that branch.
