#!/usr/bin/env bash
# Program grader that prints the repo at $1's changes since commit $2, counting new files and the agent's commits, and fails if there are none; results.html shows it.
set -euo pipefail

cd "$WAZA_WORKSPACE_DIR/$1"
index=$(mktemp)
trap 'rm -f "$index"' EXIT
cp "$(git rev-parse --git-path index)" "$index"
GIT_INDEX_FILE=$index git add --intent-to-add --all
diff=$(GIT_INDEX_FILE=$index git --no-pager diff --no-color --no-ext-diff "$2")
if [[ -z $diff ]]; then
	echo "no changes since $2" >&2
	exit 1
fi
printf '%s\n' "$diff"
