# Migration and rollout: release-please (#657)

Part of the map in #649. Question: how do we migrate and roll the release automation
out without disturbing a published version? This document records the decision. It
changes no workflow or config, but it states the shape the implementation must take.

## Decision

**Use release-please** (manifest mode, one package at `app/`, node release type) to
cut versions: it will maintain the standing release PR, bump `app/package.json`, write
`CHANGELOG.md`, and on merge of that PR create the `v*` tag and a **draft** GitHub
Release whose body is release-please's generated notes. `app-release.yml` will keep
its job — triggered by that tag, it will verify, package, prove the bundle, sign
`latest.json`, upload the three assets to the draft, and publish it as `--latest` in
its final step (the draft hand-off in #650). The maintainer chose this over the
git-cliff preparation prototyped in #656 for simplicity: one tool owns version,
changelog, tag, draft and release notes.

This supersedes, explicitly:

- **#651's ranking** (git-cliff first): reversed by the maintainer here. #656's
  prototype remains the evidence of what git-cliff would have produced.
- **#653's trigger and grouping**: there is no longer a manual tag as the normal path.
  Grouping is the standing release PR, and merging it *is* the release decision — the
  "automation proposes, a human releases" settlement of #649 survives in that merge.
- **#656's derivation approach** (version derived from classified commits): dropped
  with the tool change. #654's policy itself is unchanged; see below.
- **#655's curated wrapper, and with it the install-first format of #513/#652 item
  2.2**: retired for future releases. Release-please's generated notes will be the
  release body verbatim; there will be no `docs/releases/<tag>.md` for new versions,
  no scaffold step in the release PR, and no body overwrite in `app-release.yml`. The
  published `v0.0.1`/`v0.0.2` bodies are untouched — immutability (#652) protects them;
  the format simply stops being produced. The accepted cost, recorded here rather than
  silently: a release page no longer leads with the install one-liner, and the
  template-owned honesty sentence in `Limits` (#655) is retired with the template it
  lived in. Generated notes make no updater claim (they are changelog entries), so the
  honesty rule holds by construction for the body; the manual-proof language stays in
  `docs/releases/README.md`.

Unchanged: **#654** (bump policy, carried by release-please flags and approximations
below), the rest of **#652** (immutable tags, tag == `package.json`, signed manifest,
packaged-app gate, asset set, `--latest` ownership, manual fresh-install/updater
proofs), and the no-prerelease rule from #650.

## Configuration the decision implies

- **Plain tags are load-bearing:** `"include-component-in-tag": false`, so tags are
  `v<version>` and the published `v0.0.1`/`v0.0.2` are visible to release-please.
  Without it, tags come out as `<component>-v<version>` and the seed below points at
  tags the tool cannot see (#650 §6).
- **Manifest seeded at the published version:** `.release-please-manifest.json` starts
  at `{"app": "0.0.2"}`. The first automated version is therefore derived from the
  actual published `0.0.2` over what merges after it — not from the prototype's
  hypothetical full-window derivation in #656.
- **Bump policy (#654) as flags:** `bump-minor-pre-major: true` (breaking → minor
  while `< 1.0.0`) and `bump-patch-for-minor-pre-major: false` — the load-bearing
  flag that keeps the default `feat` → minor at 0.x instead of patch (#650 §8, #654).
  `fix` → patch by default.
- **Policy divergences, accepted under the simplicity decision:** release-please does
  not reproduce #654 exactly, and the gaps are recorded, not hidden. (i) A releasable
  unit is a `feat:`/`fix:`/`deps:` commit (#650 §7), so a `perf:`- or `revert:`-only
  interval may open no release PR even though #654 gives them patch increments, and
  this repo's `chore(deps):` titles are hidden types that trigger nothing alone.
  (ii) The scope gate is by touched paths (per-package filtering), not by title scope:
  it diverges from #654 in both directions (an unscoped `feat:` touching only `docs/`
  contributes nothing; a `feat(docs):` touching `app/` contributes). (iii) The
  breaking override does carry over: a breaking commit surfaces even when its type is
  hidden (#650 §7), so `refactor(app)!:` bumps minor, as #654 requires. Where the
  approximation bites, `Release-As:` (below) is the correction.
- **Hand-off:** `draft: true`, `force-tag-creation: true`, `make-latest: false`, so
  the tag exists immediately, the draft never takes `latest`, and `app-release.yml`
  moves the `latest` pointer in its final publishing step, onto a complete release
  (re-runs keep #652's asset-preserving path). No prerelease keys (#650 §8).
- **Changelog location:** the node strategy's default, `app/CHANGELOG.md`. No override.
- **Token:** release-please must not use the default `GITHUB_TOKEN` (its PRs would get
  no CI and its tag would trigger no workflow — #650). A maintainer-owned PAT (or GitHub
  App token) with contents/issues/pull-requests write is a rollout prerequisite; an
  expired token fails the workflow run visibly and opens no release PRs meanwhile, so
  the token's expiry belongs in the checklist.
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

Dates are the tag dates. The archived notes stay the only record of what those
releases contained; the changelog does not invent generated sections for them (#655's
warning).

## The notes guard

Retired deliberately. The suite in `app/test/main/docs/release-notes.test.ts` exists to
pin the curated format (install-first, both Uninstall paths, file named for the
`package.json` version); with no new curated files to pin, the implementation removes
the suite and its place in `pnpm verify`, and updates `app/AGENTS.md` and the `app-ci.yml`
path filters if the `docs/**` trigger no longer earns its keep. The shipped
`v0.0.1.md`/`v0.0.2.md` remain untouched as archive. What replaces the guard is simply
the contract that remains: `app-release.yml` still refuses a tag that disagrees with
`package.json` before building (#652 item 1.3), and the draft it publishes carries
release-please's generated body verbatim, exactly as the workflow publishes
`--notes-file` bodies verbatim today (#652 item 2.4).

## Escape hatches (all pre-publication; tag immutability is never involved)

- **Force a version:** a `Release-As: x.y.z` footer on a merged commit (release-please
  native), which also remains the deliberate-`1.0.0` act #654 requires.
- **Release sooner / later:** merge the standing release PR when ready; leave it open
  to accumulate. A PR that must not ship is held by delaying the merge, and removed
  from the group by reverting it — release-please then regenerates the release PR
  without it. Merging early is the supported "cut now" act.
- **Emergency manual tag:** the pre-automation path still works (same contract:
  bump `app/package.json` to the tagged number in the commit being tagged — #652 items
  1.3/2.1's preconditions, minus the now-retired notes file). Two additions keep it
  compatible: the same commit updates `.release-please-manifest.json` to the manual
  version, and that commit must land before release-please's next run derives from a
  stale base; and the manual release carries no release-please draft, so
  `app-release.yml`'s create-and-publish path (today's behaviour) applies to it.

## Rollout sequence

1. Land, in one PR: release-please config (including `include-component-in-tag: false`
   and the §flags above) + manifest seeded at `0.0.2`, the workflow (PAT-based), the
   `app-release.yml` draft-guard narrowing for this tag's release-please draft, the
   backfilled `app/CHANGELOG.md`, retirement of the notes test suite, and the docs
   below. Nothing publishes from this PR itself: no releasable `app/` commit is in it,
   so no release PR opens — the automation lands inert.
2. Rewrite `docs/releases/README.md` around the new act: merge the release PR, then
   the packaging/signing/publish run, then the unchanged manual fresh-install and
   updater proofs (including the standing rule that no release may claim the updater
   is verified before the cross-version proof runs). Delete the manual version-bump,
   notes-writing and tag-by-hand steps, keeping the emergency path above.
3. Update root `AGENTS.md` (CI section: the release-please workflow, its token, and
   that `app-release.yml` is now tag-triggered by release-please rather than by hand)
   and `app/AGENTS.md` (verify no longer includes the notes suite).
4. First real release is the proof: the first releasable `app/` merge opens the
   standing release PR; merging it runs the whole chain. Watch the first run against
   #652 items 6.1–6.5 (assets, `--latest`, draft handling) before trusting it.

## Terms settled

None new. *Release* and *grouped release* keep #653's meanings, with the grouping act
now release-please's standing PR instead of the maintainer's tag choice.
