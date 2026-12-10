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
CFG="docs/research/prototype-656/cliff.toml"
OUT="docs/research/prototype-656/outputs"
mkdir -p "$OUT"

# --- 1. Generated sections -------------------------------------------------
# Full window since v0.0.1, cut just before the manual 0.0.2 release commit
# (#648 is chore(release): and contributes nothing under #654 anyway).
"$GIT_CLIFF" --config "$CFG" --tag 0.1.0 v0.0.1..52fb3cf 2>/dev/null \
  | awk 'NR==1 && /^$/ {next} {print}' > "$OUT/changelog-v0.0.1-to-0.1.0.md"

# First feat alone (#622): one PR, one minor, 0.0.1 -> 0.1.0.
"$GIT_CLIFF" --config "$CFG" --tag 0.1.0 v0.0.1..3f1f81f 2>/dev/null \
  | awk 'NR==1 && /^$/ {next} {print}' > "$OUT/changelog-slice-first-feat-622.md"

# No releasable PR in range (#620 test + #621 refactor): section is empty.
"$GIT_CLIFF" --config "$CFG" --tag 0.0.3 8f4ef35..807c68b 2>/dev/null \
  | awk 'NR==1 && /^$/ {next} {print}' > "$OUT/changelog-slice-no-release.md"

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
body = f"""# Duty Tracker 0.1.0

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

echo "wrote $OUT/{changelog-*.md,version-at-each-point.md,release-body-v0.1.0.md}"
