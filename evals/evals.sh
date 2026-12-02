#!/usr/bin/env bash
# Runs every eval, or just one, e.g. evals/evals.sh wrap-cfn-yaml-in-gucdk --model claude-opus-5.5
# Arguments after the optional eval name go to `waza run`.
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

# An empty Copilot home, so personal skills and instructions don't leak into runs, and without
# the GitHub MCP server, which would let the agent read the real implementation
export COPILOT_HOME="$root/.copilot-home"
rm -rf "$COPILOT_HOME"
mkdir -p "$COPILOT_HOME"
echo '{"disabledMcpServers":["github-mcp-server"]}' >"$COPILOT_HOME/settings.json"
COPILOT_GITHUB_TOKEN="$(gh auth token)"
export COPILOT_GITHUB_TOKEN

failed=()
for eval_dir in "${eval_dirs[@]}"; do
  name="$(basename "$eval_dir")"
  echo "Running $name"
  # A subshell, so one eval's agent.env doesn't leak into the next
  if ! (
    # Environment variables the eval's agent needs
    if [[ -f "$eval_dir/agent.env" ]]; then
      set -a
      # shellcheck source=/dev/null
      source "$eval_dir/agent.env"
      set +a
    fi

    # The eval's relative paths resolve from the working directory
    cd "$eval_dir" || exit
    mise exec -- waza run eval.yaml -v --output-dir results "$@"
  ); then
    failed+=("$name")
  fi
done

if [[ ${#failed[@]} -gt 0 ]]; then
  echo "Failed: ${failed[*]}" >&2
  exit 1
fi
