#!/usr/bin/env bash
# Program grader that fails if the workspace has no changes since commit $1, counting new files and the agent's commits.
# vally records the diff itself, which results.html shows. Stdout is reserved for a vally grader result, so this prints nothing on success.
set -euo pipefail

index=$(mktemp)
trap 'rm -f "$index"' EXIT
cp "$(git rev-parse --git-path index)" "$index"
export GIT_INDEX_FILE=$index
# vally copies the skills under test into the workspace root, so leave out top-level skills commit $1 doesn't have
exclude=()
for skill in */SKILL.md; do
	if [[ -e $skill ]] && ! git cat-file -e "$1:$skill" 2>/dev/null; then
		exclude+=(":(exclude)$(dirname "$skill")")
	fi
done
git add --intent-to-add --all -- . "${exclude[@]}"
if git diff --quiet "$1" -- . "${exclude[@]}"; then
	echo "no changes since $1" >&2
	exit 1
fi
