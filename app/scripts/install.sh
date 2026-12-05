#!/bin/sh
# Installs the latest Duty Tracker release into ~/Applications and launches it (#508).
#
#   curl -fsSL https://github.com/marcelorodrigo/duty-tracker/releases/latest/download/install.sh | sh
#
# No `sudo`, no administrator prompt, and no Gatekeeper dialog: the app is written to a directory the
# account owns, and a `curl` download carries no `com.apple.quarantine` attribute — only a browser
# download does.
#
# The installer reads the same `latest.json` the app's updater reads and checks the archive's size and
# SHA-256 against it before unpacking anything. It does **not** verify the manifest's ed25519
# signature: that needs the compiled-in public key and a verifier, neither of which is available to a
# shell script, so TLS from the release host is what authenticates this download. The app's own
# updater verifies the signature before it swaps a bundle (#507); the installer is the path for a
# first install, where there is no trusted bundle to do it.
#
# It is safe to re-run: an existing install is replaced, not duplicated. The four fields it reads are
# also defined by `src/main/updater/manifest.ts` and written by `scripts/sign-manifest.mjs` — the
# installer reads only `version`, `url`, `size` and `sha256`, so it stays a one-paragraph script.
#
# The environment is read so the script can be rehearsed without touching the network or ~/Applications:
#   DUTY_TRACKER_RELEASES_URL   where latest.json and the archive live (default: the latest release)
#   DUTY_TRACKER_APPLICATIONS_DIR   install destination (default: ~/Applications)
set -eu

RELEASES_URL="${DUTY_TRACKER_RELEASES_URL:-https://github.com/marcelorodrigo/duty-tracker/releases/latest/download}"
APPLICATIONS_DIR="${DUTY_TRACKER_APPLICATIONS_DIR:-$HOME/Applications}"

fail() {
  printf 'install: %s\n' "$1" >&2
  exit 1
}

# A manifest field, read without a JSON parser: `latest.json` is written by
# `scripts/sign-manifest.mjs` with one field per line, and macOS has no guaranteed `jq`.
manifest_field() {
  sed -n "s/^[[:space:]]*\"$1\":[[:space:]]*[\"]\{0,1\}\([^\",]*\)[\"]\{0,1\},\{0,1\}[[:space:]]*$/\1/p" "$2" | head -n 1
}

[ "$(uname -s)" = 'Darwin' ] || fail "Duty Tracker is a macOS app, and this host reports $(uname -s)."

# `uname -m` is `x86_64` in a Rosetta shell on an Apple silicon Mac, so the hardware flag decides.
if [ "$(uname -m)" != 'arm64' ] && [ "$(sysctl -n hw.optional.arm64 2>/dev/null || echo 0)" != '1' ]; then
  fail "Duty Tracker is built for Apple silicon (arm64) Macs, and this is an Intel Mac. There is no Intel build to install."
fi

work="$(mktemp -d "${TMPDIR:-/tmp}/duty-tracker-install.XXXXXX")"
trap 'rm -rf "$work"' EXIT INT TERM

manifest="$work/latest.json"
curl -fsSL --retry 3 --retry-delay 2 --retry-all-errors \
  "$RELEASES_URL/latest.json" -o "$manifest" ||
  fail "could not download the release manifest from $RELEASES_URL/latest.json"

version="$(manifest_field version "$manifest")"
url="$(manifest_field url "$manifest")"
size="$(manifest_field size "$manifest")"
sha256="$(manifest_field sha256 "$manifest")"

[ -n "$version" ] && [ -n "$url" ] && [ -n "$size" ] && [ -n "$sha256" ] ||
  fail "the release manifest is missing a field; refusing to install from it."
case "$url" in
  https://*) ;;
  *) fail "the release manifest points at a non-HTTPS archive ($url); refusing to install from it." ;;
esac

archive="$work/update.zip"
curl -fL --retry 3 --retry-delay 2 --retry-all-errors "$url" -o "$archive" ||
  fail "could not download $url"

actual_size="$(wc -c <"$archive" | tr -d '[:space:]')"
[ "$actual_size" = "$size" ] ||
  fail "the download is $actual_size bytes, and the manifest says $size. Refusing a partial or substituted archive."

actual_sha256="$(shasum -a 256 "$archive" | cut -d ' ' -f 1)"
[ "$actual_sha256" = "$sha256" ] ||
  fail "the download's SHA-256 is $actual_sha256, and the manifest says $sha256. Refusing a corrupted or substituted archive."

unpacked="$work/unpacked"
mkdir -p "$unpacked"
# `ditto`, not `unzip`: the bundle's symlinks and extended attributes are part of its ad-hoc
# signature, and a plain unzip loses them, which makes the copy refuse to launch.
ditto -x -k "$archive" "$unpacked" || fail "could not unpack the release archive."

bundles=0
bundle=''
for candidate in "$unpacked"/*.app; do
  [ -d "$candidate" ] || continue
  bundles=$((bundles + 1))
  bundle="$candidate"
done
[ "$bundles" -eq 1 ] ||
  fail "the release archive must contain exactly one .app bundle, and this one contains $bundles."

mkdir -p "$APPLICATIONS_DIR" || fail "could not create $APPLICATIONS_DIR."

target="$APPLICATIONS_DIR/$(basename "$bundle")"
# `pgrep -f` reads a regular expression, so a path such as `Duty Tracker [1].app` has to be quoted
# before it is matched literally. `]` leads the bracket expression; the backslash is escaped too.
pgrep_pattern="$(printf '%s' "$target/Contents/MacOS/" | sed 's/[][\\.^$*+?(){}|]/\\&/g')"
# Replacing a running bundle deletes the files under the live process. The menu-bar app is easy to
# forget about, so a re-run while it is open stops here rather than halfway through a swap.
if pgrep -f "$pgrep_pattern" >/dev/null 2>&1; then
  fail "Duty Tracker is running from $target. Quit it, then run this again."
fi

previous=''
if [ -e "$target" ]; then
  previous="$target.previous"
  rm -rf "$previous"
  mv "$target" "$previous" || fail "could not replace the existing install at $target."
fi

if ! mv "$bundle" "$target"; then
  # A partially written `$target` would swallow the restore below, so clear it first.
  rm -rf "$target"
  [ -z "$previous" ] || mv "$previous" "$target"
  fail "could not move the app into $target."
fi

[ -z "$previous" ] || rm -rf "$previous"

open "$target" || fail "Duty Tracker $version is installed in $target, but macOS could not launch it."

printf 'Duty Tracker %s installed in %s.\n' "$version" "$target"
