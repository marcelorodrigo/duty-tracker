#!/usr/bin/env bash
# Publishes the assets `app-release.yml` built: either creates the release
# (manual-tag path), publishes release-please's draft for this tag, or adds
# missing assets to an already-published release without touching its bytes.
# Extracted from the workflow so the decision logic is exercised by
# test-publish-release.sh (run in Workflows CI) instead of only asserted in YAML (#661).
#
# Env: TAG (e.g. v0.1.0), VERSION (e.g. 0.1.0), GH_TOKEN. Runs from the app
# working directory, like the workflow step that calls it.
set -eu

assets=(
  "dist/DutyTracker-$VERSION-arm64.zip"
  dist/latest.json
  scripts/install.sh
)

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

assert_exact_assets() {
  # A draft is published whole or not at all (#652 item 6.1: exactly three
  # assets). Anything extra the draft already carries fails the job rather
  # than shipping under `latest`.
  local expected actual
  expected="$(for asset in "${assets[@]}"; do basename "$asset"; done | sort)"
  actual="$(gh release view "$TAG" --json assets --jq '.assets[].name' | sort)"
  if [ "$actual" != "$expected" ]; then
    echo "::error::draft $TAG does not carry exactly the three expected assets after upload (found: $(echo "$actual" | tr '\n' ' ')). Refusing to publish it."
    exit 1
  fi
}

if gh release view "$TAG" > /dev/null 2>&1; then
  read -r is_draft draft_tag < <(gh release view "$TAG" --json isDraft,tagName --jq '"\(.isDraft) \(.tagName)"')
  if [ "$is_draft" = 'true' ]; then
    # The draft hand-off (#661): release-please created this tag's draft and this
    # run is its publisher, so this tag's draft is published here, as the final
    # step. The draft's creator is not checked: release-please runs on the maintainer's token
    # (#659), so its drafts and a maintainer's manual draft for this tag are indistinguishable —
    # and either is the operator's release to publish. A draft belonging to another tag is stale — a re-run of an older tag
    # must never move the `latest` pointer by publishing it (#652 item 6.5).
    if [ "$draft_tag" != "$TAG" ]; then
      echo "::error::a draft release for $draft_tag exists, not $TAG. This job will not publish it, because doing so would move the 'latest' pointer."
      exit 1
    fi
    while read -r other_draft; do
      if [ -n "$other_draft" ] && [ "$other_draft" != "$TAG" ]; then
        echo "::error::a stale draft release for $other_draft exists alongside $TAG. Publish it (or delete it) and re-run; this job will not publish across tags."
        exit 1
      fi
    done < <(gh release list --draft --json tagName --jq '.[].tagName')
    upload_missing
    assert_exact_assets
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
  notes="--generate-notes"
  if [ -f "../docs/releases/$TAG.md" ]; then
    notes="--notes-file ../docs/releases/$TAG.md"
  fi
  # shellcheck disable=SC2086 # the notes argument is one flag pair or none
  gh release create "$TAG" --verify-tag --latest --title "Duty Tracker $VERSION" $notes "${assets[@]}"
fi
