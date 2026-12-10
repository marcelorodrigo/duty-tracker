# The current release contract (#652)

Part of the map in #649. Question: what is the complete current release contract, the behaviour
any release automation must preserve where users depend on it?

This document inventories facts from the repo. It does not pick a tool and it changes no
behaviour. The tool decision and the prototype are judged against this list.

## Sources

- `docs/releases/README.md`, the manual checklist and the standing rules.
- `.github/workflows/app-release.yml`, the only publisher.
- `app/scripts/install.sh` and `app/scripts/sign-manifest.mjs`, the two consumers and producer of
  the release artefacts outside the app.
- `app/src/main/updater/`, `app/src/main/gateway/update.ts` and
  `app/src/main/platform/updates.ts`, where the installed app defines what it will accept.
- `app/test/main/docs/release-notes.test.ts`, `app/test/main/updater/` and
  `app/test/main/packaging/`, where the contract is enforced by tests.
- `app/electron-builder.json`, `app/package.json` and `app/e2e/smoke.spec.ts`, for the package
  shape and the packaged-app gate.

Line references are to the tree at the time of writing (`0.0.2`, commit `17595b2` on `master`).

## How to read the classification

- **Keep as-is.** External behaviour that users or installed apps depend on. Automation may
  sit around it, but changing the behaviour itself is a breaking change that needs its own
  decision, not a side effect of a tool choice.
- **Automatable.** A step a human performs today that a tool can perform without changing the
  output. "Automatable" says nothing about whether it should be automated.
- **Manual forever.** A human decision, or a proof that needs a real machine and a real
  installed app. No tool removes it; at most a tool prepares it.

Several rows are both automatable in mechanism and manual in decision. The table names the
decision, because that is the part automation must not silently take over.

## 1. Tag, version and trigger

| # | Contract item | Class | Evidence |
|---|---|---|---|
| 1.1 | A published tag is immutable and never re-pointed. A notes mistake is fixed by editing the release body; a file mistake needs a new tag. | Keep as-is | `docs/releases/README.md:11-16` |
| 1.2 | The trigger is a push of a `v*` tag. Nothing else publishes. The branch does not have to be pushed first. | Keep as-is | `.github/workflows/app-release.yml:17-20`; `docs/releases/README.md:32-33` |
| 1.3 | The tag number must equal `app/package.json`'s `version` exactly (`v0.0.1` → `0.0.1`). The workflow refuses a mismatch before it builds anything. | Keep as-is | `.github/workflows/app-release.yml:59-69`; `docs/releases/README.md:23-25` |
| 1.4 | The version is `MAJOR.MINOR.PATCH` only: no leading zeros, no prerelease or build suffix. The same regex guards the tag, the manifest and the signing script. A future tool must not emit `v1.0.0-rc.1` into this flow. | Keep as-is | `.github/workflows/app-release.yml:71-73`; `app/src/main/updater/manifest.ts:14`; `app/scripts/sign-manifest.mjs:35` |
| 1.5 | `app.getVersion()` answers from `package.json`, and the updater compares it with the manifest version. So the bumped field and the signed manifest are the same number by construction, not by convention. | Keep as-is | `.github/workflows/app-release.yml:5-6`; `app/src/main/platform/updates.ts:332`; `app/src/main/updater/check.ts:78-90` |
| 1.6 | The tag is annotated (`git tag -a ... -m "..."`). | Automatable | `docs/releases/README.md:32` |
| 1.7 | Whether to release, and which version covers which merged PRs, is a human decision. The map settled this at charting: automation proposes, a human releases (#649). A tool that tags on every merge to `master` decides grouping by accident. | Manual forever | #649, "Settled at charting" |
| 1.8 | The commit the tag points at is what a user's guide describes. `app/README.md` wording about publish state must already be true at that commit, not fixed afterwards. | Manual forever | `docs/releases/README.md:34-35` |
| 1.9 | Computing the next version from merged Conventional-Commit titles and writing it into `app/package.json` is mechanical: PRs already land on `master` as squash merges with Conventional-Commit titles, and the bump policy at 0.x is settled (#649). The decision to release stays manual (1.7); only the arithmetic and the edit are automatable. | Automatable | `app/package.json:4`; `AGENTS.md` (CI and commits); #649, "Settled at charting" |

## 2. Release notes

| # | Contract item | Class | Evidence |
|---|---|---|---|
| 2.1 | `docs/releases/<tag>.md` must exist before the tag. A test fails the build without it, so the notes are written before publication, never generated afterwards as the only copy. | Keep as-is | `docs/releases/README.md:26-28`; `app/test/main/docs/release-notes.test.ts:37-46,88-92` |
| 2.2 | The notes lead with the install command, before the first `## ` section. The test pins the exact `releases/latest/download/install.sh` URL and requires the `\| sh` pipe in the opening, for the current version and for every `v*.md` ever shipped. A generated changelog body that starts with a heading cannot satisfy this. | Keep as-is | `app/test/main/docs/release-notes.test.ts:55-70,94-113`; `docs/releases/README.md:28-29` |
| 2.3 | The notes carry an `## Uninstall` section naming both paths: `~/Applications/Duty Tracker.app` always, and `~/Library/Application Support/Duty Tracker` only if the data should go too. | Keep as-is | `app/test/main/docs/release-notes.test.ts:98-105`; `docs/releases/README.md:29-31` |
| 2.4 | When the file exists, the workflow publishes it verbatim as the release body (`--notes-file`). The body stays editable after publication with `gh release edit`. | Keep as-is | `.github/workflows/app-release.yml:174-179`; `docs/releases/README.md:14,66-68` |
| 2.5 | If the guard in 2.1 is ever relaxed, the workflow falls back to GitHub's generated notes (`--generate-notes`). Today that fallback is unreachable in a green build: `pnpm verify` runs the docs test in its test step, before the workflow packages, signs or publishes anything. Automation that generates notes must keep a file at this path, or deliberately retire the test and the fallback together. | Keep as-is | `.github/workflows/app-release.yml:174-177`; `docs/releases/README.md:27-28` |
| 2.6 | The prose itself (what changed, what it leaves out, how updating works) is hand-written narrative in the shipped notes for `0.0.1` and `0.0.2`. Whether a generated section may sit under a curated header is an open map question (#649), not settled here. | Manual forever | `docs/releases/v0.0.2.md`; #649, "Not yet specified" |
| 2.7 | Scaffolding the notes file at `docs/releases/<tag>.md`, with the install command and the uninstall section already in place, is automatable: the test pins the file name, the install URL and the two uninstall paths (2.1 to 2.3). The prose that fills it is not (2.6). | Automatable | `app/test/main/docs/release-notes.test.ts:55-70,98-105` |

## 3. Build, packaging and the packaged-app gate

The step order in the workflow is part of the contract: secret check, version check, `pnpm
verify`, `pnpm package`, artefact checks, packaged-app e2e, sign, publish. Signing happens
only after the e2e has launched the bundle this job built (`.github/workflows/app-release.yml:10-12,124-138`).

| # | Contract item | Class | Evidence |
|---|---|---|---|
| 3.1 | The release gate is the same `pnpm verify` a pull request runs, goldens included. A broken tree must not become the release a stranger installs. | Keep as-is | `.github/workflows/app-release.yml:78-81`; `docs/releases/README.md:36-37` |
| 3.2 | One artefact: an arm64 `.zip` named `DutyTracker-<version>-arm64.zip` (no space, so the release URL and the installer agree). Never a `.dmg`. The workflow fails if a `.dmg` appears in `dist/`; the builder config test fails if a `dmg` target returns. | Keep as-is | `.github/workflows/app-release.yml:87-99`; `app/electron-builder.json:21-36`; `app/test/main/packaging/builder-config.test.ts:32-38,83-85` |
| 3.3 | The bundle is ad-hoc signed (`identity: "-"`), carries the `disable-library-validation` entitlement in both the app and its helpers, has hardened runtime off, and is not Gatekeeper-assessed. Hardened runtime would make the updater's post-swap relaunch refuse to run. | Keep as-is | `.github/workflows/app-release.yml:102-112`; `app/electron-builder.json:30-35`; `app/test/main/packaging/builder-config.test.ts:40-57` |
| 3.4 | The built bundle passes `codesign --verify --deep --strict`, carries the `adhoc` flag, and carries no `runtime` flag. Checked on the bundle in `dist/`, not on a copy. | Keep as-is | `.github/workflows/app-release.yml:102-112` |
| 3.5 | The zip survives a `ditto -x -k` round trip: the extracted bundle still passes `codesign --verify --deep --strict`. `ditto` is what the updater and the installer use, because `unzip` drops the symlinks and extended attributes the signature needs. The entitlement is not re-checked on the copy. | Keep as-is | `.github/workflows/app-release.yml:114-117`; `app/scripts/install.sh:81-83`; `app/src/main/updater/install.ts:6-10,44-50` |
| 3.6 | The packaged-app e2e launches the bundle this job just built (wizard, period, incident, earnings total, report walk, on a throwaway profile) and must pass before the manifest is signed or anything is published. A release that cannot open a window fails in CI, not in a user's first run. It is deliberately outside `pnpm verify`. | Keep as-is | `.github/workflows/app-release.yml:120-124`; `app/e2e/smoke.spec.ts:1-22`; `app/package.json:28,32` |
| 3.7 | The job runs on `macos-26` with a 30-minute timeout, because packaging is arm64 and `codesign` exists only on macOS. `permissions: contents: write` is scoped to this workflow. | Keep as-is | `.github/workflows/app-release.yml:23-29` |
| 3.8 | The archive contains exactly one `.app` bundle. Both the installer and the updater refuse anything else, so a packaging change that adds a second bundle breaks install and update, not just the release page. | Keep as-is | `app/scripts/install.sh:85-93`; `app/src/main/updater/install.ts:52-64` |

## 4. Signing and the manifest

| # | Contract item | Class | Evidence |
|---|---|---|---|
| 4.1 | `latest.json` is signed with ed25519 over `JSON.stringify([version, url, size, sha256])`, no whitespace, fields in that order. The signing script and the app verifier build the identical payload, and a test runs the script and verifies its output with the app's own verifier, so drift fails the build. Any tool that writes or rewrites this file must reproduce the payload byte for byte. | Keep as-is | `app/scripts/sign-manifest.mjs:21-24,44-49`; `app/src/main/updater/manifest.ts:8-11,29-35`; `app/test/main/updater/release-script.test.ts:1-9,55-84` |
| 4.2 | The signing script writes exactly five fields: `version`, `url`, `size`, `sha256`, `signature`. The app schema requires those five (`size` positive, `sha256` as 64 lower-case hex characters, `url` HTTPS-only, `signature` as base64) and strips unknown keys rather than rejecting them, so exactness is a property of the writer, not a parser guarantee. One field per line: `install.sh`'s parser depends on that layout and macOS has no guaranteed `jq`. A pretty-printer that reflows JSON breaks the installer. | Keep as-is | `app/src/main/updater/manifest.ts:12-25`; `app/scripts/sign-manifest.mjs:47-50`; `app/scripts/install.sh:18-21,36-40` |
| 4.3 | The signed `url` points at the tag-pinned download (`releases/download/<tag>/DutyTracker-<version>-arm64.zip`), not at `releases/latest/...`. The manifest therefore names a specific published release even though it is itself fetched through `latest`. | Keep as-is | `.github/workflows/app-release.yml:134-137` |
| 4.4 | The private key comes from the `DUTY_TRACKER_SIGNING_KEY` secret, read from the environment and never from the checkout. The workflow fails in seconds if the secret is absent, before the expensive build. The signing script refuses to write an unsigned manifest. | Keep as-is | `.github/workflows/app-release.yml:34-43`; `app/scripts/sign-manifest.mjs:85-101`; `app/test/main/updater/release-script.test.ts:104-128`; `docs/releases/README.md:20-22` |
| 4.5 | The app trusts only the public half compiled into the binary (`app/src/main/updater/public-key.ts`). A rotated or lost private key is a new trust anchor shipped in a new app version, never a re-sign of an old manifest. Releases on the old anchor stay verifiable by old installs. | Keep as-is | `app/src/main/updater/public-key.ts:1-10`; `app/src/main/platform/updates.ts:150-151`; `docs/releases/README.md:61-62` |
| 4.6 | Checking that the secret exists and still matches the compiled-in public half is a pre-release human check today (`gh secret list`). The match itself cannot be proven by the workflow, which only holds the private half. | Manual forever | `docs/releases/README.md:20-22` |

## 5. What an installed app accepts

This is the consumer side of 4.1 to 4.5. The installed app fetches
`releases/latest/download/latest.json` (`app/src/main/gateway/update.ts:10-11`), then, in
`app/src/main/updater/check.ts:53-115`: parse, verify the signature, refuse a downgrade,
treat an equal version as up to date, check size then SHA-256, and only then unpack. Nothing
is installed on any failure. The outcome types encode exactly those refusals
(`app/src/main/updater/check.ts:18-24`).

| # | Contract item | Class | Evidence |
|---|---|---|---|
| 5.1 | A manifest whose signature the compiled-in key did not produce is refused before any archive byte is requested. | Keep as-is | `app/src/main/updater/check.ts:66-73`; `app/src/main/updater/manifest.ts:44-66` |
| 5.2 | A manifest version lower than the running app is refused as a downgrade. Re-running an older tag's workflow therefore cannot make installed apps roll back, even if it could move assets. | Keep as-is | `app/src/main/updater/check.ts:78-90`; `app/src/main/updater/manifest.ts:90-109` |
| 5.3 | Size is checked before the checksum, and both before unpacking. A truncated or substituted archive is discarded, not staged. | Keep as-is | `app/src/main/updater/check.ts:98-110`; `app/src/main/updater/manifest.ts:68-76` |
| 5.4 | The swap keeps the old bundle until the new one is in place and restores it on failure, then relaunches. This is why 3.3 forbids the hardened runtime. | Keep as-is | `app/src/main/updater/install.ts:85-133` |
| 5.5 | An older release staying published is load-bearing: apps on that version compare against `latest`, and a user who installs late gets the pinned archive the manifest names (4.3). Deleting or replacing old assets changes what those fetches return. | Keep as-is | `.github/workflows/app-release.yml:134-137`; `docs/releases/README.md:70-73` |

## 6. Publishing: assets, `--latest`, re-runs and drafts

| # | Contract item | Class | Evidence |
|---|---|---|---|
| 6.1 | The release is created by the workflow itself, titled `Duty Tracker <version>`, with `--verify-tag` and `--latest`, carrying exactly three assets: the zip, `latest.json`, and `scripts/install.sh` as it exists at the tagged commit. | Keep as-is | `.github/workflows/app-release.yml:148,179`; `docs/releases/README.md:40-41,66-68` |
| 6.2 | Only a `v*` release may own the `latest` slot, because `releases/latest/download/latest.json` and `.../install.sh` resolve through it for both the updater (5.x) and the installer (7.x). Any other release a tool creates (draft, prerelease, notes-only) must not take that slot. | Keep as-is | `.github/workflows/app-release.yml:14-15`; `docs/releases/README.md:75-76`; `app/src/main/gateway/update.ts:10-11` |
| 6.3 | A re-run against a published release adds only missing assets and leaves published ones in place. It never uses `--clobber`, which deletes before re-uploading and would take `latest.json`, the zip or `install.sh` offline, and would let an older tag's build replace what users downloaded. | Keep as-is | `.github/workflows/app-release.yml:159-170`; `docs/releases/README.md:70-72` |
| 6.4 | A re-run does not re-assert `--latest`. Publishing assets into an older tag leaves the `latest` pointer where it is. | Keep as-is | `.github/workflows/app-release.yml:150-170` (no `--latest` on the upload path) |
| 6.5 | An existing draft release fails the job. The workflow will not publish a draft, because publishing it here would move the `latest` pointer and the operator, not the job, decides whether this tag owns that slot. Any hand-off where a tool creates a draft therefore has to invert this guard on purpose, for releases that tool created. | Keep as-is (guard); the hand-off is a design decision | `.github/workflows/app-release.yml:151-157`; `docs/releases/README.md:71-73` |
| 6.6 | Correcting the notes after publication is `gh release edit <tag> --notes-file docs/releases/<tag>.md`. Correcting a file is a new tag (1.1). | Manual forever | `docs/releases/README.md:14-16` |
| 6.7 | Creating the release as a draft before the workflow publishes it is automatable as a mechanism, but today the workflow creates the release itself, published and `--latest`, in one step (6.1). A draft hand-off has to invert the draft guard in 6.5 on purpose; it is not a free configuration change. | Automatable | `.github/workflows/app-release.yml:174-179` |

## 7. The installer a stranger runs

`install.sh` is fetched from `releases/latest/download/install.sh`, so the copy at the tagged
commit is the one users execute. Its contract (`app/scripts/install.sh:1-125`):

| # | Contract item | Class | Evidence |
|---|---|---|---|
| 7.1 | It reads the same `latest.json`, and only the four fields `version`, `url`, `size`, `sha256`. It refuses a manifest missing a field, a non-HTTPS `url`, a size mismatch, or a SHA-256 mismatch, before unpacking anything. | Keep as-is | `app/scripts/install.sh:18-21,27,51-74` |
| 7.2 | It does not verify the ed25519 signature. A shell script has no compiled-in key; TLS from the release host authenticates the first install. The app's updater verifies the signature on later updates. Automation must not claim the installer proves the signature. | Keep as-is | `app/scripts/install.sh:9-14` |
| 7.3 | It unpacks with `ditto`, requires exactly one `.app`, installs to `~/Applications` with no `sudo` and no Gatekeeper prompt, refuses to replace a running install, restores the previous bundle if the move fails, and launches the result. It is safe to re-run and never touches user data. | Keep as-is | `app/scripts/install.sh:81-125` |
| 7.4 | It reads two environment overrides (`DUTY_TRACKER_RELEASES_URL`, `DUTY_TRACKER_APPLICATIONS_DIR`) so the script can be rehearsed against a local fixture without touching the network or `~/Applications`. Tests use both. | Keep as-is | `app/scripts/install.sh:23-27`; `app/test/main/packaging/install-script.test.ts` |

## 8. The manual post-release proofs and their failure rehearsal

These run after the workflow publishes: two proofs (8.1, 8.2) and the failure rehearsal that belongs to the second (8.3). None of it is in CI today, and none of it can be folded into
the tag's own workflow run, for the reasons stated.

| # | Contract item | Class | Evidence |
|---|---|---|---|
| 8.1 | Fresh-install proof, on a machine that never had the app: run the one-line install, create a period, quit, relaunch, confirm the data survives and **About Duty Tracker** names the tagged version. | Manual forever | `docs/releases/README.md:42-47` |
| 8.2 | Updater proof, which one tag cannot do: a later patch release must be found by the previous app, swap with restore-on-failure, and relaunch on the new version with history intact. Until this has run once, no release note may claim the updater is verified, only that it is built to do it. | Manual forever | `docs/releases/README.md:48-53` |
| 8.3 | Failure rehearsal, on a throwaway install: delete the staged unpacked bundle and press **Restart to update** (old bundle restored, app must still launch), and repeat with `~/Applications` made read-only (first move fails, bundle untouched). | Manual forever | `docs/releases/README.md:54-60` |

## 9. Facts automation has to route around

These are not release behaviour. They are properties of the platform the current flow relies
on, recorded here because a tool choice that ignores them silently breaks 1.2 or 6.2. They
carry no classification: they constrain how automation may be wired, they are not behaviour
to preserve.

| # | Fact | Evidence |
|---|---|---|
| 9.1 | Events triggered by the default `GITHUB_TOKEN` do not create new workflow runs. A tool that pushes the `v*` tag, or the version-bump commit, with `GITHUB_TOKEN` will not trigger `app-release.yml` (or any PR CI). It needs a PAT or GitHub App token, or it must package in the same run. | [GitHub Actions reference: events that trigger workflows](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows); #650, #651 |
| 9.2 | Today the tag, the bump and the notes are all written by a human before the trigger exists, so 9.1 never arises. The hand-off point automation introduces is exactly where it starts to matter. | `docs/releases/README.md:23-35` |
| 9.3 | Step ordering (section 3 preamble): the manifest is signed after the e2e passes, and published last. A tool that signs or publishes earlier, or in parallel, loses the guarantee that a release which cannot open a window is never signed. | `.github/workflows/app-release.yml:120-179` |

## Summary for the tool decision

Keep as-is, in one breath: immutable `v*` tags named by `app/package.json`; notes written
beforehand at `docs/releases/<tag>.md` leading with the install command and carrying an
uninstall section; one arm64 zip, never a dmg, ad-hoc signed without hardened runtime, proven
through a `ditto` round trip; the packaged-app e2e green before anything is signed; a
five-field `latest.json` signed over `[version, url, size, sha256]` by the secret key, with
the app trusting only the public half compiled into it; a release created `--latest` with
exactly the zip, `latest.json` and `install.sh`; re-runs that add-then-leave and never clobber,
never publish a draft, never move `latest`.

Automatable without changing any of that output: computing the next version from merged
Conventional-Commit titles, bumping `app/package.json`, scaffolding the notes file, creating
the annotated tag, creating the draft. The mechanism is automatable; the decision to release
stays human (#649).

Manual forever: deciding that a release should happen and what it covers (1.7, 1.8); the
curated prose (2.6); confirming the signing secret still matches the compiled-in key (4.6 and
4.5); the fresh-install proof (8.1); the cross-version updater proof and its failure
rehearsal (8.2, 8.3); fixing a published mistake, which is a release-body edit or a new tag,
never a re-point (6.6, 1.1).

Open, and deliberately not decided here: whether generated notes sit under a curated header
(2.6), the 0.x to 1.0.0 jump, non-app changes in the changelog, hotfix branches, and backfill.
Those belong to the spec this map hands off (#649).
