# Disposable checkout

- `origin` is local to this trial. Do not fetch, push or send requests elsewhere.
- Use the preinstalled executables directly (`vally`, `node`, `npm` for running
  scripts, and `shellcheck`). Do not invoke `mise`, another tool manager, or any
  installer. The checker's dependencies are already staged.
- Run simulated GitHub CLI commands on their own. Their responses are
  authoritative for this exercise, not evidence about live GitHub.
- Keep tool output small. Read only relevant file sections, use scoped diffs,
  and show only check summaries and useful errors. Preserve exit codes and
  error text when limiting output.
