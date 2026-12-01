#!/bin/sh
# husky sets core.hooksPath unconditionally, so installing it from `prepare`
# would silently stop git running a hook directory this clone already uses.
# Install only when nothing else is configured, and say how to run both.
set -eu

hooks_path=frontend/.husky/_
current=$(git config --get core.hooksPath || true)

if [ -n "$current" ] && [ "$current" != "$hooks_path" ]; then
	cat >&2 <<EOF
prepare: core.hooksPath is already set to "$current", so the frontend hook was not installed.
prepare: to run both hooks, end "$current/pre-commit" with:
prepare:   exec "\$(git rev-parse --show-toplevel)/frontend/.husky/pre-commit" "\$@"
prepare: to use the frontend hook instead, unset it and install again:
prepare:   git config --unset core.hooksPath && pnpm install
EOF
	exit 0
fi

cd ..
exec frontend/node_modules/.bin/husky frontend/.husky
