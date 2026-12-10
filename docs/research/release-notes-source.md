# Single source of truth for release notes (#655)

Part of the map in #649. Question: what is the single source of truth for release notes, and
how do `CHANGELOG.md` and the GitHub Release stay in the established format? This document
records the decision. It changes no workflow, template, or test, but it states the shape the
tool spec must implement.

## Decision

`docs/releases/<tag>.md` survives as a curated wrapper around a generated changelog section.
There are two layers, each with exactly one source:

- **What changed (the list)** comes from one generated section. Preparation generates it
  once, from the squash-merged titles in the release range, and writes the same bytes in
  two places in the same preparation commit: prepended to `CHANGELOG.md` as the new
  version's section, and embedded between markers in `docs/releases/<tag>.md`. The two
  copies are byte-identical by construction, not by a later sync. (The duplication is real
  and owned: two stored copies of one generated text, reconciled by generating once and
  writing both, never by editing one copy.)
- **What the release means (the narrative)** is curated prose in `docs/releases/<tag>.md`:
  highlights, what the release deliberately leaves out, updating guidance, and limits. No
  tool generates it.

`CHANGELOG.md` is the cumulative archive of generated sections. It is never the source of
the GitHub Release body. The body stays `docs/releases/<tag>.md` verbatim through the
existing `--notes-file` path (`.github/workflows/app-release.yml:176`). If the copies ever
diverge, the notes file is wrong or the changelog is wrong; there is no third copy to
consult, and the fix is regeneration, not editing one copy by hand.

## The notes template

The published file has a fixed skeleton, following the order both shipped notes use
(`v0.0.1.md`, `v0.0.2.md`): opening prose, `What you get`, `What this release leaves out`,
`Updating`, `Uninstall`, `Limits`, `Links`. The generated section is inserted as one new
block, after `Updating` and before `Uninstall`. Static parts are identical in every
release; the curated block and the generated section change.

1. **Title, curated intro, install block — all before the first `##`.** The
   `# Duty Tracker <version>` heading is static in form. The intro prose is curated (it
   carries release-specific facts such as a data-format change), and the one-command
   install (`curl …/releases/latest/download/install.sh | sh`) is a static line closing
   the opening. This order is test-pinned today (`app/test/main/docs/release-notes.test.ts`
   requires the install command and its `| sh` pipe before the first section, in every
   `v*.md` ever shipped) and does not change: the existing test passes unmodified.
2. **Curated block (human).** `What you get` (highlights), `What this release leaves out`,
   and `Updating`, in that shipped order. The maintainer writes or edits this block during
   preparation, before tagging. Regeneration never touches it.
3. **Generated section (machine), between markers.** A Keep-a-Changelog-style section,
   written once into both `CHANGELOG.md` and the notes file, heading included:

   ```md
   <!-- BEGIN GENERATED CHANGELOG -->
   ## [0.1.0] - 2026-12-20

   ### Added

   - AppButton, AppField, AppAlert and AppBadge (#626)

   ### Fixed

   - …
   <!-- END GENERATED CHANGELOG -->
   ```

   The range is the grouped-release range from #653: PRs merged after the previous `v*`
   tag, up to the tagged commit. The section lists exactly the PRs that contribute the
   version bump under #654, including a breaking PR of a non-releasable type (the breaking
   override in #654). Subsection by type: `feat` → Added; `fix`/`perf`/`revert` → Fixed;
   a breaking entry of a non-releasable type → Changed. Every breaking entry gains a
   `(breaking)` suffix. Regenerating replaces only the bytes between the markers, so
   re-running preparation after more merges updates the list without clobbering the
   curated block. The heading is not demoted when embedded: the install block sits before
   the first `##`, so a generated heading later in the file breaks neither the test nor
   byte-identity with `CHANGELOG.md`.
4. **Uninstall section (static).** Both paths, as the test pins today: `~/Applications/Duty
   Tracker.app` always, and `~/Library/Application Support/Duty Tracker` only if the data
   should go too.
5. **Limits and Links (curated).** The closing sections, as shipped. `Limits` is curated
   per release, with one template-owned line: the updater hedge in the honesty rule below.
   `Links` is curated (previous notes, plans).

## Generation source: titles, not bodies

Notes text splits in two, and only half of it is automatable:

- **Automatable:** the list. Squash-merge subjects are Conventional-Commit titles, so type,
  scope, subject, and PR number are structured enough to group and render without a PR
  template. That is all the generated section claims.
- **Manual forever:** the narrative. PR bodies are rich but unstructured, and there is no PR
  template to parse. Titles also cannot carry the things the shipped notes exist to say:
  what deliberately did not change, what the release leaves out and why, and the limits
  section. The maintainer reads the PR bodies and writes the curated block. No tool output
  substitutes for that step.

## The honesty rule

`docs/releases/README.md` step 7: until the cross-version updater proof has run, no release
note may claim the updater is verified, only that it is built to do it. This survives
generation by construction, not by discipline alone:

- Generated entries make no claims: they are subject lines with links.
- The template owns one standing sentence in `Limits` — the updater is built to update in
  place and is not yet verified against a published release — present in every notes file
  until the cross-version proof has run. Removing it is a deliberate template change made
  only after that proof, never a per-release edit.
- The curated block may add release-specific updating guidance, but may not contradict the
  standing sentence.

A stronger point follows from timing: the fresh-install and updater proofs run *after*
publication (#652 items 8.1–8.3), so notes written before the tag can never truthfully claim
this release's proofs passed. Correcting curated prose afterwards follows the existing
immutability rule: fix the notes file, then `gh release edit`. Hand-editing the *generated*
section in only one of its two homes is out of policy; regenerate both copies together.

## Options considered

### (a) `CHANGELOG.md` becomes the source; GitHub body generated from its new section

Rejected. A generated changelog section starts with a `## [version]` heading, which breaks
the install-command-first format the test pins. Wrapping it in a static template to fix that
recreates option (b) with `CHANGELOG.md` doing the wrapping's job badly: the published
source would still be the assembled file, only now the test guard and the notes-before-tag
rule (#652 items 2.1, 2.5) would have to move to a file they were not written for. It also
inverts the current guarantee that `pnpm verify` fails a tag whose notes file is missing.

### (b) Curated wrapper around a generated section

Chosen, as above. It preserves every keep-as-is item in #652 section 2 (file exists before
the tag, install first, uninstall section, verbatim publication), keeps changelog section
and release body byte-identical without a post-create overwrite step, and gives the human
edit point a precise address: the curated block, outside the markers.

### (c) Generation replaces the narrative entirely

Rejected. It would lose the information #513 says the notes exist to carry: install and
uninstall guidance, limits, deliberate omissions, and the updater honesty hedge. None of
that is derivable from titles. It is also the release-please shape (#650): the generated
body cannot hold the curated format natively, so the format would survive only as a
post-create overwrite, which is extra machinery to reach a worse page.

## Requirements this decision imposes on later tickets

- Generate once, write twice, in the same preparation commit. Hand-editing one copy of the
  generated section afterwards is out of policy; regenerate or fix the generator.
- Marker-delimited regeneration: replacing the generated section must not alter the
  curated block, the install block, or the uninstall section.
- The existing notes test passes unmodified. The spec should add the identity check this
  makes possible: the section between the markers in `docs/releases/<tag>.md` equals the
  new section in `CHANGELOG.md`.
- Backfill of `CHANGELOG.md` from `v0.0.1`/`v0.0.2` is not decided here. Those notes are
  curated narrative with no generated section to copy, and inventing one retroactively is a
  migration choice. It belongs to #657.

## Terms settled

**Release notes**: the published `docs/releases/<tag>.md` for one version, assembled from
the static template, the curated block, and the generated changelog section, and published
verbatim as the GitHub Release body. **Generated changelog section**: the machine-written
list of contributing PRs for one version, existing identically in `CHANGELOG.md` and inside
the release notes. These terms are defined here and join `GLOSSARY.md` when the glossary
created in #653 lands, together with its release terms and the version bump term from #654.
