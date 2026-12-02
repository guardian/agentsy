#!/usr/bin/env bash
# Runs every eval, or just one, e.g. evals/evals.sh wrap-cfn-yaml-in-gucdk --model claude-opus-5.5
# Arguments after the optional eval name go to `vally eval`.
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"

if [[ $# -gt 0 && $1 != -* ]]; then
  if [[ ! -f "$root/evals/$1/eval.yaml" ]]; then
    echo "No eval at evals/$1" >&2
    exit 1
  fi
  eval_dirs=("$root/evals/$1")
  shift
else
  eval_dirs=()
  for eval_yaml in "$root"/evals/*/eval.yaml; do
    eval_dirs+=("$(dirname "$eval_yaml")")
  done
fi

# vally isolates the agent's Copilot home and disables the GitHub MCP server itself, but needs a token
if [[ -z ${COPILOT_GITHUB_TOKEN:-} ]]; then
  COPILOT_GITHUB_TOKEN="$(gh auth token)"
  export COPILOT_GITHUB_TOKEN
fi

failed=()
for eval_dir in "${eval_dirs[@]}"; do
  name="$(basename "$eval_dir")"
  echo "Running $name"
  # vally has no hooks, so an eval's setup, such as fetching repos, is in its hooks/*.sh
  for hook in "$eval_dir"/hooks/*.sh; do
    [[ -e $hook ]] || continue
    bash "$hook" || { failed+=("$name"); continue 2; }
  done
  # EVAL_DIR lets graders' commands, which run in the agent's workspace, find their scripts
  if ! mise exec -- vally eval --eval-spec "$eval_dir/eval.yaml" --output-dir "$eval_dir/results" \
    --param EVAL_DIR="$eval_dir" --require-pass --verbose "$@"; then
    failed+=("$name")
  fi
done

if [[ ${#failed[@]} -gt 0 ]]; then
  echo "Failed: ${failed[*]}" >&2
  exit 1
fi
