#!/usr/bin/env bash
# Runs every eval, or just one, e.g. evals/evals.sh wrap-cfn-yaml-in-gucdk --model claude-opus-5.5
# Arguments after the optional eval name go to `vally eval`.
# An eval with a judge.yaml is then judged by `vally grade`, which adds advisory verdicts to the run's report.html.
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

# An eval's newest run directory, named by its start time, or nothing if it has none with a results.jsonl
latest_run() {
  local runs=("$1"/results/*/results.jsonl)
  [[ -f ${runs[-1]} ]] && dirname "${runs[-1]}"
  return 0
}

failed=()
for eval_dir in "${eval_dirs[@]}"; do
  name="$(basename "$eval_dir")"
  echo "Running $name"
  before="$(latest_run "$eval_dir")"
  if ! mise exec -- vally eval --eval-spec "$eval_dir/eval.yaml" --output-dir "$eval_dir/results" \
    --reporter-plugin "$root/evals/reporter/index.js" --require-pass --verbose "$@"; then
    failed+=("$name")
  fi

  run_dir="$(latest_run "$eval_dir")"
  if [[ -f "$eval_dir/judge.yaml" && -n $run_dir && $run_dir != "$before" ]]; then
    echo "Judging $name"
    # Without --require-pass, the judge's verdicts don't fail the run, but errors in grading do
    if ! mise exec -- vally grade --eval-spec "$eval_dir/judge.yaml" --run-dir "$run_dir" --output jsonl \
      <"$run_dir/results.jsonl" >"$run_dir/judge.jsonl"; then
      failed+=("$name (judge)")
    fi
    if ! node "$root/evals/reporter/rerender.js" "$run_dir"; then
      failed+=("$name (report)")
    fi
  fi
done

if [[ ${#failed[@]} -gt 0 ]]; then
  echo "Failed: ${failed[*]}" >&2
  exit 1
fi
