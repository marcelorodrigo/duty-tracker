# Release trigger and grouping policy (#653)

Part of the map in #649. Question: what event triggers a release, and how do multiple merged
PRs group into one version? This document records the decision and its consequences for the
tool and bump-policy tickets that hang off it. It changes no workflow and picks no tool.
Contract item numbers below refer to the inventory in #652 (`docs/research/release-contract.md`
on branch `docs/652-release-contract`), which is not yet on `master`.

## Decision

**A human pushing a `v*` tag triggers a release. Nothing else does.**

Automation may prepare a release: compute the next version, propose the changelog and notes
content, and draft the version bump. Automation does not tag, publish, merge a release, or
decide that a release is due. The maintainer makes that decision by pushing the tag.

This keeps the current trigger in `.github/workflows/app-release.yml` (contract item 1.2 in
#652) as the only publish event. The release decision stays manual forever, as #649 settled
at charting and contract item 1.7 records.

Option (c) in the ticket named two manual triggers: tag push and `workflow_dispatch`. This
decision takes the tag push only, for two reasons. A dispatch that publishes would need a
second publish path next to the tag path, duplicating the tag-equals-version guard. A
dispatch that tags would need to create the tag and bump commit itself, which hits the
`GITHUB_TOKEN` trap (item 9.1) and protected `master`. A dispatch may still be how the
maintainer asks automation to *prepare* a release. That starts preparation, not the release.
The tag push stays the single publish event, and annotated tags remain current practice
(item 1.6), not part of the trigger definition.

## How PRs group into one version

One version covers the releasable PRs merged to `master` in the range from the previous
release tag (exclusive) to the commit the new tag points at (inclusive). The maintainer
chooses that commit when tagging. The default is the current head of `master`; the maintainer
may tag an earlier commit.

Consequences:

- Grouping is a choice the maintainer makes at tagging time, not an accumulation state a
  tool maintains between releases.
- A merged PR that must not ship yet does not block a release of the work before it. The
  maintainer tags the last commit before that PR landed. The PR stays on `master` and enters
  the next release's range. The tagged commit has the old version in `app/package.json`, so
  preparation must apply the version bump and notes scaffold on top of that chosen commit
  (a release branch, or an equivalent commit whose tree is the chosen commit's tree plus
  those edits) and tag the result. The tag need not point at a commit on `master`:
  `docs/releases/README.md` step 4 already allows tagging a commit whose branch was never
  pushed. Later work on `master` is unaffected, and the next release's range still starts
  at this tag, so its derivation sees the held-back PR.
- A range with no releasable PR produces no release. Whether a PR type is releasable is the
  bump-policy decision (#654), not this one. This policy only states that an empty range has
  nothing to group.

## Options considered

### (a) Standing release PR

A bot maintains a long-lived release PR. Merged PRs accumulate into it, and merging it cuts
the release.

A standing release PR does satisfy the settled principle: the maintainer decides by merging.
So this option is not rejected on timing grounds. It is rejected as concretely embodied here,
release-please style (#650), for repo-specific costs:

- It needs a token other than `GITHUB_TOKEN` for CI to run on the release PR and for the tag
  it creates to trigger `app-release.yml` (#652, item 9.1). That token is standing credential
  surface a one-maintainer repo otherwise does not carry.
- It breaks two keep-as-is contract items: release-please creates the GitHub Release with the
  generated changelog as its body, and no step in `app-release.yml` overwrites that body (the
  workflow uploads missing assets to a published release, and fails on a draft, item 6.5);
  fixing the body needs a separate `gh release edit` step (#650). And publishing that draft
  requires inverting the existing-draft guard (#652, item 6.5) on purpose.
- Its per-package path filtering decides grouping by tool rule. A `docs/`-only PR would
  silently not accumulate (#650), which contradicts the maintainer deciding what a release
  contains.
- Releases are infrequent: one published `v*` release so far. A standing PR is ongoing
  machinery for a decision made a few times a year.

### (b) Automatic release on every releasable merge

Rejected at charting (#649): grouping and timing are always a human decision. One PR per
version also removes the maintainer's ability to group related PRs into one release, and to
hold back a merged PR that must not ship.

### (c) Manual trigger, automation derives only

Chosen. The maintainer signals the release decision with the tag push. Automation does the
arithmetic and drafting beforehand, on request.

## Holding a release back

Only the maintainer holds a release back, by not tagging. There is no label, branch, or bot
state that withholds a release, and no tool may infer one.

The mid-rewrite `feat` case: if the PR has not merged, it is outside every release range.
If it has merged and must not ship, the maintainer tags the commit before it landed (see
"How PRs group"), with the bump applied on top of that commit. If no earlier commit is releasable, the maintainer does not tag. The
tagged commit also bounds what users fetch, so `app/README.md` wording must already be true
at that commit (#652, item 1.8). That constraint is unchanged.

## A prepared release that is edited or closed unmerged

Under this policy there is no standing release PR to close. If the tool ticket chooses an
on-demand preparation step (for example a dispatch that opens a preparation PR with the
bump and drafted notes), closing that PR unmerged must lose nothing:

- No tag exists, so nothing published, signed, or pointed at by users.
- The merged PRs behind it are unaffected. They remain in the range from the last tag, and
  the next preparation recomputes the same range.
- The version-bump commit on the preparation branch is lost when the branch is deleted.
  That loses nothing a later tag needs: the bump is recomputed from the same range at the
  next preparation. This repair works only because derivation is reproducible from the range
  alone.
- Editing the preparation changes only the proposal, including the proposed grouping. The
  tag, once pushed, is immutable (#652, item 1.1), so the maintainer's last chance to change
  the grouping is before tagging.

This sets a requirement for the tool spec: **derivation must be a pure function of the tag
range**. Any accumulation state kept outside git history and the last tag makes a closed
preparation lose work, and is out of policy.

## Requirements this decision imposes on later tickets

- The trigger stays a `v*` tag push. A tool that needs to own tagging or publishing must
  reckon with #652 items 6.5 and 9.1 explicitly, not silently.
- Derivation takes an explicit target commit, defaulting to `master` head. Tagging an
  earlier commit to hold back a merged PR must keep working.
- The bump policy (#654) decides which PR types are releasable and the version arithmetic.
  Neither decision may move the trigger.
- The notes source of truth (#655) decides what the drafted notes contain. It may not move
  the requirement that `docs/releases/<tag>.md` exists before the tag (#652, item 2.1)
  without retiring that guard deliberately.

## Terms settled

See `GLOSSARY.md`: **release**, **grouped release**, and **release trigger**.
