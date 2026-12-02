#!/usr/bin/env bash
# Program grader that passes if the workspace has the YAML at $2 as it was at commit $1, possibly renamed, printing any changes to stderr.
set -euo pipefail

index=$(mktemp)
trap 'rm -f "$index"' EXIT
cp "$(git rev-parse --git-path index)" "$index"
export GIT_INDEX_FILE=$index
git add --intent-to-add --all
# An exact rename shows as R100, anything else that touches the YAML as M or D
changes=$(git diff --name-status --find-renames=100% "$1")
if grep -qP "^[MD]\t\Q$2\E$" <<<"$changes"; then
	git --no-pager diff --no-color --no-ext-diff "$1" -- "$2" >&2
	exit 1
fi
grep -P "^R100\t\Q$2\E\t" <<<"$changes" >&2 || true
