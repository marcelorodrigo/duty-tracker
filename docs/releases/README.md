# Cutting a release

Two release lines share this repository:

| Tag | What it is | Where it is built |
|---|---|---|
| `java-<semver>` (e.g. `java-1.0.0`) | the Spring Boot + Docker application, ending at `java-1.0.0` | `.github/workflows/release.yml` |
| `v<semver>` (e.g. `v1.0.0`) | the Electron desktop application | `.github/workflows/app-release.yml` |

## One rule that outranks the rest

**A published tag is immutable.** Everything a user is told to fetch comes from the tag, not from
`master`: `raw.githubusercontent.com/marcelorodrigo/duty-tracker/<tag>/docker-compose.release.yml`,
the notes in `docs/releases/<tag>.md`, and the images. So:

- a mistake in the **notes** is fixed with `gh release edit <tag> --notes-file docs/releases/<tag>.md`;
- a mistake in a **file** needs a new tag, because the old one is already pointing at it;
- a tag is never re-pointed. `java-1.0.0` was moved twice while it was seconds old and unreferenced;
  that was two times too many. If it is published, it is published.

## Checklist for a `java-*` release

1. `backend/pom.xml` version equals the tag's number (`java-1.0.0` → `1.0.0`).
2. `docs/releases/<tag>.md` exists and every command in it is one a user can paste: one `curl` to
   start the stack, one `curl -o <path>` to fetch the export.
3. The commit contains **no behaviour change** — version, workflows, docs and the export fixture
   only. Calculation output must be identical to the previous release; anything else belongs in a
   different commit under a different tag.
4. `git tag -a java-x.y.z -m "..."` and `git push origin java-x.y.z`. Pushing the tag is the publish
   trigger; the branch does not have to be pushed first.
5. Wait for `Release` to go green, then verify what a user actually gets — both architectures, no
   credentials:
   ```bash
   docker logout ghcr.io
   docker manifest inspect ghcr.io/marcelorodrigo/duty-tracker-backend:java-x.y.z | grep architecture
   docker compose -f docker-compose.release.yml up -d   # from a clean checkout of the tag
   curl -fsS --retry 30 --retry-delay 2 --retry-all-errors \
     http://localhost:8080/api/v1/export -o /tmp/export.json
   ```
   The first `release.yml` publish was amd64-only and could not be pulled on Apple Silicon; step 5
   is what catches that class of mistake.
6. `gh release create java-x.y.z --verify-tag --latest=false --title "..." --notes-file docs/releases/<tag>.md`.
   `--latest=false` matters: `releases/latest/download/latest.json` is where the desktop app checks for
   updates, and a `java-*` release must not take that slot from the app's release.

## Checklist for a `v*` app release

1. The secrets the workflow reads are set — `gh secret list` shows `DUTY_TRACKER_SIGNING_KEY` — and the
   private half still matches `app/src/main/updater/public-key.ts`: the workflow fails in seconds
   without the key, and a rotated key is a new trust anchor, not a re-sign (see the last step).
2. `app/package.json` version equals the tag's number (`v1.0.0` → `1.0.0`); the workflow refuses a
   mismatch, because `app.getVersion()` answers from that field and the updater compares it with the
   manifest.
3. `docs/releases/<tag>.md` exists if the notes are written ahead of time; the workflow uses it when
   it is there and GitHub's generated notes otherwise. The body is still editable afterwards, and the
   install command leads the notes (see #511, #513). The body also says how to uninstall: delete
   `~/Applications/Duty Tracker.app`, and delete `~/Library/Application Support/Duty Tracker` only if
   the data should go too (#508).
4. `git tag -a vx.y.z -m "..."` and `git push origin vx.y.z`. The tag is the publish trigger; the
   branch does not have to be pushed first.
5. The workflow runs `pnpm verify`, builds the arm64 `.zip`, checks the ad-hoc signature and the
   `disable-library-validation` entitlement on it and on a `ditto` round trip, signs `latest.json`
   with the `DUTY_TRACKER_SIGNING_KEY` secret, and uploads the zip, `latest.json` and `install.sh` to
   the GitHub Release with `--latest`.
6. Verify what a user actually gets, on a machine that never had the app:
   ```bash
   curl -fsSL https://github.com/marcelorodrigo/duty-tracker/releases/latest/download/install.sh | sh
   ```
   Then create a period, quit, and relaunch: the data is still there, and **Check for Updates** in
   the app menu names the version the tag published.
7. A lost or rotated signing key is a new trust anchor, not a re-sign: the app only trusts the public
   half compiled into it (`app/README.md`, *The self-updater*).

## What the workflow does not do

`release.yml` publishes the two images and nothing else: no GitHub Release, no `latest` tag (the
docker line is frozen, so a floating tag would move users onto a build no release note describes).
Creating the release, and keeping its body in sync with `docs/releases/<tag>.md`, is step 6 plus a
`gh release edit`.

`app-release.yml` is the opposite: the GitHub Release is the delivery mechanism. The app reads
`releases/latest/download/latest.json`, so the release is created by the workflow itself and marked
`latest`. A re-run for an existing tag adds only the assets that are missing and leaves published ones
in place, so it never takes `latest.json`, the zip or `install.sh` offline; an existing draft fails the
job, because publishing it from here would move the `latest` pointer and a re-run of an older tag must
not do that.
