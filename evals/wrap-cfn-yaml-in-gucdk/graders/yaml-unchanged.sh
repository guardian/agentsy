#!/usr/bin/env bash
# Program grader that passes if the repo at $1 has the YAML at $3 as it was at commit $2, possibly renamed, printing any changes.
set -euo pipefail

cd "$WAZA_WORKSPACE_DIR/$1"
index=$(mktemp)
trap 'rm -f "$index"' EXIT
cp "$(git rev-parse --git-path index)" "$index"
export GIT_INDEX_FILE=$index
git add --intent-to-add --all
# An exact rename shows as R100, anything else that touches the YAML as M or D
changes=$(git diff --name-status --find-renames=100% "$2")
if grep -qP "^[MD]\t\Q$3\E$" <<<"$changes"; then
	git --no-pager diff --no-color --no-ext-diff "$2" -- "$3"
	exit 1
fi
grep -P "^R100\t\Q$3\E\t" <<<"$changes" || true
