#!/usr/bin/env bash
# Program grader that passes if the workspace has changed, since commit $1, a file matching each of the git glob pathspecs after it (`**/` matches any directories), printing those missing to stderr.
set -euo pipefail

base=$1
shift
index=$(mktemp)
trap 'rm -f "$index"' EXIT
cp "$(git rev-parse --git-path index)" "$index"
export GIT_INDEX_FILE=$index
git add --intent-to-add --all

missing=0
for pattern in "$@"; do
	if [[ -z $(git diff --name-only --diff-filter=d "$base" -- ":(glob)$pattern") ]]; then
		echo "missing: $pattern" >&2
		missing=1
	fi
done
exit $missing
