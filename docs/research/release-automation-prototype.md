# Prototype: git-cliff on this repo's history (#656)

Part of the map in #649. Question: what does the leading candidate (git-cliff, ranked
first in #651) actually produce on the real merged history since `v0.0.1` — the version
it would have cut, the grouped `CHANGELOG.md` sections, and the GitHub Release body —
judged against the release contract (#652), the bump policy (#654) and the notes
decision (#655)?

**This is a throwaway prototype.** It lives on branch
`research/656-prototype-git-cliff` and is never merged to `master`. No workflow, config
or `CHANGELOG.md` lands from it. Regenerate every artefact with one command:

```bash
docs/research/prototype-656/run-prototype.sh   # needs git-cliff 2.14.2 on PATH
```

## What was run

git-cliff 2.14.2 (pinned binary) with `docs/research/prototype-656/cliff.toml`, over
`v0.0.1..52fb3cf` (37 merges, #573–#647; the `chore(release): 0.0.2` commit #648 is
excluded as the cut point and contributes nothing under #654 anyway), plus
representative slices and synthetic commits for policy cells absent from real history
(no `fix(app):`, no breaking title exists in the window — #654). Artefacts:

| Artefact | Contents |
|---|---|
| `outputs/changelog-v0.0.1-to-0.1.0.md` | The full-window section git-cliff renders, headed `## [0.1.0]`. |
| `outputs/changelog-slice-first-feat-622.md` | One `feat(app):` (#622) alone: one entry, one minor. |
| `outputs/changelog-slice-no-release.md` | #620 (`test`) + #621 (`refactor`) only: heading, no entries. |
| `outputs/version-at-each-point.md` | Replay table: at each of the 37 merges, the version a cut then would have produced — `git-cliff --bump` vs the #654 policy. |
| `outputs/release-body-v0.1.0.md` | The body `app-release.yml` would publish: #655's curated wrapper (TODO placeholders where a human writes) around the generated section between markers. |
| `outputs/CHANGELOG.md` | The same section bytes at the head of a changelog archive, as #655 requires the generated-once section to be written to both places. |
| `outputs/package-json-bump.md` | The `app/package.json` version edit a preparation would commit (#652 item 1.9): `0.0.2` → the derived version. |
| `outputs/synthetic-cells.md` | One-commit scratch-repo runs for the policy cells absent from real history, recording `--bump` and the rendered section per cell (the evidence behind finding 1). |

Verified mechanically: the section between the markers in the release body is
byte-identical to the CHANGELOG section, and the install command precedes the first
`##`. That satisfies the *shape* checks of the existing test in
`app/test/main/docs/release-notes.test.ts` (install-first, both Uninstall paths); the
test's version/path binding (`docs/releases/v<package.json version>.md`) is not
exercised by a prototype body living elsewhere.

## What it produces

**Version.** The full window derives **0.1.0**, not the manual 0.0.2: eighteen
`feat(app):` PRs group to a single minor (#654 rule 2). The first feat (#622) already
derives it; every later merge leaves it at 0.1.0. The replay table derives each row
from the fixed range `v0.0.1..<commit>` — "the version if cut for the first time at
this commit" — not successive stacked cuts; under #653 a grouped release derives from
the previous tag, so stacking hypothetical releases on hypothetical releases would
misstate the policy. Retroactively applied, the policy
calls the redesign a minor where the manual release called it a patch — which is the
policy working as decided in #654, but it is the first thing to react to.

**Section.** `### Added` lists the 18 feats, oldest first, subjects as authored:
`carry the theme preference through the spine (#597) (#622)`. `### Fixed` and
`### Changed` are suppressed (empty subsections are omitted). Non-releasable types
(`chore`, `docs`, `test`, `refactor` — 19 of the 37 merges) appear nowhere.

**Release body.** The #655 skeleton holds: install command first, curated blocks,
generated section after `Updating` and before `Uninstall`, standing updater-hedge
sentence in `Limits`. Nothing in the prototype touches the #652 contract — the tag
trigger, `package.json` equality, signing, `--latest` and asset set are all still
`app-release.yml`'s, exactly as #651's ranking requires.

## Findings: where the tool and the decisions disagree

1. **`git-cliff --bump` does not implement #654.** Measured on real and synthetic
   ranges from `v0.0.2` (synthetic runs are the regenerable artefact
   `outputs/synthetic-cells.md`, not prose):

   | Range | #654 policy | `--bump` (2.14.2) | Section rendering |
   |---|---|---|---|
   | `feat(app):` (#622, real) | 0.1.0 | 0.1.0 ✓ | Added ✓ |
   | `fix(app):` (synthetic) | 0.0.3 | 0.0.3 ✓ | Fixed ✓ |
   | `feat(app)!:` (synthetic) | 0.1.0 | 0.1.0 ✓ | Added + `(breaking)` ✓ |
   | `refactor(app)!:` (synthetic) | 0.1.0 (breaking override) | **0.0.3** ✗ | Changed + `(breaking)` ✓ |
   | `refactor(app):` + `BREAKING CHANGE:` footer (synthetic) | 0.1.0 | **0.0.3** ✗ | Changed + `(breaking)` ✓ |
   | `fix(ci):` (synthetic) | no release | **0.0.3** ✗ | empty ✓ |
   | `feat(ci):` (synthetic) | no release | **0.1.0** ✗ | empty ✓ |
   | `test`+`refactor` only (#620+#621, real) | no release | **0.0.3** ✗ | empty ✓ |

   `--bump` always bumps at least patch, ignores scope, and misses breaking on
   non-feat types. #654's executability note ("git-cliff expresses it directly") is
   true only for the `feat`/`fix`/`feat!` cells. The fix the prototype points to:
   derive the version from the same classification the template renders (the section
   was correct in every cell above) — a few lines of preparation logic, with
   `--bump` used at most as a cross-check on the cells it gets right.

2. **Custom `[[commit_parsers]]` groups are overridden.** With
   `conventional_commits = true`, git-cliff 2.14.2 assigns `group` from its embedded
   conventional mapping; parser `group =` assignments did not take effect. The
   prototype's template therefore reclassifies from `group` + `scope` + `breaking`
   (the fields the conventional parser populates). That works, but it piggybacks on
   embedded group names (`Features`, `Bug Fixes`, …), so the tool version must stay
   pinned and a future upgrade can silently rename a group and empty a subsection.

3. **Entry text carries provenance noise.** Squash subjects embed the original PR
   number, so entries read `(#597) (#622)`, `(#617) (#644)` — and bare: #655's
   honesty rule describes generated entries as "subject lines with links", which
   this output does not produce. Acceptable as-is? Or
   should preparation strip the inner reference? The template cannot do this
   cleanly; it would be a post-processing step on generated bytes — which breaks
   "generate once, write both copies" unless done before writing both.

4. **The section date is the last merge's date, not the release date.** The heading
   `## [0.1.0] - 2026-12-10` uses the range tip's commit timestamp. If preparation
   happens days after the last merge (the normal case under #653), the changelog
   date is wrong unless preparation rewrites it. React: accept merge-date, or fix
   at generation time?

5. **A tag at the range tip overrides `--tag`.** Rendering the existing
   `v0.0.1..v0.0.2` range ignores a supplied `0.1.0` and heads the section
   `[v0.0.2]`. Harmless for a real preparation (the next range is untagged until the
   human tags it), but it means backfilling history with this config needs the
   endpoint trimmed, as `run-prototype.sh` does.

6. **Order and voice.** Entries are chronological and keep each title's casing
   (sentence-case, some lowercase). Combined with the curated `What you get` prose
   above them, the body says the same release twice — once as narrative, once as a
   raw 18-item list. That duplication is #655's design, but seeing it at full
   window length is the point of this prototype.

## Judged against the #652 contract

Per item, what the prototype shows (the contract itself is untouched — no workflow
or app file changes):

| #652 item | Prototype evidence |
|---|---|
| 1.1–1.2 tags immutable; `v*` push is the only trigger | Untouched: preparation proposes, the human still tags; nothing here can publish. |
| 1.3–1.5 tag == `package.json` version; semver without suffix | The derived version is plain `0.1.0` (`outputs/package-json-bump.md`); the bump commit would carry it into `package.json` before tagging, as today. |
| 1.7 release decision manual forever | Preserved: the script only renders artefacts for reaction; it tags nothing. |
| 1.9 version arithmetic + `package.json` edit automatable | Exercised: `--bump`/policy derivation plus the bump artefact. Finding 1 qualifies *which* arithmetic is trustworthy. |
| 2.1–2.4 notes file first, install-first, Uninstall paths, published verbatim via `--notes-file` | Shape-checked above; body skeleton follows the shipped order. |
| 2.6 curated prose manual forever | TODO placeholders in the body mark exactly the human-written blocks. |
| 6.1–6.2 workflow-created `--latest` release, exactly zip + `latest.json` + `install.sh` | Untouched: still `app-release.yml`'s job on the human's tag; git-cliff owns no release. |

Not exercised, by design: build/packaging/codesign (section 3), signing (4), updater
acceptance (5), installer behaviour (7) and the manual post-release proofs (8) — a
dry-run over history cannot evidence any of them, and the prototype claims none.

## Reaction points for the maintainer

The ticket's success criterion is a human reacting to these artefacts. The specific
decisions they force:

1. Does `0.1.0` (not `0.0.2`) for #573–#647 look right — i.e. is the #654 retroactive
   reading accepted as the policy's intent?
2. Is the 18-entry `Added` list, provenance noise and all, the right thing to publish
   under the curated narrative — or should entries be stripped/linked/demoted below
   `Uninstall`?
3. Bump derivation by preparation logic over the classified commits (finding 1), with
   `--bump` demoted to a cross-check — accepted, or is owning that logic a reason to
   reopen the tool choice in #651?
4. Section date = last merge date (finding 4): accept, or rewrite at preparation?

## Terms settled

None beyond #653–#655. This prototype introduces no new domain terms; `grouped
release` is used as settled there.
