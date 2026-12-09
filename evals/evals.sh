#!/usr/bin/env bash
# Runs every eval with vally, then judges each run whose eval has a judge.yaml.
# Usage: evals/evals.sh [eval] [vally eval options], e.g. evals/evals.sh wrap-cfn-yaml-in-gucdk --model claude-opus-5.5
set -euo pipefail

evals_root="$(dirname "$0")"
eval_dirs=()
for spec in "$evals_root"/*/eval.yaml; do
  eval_dirs+=("${spec%eval.yaml}")
done
if [[ $# -gt 0 && $1 != -* ]]; then
  eval_dirs=("$evals_root/$1/")
  shift
fi

export COPILOT_GITHUB_TOKEN="${COPILOT_GITHUB_TOKEN:-$(gh auth token)}"

status=0
for eval_dir in "${eval_dirs[@]}"; do
  results_dir="$evals_root/results/$(basename "${eval_dir%/}")"
  # 1. Run the eval. Each run gets a new directory under results/, named by its start time
  mise exec -- vally eval --eval-spec "${eval_dir}eval.yaml" --output-dir "$results_dir" \
    --require-pass --verbose "$@" || status=1

  # 2. Judge the newest run against the reference diffs, even if some trials failed
  if [[ -f "${eval_dir}judge.yaml" ]]; then
    run_dirs=("$results_dir"/*/)
    run_dir="${run_dirs[-1]}"
    if [[ ! -d "$run_dir" ]]; then
      printf 'No run found in %s\n' "$results_dir" >&2
      exit 1
    fi
    mise exec -- vally grade --eval-spec "${eval_dir}judge.yaml" --run-dir "$run_dir" --output jsonl \
      <"${run_dir}results.jsonl" >"${run_dir}judge.jsonl" || status=1
  fi
done

exit "$status"
