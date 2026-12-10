# Research: release-automation alternatives to the current manual flow (#651)

Wayfinder research ticket #651, part of map #649. Question: what are the credible alternatives
for getting from PRs merged to `master` to the next version tag, a `CHANGELOG.md` entry, and a
GitHub Release whose body matches it — judged only from each tool's official docs/repo?

This file is research only. It changes no workflow, adds no config, and decides nothing; the
tool choice belongs to the spec this map hands off to.

## The constraints every candidate is judged against

From `docs/releases/README.md` and `.github/workflows/app-release.yml` in this repo:

- A published tag is immutable and never re-pointed; everything a user fetches comes from the tag.
- The tag number must equal `app/package.json`'s `version` (currently `0.0.2`); the release
  workflow refuses a mismatch, because `app.getVersion()` reads that field and the updater
  compares it with the signed manifest.
- `.github/workflows/app-release.yml` triggers on `v*` tags only; it runs `pnpm verify`, packages
  the arm64 `.zip`, checks ad-hoc codesign, runs the packaged-app e2e, signs `latest.json` with
  the ed25519 `DUTY_TRACKER_SIGNING_KEY` secret, and creates the GitHub Release with `--latest`
  plus the zip, `latest.json` and `install.sh`. Only a `v*` release may own the `latest` slot
  that `releases/latest/download/latest.json` resolves through.
- A test in `app/test/main/docs/` requires `docs/releases/<tag>.md` to exist; the workflow uses
  it as the release body when present and falls back to GitHub's generated notes otherwise.
- PRs are squash-merged to `master` with Conventional-Commit titles (`feat(app):`, `fix(app):`,
  `chore(...):`, `docs:`, …), so the squash commit subject already carries the signal most tools
  need — no per-PR label discipline exists today.
- There is no root `package.json`; the single package is `app/package.json` (`"private": true`).
- One maintainer. Any tool whose happy path needs a second human, or whose failure mode needs
  debugging at release time, costs more than its documentation admits.

One cross-cutting fact, from GitHub's own docs: events triggered by `GITHUB_TOKEN` do not create
new workflow runs (except `workflow_dispatch`/`repository_dispatch`)
<https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows>.
Any candidate that pushes a tag (or a version-bump commit) from CI therefore needs a PAT or a
GitHub App token for the downstream `v*` workflow to fire at all — or it must do the packaging
itself in the same job. This is the single most consequential plumbing detail in the comparison.

## Candidates examined

### 1. semantic-release

- **Grouping:** fully automatic, per push. It runs after every successful build on a release
  branch and decides from "the commits added since the last release" whether a release is due
  <https://github.com/semantic-release/semantic-release#how-does-it-work>. There is no batching
  gate: merging one releasable PR to `master` releases it. Grouping many PRs into one release
  happens only as long as merges land between CI runs, or by using pre-release/maintenance
  branches <https://semantic-release.org/recipes/release-workflow/>.
- **Bump from Conventional Commits:** default (Angular preset) mapping is `fix`/`perf` → patch,
  `feat` → minor, `BREAKING CHANGE:` footer → major; customizable via
  `@semantic-release/commit-analyzer` release rules
  <https://github.com/semantic-release/commit-analyzer#release-rules>. At `0.x` there is **no
  pre-major special case**: the engine is a plain `semver.inc(lastRelease.version, type)`
  <https://github.com/semantic-release/core/blob/main/lib/get-next-version.js>, so a breaking
  change at `0.0.2` produces `1.0.0`, and a first-ever release is `1.0.0` (`FIRST_RELEASE`)
  <https://github.com/semantic-release/core/blob/main/lib/definitions/constants.js> (via
  `get-next-version.js` above). Whoever adopts it today is deciding to leave `0.x` on the first
  `BREAKING CHANGE:` footer.
- **CHANGELOG.md / GitHub Release identity:** both come from the same generated notes
  (`nextRelease.notes`). `@semantic-release/changelog` writes them to a file in the `prepare`
  step <https://github.com/semantic-release/changelog#usage>; `@semantic-release/github`
  publishes the release with body template defaulting to `<%= nextRelease.notes %>` and a
  customizable `releaseBodyTemplate`
  <https://github.com/semantic-release/github#releasebodytemplate>. Identity is achievable, but
  the changelog plugin's own README warns to "consider whether committing release notes to a
  file is worth the added complexity"
  <https://github.com/semantic-release/changelog>.
- **Relation to `app-release.yml`:** it wants to **own** the release: it creates the tag, then
  publishes via plugins. `@semantic-release/github` sets `make_latest` from
  `isLatestRelease(branch)` (true for the main release branch)
  <https://github.com/semantic-release/github/blob/master/lib/publish.js> — i.e. it would create
  the `--latest` GitHub Release itself, racing/duplicating the existing workflow, unless the
  GitHub plugin is dropped and only `@semantic-release/git` + `@semantic-release/exec`
  (`prepareCmd`/`publishCmd`) are kept
  <https://github.com/semantic-release/exec#publishcmd>. The tag it pushes with `GITHUB_TOKEN`
  will not trigger `app-release.yml` (see cross-cutting fact above), so deferring to the existing
  workflow needs token plumbing anyway. It can own macOS packaging via `exec`, but then verify,
  codesign checks, e2e and signing move into its job — a rewrite of the release workflow, not an
  addition to it. `@semantic-release/git` also needs push access to the protected release branch
  and documents bypassing branch protections for its release commit
  <https://github.com/semantic-release/git#verifyconditions>.
- **Maintenance / lock-in:** MIT, actively maintained, large ecosystem of shareable configs and
  plugins <https://github.com/semantic-release/semantic-release>. Exit cost is moderate: the
  config is a plugin pipeline (commit-analyzer, notes-generator, changelog, git, github/exec)
  whose step ordering and templating are semantic-release-specific, and `package.json` handling
  assumes a package at the repo root by default — here the version lives in `app/package.json`,
  so the npm plugin would need replacing with `exec` steps from day one.
- **Verdict:** credible, but a poor *fit* rather than a killed candidate. It removes the batching
  decision (release on every releasable merge), forces `1.0.0` on the first breaking change at
  `0.x`, wants to own the GitHub Release/`latest` slot, and needs protected-branch push rights.
  All four tensions are with this repo's stated contracts, not with semantic-release's quality.

### 2. git-cliff-based custom workflow (and conventional-changelog as the generator)

Two generators exist; they are components, not orchestrators.

- **git-cliff** generates a changelog from git history using conventional commits and regex
  parsers, with a customized Tera template
  <https://github.com/orhun/git-cliff#git-cliff> and
  <https://git-cliff.org/docs/configuration/changelog>. It can also compute the next version:
  its `[bump]` config is the only candidate with **explicit, configurable `0.x` semantics** —
  with `features_always_bump_minor = false` a feature at major 0 bumps patch, and with
  `breaking_always_bump_major = false` a breaking change at major 0 bumps minor; `true` restores
  plain semver behaviour. `initial_tag`, `no_increment_regex` (e.g. `chore|ci|docs`) and custom
  major/minor regexes are also first-class
  <https://git-cliff.org/docs/configuration/bump>. The GitHub Action wrapper exposes the
  generated content as a step output, and its advanced example generates the changelog for the
  latest tag and sets it as the release body with `--strip header`
  <https://github.com/orhun/git-cliff-action>. Usage `--unreleased --tag X --prepend
  CHANGELOG.md` prepends the new section above the old one
  <https://git-cliff.org/docs/usage/examples>.
- **conventional-changelog** (the Node ecosystem) generates `CHANGELOG.md` from git metadata and
  stresses it does *not* overwrite previous changelogs in its default mode
  <https://github.com/conventional-changelog/conventional-changelog/blob/master/packages/conventional-changelog/README.md>.
  Its `conventional-recommended-bump` package recommends a bump from conventional commits and —
  uniquely among the library options — has a `preMajor` mode: with `preMajor: true` a feature
  recommends patch and a breaking change recommends minor at `0.x`
  <https://github.com/conventional-changelog/conventional-changelog/blob/master/packages/conventional-recommended-bump/src/bumper.spec.ts>.
  Its README points users at higher-level tools (`commit-and-tag-version`, `semantic-release`)
  for versioning/tagging/publishing <https://github.com/conventional-changelog/conventional-changelog>.
- **Grouping:** neither groups by itself; grouping is whatever the surrounding workflow does —
  run the generator over `lastTag..HEAD` when the maintainer decides to cut a release. That is a
  feature here: the batching decision stays human and explicit.
- **CHANGELOG.md / release-body identity:** achievable by construction — generate once, prepend
  that exact section to `CHANGELOG.md`, and have `app-release.yml`'s existing `--notes-file`
  path (or a `--strip header` variant) use the same bytes as the release body. Full format
  control via the template. The one wrinkle: `docs/releases/<tag>.md` currently holds curated
  prose (install command first, uninstall, limits) and a test requires it — a generated section
  would need to live under a curated header, or that test/contract changes in the spec.
- **Relation to `app-release.yml`:** cleanly defers. The custom workflow's job ends at a commit
  containing the bumped `app/package.json` + updated `CHANGELOG.md`, tagged `v<version>` and
  pushed; the untouched tag-triggered workflow then verifies, packages, signs and publishes.
  The tag must point at the bump commit (so tag == version holds), and the push needs a
  PAT/App token for the tag event to trigger `app-release.yml` (cross-cutting fact above).
- **Maintenance / lock-in:** git-cliff is a single pinned binary (also available as a Docker
  image); the exit cost is the lowest of all candidates — `cliff.toml`, rendered Markdown, and a
  workflow the repo already knows how to lint (`actionlint` + `shellcheck` over `**/*.sh` in
  `.github/workflows/workflows-ci.yml`). The cost is ownership: bump rules, template and the
  tag-sequence logic are the maintainer's forever. conventional-changelog instead adds Node
  dependencies under `app/` and a preset to maintain; git-cliff avoids touching the app's
  dependency tree at all.

### 3. Changesets

- **Grouping:** built for it. Each PR carries a changeset file (Markdown + YAML frontmatter
  naming the package and `major|minor|patch`); accumulated changesets are flattened to the
  single highest bump per package at version time
  <https://github.com/changesets/changesets/blob/main/packages/assemble-release-plan/src/flatten-releases.ts>.
  The GitHub Action maintains a long-lived "Version Packages" PR that consumes all pending
  changesets; merging that PR is the release gate
  <https://changesets.dev/guide/automating>. Many merged PRs → one version PR → one release.
- **Bump derivation:** **not** from Conventional Commit titles. The author declares the bump in
  the changeset frontmatter (`"pkg-a": minor`); the CLI prompts for it at `pnpm changeset`
  <https://changesets.dev/faq#what-is-a-changeset>. At `0.x` there is no automatic rule either —
  the version computation is a plain `semverInc(oldVersion, type)`
  <https://github.com/changesets/changesets/blob/main/packages/assemble-release-plan/src/increment.ts>,
  so a `major` changeset at `0.0.2` yields `1.0.0`. The `0.x` policy is therefore human discipline
  ("declare `minor` for breaking changes until 1.0"), enforced by nothing. For a single
  maintainer who is author *and* merger, this trades title-parsing for a per-PR file with an
  explicit choice — arguably the clearest audit trail, and the only candidate where the bump
  decision is reviewable in the PR diff itself.
- **CHANGELOG.md / release-body identity:** `changeset version` rewrites the package's
  `CHANGELOG.md` from changeset summaries via a configurable generator (default
  `@changesets/cli/changelog`, custom generators allowed by module path)
  <https://changesets.dev/guide/config#changelog>. The GitHub Release body is *not* produced by
  Changesets itself; a "Tags Only" setup (`privatePackages.tag: true` with `"private": true`)
  creates git tags on publish and leaves releasing to "a separate workflow … triggered on git
  tags creation"
  <https://changesets.dev/guide/automating#publish-git-tags-only> and
  <https://changesets.dev/guide/beyond-npm>. Identity then depends on the tag workflow rendering
  the same changelog section — doable (extract the new section), but it is glue the adopter
  writes, unlike semantic-release's shared notes.
- **Relation to `app-release.yml`:** the designed-for-this-repo mode. Changesets docs explicitly
  support private, non-npm packages ("applications or non-npm packages") requiring only a
  `package.json` with `name`, `private` and `version`
  <https://changesets.dev/guide/beyond-npm> — `app/package.json` already qualifies
  (`"private": true`). Publish-tags-only mode creates `vX.X.X` tags in a single-package repo
  <https://changesets.dev/guide/versioning-and-publishing#publishing>, which is exactly the
  trigger `app-release.yml` already listens for. Caveats: the version PR and the tags are pushed
  by the Action, so the `GITHUB_TOKEN` workflow-suppression rule applies — Changesets' own docs
  recommend a GitHub App token so version-PR workflows run
  <https://changesets.dev/guide/automating#run-github-actions-for-version-prs>; and the repo has
  no root `package.json`/workspace, so where the CLI runs from (repo root vs `app/`) and how it
  discovers the single package must be proven in the prototype ticket, not assumed.
- **Maintenance / lock-in:** MIT, actively maintained, designed for monorepos/single-package
  repos alike <https://changesets.dev/guide/getting-started#what-is-changesets>. Exit cost is
  low: changesets are plain Markdown files in `.changeset/`, consumed into a plain
  `CHANGELOG.md`; deleting the tool leaves both behind. Ongoing burden is the per-PR changeset
  (or the maintainer adding one post-hoc via the bot's link, which the docs describe for the
  single-maintainer case in all but name)
  <https://changesets.dev/guide/automating#how-do-i-ensure-pull-requests-have-changesets>.

### 4. release-drafter + manual tag

- **Grouping:** its home turf. On every merge to the default branch it updates one draft release
  accumulating all PRs merged since the last published release, grouped into configured
  categories <https://github.com/release-drafter/release-drafter#configuration>.
- **Bump derivation:** from PR **labels** in the classic configuration (categories carry
  `semver-increment`, highest wins), but current versions also support `when.conventional`
  predicates on the PR title/commit message (`type`, `scope`, `breaking`) and `type:
  version-resolver` categories separate from changelog rendering
  <https://github.com/release-drafter/release-drafter#version-resolver> and
  <https://github.com/release-drafter/release-drafter#categorize-changes>. So titles *can*
  drive the bump without labels. At `0.x`: `$NEXT_MAJOR_VERSION` from `v0.0.2` is `v1.0.0` by the
  documented definition <https://github.com/release-drafter/release-drafter#next-version-variables>;
  a `breaking: true` category mapped to `major` has the same leave-`0.x` consequence as
  semantic-release, but nothing forces that mapping — the maintainer can map breaking to `minor`
  until 1.0. The policy is configuration, reviewed in one YAML file.
- **CHANGELOG.md / release-body identity:** release-drafter maintains a **draft GitHub Release**
  whose body is the rendered template; it does not write any file in the repo. There is no
  `CHANGELOG.md` unless a second step extracts the draft body into one — and the draft keeps
  *changing* as PRs merge, so "the changelog section" only stabilises at publish time. Format
  control is good (`template`, `category-template`, `change-template`, `header`, `footer`)
  <https://github.com/release-drafter/release-drafter#configuration-options>, but identity with
  a committed changelog is adopter glue, and the current `docs/releases/<tag>.md` contract
  (file exists before the tag, test-enforced) inverts the flow: release-drafter creates the tag
  when the draft is published.
- **Relation to `app-release.yml`:** manual publish is the gate. Publishing the draft in the UI
  creates/includes the tag, firing the `v*` workflow — but the tag would carry a version that
  `app/package.json` does not yet have unless the bump commit lands first, and the existing
  workflow refuses tag≠version. So the manual step becomes: bump `app/package.json`, extract
  notes to `docs/releases/<tag>.md`, *then* publish (or tag) — i.e. release-drafter supplies the
  preview and the maintainer still performs today's checklist minus the arithmetic. It also has
  a `publish: true` input that publishes immediately (tied to an external tag-detection action in
  the docs example) <https://github.com/release-drafter/release-drafter#action-inputs>, which
  would recreate the token/trigger problems above. As a *draft-only preview* it defers cleanly;
  as an owner it collides with `app-release.yml`'s `--latest` creation (it has its own `latest`
  option, default `true`).
- **Maintenance / lock-in:** ISC-licensed GitHub Action, actively maintained
  <https://github.com/release-drafter/release-drafter>. Exit cost low-medium: the config is one
  YAML file and the output is a release body; nothing is committed to the repo, so there is also
  nothing to keep if it is removed — past releases' bodies stay as published.

### 5. Bespoke script/workflow pair (no generator dependency)

A small maintainer-owned pair — e.g. a `workflow_dispatch` (or push-to-master) workflow plus a
shell/Node script in the repo's existing style — that: reads the last `v*` tag, classifies
squash-merge subjects since it, computes the bump (with an explicit `0.x` rule), renders the
changelog section, bumps `app/package.json`, prepends `CHANGELOG.md`, commits `[skip ci]`,
tags, and pushes the tag with a PAT/App token so `app-release.yml` fires unchanged.

- **Grouping:** exactly as designed — run it when a release is wanted; it covers everything
  since the last tag. **Bump:** whatever the script encodes, including `feat`→minor-at-≥1 /
  patch-at-0, breaking→minor-at-0, `chore/docs/test/ci`→no release. **Format control:** total;
  changelog section and release body are the same file bytes by construction. **Ownership:**
  defers fully to `app-release.yml`. **Lock-in:** zero — plain files and the repo's own
  `actionlint`/`shellcheck` CI already guard workflows and `*.sh`
  (`.github/workflows/workflows-ci.yml`).
- **Cost:** the maintainer owns the edge cases forever (empty ranges, non-conventional titles
  like `chore(release): 0.0.2 (#648)`, partial failures between commit and tag push, token
  plumbing). This repo's history shows the title variance is real: recent subjects include
  `docs:` with no scope and release commits that must be excluded as no-ops
  (`git log --oneline` on `master`).

## Comparison table

| Criterion | semantic-release | git-cliff custom workflow | Changesets | release-drafter + manual tag (+ bespoke glue) | Bespoke pair |
| --- | --- | --- | --- | --- | --- |
| Groups many PRs → one release | Per push to release branch; no batching gate | By tag range; maintainer triggers | Pending changesets → one "Version Packages" PR | One rolling draft since last publish | By tag range; maintainer triggers |
| Semver from CC titles | Yes, default Angular rules, customizable | Yes (conventional parser + `[bump]`) | **No** — declared per PR in changeset frontmatter | Labels classic; `when.conventional` in current versions | Whatever the script encodes |
| Behaviour at `0.x` | Plain `semver.inc`: breaking → `1.0.0`; no pre-major mode | **Explicit config**: `features_always_bump_minor`/`breaking_always_bump_major` can be `false` for 0.x | Plain `semverInc`; `major` changeset at 0.0.2 → `1.0.0`; policy is human discipline | Category mapping is maintainer config; breaking can be mapped to `minor` | Explicit, maintainer's rule |
| `CHANGELOG.md` generated | Via `@semantic-release/changelog` plugin (its own README warns re complexity) | Yes, `--unreleased --prepend` | Yes, `changeset version` (+ custom generators) | **No file** — draft body only | Yes, script-rendered |
| GH Release body == changelog section | Yes by construction (same `nextRelease.notes`) | Yes if tag workflow reuses the generated file | Not produced by tool; tag workflow must extract the section | Draft body *is* the eventual body; extracting to a file is glue | Yes by construction |
| Format control | Templates via notes-generator preset + `releaseBodyTemplate` | Full Tera template (`cliff.toml`) | Custom changelog generator module | `template`/`change-template`/`header`/`footer` | Total |
| Owns or defers to `app-release.yml` | Wants to own tag + `--latest` release; deferring needs exec-only config + token | Defers: ends at bump commit + tag push | Defers by design ("publish git tags only" for private packages) | Defers if draft-only; publish step must be sequenced after the version bump | Defers fully |
| Fits `app/package.json`-only repo (no root pkg) | Awkward: npm plugin assumes root package; needs `exec` | Unaffected (git history is the input) | Private-package mode fits; discovery without a workspace must be prototyped | Unaffected (GitHub API is the input) | Unaffected |
| Single-maintainer burden | Low daily, high surprise: releases on every releasable merge; protected-branch push rights | Medium: owns `cliff.toml` + workflow; bump policy explicit in config | Per-PR changeset file; version-PR merge per release; App-token setup | Lowest daily: review draft, publish; but checklist sequencing remains manual | Highest ownership of edge cases; smallest code |
| Lock-in / exit cost | Medium: plugin pipeline semantics | **Lowest**: pinned binary, plain TOML + Markdown output | Low: `.changeset/*.md` + `CHANGELOG.md` survive removal | Low: one YAML; nothing committed | Zero: repo's own files |

## Candidates dropped, and why

- **conventional-changelog as a standalone candidate — dropped.** Its own README directs users to
  higher-level tools for versioning, tagging and publishing
  <https://github.com/conventional-changelog/conventional-changelog>; as a *component* it remains
  viable (`conventional-recommended-bump`'s `preMajor` mode is genuinely useful), but it does
  not group, tag, or publish. git-cliff covers the generator role with fewer moving parts for
  this repo (no new Node deps, explicit `0.x` bump config).
- **semantic-release as owner of the release — dropped for this repo** (kept as a documented
  alternative if the spec ever chooses release-on-every-merge): it would create the `--latest`
  GitHub Release itself, force `1.0.0` on the first breaking footer at `0.x`, bypass branch
  protection for its release commit, and need a token (not `GITHUB_TOKEN`) for any downstream
  tag workflow. None of these is fixable by configuration alone without discarding the parts
  that make it semantic-release (`@semantic-release/github`, default version computation).

No other candidate is killed by its primary sources; the remaining three differ in *where the
human decision sits* (per-PR changeset, at publish time, or at workflow trigger time), which is
a spec decision, not a research finding.

## Ranked shortlist (for the spec, not a decision)

1. **git-cliff custom workflow deferring to `app-release.yml`** — only candidate with explicit,
   configurable `0.x` bump semantics matching a squash-merged CC history that already exists;
   changelog section and release body can be byte-identical; packaging/signing/`--latest` stay
   in the untouched tag workflow. Cost: a small workflow + `cliff.toml` + PAT/App-token tag push
   to own forever, and a decision about the curated `docs/releases/<tag>.md` layer.
2. **Changesets in publish-git-tags-only mode** — the most *structured* grouping: every PR
   declares its bump in a reviewable file, releases gate on merging one version PR, and tags
   then fire the existing workflow. Costs: a changeset file per releasable PR and a per-release
   version PR; bump policy at `0.x` is discipline, not code; single-package discovery without a
   root workspace is unverified and belongs in the prototype ticket.
3. **release-drafter (draft-only) + manual publish/tag** — best preview UX and the gentlest
   migration (maintainer still performs today's checklist, minus arithmetic), and
   `when.conventional` means titles can drive the bump without inventing labels. Costs: no
   committed `CHANGELOG.md` without extra glue, the draft mutates until publish, and the
   `docs/releases/<tag>.md`-before-tag contract must be re-sequenced.
4. **Bespoke pair without a generator** — viable fallback if the spec wants zero new
   dependencies; strictly more edge-case ownership than (1) for the same architecture.
5. **semantic-release** — see "dropped as owner" above; reconsider only if the spec deliberately
   chooses release-on-every-merge and leaving `0.x` on first breaking change.

## Cross-cutting findings for the spec

- **Token plumbing is unavoidable** for every defer-to-`app-release.yml` design: tags/commits
  pushed by `GITHUB_TOKEN` do not trigger workflows
  <https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows>.
  Budget for a PAT or GitHub App token whichever candidate wins.
- **The `0.x` bump policy is a decision the tool choice cannot make.** git-cliff encodes it in
  config; Changesets leaves it to per-PR authoring; semantic-release pre-empts it (`1.0.0` on
  first breaking). The spec should state the policy (e.g. breaking → minor while `0.x`) and then
  pick the tool that encodes it with least ongoing discipline.
- **Curated prose vs generated notes** interacts with the test-enforced
  `docs/releases/<tag>.md`: candidates 1/2/4 generate the section, so the spec must decide
  whether curated narrative becomes a header above the generated section, replaces it, or moves
  into the release body only — and which file the guard test then requires.
- **Title variance is already real** (`docs:` unscoped, `chore(release):` bumps): any
  title-driven bump must define the no-op/no-release set explicitly, as git-cliff's
  `no_increment_regex` and semantic-release's release rules both allow
  <https://git-cliff.org/docs/configuration/bump>,
  <https://github.com/semantic-release/commit-analyzer#release-rules>.

## Sources (primary only)

- This repo: `docs/releases/README.md`, `.github/workflows/app-release.yml`,
  `.github/workflows/workflows-ci.yml`, `app/package.json`, `git log --oneline` on `master`.
- semantic-release: <https://github.com/semantic-release/semantic-release>,
  <https://github.com/semantic-release/commit-analyzer>,
  <https://github.com/semantic-release/changelog>,
  <https://github.com/semantic-release/github>,
  <https://github.com/semantic-release/git>,
  <https://github.com/semantic-release/exec>,
  <https://github.com/semantic-release/core/blob/main/lib/get-next-version.js>,
  <https://semantic-release.org/recipes/release-workflow/>
- git-cliff: <https://github.com/orhun/git-cliff>, <https://git-cliff.org/docs/configuration/bump>,
  <https://git-cliff.org/docs/configuration/changelog>,
  <https://git-cliff.org/docs/usage/examples>,
  <https://github.com/orhun/git-cliff-action>
- conventional-changelog: <https://github.com/conventional-changelog/conventional-changelog>,
  <https://github.com/conventional-changelog/conventional-changelog/blob/master/packages/conventional-changelog/README.md>,
  <https://github.com/conventional-changelog/conventional-changelog/blob/master/packages/conventional-recommended-bump/src/bumper.spec.ts>
- Changesets: <https://changesets.dev/guide/getting-started>,
  <https://changesets.dev/guide/automating>, <https://changesets.dev/guide/beyond-npm>,
  <https://changesets.dev/guide/versioning-and-publishing>,
  <https://changesets.dev/guide/config>, <https://changesets.dev/faq>,
  <https://github.com/changesets/changesets/blob/main/packages/assemble-release-plan/src/increment.ts>,
  <https://github.com/changesets/changesets/blob/main/packages/assemble-release-plan/src/flatten-releases.ts>,
  <https://github.com/changesets/action>
- release-drafter: <https://github.com/release-drafter/release-drafter>
  (configuration, version resolver, categorization, action inputs/outputs sections)
- GitHub Actions event rules: <https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows>
