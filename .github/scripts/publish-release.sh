#!/usr/bin/env bash
# Publishes the assets `app-release.yml` built: either creates the release
# (manual-tag path), publishes release-please's draft for this tag, or adds
# missing assets to an already-published release without touching its bytes.
# Extracted from the workflow so the decision logic is exercised by
# test-publish-release.sh instead of only asserted in YAML (#661).
#
# Env: TAG (e.g. v0.1.0), VERSION (e.g. 0.1.0), GH_TOKEN. Optional:
# NOTES_DIR (default ../docs/releases, relative to the app working dir),
# ASSETS (space-separated paths; default the three updater assets).
set -eu

assets=(
  "dist/DutyTracker-$VERSION-arm64.zip"
  dist/latest.json
  scripts/install.sh
)
if [ -n "${ASSETS:-}" ]; then
  read -r -a assets <<< "$ASSETS"
fi

upload_missing() {
  local published asset name
  published="$(mktemp)"
  gh release view "$TAG" --json assets --jq '.assets[].name' > "$published"
  for asset in "${assets[@]}"; do
    name="$(basename "$asset")"
    if grep -qxF "$name" "$published"; then
      echo "$name is already published with $TAG; leaving it as-is."
    else
      gh release upload "$TAG" "$asset"
    fi
  done
  rm -f "$published"
}

if gh release view "$TAG" > /dev/null 2>&1; then
  if [ "$(gh release view "$TAG" --json isDraft --jq .isDraft)" = 'true' ]; then
    # The draft hand-off (#661): release-please created this tag's draft and this
    # run is its publisher, so this tag's draft is published here, as the final
    # step. A draft whose tagName is not this run's tag is stale — a re-run of an
    # older tag must never move the `latest` pointer — and still fails the job.
    if [ "$(gh release view "$TAG" --json tagName --jq .tagName)" != "$TAG" ]; then
      echo "::error::a draft release for a different tag exists. This job will not publish it, because doing so would move the 'latest' pointer."
      exit 1
    fi
    upload_missing
    gh release edit "$TAG" --draft=false --latest --title "Duty Tracker $VERSION"
  else
    # A published release keeps its bytes on a re-run: a missing asset is added, an
    # existing one is left alone. `--clobber` deletes the asset before re-uploading
    # it, which would take `latest.json`, the zip and `install.sh` offline if the
    # upload failed, and would let an older tag's build replace what users already
    # downloaded (#652 items 6.3-6.4).
    upload_missing
  fi
else
  notes_dir="${NOTES_DIR:-../docs/releases}"
  notes="--generate-notes"
  if [ -f "$notes_dir/$TAG.md" ]; then
    notes="--notes-file $notes_dir/$TAG.md"
  fi
  # shellcheck disable=SC2086 # the notes argument is one flag pair or none
  gh release create "$TAG" --verify-tag --latest --title "Duty Tracker $VERSION" $notes "${assets[@]}"
fi
