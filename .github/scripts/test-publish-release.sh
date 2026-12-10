#!/usr/bin/env bash
# Exercises publish-release.sh against a stateful stubbed `gh` (#661 acceptance:
# the draft-acceptance/stale-draft distinction is exercised logic, not asserted
# prose). Workflows CI runs this on every workflow/script change.
# Run from the repo root: .github/scripts/test-publish-release.sh
set -u

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
PUBLISH="$ROOT/.github/scripts/publish-release.sh"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
mkdir -p "$WORK/bin" "$WORK/app/dist" "$WORK/app/scripts" "$WORK/docs/releases"
touch "$WORK/app/dist/DutyTracker-0.1.0-arm64.zip" "$WORK/app/dist/latest.json" "$WORK/app/scripts/install.sh"

cat > "$WORK/bin/gh" <<'STUB'
#!/usr/bin/env bash
# Stub gh. Behaviour driven by env pinning (see run_case): STUB_EXISTS,
# STUB_IS_DRAFT, STUB_TAGNAME, STUB_DRAFT_TAGS. Asset state lives in $GH_STATE
# (one asset name per line) and uploads append to it, like the real API.
case "$1 $2" in
  "release view")
    [ "${STUB_EXISTS:-true}" = 'true' ] || exit 1
    if [ "${4:-}" = '--json' ]; then
      case "$5" in
        isDraft,tagName) echo "${STUB_IS_DRAFT:-false} ${STUB_TAGNAME:-$TAG}" ;;
        assets)          cat "$GH_STATE" ;;
      esac
    fi
    ;;
  "release list")
    printf '%s\n' ${STUB_DRAFT_TAGS:-} | grep -v '^$' || true
    ;;
  "release upload")
    echo "$*" >> "$GH_LOG"
    basename "$4" >> "$GH_STATE"
    ;;
  "release edit"|"release create")
    echo "$*" >> "$GH_LOG"
    ;;
  *) echo "stub gh: unhandled: $*" >&2; exit 2 ;;
esac
STUB
chmod +x "$WORK/bin/gh"

FAILURES=0
INITIAL_ASSETS=''
run_case() {
  local name="$1" expect_status="$2"; shift 2
  printf '%s' "$INITIAL_ASSETS" > "$WORK/state-assets"
  INITIAL_ASSETS=''
  (cd "$WORK/app" && GH_LOG="$WORK/log" GH_STATE="$WORK/state-assets" TAG=v0.1.0 VERSION=0.1.0 \
    PATH="$WORK/bin:$PATH" env STUB_EXISTS=true STUB_IS_DRAFT=false STUB_TAGNAME=v0.1.0 \
    STUB_DRAFT_TAGS=v0.1.0 "$@" bash "$PUBLISH") > "$WORK/out" 2>&1
  local status=$?
  if [ "$expect_status" = 'ok' ]; then
    if [ "$status" -ne 0 ]; then echo "FAIL $name: exit $status"; cat "$WORK/out"; FAILURES=$((FAILURES + 1)); return; fi
  elif [ "$status" -eq 0 ]; then
    echo "FAIL $name: expected failure, exit 0"; cat "$WORK/out"; FAILURES=$((FAILURES + 1)); return
  fi
  echo "ok $name (exit $status)"
}
check_log() {
  local name="$1" needle="$2"
  if grep -qF -- "$needle" "$WORK/log" 2>/dev/null; then
    echo "ok $name: log has $needle"
  else
    echo "FAIL $name: log missing $needle"; cat "$WORK/log" 2>/dev/null; FAILURES=$((FAILURES + 1))
  fi
}
check_no_log() {
  local name="$1" needle="$2"
  if grep -qF -- "$needle" "$WORK/log" 2>/dev/null; then
    echo "FAIL $name: log unexpectedly has $needle"; FAILURES=$((FAILURES + 1))
  else
    echo "ok $name: log lacks $needle"
  fi
}
reset_log() { : > "$WORK/log"; }

# Case 1: no release yet (manual-tag path), no curated notes -> create as latest.
reset_log
run_case 'create' ok STUB_EXISTS=false
check_log 'create' 'release create v0.1.0 --verify-tag --latest --title Duty Tracker 0.1.0'
check_log 'create' '--generate-notes'
check_log 'create' 'dist/DutyTracker-0.1.0-arm64.zip dist/latest.json scripts/install.sh'
check_no_log 'create' 'release edit'

# Case 1b: curated notes file present -> create uses it verbatim.
reset_log
printf 'notes\n' > "$WORK/docs/releases/v0.1.0.md"
run_case 'create-notes' ok STUB_EXISTS=false
check_log 'create-notes' '--notes-file ../docs/releases/v0.1.0.md'
rm -f "$WORK/docs/releases/v0.1.0.md"

# Case 2: release-please draft for this tag -> upload all, publish as latest.
reset_log
run_case 'draft-this-tag' ok STUB_IS_DRAFT=true
check_log 'draft-this-tag' 'release upload v0.1.0 dist/DutyTracker-0.1.0-arm64.zip'
check_log 'draft-this-tag' 'release upload v0.1.0 dist/latest.json'
check_log 'draft-this-tag' 'release upload v0.1.0 scripts/install.sh'
check_log 'draft-this-tag' 'release edit v0.1.0 --draft=false --latest --title Duty Tracker 0.1.0'
check_no_log 'draft-this-tag' 'release create'

# Case 3: stale draft for another tag alongside this one -> fail, mutate nothing.
reset_log
run_case 'stale-draft' fail STUB_IS_DRAFT=true STUB_DRAFT_TAGS="$(printf 'v0.1.0\nv0.0.3')"
if [ -s "$WORK/log" ]; then echo 'FAIL stale-draft: mutated state'; cat "$WORK/log"; FAILURES=$((FAILURES + 1)); else echo 'ok stale-draft: no mutation'; fi

# Case 4: published release, one asset present -> upload only the missing, never publish.
reset_log
INITIAL_ASSETS='latest.json'
run_case 'rerun-published' ok
check_log 'rerun-published' 'release upload v0.1.0 dist/DutyTracker-0.1.0-arm64.zip'
check_log 'rerun-published' 'release upload v0.1.0 scripts/install.sh'
check_no_log 'rerun-published' 'release upload v0.1.0 dist/latest.json'
check_no_log 'rerun-published' 'release edit'
check_no_log 'rerun-published' 'release create'

# Case 5: draft already carrying a stray asset -> fail before publishing.
reset_log
INITIAL_ASSETS='stray.zip'
run_case 'draft-stray-asset' fail STUB_IS_DRAFT=true
check_no_log 'draft-stray-asset' 'release edit'

if [ "$FAILURES" -ne 0 ]; then echo "$FAILURES failure(s)"; exit 1; fi
echo 'all publish-release cases pass'
