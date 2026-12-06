# Cutting a release

One release line is live and one is frozen:

| Tag | What it is | Where it is built |
|---|---|---|
| `v<semver>` (e.g. `v0.0.1`) | the Electron desktop application | `.github/workflows/app-release.yml` |
| `java-<semver>` | the Spring Boot + Docker application, frozen at `java-1.0.0` | was `.github/workflows/release.yml`; deleted with the tree in #512 |

## One rule that outranks the rest

**A published tag is immutable.** Everything a user is told to fetch comes from the tag, not from
`master`: `raw.githubusercontent.com/marcelorodrigo/duty-tracker/<tag>/docker-compose.release.yml`
(the `java-1.0.0` line only), the notes in `docs/releases/<tag>.md`, and the images. `master` no
longer carries the Java tree or its compose file, so the tag is not a convenience — it is the only
copy. So:

- a mistake in the **notes** is fixed with `gh release edit <tag> --notes-file docs/releases/<tag>.md`;
- a mistake in a **file** needs a new tag, because the old one is already pointing at it;
- a tag is never re-pointed. `java-1.0.0` was moved twice while it was seconds old and unreferenced;
  that was two times too many. If it is published, it is published.

## The `java-*` line

Frozen. `java-1.0.0` is the last tag: the source, the two images, the compose file and
[the notes](java-1.0.0.md) stay published because they are the export path for anyone still on
Docker, and the migration guide sends users there. Nothing in this repository builds them any more —
`release.yml` went with the tree (#512) — so a `java-*` release is history, not a checklist. Do not
delete the notes or the release: `docs/releases/java-1.0.0.md` and the GitHub Release are what a user
is linked to from `docs/migration/docker-to-desktop.md`.

## Checklist for a `v*` app release

1. The secrets the workflow reads are set — `gh secret list` shows `DUTY_TRACKER_SIGNING_KEY` — and the
   private half still matches `app/src/main/updater/public-key.ts`: the workflow fails in seconds
   without the key, and a rotated key is a new trust anchor, not a re-sign (see the last step).
2. `app/package.json` version equals the tag's number (`v0.0.1` → `0.0.1`); the workflow refuses a
   mismatch, because `app.getVersion()` answers from that field and the updater compares it with the
   manifest.
3. `docs/releases/<tag>.md` exists; a test in `app/test/main/docs/` fails without it, so the notes are
   written before the tag, not generated afterwards. The workflow falls back to GitHub's generated
   notes only if that guard is ever relaxed. The body is still editable afterwards, and the install
   command leads the notes, before any changelog (see #511, #513). The body also says how to uninstall:
   delete `~/Applications/Duty Tracker.app`, and delete `~/Library/Application Support/Duty Tracker`
   only if the data should go too (#508), and how to go back: the `java-1.0.0` export file and the
   frozen tag.
4. `git tag -a vx.y.z -m "..."` and `git push origin vx.y.z`. The tag is the publish trigger; the
   branch does not have to be pushed first. The commit it points at is what a user's guide says, so the
   wording of `docs/migration/docker-to-desktop.md` and `app/README.md` has to describe the published
   app at that commit — the "not published yet" sentences are gone by the time the tag exists, not
   after it.
5. The workflow runs `pnpm verify` — the golden parity fixtures included, so the parity claim in the
   notes is true of the tree the tag builds — then packages the arm64 `.zip`, checks the ad-hoc flag
   and the `disable-library-validation` entitlement on the built bundle, and unpacks the archive with
   `ditto` to check the extracted bundle still passes `codesign --verify --deep --strict` (it does not
   re-check the entitlement on the copy). It then signs `latest.json` with the `DUTY_TRACKER_SIGNING_KEY`
   secret and uploads the zip, `latest.json` and `install.sh` to the GitHub Release with `--latest`.
6. Verify what a user actually gets, on a machine that never had the app:
   ```bash
   curl -fsSL https://github.com/marcelorodrigo/duty-tracker/releases/latest/download/install.sh | sh
   ```
   Then create a period, quit, and relaunch: the data is still there, and **About Duty Tracker** names
   the version the tag published.
7. Prove the updater, which one tag cannot do. Push a patch release — `0.0.2` in `app/package.json`,
   `docs/releases/v0.0.2.md`, tag `v0.0.2` — and watch the v0.0.1 app installed in step 6 find it:
   **Check for Updates…** offers **Restart to update**, the swap puts the bundle back on failure, and
   the relaunched app reports `0.0.2` with its history intact. Until this has run once, no release
   note may claim the updater is verified — only that it is built to do it.
   Then rehearse the failure, on a throwaway install: check for updates and wait for the banner, delete
   the staged copy the app unpacked
   (`rm -rf "${TMPDIR:-/tmp}"/duty-tracker-update-*/unpacked`) and press **Restart to update**. The
   swap moves the old bundle aside, cannot move the missing one into place, puts the old bundle back and
   exits without relaunching, so launching the app again has to work. `chmod a-w ~/Applications` before
   **Restart** is the other branch worth one look: the first move fails, the bundle is never touched,
   and the app has to be launched and `chmod u+w`-ed again.
8. Point the Docker release at this one. That text lives in the published body, not on `master` at a
   tag, so it is the one edit `java-1.0.0` allows: add a *Superseded, not withdrawn* paragraph and the
   link to this release to `docs/releases/java-1.0.0.md`, and replace the "not published yet" item in
   its *What's next* with that link, in the same edit. Then
   `gh release edit java-1.0.0 --notes-file docs/releases/java-1.0.0.md`. The tag's files stay frozen.
9. A lost or rotated signing key is a new trust anchor, not a re-sign: the app only trusts the public
   half compiled into it (`app/README.md`, *The self-updater*).

## What the workflow does not do

`app-release.yml` is the delivery mechanism: the app reads `releases/latest/download/latest.json`,
so the release is created by the workflow itself and marked `latest`. The body is rendered from
`docs/releases/<tag>.md` when that file exists, and is editable afterwards.

A re-run for an existing tag adds only the assets that are missing and leaves published ones in
place, so it never takes `latest.json`, the zip or `install.sh` offline; an existing draft fails the
job, because publishing it from here would move the `latest` pointer and a re-run of an older tag
must not do that.

`java-1.0.0`'s release must keep `--latest=false`. `releases/latest/download/latest.json` is where
the desktop app checks for updates, so a `java-*` release taking that slot would point every installed
app at a zip that is not its own. That rule still holds even though no `java-*` release can be cut
from `master` any more.
