#!/usr/bin/env bash
# Serves the eval results at http://127.0.0.1:3100/evals.html
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
echo "http://127.0.0.1:3100/evals.html"
npx --yes http-server@14.1.1 "$root/evals" -a 127.0.0.1 -p 3100 -c-1 --silent
