#!/usr/bin/env bash
# Exercises publish-release.sh against a stubbed `gh` (#661 acceptance: the
# draft-acceptance/stale-draft distinction is exercised logic, not asserted prose).
# Run from the repo root: .github/scripts/test-publish-release.sh
set -u

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
PUBLISH="$ROOT/.github/scripts/publish-release.sh"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
mkdir -p "$WORK/bin" "$WORK/dist" "$WORK/scripts" "$WORK/notes"
touch "$WORK/dist/DutyTracker-0.1.0-arm64.zip" "$WORK/dist/latest.json" "$WORK/scripts/install.sh"

cat > "$WORK/bin/gh" <<'STUB'
#!/usr/bin/env bash
# Stub gh driven by env: STUB_EXISTS, STUB_IS_DRAFT, STUB_TAGNAME, STUB_ASSETS,
# GH_LOG (file receiving one line per mutating call).
case "$1 $2" in
  "release view")
    [ "${STUB_EXISTS:-true}" = 'true' ] || exit 1
    if [ "${4:-}" = '--json' ]; then
      case "$5" in
        isDraft) echo "${STUB_IS_DRAFT:-false}" ;;
        tagName) echo "${STUB_TAGNAME:-$TAG}" ;;
        assets)  printf '%s\n' ${STUB_ASSETS:-} ;;
      esac
    fi
    ;;
  "release upload"|"release edit"|"release create")
    echo "$*" >> "$GH_LOG"
    ;;
  *) echo "stub gh: unhandled: $*" >&2; exit 2 ;;
esac
STUB
chmod +x "$WORK/bin/gh"

FAILURES=0
run_case() {
  local name="$1" expect_status="$2"; shift 2
  (cd "$WORK" && GH_LOG="$WORK/log" TAG=v0.1.0 VERSION=0.1.0 NOTES_DIR="$WORK/notes" \
    PATH="$WORK/bin:$PATH" env "$@" bash "$PUBLISH") > "$WORK/out" 2>&1
  local status=$?
  if [ "$expect_status" = 'ok' ]; then
    if [ "$status" -ne 0 ]; then echo "FAIL $name: exit $status"; cat "$WORK/out"; FAILURES=$((FAILURES + 1)); return; fi
  elif [ "$status" -eq 0 ]; then
    echo "FAIL $name: expected failure, exit 0"; FAILURES=$((FAILURES + 1)); return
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

# Case 1: no release yet (manual-tag path) -> create as latest.
reset_log
run_case 'create' ok STUB_EXISTS=false
check_log 'create' 'release create v0.1.0 --verify-tag --latest --title Duty Tracker 0.1.0'
check_log 'create' '--generate-notes'
check_log 'create' 'dist/DutyTracker-0.1.0-arm64.zip dist/latest.json scripts/install.sh'
check_no_log 'create' 'release edit'

# Case 2: release-please draft for this tag -> upload all, publish as latest.
reset_log
run_case 'draft-this-tag' ok STUB_EXISTS=true STUB_IS_DRAFT=true STUB_TAGNAME=v0.1.0
check_log 'draft-this-tag' 'release upload v0.1.0 dist/DutyTracker-0.1.0-arm64.zip'
check_log 'draft-this-tag' 'release upload v0.1.0 dist/latest.json'
check_log 'draft-this-tag' 'release upload v0.1.0 scripts/install.sh'
check_log 'draft-this-tag' 'release edit v0.1.0 --draft=false --latest --title Duty Tracker 0.1.0'
check_no_log 'draft-this-tag' 'release create'

# Case 3: stale draft (tagName differs) -> fail, mutate nothing.
reset_log
run_case 'stale-draft' fail STUB_EXISTS=true STUB_IS_DRAFT=true STUB_TAGNAME=v0.0.3
if [ -s "$WORK/log" ]; then echo 'FAIL stale-draft: mutated state'; cat "$WORK/log"; FAILURES=$((FAILURES + 1)); else echo 'ok stale-draft: no mutation'; fi

# Case 4: published release, one asset present -> upload only the missing, never publish.
reset_log
run_case 'rerun-published' ok STUB_EXISTS=true STUB_IS_DRAFT=false STUB_ASSETS=latest.json
check_log 'rerun-published' 'release upload v0.1.0 dist/DutyTracker-0.1.0-arm64.zip'
check_log 'rerun-published' 'release upload v0.1.0 scripts/install.sh'
check_no_log 'rerun-published' 'latest.json'
check_no_log 'rerun-published' 'release edit'
check_no_log 'rerun-published' 'release create'

if [ "$FAILURES" -ne 0 ]; then echo "$FAILURES failure(s)"; exit 1; fi
echo 'all publish-release cases pass'
