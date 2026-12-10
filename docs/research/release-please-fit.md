# Research: does release-please fit this repo? (#650)

Part of the map in #649. Question: does Google's release-please fit this repo
end-to-end, checked against its primary documentation and source — manifest
setup rooted at `app/`, version derivation from squash-merged Conventional-
Commit titles on `master`, a standing release PR, `app/package.json` bump,
`CHANGELOG.md` generation, GitHub Release + `v*` tag creation, 0.x /
prerelease behaviour, non-releasable types, release-body control — and does its
tagging/releasing conflict with, duplicate, or cleanly hand off to the existing
`.github/workflows/app-release.yml` (manual `v*` tag → verify/package arm64
zip, sign `latest.json` with the ed25519 secret, create the `--latest` GitHub
Release with zip + `latest.json` + `install.sh`, body verbatim from
`docs/releases/v<version>.md`, install command first)?

## Verdict

**Fits with caveats.** The core loop (standing release PR from squash-merged
titles, `app/package.json` bump, changelog, plain `v*` tag, GitHub Release)
matches this repo well and needs no code changes to release-please. It does
**not** fit out of the box in exactly two places, both at the seam with
`app-release.yml`:

1. **Release body.** release-please's GitHub Release body is the generated
   changelog section, verbatim. There is no config option for a preamble
   (install command first), curated prose, uninstall instructions, or limits —
   the format in `docs/releases/v0.0.2.md` is unreachable natively. The body
   must be overwritten after release-please creates the release.
2. **Triggering the packaging workflow.** With the default `GITHUB_TOKEN`, the
   release PR gets no CI and the tag push triggers no workflow at all
   (release-please's own action docs warn about this). Either a PAT/GitHub App
   token, or packaging in the same workflow run, is required.

With those two handled, the clean hand-off is: release-please in **draft +
force-tag** mode (creates the `v*` tag immediately, release stays draft and
does *not* take `latest`), then `app-release.yml` — triggered by that tag —
uploads the assets, signs `latest.json`, overwrites the body from
`docs/releases/v<version>.md`, and publishes the release as `latest`. That
requires changing `app-release.yml`'s current "an existing draft fails the
job" guard, which exists precisely to stop a re-run moving the `latest`
pointer; in the draft hand-off the packaging job *is* the publisher, so the
guard must invert for releases release-please created.

## Sources and method

Primary sources only, read 2026-12-10:

- `googleapis/release-please` at `818e766791348adde830353b4f518a635a391ff7`:
  [README](https://github.com/googleapis/release-please/blob/main/README.md),
  [docs/manifest-releaser.md](https://github.com/googleapis/release-please/blob/main/docs/manifest-releaser.md),
  [docs/customizing.md](https://github.com/googleapis/release-please/blob/main/docs/customizing.md),
  [schemas/config.json](https://github.com/googleapis/release-please/blob/main/schemas/config.json),
  and source (`src/manifest.ts`, `src/strategies/base.ts`,
  `src/strategies/node.ts`, `src/versioning-strategies/default.ts`,
  `src/util/filter-commits.ts`, `src/github-api.ts`, `templates/*.hbs`) under
  https://github.com/googleapis/release-please/tree/main/src .
- `googleapis/release-please-action` at
  `668c1de704f17c706ec89857d41bc761a4835d9a`:
  [README](https://github.com/googleapis/release-please-action/blob/main/README.md)
  and `action.yml` (same repo).
- `https://release-please.com` was unreachable during this research
  (`curl` returned no response, HTTP 000, repeatedly); every claim below is
  therefore cited to the canonical GitHub repository, which the README links
  to as the documentation home, not to the marketing site.

Repo facts tested against (from this repo): `docs/releases/README.md`
(immutable tags, `app-release.yml` checklist, `--latest` ownership),
`docs/releases/v0.0.2.md` (curated body format), `.github/workflows/app-release.yml`
(tag trigger, version==tag check, signing, draft guard, asset-preserving
re-runs), `app/package.json` (`version: 0.0.2`, no root `package.json`).

## Findings by question

### 1. Manifest mode rooted at `app/` — works as designed

Manifest mode is two files at the repo root, `release-please-config.json` and
`.release-please-manifest.json`, and "also supports single artifact workflows
just as easily" as monorepos
([manifest-releaser.md](https://github.com/googleapis/release-please/blob/main/docs/manifest-releaser.md)).
The package key is the directory (`"app": {}`), release-type defaults to
`node`, and the node strategy reads/writes `app/package.json` under that path
(`src/strategies/node.ts`: `PackageJson` updater on `addPath('package.json')`).
Bootstrap version is seeded by writing the current version into the manifest
(`"app": "0.0.2"`), which release-please then treats as last-released
(manifest-releaser.md, "Initial Version").

Path filtering is per-package: commits are split by the files they touch, so
only commits touching `app/` count toward this package's release
(`src/manifest.ts`: `CommitSplit`, `commitsPerPath`). Consequence for this
repo: a `feat:` PR touching only `docs/` or `fixtures/` will not open or grow
the app release PR. That is arguably correct here, but it is a behaviour
change vs today, where the human decides what a release contains.

The node strategy also updates `package-lock.json`/`npm-shrinkwrap.json` if
present (`src/strategies/node.ts`). This repo has neither (pnpm), and
`app/pnpm-lock.yaml` stores no root package version (verified in-repo), so
nothing is missed by release-please not touching pnpm files.

### 2. Version from squash-merged titles on `master` — yes, recommended setup

"Both squash-merge and merge commits work with Release PRs," and the README
"highly recommend[s]" squash-merge for a linear history, precisely so the
squash commit title is the changelog input
([README §Linear git commit history](https://github.com/googleapis/release-please/blob/main/README.md)).
This repo already squash-merges PRs with Conventional-Commit titles to
`master` (per AGENTS.md), so no workflow change is needed. Commit-message
overrides after merge are also supported via a `BEGIN_COMMIT_OVERRIDE` block
in the merged PR body (README, "How can I fix release notes?") — useful when a
squash title is a poor changelog entry.

Explicit forcing is available: a `Release-As: x.y.z` footer in a commit body
pins the version (README; also `src/versioning-strategies/default.ts`).
`release-as` in config is deprecated in favour of that footer
([schemas/config.json](https://github.com/googleapis/release-please/blob/main/schemas/config.json)).

### 3. Standing release PR that accumulates PRs — yes

"Rather than continuously releasing what's landed… release-please maintains
Release PRs. These Release PRs are kept up-to-date as additional work is
merged. When you're ready to tag a release, simply merge the release PR"
([README](https://github.com/googleapis/release-please/blob/main/README.md)).
Lifecycle is tracked with `autorelease: pending` → `autorelease: tagged`
labels (README; `docs/customizing.md` §Release Lifecycle Labels). The PR
title is customisable via `pull-request-title-pattern`, but the pattern must
remain parseable back into component+version (customizing.md) — with the
`node` type the component is derived from `package.json`'s `name`
(`duty-tracker`), so expect e.g. `chore(master): release duty-tracker v0.0.3`
unless the pattern omits the component.

The release PR is a `chore:` PR: merging it does not itself count as a
releasable unit for the next cycle (see §7).

### 4. `app/package.json` version — yes

On release-PR creation the node strategy emits updates for `package.json`
(version field), `CHANGELOG.md`, and the manifest file itself
(`src/strategies/node.ts`, `src/manifest.ts` "Update manifest"). The merged
commit therefore already carries the new version, satisfying
`app-release.yml`'s existing tag==`package.json` check with no manual bump
step — this removes checklist step 2 of `docs/releases/README.md` as a manual
action, and the workflow check becomes a safety net instead of the mechanism.

### 5. `CHANGELOG.md` generation — yes, but it creates a second notes source

The changelog is generated from parsed Conventional Commits via
Handlebars templates (`templates/header.hbs`, `commit.hbs`, `template.hbs`:
`### [x.y.z](compare-url) / date`, grouped sections, PR/commit links). Location
defaults to `CHANGELOG.md` relative to the package directory, i.e.
`app/CHANGELOG.md` here, and is overridable with `changelog-path`
([manifest-releaser.md](https://github.com/googleapis/release-please/blob/main/docs/manifest-releaser.md);
[schemas/config.json](https://github.com/googleapis/release-please/blob/main/schemas/config.json)).

Caveat: this repo's user-facing notes are hand-written in
`docs/releases/v<version>.md`, and a test fails if that file is missing for a
release (`docs/releases/README.md` step 3). Adopting release-please means
either (a) keeping both — generated `app/CHANGELOG.md` as the machine record,
curated `docs/releases/*.md` as the user-facing release body — or
(b) `skip-changelog: true`, which suppresses the file update but still
generates notes for the PR/release body (node strategy:
`!this.skipChangelog && updates.push(CHANGELOG…)` in `src/strategies/node.ts`;
notes generation is independent). Option (a) is the lower-risk reading: the
generated changelog is what release-please needs to reconstruct release notes
for already-merged release PRs (`buildRelease` parses notes back out of the
merged PR body, `src/strategies/base.ts`).

### 6. GitHub Release and `v*` tag creation — yes, with two config keys

When the release PR merges, release-please "Tags the commit with the version
number" and "Creates a GitHub Release based on the tag" (README steps 2–3).
Mechanically it calls the GitHub create-release API with `tag_name`,
`target_commitish` = merge SHA, and `body` = the release notes parsed from the
merged PR body (`src/github-api.ts` `createRelease`; `src/strategies/base.ts`
`buildRelease`). The action surfaces that body as its `body` output —
"Release notes for the current version extracted from the CHANGELOG.md"
([release-please-action README](https://github.com/googleapis/release-please-action/blob/main/README.md)).

Plain `v<version>` tags (this repo's only tag scheme) require
`"include-component-in-tag": false`; otherwise the searched/created tag is
`<component>-v<version>` and existing `v0.0.1`/`v0.0.2` tags are invisible
(manifest-releaser.md §Subsequent Versions; schema default is `true`).
`include-v-in-tag` defaults to `true` (`src/strategies/base.ts`), giving
exactly `vX.Y.Z`.

Two further schema options matter here
([schemas/config.json](https://github.com/googleapis/release-please/blob/main/schemas/config.json)):

- `make-latest`: "Whether GitHub marks the release as the repository's latest
  release. If unset, GitHub decides, and marks new releases as latest."
  Mapped to the API's `make_latest` (`src/github-api.ts`).
- `draft` + `force-tag-creation`: create the release as a draft, but force
  immediate tag creation via `refs/tags/<tag>` because GitHub otherwise
  creates a draft's tag lazily on publish, which breaks release-please's
  next-run tag search (manifest-releaser.md config comments; schema).

Immutability: creation is create-only — an existing tag/release errors
(`DuplicateReleaseError`, `src/github.ts`), and force-tag creation swallows
the 422 "already exists" case (`src/github-api.ts`). Nothing in
release-please re-points or re-creates a published tag, which is compatible
with this repo's "a published tag is immutable" rule. One difference: the tag
GitHub/the API creates is lightweight; there is no config option for an
annotated tag (no `annotated` key anywhere in `schemas/config.json` or
`src/`), whereas the current manual process uses `git tag -a`. Nothing in
`app-release.yml` or the updater depends on annotation — the tag name and
target SHA are what matter — but it is a visible change to release artefacts.

### 7. Non-releasable types (`chore`, `docs`, `test`, `refactor`) — hidden by default; PR only opens on releasable units

Default changelog sections hide `chore`, `docs`, `style`, `refactor`, `test`,
`build`, `ci` (`hidden: true`); only `feat`, `fix`, `perf`, `revert` are
visible (`src/util/filter-commits.ts` `DEFAULT_CHANGELOG_SECTIONS`). Sections
are overridable per package via `changelog-sections` (type → section title,
`hidden` flag; schema; customizing.md).

Triggering: "A releasable unit is a commit to the branch with one of the
following prefixes: 'feat', 'fix', and 'deps'. (A 'chore' or 'build' commit is
not a releasable unit.)" (README; some strategies add `docs`). In source, the
standing PR is skipped when the generated notes are empty — "No user facing
commits found since … - skipping" (`src/strategies/base.ts`
`buildReleasePullRequest` → `changelogEmpty`). So a `chore:`-only or
`docs:`-only interval opens no PR and bumps nothing; a `chore` merged *between*
releasable commits is simply absent from the notes. One sharp edge:
`filterCommits` still surfaces a breaking-change commit even if its type is
hidden (`BREAKING CHANGE` note overrides `hidden`,
`src/util/filter-commits.ts`) — a `docs!:` would appear in the changelog and
count as breaking for versioning. `changelog-sections` can also be used to
un-hide e.g. `refactor` if the repo ever wants those in the notes.

### 8. 0.x and prerelease behaviour — defaults do *not* match this repo's cadence

Default versioning (`src/versioning-strategies/default.ts`): breaking →
major, `feat` → minor, anything else → patch. The two pre-major flags default
to **false** (`this.bumpMinorPreMajor = options.bumpMinorPreMajor === true`):

- `bump-minor-pre-major: true` — breaking changes bump minor while `< 1.0.0`
  (instead of jumping to `1.0.0`).
- `bump-patch-for-minor-pre-major: true` — `feat` bumps patch while `< 1.0.0`.

With defaults, the next `feat:` after `0.0.2` would propose `0.1.0`, and the
first breaking change would propose `1.0.0`. This repo went `0.0.1 → 0.0.2`
for a redesigned window (features), i.e. patch-cadence in 0.x. Preserving
that requires both flags `true` (→ `feat` = patch, breaking = minor, until
`1.0.0`), which is a deliberate policy decision the map should record, not a
default to inherit silently. `Release-As:` remains the escape hatch (§2).

Prerelease: `versioning: "prerelease"` + `prerelease-type`, and the GitHub
release is flagged prerelease only when `prerelease: true` **and** (version
has a prerelease part **or major is 0**) (`src/manifest.ts`
`createReleasesForPullRequest` candidate assembly; customizing.md versioning
table). Trap for this repo: setting `prerelease: true` while still on `0.x`
marks even plain `0.0.3` GitHub releases as prereleases, and prereleases never
own the `latest` pointer the updater reads. This repo has no prerelease line
today (one `v*` line, `docs/releases/README.md`), so the recommendation is:
do not set `prerelease`/`prerelease-type` at all; revisit only if a
prerelease channel is ever wanted.

### 9. Release-body format control — no (the main misfit)

The GitHub Release body is `release.notes` — the changelog section extracted
from the merged release PR's body (`src/github-api.ts`: `body: release.notes`;
`src/strategies/base.ts`: notes parsed from `PullRequestBody`). Customisation
surfaces are: `changelog-sections` (section titles/visibility), the
programmatic-only template partials (`commitPartial`/`headerPartial`/
`mainTemplate`, `src/changelog-notes/default.ts` — **not** exposed in
`schemas/config.json`, so not usable via config/action without forking), and
`changelog-type: "github"` (uses GitHub's generated-notes API instead,
customizing.md). None of these can prepend the install one-liner, add
uninstall/limits prose, or reproduce `docs/releases/v0.0.2.md`'s structure.
`pull-request-header`/`pull-request-footer` customise the release *PR* body,
not the extracted release notes.

Conclusion: the curated body must be applied *after* release-please creates
the release, by `app-release.yml` (`gh release edit --notes-file
docs/releases/<tag>.md`), which incidentally is already the documented fix-up
path in `docs/releases/README.md` ("a mistake in the notes is fixed with
`gh release edit … --notes-file …`"). The existing test that requires
`docs/releases/<tag>.md` to exist *before* the tag is compatible: the release
PR is the moment to author it, before merging.

### 10. Hand-off with `app-release.yml` — three shapes, one clean

Release-please runs on push to `master` via
`googleapis/release-please-action@v4` with `contents`/`issues`/
`pull-requests: write` permissions (action README). Known constraint, stated
in the action's own README: resources created with the default `GITHUB_TOKEN`
"will not trigger future GitHub actions workflows," and `release.created`
events likewise don't run — a PAT (or GitHub App token) is required if
downstream workflows must react to the release PR or the tag
([release-please-action README §GitHub Credentials](https://github.com/googleapis/release-please-action/blob/main/README.md)).
Note `master` branch protection currently requires a PR with 0 approvals and
no required status checks (checked via API for this research), so a
token-created release PR would be mergeable today *without* CI ever running
on it — legal, but contrary to this repo's "PRs squash-merged with CI green"
norm (AGENTS.md) and the reason `pnpm verify` is the gate. A PAT/App token
fixes both the PR-CI and tag-trigger problems at once; it is also a new
long-lived credential to own (the action notes the fork caveat for
user tokens).

**Option A — release-please publishes, `app-release.yml` uploads assets.**
Default `draft: false`, `make-latest` unset/true. On release-PR merge,
release-please creates the tag + a *published, latest* release with the
generated-notes body and **no assets**. Then (with a PAT) the `v*` tag push
triggers `app-release.yml`, whose existing "release exists → upload missing
assets only" path would work, and would need one addition: `gh release edit`
to set the curated body/title (today it leaves an existing release's body and
title untouched). Problem: between release-please publishing and
`app-release.yml` finishing (verify + package + e2e on a macOS runner —
minutes), `releases/latest/download/latest.json` points at an asset-less
release, so the updater and `install.sh` 404. If packaging then fails, the
broken release stays `latest`. This violates the repo's "only a `v*` release
may take that slot" intent in spirit — the slot is taken before the release
is actually installable.

**Option B — draft + force-tag, `app-release.yml` publishes. (Recommended.)**
`draft: true`, `force-tag-creation: true`, `make-latest: false`. Release-
please creates the tag immediately but the release stays a draft: it does not
take `latest`, and users cannot fetch from it. The tag push triggers
`app-release.yml` (PAT required, per above), which builds/signs as today,
uploads the three assets to the draft, overwrites the body with
`docs/releases/<tag>.md`, and publishes with `--latest` as the final step —
so the `latest` pointer moves exactly once, onto a complete release. This
needs one deliberate change to `app-release.yml`: the current guard fails the
job if a draft exists ("publishing it from here would move the `latest`
pointer… re-run of an older tag must not do that", workflow comments and
`docs/releases/README.md`). Under Option B that guard must distinguish
"draft created by release-please for *this* tag, being published by the
packaging run for this tag" (allow, publish) from "stale draft from an older
tag" (still fail). The distinction is mechanical: the draft's tag equals the
tag that triggered the run. Re-run semantics also stay safe: a re-run finds a
published release and uses today's asset-preserving path.

**Option C — `skip-github-release: true` (release-please only maintains the PR).**
The schema warns this "should only be used if you have existing infrastructure
to tag these releases," and in source the strategy returns no release at all
when skipped (`src/strategies/base.ts` `buildRelease` early return; `draft`/
tag creation are bypassed). The PR would still bump `package.json`, generate
the changelog, and update the manifest — so the version in the merged commit
is correct — but *something else* must create the `v*` tag: either a human
(one `git tag` after merging the release PR, i.e. keeping today's manual step
but removing the manual version bump and notes-from-scratch work), or a small
custom workflow on push to `master` that detects the merged release PR and
tags (new glue, new failure modes, and it must parse the PR title/body the
same way release-please does). Option C keeps full control of tag/release
creation (annotated tags remain possible) at the cost of re-introducing a
manual step or custom automation release-please was adopted to avoid.

Signing is unaffected in all options: `latest.json` signing with
`DUTY_TRACKER_SIGNING_KEY` happens inside `app-release.yml` after packaging,
entirely downstream of release-please, which never touches assets. Release-
please "does not handle publication to package managers" (README) — here the
equivalent downstream step is exactly the existing workflow.

## Sketch of the recommended configuration (not applied)

Root files:

```jsonc
// release-please-config.json
{
  "$schema": "https://raw.githubusercontent.com/googleapis/release-please/main/schemas/config.json",
  "packages": {
    "app": {
      "release-type": "node",
      "include-component-in-tag": false,
      "bump-minor-pre-major": true,
      "bump-patch-for-minor-pre-major": true,
      "draft": true,
      "force-tag-creation": true,
      "make-latest": false
    }
  }
}
// .release-please-manifest.json
{ "app": "0.0.2" }
```

Workflow: `googleapis/release-please-action@v4` on pushes to `master` with a
PAT/App token (`contents`/`issues`/`pull-requests: write`); defaults already
point at `release-please-config.json` / `.release-please-manifest.json`
(action README). `app-release.yml` changes under Option B: accept this tag's
release-please draft, upload assets, `gh release edit --notes-file
docs/releases/<tag>.md --latest` (publish) as the last step, keep the
version==tag and signing-secret checks.

## Residual risks / decisions for the map

- **Token ownership.** A PAT/App token that can open PRs and push tags is a
  standing credential with write access; expiry breaks automation silently
  (no release PRs) rather than loudly. GitHub App installation is the
  lower-maintenance form; both are outside release-please itself.
- **0.x cadence is a policy choice** (§8): both pre-major flags on preserves
  `feat`→patch in 0.x; defaults would jump `0.0.2 → 0.1.0` on the next feature.
- **Two notes artefacts** (§5): generated `app/CHANGELOG.md` vs curated
  `docs/releases/<tag>.md`. Keeping both is workable; dropping the generated
  one (`skip-changelog`) is possible but then the changelog is not in-tree.
- **Lightweight tags** (§6) replace annotated tags; no in-repo consumer
  depends on annotation.
- **Path-scoped releases** (§1): releasable commits must touch `app/`; a
  release-worthy change outside `app/` needs the refactor-into-`app/` or a
  manual `Release-As:` commit.
- **Release PR merge is the release act.** There is no separate "tag when
  ready" step: merging the standing PR (after authoring
  `docs/releases/<tag>.md`) is what tags and drafts the release, and from
  that merge the packaging run owns publishing. The checklist in
  `docs/releases/README.md` would need rewriting around that, including the
  updater-proof steps, which remain manual.
