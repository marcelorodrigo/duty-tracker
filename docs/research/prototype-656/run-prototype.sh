#!/usr/bin/env bash
# PROTOTYPE (#656) — throwaway. Regenerates outputs/ from real history.
# Requires git-cliff 2.14.2 on PATH (or $GIT_CLIFF): the cliff.toml template
# piggybacks on that version's embedded conventional group names.
#   curl -fsSL https://github.com/orhun/git-cliff/releases/download/v2.14.2/git-cliff-2.14.2-aarch64-apple-darwin.tar.gz | tar -xz
#   PATH="$PWD/git-cliff-2.14.2:$PATH" docs/research/prototype-656/run-prototype.sh
set -euo pipefail

GIT_CLIFF="${GIT_CLIFF:-git-cliff}"
ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
cd "$ROOT"
CFG="$ROOT/docs/research/prototype-656/cliff.toml"
OUT="docs/research/prototype-656/outputs"
mkdir -p "$OUT"

# --- 1. Generated sections -------------------------------------------------
# Full window since v0.0.1, cut just before the manual 0.0.2 release commit
# (#648 is chore(release): and contributes nothing under #654 anyway).
# The heading version is DERIVED from --bump, not hardcoded (review fix):
FULL_TAG="$("$GIT_CLIFF" --config "$CFG" --bump --tag-pattern 'v[0-9]*' \
  v0.0.1..52fb3cf 2>/dev/null | grep -o '## \[v[0-9.]*\]' | head -1 \
  | sed 's/## \[v\(.*\)\]/\1/' || true)"
: "${FULL_TAG:=derived-failed}"
"$GIT_CLIFF" --config "$CFG" --tag "$FULL_TAG" v0.0.1..52fb3cf 2>/dev/null \
  | awk 'NR==1 && /^$/ {next} {print}' > "$OUT/changelog-v0.0.1-to-0.1.0.md"

# First feat alone (#622): one PR, one minor, 0.0.1 -> 0.1.0.
"$GIT_CLIFF" --config "$CFG" --tag "$FULL_TAG" v0.0.1..3f1f81f 2>/dev/null \
  | awk 'NR==1 && /^$/ {next} {print}' > "$OUT/changelog-slice-first-feat-622.md"

# No releasable PR in range (#620 test + #621 refactor): section is empty.
# No version is forced: under #654 there is no release to head.
"$GIT_CLIFF" --config "$CFG" --tag "no release" 8f4ef35..807c68b 2>/dev/null \
  | awk 'NR==1 && /^$/ {next} {print}' > "$OUT/changelog-slice-no-release.md"

# Destination artefacts a real preparation would write (#652 item 1.9, #655):
# the same section bytes at the head of CHANGELOG.md, and the version bump.
{
  echo "# Changelog"
  echo
  cat "$OUT/changelog-v0.0.1-to-0.1.0.md"
} > "$OUT/CHANGELOG.md"
CUR="$(grep -m1 '"version"' app/package.json | sed 's/.*"version": *"\([^"]*\)".*/\1/')"
{
  echo "# app/package.json bump a preparation would commit (prototype #656)"
  echo
  echo '```diff'
  echo "-  \"version\": \"$CUR\","
  echo "+  \"version\": \"$FULL_TAG\","
  echo '```'
} > "$OUT/package-json-bump.md"

# --- 2. Version at each point ----------------------------------------------
# Replay every merge since v0.0.1. Column 3: git-cliff --bump from v0.0.1.
# Column 4: the #654 policy applied to the same range (highest increment
# wins; none => no release). #654 column is computed from subjects+bodies
# here because --bump was found not to implement it (see research doc).
{
  echo "# Version at each point since v0.0.1 (prototype #656)"
  echo
  echo "Hypothetical: a release cut at each commit, version derived from the"
  echo "range v0.0.1..<commit>. Real tags are untouched; v0.0.2 was manual."
  echo
  echo "| Commit | Merge (subject) | git-cliff --bump | #654 policy |"
  echo "|---|---|---|---|"
  for c in $(git rev-list --reverse v0.0.1..52fb3cf); do
    short="$(git log -1 --format=%h "$c")"
    subject="$(git log -1 --format=%s "$c" | sed 's/|/\\|/g')"
    bump="$("$GIT_CLIFF" --config "$CFG" --bump --tag-pattern 'v[0-9]*' \
      "v0.0.1..$c" 2>/dev/null | grep -o '## \[v[0-9.]*\]' | head -1 \
      | sed 's/## \[v\(.*\)\]/\1/' || true)"
    policy="$(python3 - "$c" <<'PY'
import re, subprocess, sys
c = sys.argv[1]
log = subprocess.run(["git","log","--format=%s%n%b%x1e","v0.0.1.."+c],
                     capture_output=True, text=True).stdout
inc = 0  # 0 none, 1 patch, 2 minor (0.x: breaking also minor)
for chunk in log.split("\x1e"):
    lines = [l for l in chunk.strip().splitlines()]
    if not lines: continue
    m = re.match(r"^([a-z]+)(?:\(([^)]*)\))?(!)?:", lines[0])
    if not m: continue
    typ, scope, bang = m.groups()
    if scope not in (None, "app"): continue
    breaking = bang or any(l.startswith("BREAKING CHANGE") for l in lines)
    if breaking: inc = max(inc, 2)
    elif typ == "feat": inc = max(inc, 2)
    elif typ in ("fix","perf","revert"): inc = max(inc, 1)
print({0:"— no release",1:"0.0.2 (patch)",2:"0.1.0 (minor)"}[inc])
PY
)"
    echo "| $short | $subject | ${bump:-—} | $policy |"
  done
} > "$OUT/version-at-each-point.md"

# --- 3. GitHub Release body prototype ---------------------------------------
# Curated wrapper per #655: static skeleton + TODO curated blocks + the
# generated section between markers, byte-identical to the CHANGELOG section.
python3 - <<'PY'
from pathlib import Path
section = Path("docs/research/prototype-656/outputs/changelog-v0.0.1-to-0.1.0.md").read_text().rstrip() + "\n"
import re
ver = re.search(r"## \[(.+)\]", section).group(1)
body = f"""# Duty Tracker {ver}

<!-- PROTOTYPE (#656): what app-release.yml would publish as the GitHub
     Release body if preparation had gone through git-cliff. Curated blocks
     are TODO placeholders; only the generated section is real output. -->

TODO curated intro: one paragraph on what this release is, in the voice of
v0.0.2's opening. The install command closes the opening, before any `##`:

```bash
curl -fsSL https://github.com/marcelorodrigo/duty-tracker/releases/latest/download/install.sh | sh
```

## What you get

TODO curated highlights (human-written; the tool cannot write these).

## What this release leaves out

TODO curated omissions and why.

## Updating

TODO curated updating guidance. Standing honesty rule applies: until the
cross-version updater proof has run, no release note may claim the updater
is verified (docs/releases/README.md step 7).

<!-- BEGIN GENERATED CHANGELOG -->
{section}<!-- END GENERATED CHANGELOG -->

## Uninstall

Quit the app, delete it, and decide whether the history goes with it:

```bash
rm -rf ~/Applications/Duty\\ Tracker.app
rm -rf ~/Library/Application\\ Support/Duty\\ Tracker   # optional: this deletes the data
```

## Limits to know before you install

- **Apple silicon macOS only.** No Intel build.
- The updater is built to update in place and is not yet verified against a
  published release. <!-- template-owned standing sentence (#655) -->

## Links

- TODO curated links (previous notes, plans)
"""
Path("docs/research/prototype-656/outputs/release-body-v0.1.0.md").write_text(body)
PY

# --- 4. Synthetic policy cells ----------------------------------------------
# Cells absent from real history (no fix(app):, no breaking title in the
# window). Each gets a one-commit scratch repo on tag v0.0.2; the artefact
# records git-cliff --bump AND the rendered section, so finding 1 in the
# research doc is verifiable output, not prose.
SYN="$(mktemp -d)"
trap 'rm -rf "$SYN"' EXIT
{
  echo "# Synthetic policy cells (prototype #656)"
  echo
  echo "One commit on top of v0.0.2 in a scratch repo, git-cliff 2.14.2."
  echo
} > "$OUT/synthetic-cells.md"
git -C "$SYN" init -q -b master
git -C "$SYN" config user.email t@t
git -C "$SYN" config user.name T
echo seed > "$SYN/a"
git -C "$SYN" add a
git -C "$SYN" commit -qm "chore(release): 0.0.2"
git -C "$SYN" tag -a v0.0.2 -m v0.0.2
run_cell() {
  local title="$1"; shift
  echo "x" >> "$SYN/a"
  git -C "$SYN" add a
  git -C "$SYN" commit -qm "$title" "$@"
  local bump rendered
  bump="$(cd "$SYN" && "$GIT_CLIFF" --config "$CFG" --bump --tag-pattern 'v[0-9]*' v0.0.2..HEAD 2>/dev/null | grep -o '## \[v[0-9.]*\]' | head -1 || true)"
  rendered="$(cd "$SYN" && "$GIT_CLIFF" --config "$CFG" --tag probe v0.0.2..HEAD 2>/dev/null | awk 'NR==1 && /^$/ {next} {print}' | grep -v '^## \[' | sed 's/^/    /' || true)"
  {
    echo "## \`$title\`"
    echo
    echo "- git-cliff --bump: \`$bump\`"
    echo "- rendered section (heading stripped):"
    echo '```'
    echo "${rendered:-    (empty)}"
    echo '```'
    echo
  } >> "$OUT/synthetic-cells.md"
  git -C "$SYN" reset -q --hard v0.0.2
}
run_cell "fix(ci): sonar format"
run_cell "feat(app)!: breaking feat"
run_cell "refactor(app)!: breaking refactor"
run_cell "refactor(app): rework the store" -m "Body." -m "BREAKING CHANGE: the store file moved."
run_cell "fix(app): a fix"
run_cell "feat(ci): scoped feat"
run_cell "docs: unscoped docs"

echo "wrote $OUT/{changelog-*.md,CHANGELOG.md,package-json-bump.md,version-at-each-point.md,release-body-v0.1.0.md,synthetic-cells.md}"
