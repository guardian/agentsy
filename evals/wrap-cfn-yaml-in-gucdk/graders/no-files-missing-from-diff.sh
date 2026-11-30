#!/usr/bin/env bash
# Program grader that passes if the repo at $1 has changed, since commit $2, a file matching each of the git glob pathspecs after it (`**/` matches any directories), printing those missing.
set -euo pipefail

cd "$WAZA_WORKSPACE_DIR/$1"
base=$2
shift 2
index=$(mktemp)
trap 'rm -f "$index"' EXIT
cp "$(git rev-parse --git-path index)" "$index"
export GIT_INDEX_FILE=$index
git add --intent-to-add --all

missing=0
for pattern in "$@"; do
	if [[ -z $(git diff --name-only --diff-filter=d "$base" -- ":(glob)$pattern") ]]; then
		echo "missing: $pattern"
		missing=1
	fi
done
exit $missing
