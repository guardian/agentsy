#!/usr/bin/env bash
# Keeps local repos of the stimuli's starting commits: vally checks out git worktrees from a local repo. evals/evals.sh runs this before vally, which has no hooks.
set -euo pipefail

# Outside this repo, as worktrees' .git files point at it, so the agent can't stumble on the skill
clone=~/.cache/skill-evals/repos/flexible-restorer
link="$(dirname "$0")/../.repos/flexible-restorer"

# Fetch only the parent of a2c51bc8, whose diff is fixtures/flexible-restorer/reference.diff, so the real migration isn't reachable
git init --quiet "$clone"
git -C "$clone" fetch --quiet --no-tags https://github.com/guardian/flexible-restorer.git adca2a25887bfd74723458a536958857774d37b7

mkdir -p "$(dirname "$link")"
ln -sfn "$clone" "$link"

# guardian/workflow-frontend@af0f8551 added the YAML it wraps, so the task starts from its parent plus that YAML
base=c66728e0e5c3c6bbd2a57735170194f2e0b52d01
clone=~/.cache/skill-evals/repos/workflow-frontend
git init --quiet "$clone"
git -C "$clone" fetch --quiet --no-tags https://github.com/guardian/workflow-frontend.git $base
ln -sfn "$clone" "$(dirname "$0")/../.repos/workflow-frontend"
export GIT_INDEX_FILE="$clone/.git/start-index"
git -C "$clone" read-tree $base
yaml=$(git -C "$clone" hash-object -w --stdin < "$(dirname "$0")/../fixtures/workflow-frontend/workflow-frontend.cfn.yaml")
git -C "$clone" update-index --add --cacheinfo "100644,$yaml,cloudformation/workflow-frontend.cfn.yaml"
# Fixed author and dates, so the commit is the one eval.yaml pins
start=$(GIT_AUTHOR_NAME=eval GIT_AUTHOR_EMAIL=eval@example.com GIT_AUTHOR_DATE='@0 +0000' \
	GIT_COMMITTER_NAME=eval GIT_COMMITTER_EMAIL=eval@example.com GIT_COMMITTER_DATE='@0 +0000' \
	git -C "$clone" commit-tree "$(git -C "$clone" write-tree)" -p $base -m "Add the CloudFormation template")
rm "$GIT_INDEX_FILE"
# Keeps the commit from being garbage collected
git -C "$clone" update-ref refs/eval/start "$start"
echo "workflow-frontend starts from $start"
