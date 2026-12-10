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
  copies are byte-identical by construction, not by a later sync.
- **What the release means (the narrative)** is curated prose in `docs/releases/<tag>.md`:
  highlights, what the release deliberately leaves out, updating guidance, and limits. No
  tool generates it.

`CHANGELOG.md` is the cumulative archive of generated sections. It is never the source of
the GitHub Release body. The body stays `docs/releases/<tag>.md` verbatim through the
existing `--notes-file` path (`.github/workflows/app-release.yml:176`). If the copies ever
diverge, the notes file is wrong or the changelog is wrong; there is no third copy to
consult, and the fix is regeneration, not editing one copy by hand.

## The notes template

The published file has a fixed skeleton. The static parts are identical in every release;
only the curated block and the generated section change.

1. **Title and install block, before the first `##`.** The `# Duty Tracker <version>`
   heading, then the one-command install (`curl …/releases/latest/download/install.sh | sh`).
   This order is test-pinned today (`app/test/main/docs/release-notes.test.ts` requires the
   install command and its `| sh` pipe before the first section, in every `v*.md` ever
   shipped) and does not change.
2. **Curated block (human).** The narrative sections, in the established order: highlights,
   what this release leaves out, updating, and limits. The maintainer writes or edits this
   block during preparation, before tagging. Regeneration never touches it.
3. **Generated section (machine), between markers.** A Keep-a-Changelog-style section,
   written once into both `CHANGELOG.md` and the notes file:

   ```md
   <!-- BEGIN GENERATED CHANGELOG -->
   ## [0.1.0] - 2026-12-20

   ### Added

   - AppButton, AppField, AppAlert and AppBadge (#626)

   ### Fixed

   - …
   <!-- END GENERATED CHANGELOG -->
   ```

   Subsection by type, following the bump policy in #654: `feat` → Added;
   `fix`/`perf`/`revert` → Fixed. A breaking entry keeps its type subsection and gains a
   `(breaking)` suffix. Non-releasable types (`chore`, `docs`, `test`, `refactor`, `ci`,
   `build`, `style`) and non-app scopes do not appear: the section lists exactly the PRs
   that contributed the version bump. Regenerating replaces only the bytes between the
   markers, so re-running preparation after more merges updates the list without clobbering
   the curated block.
4. **Uninstall section (static).** Both paths, as the test pins today: `~/Applications/Duty
   Tracker.app` always, and `~/Library/Application Support/Duty Tracker` only if the data
   should go too.

One placement detail for the tool spec: in the notes file the generated section must not
push the install command below the first `##`. Either the install block stays above the
curated block (current shape in `v0.0.2.md`), or the generated section's heading is demoted
when embedded. The spec picks one; the byte-identity rule applies to the section body either
way, and the existing test must keep passing unmodified in spirit (install before any
section-heading content a reader could mistake for the start of the notes).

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
generation unchanged because generated entries make no claims at all: they are subject lines
with links. Every claim lives in the curated block, and the template's limits section is
where the standing hedges belong (ad-hoc signing, Apple-silicon-only, updater built-to-do-it
wording until the proof exists). A stronger point follows from timing: the fresh-install and
updater proofs run *after* publication (#652 items 8.1–8.3), so notes written before the tag
can never truthfully claim this release's proofs passed. Correcting the notes afterwards is
the existing `gh release edit` path, which the immutability rule already allows.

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

- Generate once, write twice, in the same preparation commit. Hand-editing one copy
  afterwards is out of policy; regenerate or fix the generator.
- Marker-delimited regeneration: replacing the generated section must not alter the
  curated block, the install block, or the uninstall section.
- The existing notes test keeps passing. The spec should add the identity check it makes
  possible: the section between the markers in `docs/releases/<tag>.md` equals the new
  section in `CHANGELOG.md`.
- Backfill of `CHANGELOG.md` from `v0.0.1`/`v0.0.2` is not decided here. Those notes are
  curated narrative with no generated section to copy, and inventing one retroactively is a
  migration choice. It belongs to #657.

## Terms settled

**Release notes**: the published `docs/releases/<tag>.md` for one version, assembled from
the static template, the curated block, and the generated changelog section, and published
verbatim as the GitHub Release body. **Generated changelog section**: the machine-written
list of contributing PRs for one version, existing identically in `CHANGELOG.md` and inside
the release notes. Both terms join `GLOSSARY.md` with the release terms settled in #653 and
the version bump term from #654.
