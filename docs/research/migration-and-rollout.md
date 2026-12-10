# Migration and rollout: release-please (#657)

Part of the map in #649. Question: how do we migrate and roll the release automation
out without disturbing a published version? This document records the decision. It
changes no workflow or config, but it states the shape the implementation must take.

## Decision

**Use release-please** (manifest mode, one package at `app/`, node release type) to
cut versions: it maintains the standing release PR, bumps `app/package.json`, writes
`CHANGELOG.md`, and on merge of that PR creates the `v*` tag and a **draft** GitHub
Release. `app-release.yml` keeps its job — triggered by that tag, it verifies,
packages, proves the bundle, signs `latest.json`, uploads the three assets, overwrites
the body from the curated notes file, and publishes as `--latest` last (the hand-off
sketched as Option B in #650). The maintainer chose this over the git-cliff preparation
prototyped in #656 for simplicity: one tool owns version, changelog, tag and draft.

This supersedes, explicitly:

- **#651's ranking** (git-cliff first): reversed by the maintainer here. #656's
  prototype remains the evidence of what git-cliff would have produced.
- **#653's trigger and grouping**: there is no longer a manual tag as the normal path.
  Grouping is the standing release PR; merging it *is* the release decision — the
  "automation proposes, a human releases" settlement of #649 survives in that merge,
  and a PR that must not ship is held by simply not merging the release PR yet.
- **#656's derivation approach** (version derived from classified commits): dropped
  with the tool change. #654's policy itself is unchanged; see below.
- **#655's generated-section embedding**: adapted, not kept. With release-please there
  are two artefacts with distinct jobs — the generated `app/CHANGELOG.md` is the
  machine record, `docs/releases/<tag>.md` is the user-facing body — and no
  marker-delimited section is copied between them. The curated wrapper, install-first
  order and verbatim publication survive; the marker/byte-identity machinery does not.

Unchanged: **#654** (bump policy, via release-please flags below), **#652** (the
contract — immutable tags, tag == `package.json`, signed manifest, packaged-app gate,
asset set, `--latest` ownership, manual fresh-install/updater proofs), and the
no-prerelease rule from #650.

## Configuration the decision implies

- **Manifest seeded at the published version:** `.release-please-manifest.json` starts
  at `{"app": "0.0.2"}`. The first automated version is therefore derived from the
  actual published `0.0.2` over what merges after it — not from the prototype's
  hypothetical full-window derivation in #656.
- **Bump policy (#654) as flags:** `bump-minor-pre-major: true` (breaking → minor
  while `< 1.0.0`) and `bump-patch-for-minor-pre-major: false` (the default `feat` →
  minor stands). `fix`/`perf`/`revert` → patch by default; releasable commits must
  touch `app/` (release-please's per-package path filtering), which is the scope gate
  #654 asked for, expressed by paths instead of titles.
- **Hand-off:** `draft: true`, `force-tag-creation: true`, `make-latest: false`, so
  the tag exists immediately, the draft never takes `latest`, and `app-release.yml`
  publishes exactly once, onto a complete release. No prerelease keys (#650 §8).
- **Changelog location:** the node strategy's default, `app/CHANGELOG.md`. No override.
- **Token:** release-please must not use the default `GITHUB_TOKEN` (its PRs would get
  no CI and its tag would trigger no workflow — #650). A maintainer-owned PAT (or GitHub
  App token) with contents/issues/pull-requests write is a rollout prerequisite; expiry
  fails silently (no release PRs), so the token's expiry belongs in the checklist.
- **Tags** created by release-please are lightweight, replacing annotated tags; no
  in-repo consumer depends on annotation (#650).

## Backfill

`app/CHANGELOG.md` is seeded with **mention-only** sections for the two published
releases — a heading and a pointer, nothing reconstructed:

```md
## [0.0.2] - 2026-12-10

Released — see the [0.0.2 release notes](../docs/releases/v0.0.2.md).

## [0.0.1] - 2026-12-06

Released — see the [0.0.1 release notes](../docs/releases/v0.0.1.md).
```

Dates are the tag dates. The curated notes stay the only record of what those releases
contained; the changelog does not invent generated sections for them (#655's warning).

## The notes guard

Kept as-is. `docs/releases/v<version>.md` remains the curated file the test pins
(install-first, both Uninstall paths), and `app-release.yml` overwrites the draft's
body from it verbatim before publishing — so the published body is the curated wrapper
even though release-please created the release. The workflow change this needs is the
one #650 identified: the existing "a draft fails the job" guard narrows to *a draft for
this run's tag, created by release-please* (allow and publish), while a stale draft
from an older tag still fails. The maintainer adds the scaffolded notes file to the
standing release PR before merging; the existing test then passes on that PR because
its `package.json` already carries the next version.

## Escape hatches (all pre-publication; tag immutability is never involved)

- **Force a version:** a `Release-As: x.y.z` footer on a merged commit (release-please
  native), which also remains the deliberate-`1.0.0` act #654 requires.
- **Release sooner / later:** merge the standing release PR when ready; leave it open
  to accumulate. A PR that must not ship is held by delaying the merge, and removed
  from the group by reverting it — release-please then regenerates the release PR
  without it. Merging early is the supported "cut now" act.
- **Emergency manual tag:** today's manual checklist still works end-to-end (it is the
  same contract), provided the manual commit also updates the release-please manifest
  to the manual version, so the next automated derivation starts from the right base.

## Rollout sequence

1. Land, in one PR: release-please config + manifest seeded at `0.0.2`, the workflow
   (PAT-based), the `app-release.yml` draft-guard narrowing and body overwrite, the
   backfilled `app/CHANGELOG.md`, and the docs below. Nothing publishes from this PR
   itself: no releasable `app/` commit is in it, so no release PR opens — the automation
   lands inert.
2. Rewrite `docs/releases/README.md` around the new act: merge the release PR (notes
   file filled in first), then the packaging/signing/publish run, then the unchanged
   manual fresh-install and updater proofs. Delete the manual version-bump and
   tag-by-hand steps, keeping the emergency path above.
3. Update root `AGENTS.md` (CI section: the release-please workflow, its token, and
   that `app-release.yml` is now tag-triggered by release-please rather than by hand)
   and `app/AGENTS.md` (the docs test now also guards release-PR branches; no test
   change is needed, since the guard keys off `package.json`).
4. First real release is the proof: the first releasable `app/` merge opens the
   standing release PR; merging it runs the whole chain. Watch the first run against
   #652 items 6.1–6.5 (assets, `--latest`, draft handling) before trusting it.

## Terms settled

None new. *Release* and *grouped release* keep #653's meanings, with the grouping act
now release-please's standing PR instead of the maintainer's tag choice.
