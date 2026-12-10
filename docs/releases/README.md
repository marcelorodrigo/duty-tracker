# Cutting a release

Releases are cut by [release-please](https://github.com/googleapis/release-please) (#658). Releasable
merges to `master` accumulate into a standing release PR; merging it is the release decision. It bumps
`app/package.json`, writes the `app/CHANGELOG.md` entry, and creates the `v<version>` tag plus a
**draft** GitHub Release whose body is release-please's generated notes. The tag then triggers
`app-release.yml`, which verifies, packages, proves the bundle, signs, uploads the three assets to
that draft and publishes it as `latest` — publishing is its final step, onto a complete release. The
manual tag-and-notes path survives only as the emergency hatch below.

The notes files in this directory (`v0.0.1.md`, `v0.0.2.md`) are archive: they were the curated
bodies of the hand-cut releases and stay untouched. No new release gets a file here — the generated
notes are the body, and `app/CHANGELOG.md` is the changelog.

## One rule that outranks the rest

**A published tag is immutable.** Everything a user is told to fetch comes from the tag, not from
`master`: the `install.sh`, and the app archive. So:

- a mistake in a **release body** is fixed with `gh release edit <tag> --notes <corrected notes>`
  (the body is editable after publishing; the generated notes are the starting point, not a file
  in this repo);
- a mistake in a **file** needs a new tag, because the old one is already pointing at it;
- a tag is never re-pointed. If it is published, it is published.

## Before every release: secrets and token care

1. The secrets the workflows read are set — `gh secret list` shows `DUTY_TRACKER_SIGNING_KEY` and
   `RELEASE_PLEASE_TOKEN` (names only; a value never goes in this repo, a ticket, or chat). Without
   the signing key `app-release.yml` fails in seconds, and the private half has to still match
   `app/src/main/updater/public-key.ts`: a rotated key is a new trust anchor, not a re-sign (see the
   last checklist step).
2. `RELEASE_PLEASE_TOKEN` is the maintainer-owned fine-grained PAT named
   **`duty-tracker-release-please`**, scoped to this repo with contents, issues and pull-requests
   write. Release-please must never run on the default `GITHUB_TOKEN`: what it creates with that
   token triggers no further workflows, so the release PR would get no CI and the tag would not
   trigger `app-release.yml`.
   - **Expiry/rotation date:** _(maintainer to record here when set — tracked on #659; rotate the
     token and update this date before it passes.)_ An expired token fails the release-please
     workflow and, meanwhile, no release PRs open: releasable merges pile up with nothing proposing
     them, which looks like release-please simply having nothing to say. Check the date before
     relying on a quiet `master`.

## Checklist for a release

1. **Read the standing release PR.** Release-please proposes the version (feat → minor, fix →
   patch, breaking → minor while 0.x), the `app/CHANGELOG.md` entry grouped from the merged titles,
   and the generated notes that will be the release body. Not merging it is how a release is held
   back; reverting a merged PR is how a change leaves the group before it ships. Merge only when
   the proposed version and notes match the group you mean to ship. (`Release-As: x.y.z` on a
   merged commit forces a version instead — the supported hatch for a deliberate act such as
   `1.0.0`.)
2. **Merge the release PR.** That one merge creates the `v<version>` tag and the draft release,
   which does not take `latest`. No manual version bump, notes file or tag step is needed — and
   none must be invented: the tag has to equal the `app/package.json` version the merge just wrote,
   and `app-release.yml` refuses a mismatch, because `app.getVersion()` answers from that field and
   the updater compares it with the manifest.
3. **Watch the packaging run.** The tag triggers `app-release.yml` (this is now how the packaging
   workflow is normally triggered — by release-please, not by hand). It runs `pnpm verify` — the
   golden fixtures included, so the claim in the notes is true of the tree the tag builds — then
   packages the arm64 `.zip`, checks the ad-hoc flag and the `disable-library-validation`
   entitlement on the built bundle, unpacks the archive with `ditto` to check the extracted bundle
   still passes `codesign --verify --deep --strict` (it does not re-check the entitlement on the
   copy), and drives the packaged app with `pnpm test:e2e`. Only then does it sign `latest.json`
   with `DUTY_TRACKER_SIGNING_KEY`, upload the zip, `latest.json` and `install.sh` to the draft,
   and — as the final step — publish the draft as `latest`, body untouched. A stale draft belonging
   to another tag fails the job rather than moving the `latest` pointer.
4. **Standing rule: no release claims the updater verified before its cross-version proof.**
   Steps 5–6 are manual and happen after publishing (the updater can only be proven against a
   published `latest`). Until step 6 has run, nothing about the release — announcement, body edit,
   or these notes — may say the updater is verified; only that it is built to do it.
5. Verify what a user actually gets, on a machine that never had the app:
   ```bash
   curl -fsSL https://github.com/marcelorodrigo/duty-tracker/releases/latest/download/install.sh | sh
   ```
   Then create a period, quit, and relaunch: the data is still there, and **About Duty Tracker** names
   the version the tag published.
6. Prove the updater, which one tag cannot do. With the previous release installed (from step 5's
   machine before this release, or by reinstalling the previous tag's archive), watch it find this
   release: **Check for Updates…** offers **Restart to update**, the swap puts the bundle back on
   failure, and the relaunched app reports this version with its history intact.
   Then rehearse the failure, on a throwaway install: check for updates and wait for the banner, delete
   the staged copy the app unpacked
   (`rm -rf "${TMPDIR:-/tmp}"/duty-tracker-update-*/unpacked`) and press **Restart to update**. The
   swap moves the old bundle aside, cannot move the missing one into place, puts the old bundle back and
   exits without relaunching, so launching the app again has to work. `chmod a-w ~/Applications` before
   **Restart** is the other branch worth one look: the first move fails, the bundle is never touched,
   and the app has to be launched and `chmod u+w`-ed again.
7. A lost or rotated signing key is a new trust anchor, not a re-sign: the app only trusts the public
   half compiled into it (`app/README.md`, *The self-updater*).

## Emergency hatch: a manual tag

If release-please itself is the problem — its workflow or token is broken and a release cannot
wait — a hand-cut tag still works, under the same contract, because `app-release.yml` accepts any
`v*` tag. It is the exception, not a second normal path. Its preconditions:

1. The secrets check above has passed this week (`DUTY_TRACKER_SIGNING_KEY` present; the signing
   key still matches the compiled-in public half).
2. **The tagged commit updates the release-please manifest to the manual version, and that commit
   is on `master`.** In `.release-please-manifest.json`, `"app"` becomes the version being tagged,
   in the same commit the tag points at — merged to `master` before the tag is pushed, so it is in
   place before release-please's next run there. Tagging a commit that never reached `master`
   updates the manifest only at the tag: release-please's next run on `master` would still read the
   stale manifest and propose a conflicting release from a stale base, which is exactly what this
   precondition exists to prevent. `app/package.json` carries the same version in that commit, as
   the workflow demands.
3. No draft release for this tag is already sitting from release-please, and no stale draft for
   another tag is open — the workflow refuses to publish across tags. (`gh release list --draft`.)
4. Tag and push from that commit: `git tag -a vx.y.z -m "..."` and `git push origin vx.y.z`. The
   wording of `app/README.md` at that commit has to describe the published app — the "not published
   yet" sentences are gone by the time the tag exists, not after it.

There is no release then, so the workflow takes its create path: it runs the same
verify → package → bundle proof → packaged-app e2e → sign sequence, creates the release with
GitHub-generated notes as the body, uploads the three assets and marks it `latest`. Write no
curated notes file for it; the generated body is the body, editable afterwards like any other.

Once the emergency release has shipped and release-please is repaired, its next run reads the
updated manifest as the current version — no further fix-up is owed.

## What the workflow does not do

`app-release.yml` does not cut versions, write notes or decide what ships: release-please proposed
all three and the maintainer's merge of the release PR decided them. The workflow is the publisher:
`releases/latest/download/latest.json` is what the app reads, so only a complete, signed,
asset-carrying `v*` release may take that slot, and it takes it at publish time, last.

A re-run for an existing tag adds only the assets that are missing and leaves published ones in
place, so it never takes `latest.json`, the zip or `install.sh` offline and never re-asserts
`latest`. A draft for this run's tag is published (the release-please hand-off); a draft for any
other tag fails the job, because publishing it from here would move the `latest` pointer and a
re-run of an older tag must not do that.
