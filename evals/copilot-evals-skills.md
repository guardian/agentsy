# GitHub Copilot Evals skills

A summary of the six skills in the GitHub Copilot Evals plugin (`eval`, version 0.31.2, preview), when to use each, and a suggested lifecycle for using them together.

Each skill maps to an `/eval` slash command, and Copilot also picks them up from plain requests such as "run the wrap-cfn eval". They all work on vally `.eval.yaml` definitions and the project's `.vally.yaml`.

## At a glance

| Skill | Command | Purpose | Changes files? | Runs models? |
| --- | --- | --- | --- | --- |
| setup | `/eval setup`, `/eval setup ci` | Configure `.vally.yaml` (eval paths, suites, tag filters) and optionally a CI workflow | Yes: `.vally.yaml`, `.github/workflows/*.yml` | No |
| create | `/eval create` | Write a new eval for a skill, agent, tool or instruction file, based on its real source | Yes: new `.eval.yaml` and fixtures | No |
| review | `/eval review` | Critique an eval definition, or explain a saved run or comparison | No, strictly read-only | No |
| run | `/eval run` | Execute a complete saved eval, unchanged | Writes run results only | Yes, after approval |
| improve | `/eval improve` | Save a revised copy of an eval, or hillclimb a skill, agent or MCP server against an eval | Yes: new candidate eval, or the asset under test | Only for hillclimbing, after approval |
| compare | `/eval compare` | Compare two saved runs, a skill with and without, or two versions of a skill | Not for saved-run comparisons | Only for skill comparisons, after approval for each arm |

## The skills

### setup

**Use it when** you start using evals in a repository, add a new eval folder, want named suites (for example `smoke` or `regression`), or want evals to run in GitHub Actions.

- Inspects the existing `.vally.yaml`, proposes only the requested changes to `paths` or `suites`, then saves. Existing settings are preserved.
- `/eval setup ci` adds or updates a single-suite workflow using `github/evals-action@v0`. You choose the trigger (manual, pull requests or both) and whether to upload transcripts.
- Optional. Every other skill works without it.
- Doesn't install runtimes, create eval cases or run anything.

### create

**Use it when** a skill, agent, tool, MCP server or instruction file has no eval, or you want a new eval to cover a separate behaviour.

- Reads the real asset and any repository instructions first, then proposes a numbered list of cases: realistic positives, near-misses and input variations.
- Saves a new `.eval.yaml` and inert fixtures without overwriting anything, then lints them.
- Doesn't edit the asset under test or run the eval.

### review

**Use it when** you want a second opinion on an eval definition, need to understand why a run passed or failed, or want to explain a saved comparison.

- **Definition:** checks the cases against real sources, whether outcomes are independently observable, whether valid alternative solutions would fail, and gaps in coverage.
- **Saved run:** separates setup, provider and grader faults from genuine behavioural failures, as a per-case table.
- **Comparison:** explains a saved comparison receipt only.
- Reports in two sections, **Found** and **Improve**. It's read-only: no edits, regrading or new runs.

### run

**Use it when** you want to execute a complete, saved eval exactly as written, for a baseline, a regression check or a rerun after a change.

- Presents a run summary first: number of evals, cases and trials, models, and the risks (spend isn't capped, and the workspace isn't an OS or network sandbox). Every run, including reruns, needs fresh approval.
- Reports the actual status, `runId` and counts. A zero exit code isn't the same as a pass, and cancelled or partial runs stay incomplete.
- Won't retry automatically, switch models or credentials, or get round a refused run with another runner.

### improve

**Use it when** a review has found a problem with an eval, or a skill, agent or MCP server is failing cases and you want to fix it in measured steps.

It has two modes:

- **Revising evals:** states one hypothesis (the defect or gap), then saves a distinct candidate eval alongside the original. It never weakens graders, and it can work on one eval, a subset or all of them, reporting a status per file.
- **Hillclimbing an asset:** runs the baseline, diagnoses failures, makes one focused edit to the asset with the eval unchanged, reruns, compares the two runs, then asks whether to keep or revert the edit before any further step.

### compare

**Use it when** you need evidence that a change helped, rather than a single run's impression.

- **Saved runs:** compares two existing runs, side by side (`descriptive`) or matched on one changing axis (`strict`). This is read-only.
- **With and without a skill:** runs the same scenario with and without a project skill in isolated workspaces. Preview first with `previewOnly`.
- **Skill versions:** compares a committed Git baseline (`HEAD` by default) against your working-tree edits, without stashing or reverting.
- Skill comparisons need separate approval for each arm. Results don't claim statistical significance.

## The Evals Canvas

The Canvas is a side panel for the same workflows: browse project files, draft and edit evals, check and save them, run or stop them, read saved results, compare runs (**Saved runs**, **With and without skill** and **Skill versions** tabs), adjust project and CI settings, and send failing cases to Copilot with **Fix with Copilot**. It's optional. Every skill also works in the conversation.

How to open it:

- **Copilot CLI and GitHub Copilot App:** `/eval canvas`, or `/eval canvas "<saved eval path>"` to open one eval.
- **VS Code:** the command `GitHub Copilot Evals: Open Canvas`, or `#compareEvals` for the Compare view.
- **After a save:** Create and Improve offer **View saved eval in Canvas**, and Create can offer **Open Evals Canvas** to review drafts before saving.

### Where it's available

| Environment | Canvas | Notes |
| --- | --- | --- |
| GitHub Copilot App | Yes | Full support |
| Copilot CLI, interactive session | Yes, if the host supports canvases | The plugin's Copilot extension must load. The CLI 1.0.120 docs describe extensions as experimental |
| VS Code (desktop, trusted workspace) | Yes | Through the Evals extension |
| Standalone MCP hosts (`evals_*` tools only) | No | MCP has tools, not UI panels |
| Non-interactive runs (`copilot -p`, GitHub Actions with `evals-action`) | No | No one to show a panel to; results go to files and reports |
| Remote sessions | Limited | Canvas features bound to a local project are refused |
| Hosts where policy disables canvases | No | Falls back to the conversation |
| Sandboxes that block local network listening | No | Treated the same as a policy block |

### Why it isn't available everywhere

- **It's a host UI feature, not part of the eval engine.** The plugin registers the Canvas through the Copilot extension SDK. It opens only if the host says it supports canvases or provides a built-in `open_canvas` tool; an `open_canvas` tool from an MCP server doesn't count. Hosts without a UI surface, such as standalone MCP servers, CI and `-p` mode, get the tools and skills only.
- **It's a local web app.** The Canvas serves its interface from a small HTTP server on `127.0.0.1`. If a sandbox stops the extension listening on loopback (`EPERM` or `EACCES`), the plugin treats the Canvas as blocked.
- **Hosts and enterprises can switch it off.** When the host refuses to open it, the plugin logs "Evals Canvas is disabled by host or enterprise policy (reason: policy_blocked)" and continues in the conversation.
- **It works on a local, trusted project.** The Canvas reads and writes eval drafts, results and runner settings in the project folder and checks folder trust before doing so. In a remote session the host reports no local working directory, so project-bound actions such as opening a saved result are refused.
- **Its pickers and confirmations use native host forms.** Hosts without form support can't drive the Canvas action picker or run confirmations.

When the Canvas can't open, the plugin says so (for example, "Canvas is unavailable in this host. Use /eval for the action picker.") and the same work continues in the conversation.

## Suggested lifecycle

```mermaid
flowchart TD
    setup["setup<br/>(once, optional)"] --> create
    create --> reviewDef["review<br/>(definition)"]
    reviewDef --> runBase["run<br/>(baseline)"]
    runBase --> reviewRes["review<br/>(results)"]
    reviewRes --> fault{"What is at fault?"}
    fault -- "the eval" --> improveEval["improve<br/>(revise eval)"]
    improveEval --> reviewDef
    fault -- "the asset" --> improveAsset["improve (hillclimb asset)<br/>or edit it yourself"]
    improveAsset --> rerun["run<br/>(after change)"]
    rerun --> compare["compare<br/>(before vs after)"]
    compare --> decide{"Keep or revert?"}
    decide -- "revert" --> improveAsset
    decide -- "keep" --> commit["commit"]
    commit --> ongoing["ongoing:<br/>CI suite and scheduled review"]
    ongoing -. "regression or new behaviour" .-> reviewRes
```

1. **Set up (once).** Run `/eval setup` to record where evals live and to define suites. Add `/eval setup ci` when you want a smoke suite on pull requests.
2. **Create.** Write an eval for each skill or agent that matters, using `/eval create`. Keep cases outcome-focused, so different valid approaches still pass.
3. **Review the definition** before spending credits. A definition review is cheap and catches checks that would wrongly fail valid solutions or wrongly pass bad ones.
4. **Run a baseline** with `/eval run`, using several trials per case so you can see variance.
5. **Review the results.** Decide whether failures come from the eval (bad grader, missing fixture, ambiguous prompt) or from the asset under test.
6. **Improve the right thing.**
   - If the eval is at fault, use `/eval improve` on the eval and keep the original for comparison.
   - If the asset is at fault, use `/eval improve` on the skill, agent or MCP server, or edit it yourself, keeping the eval unchanged.
7. **Rerun and compare.** Run again, then use `/eval compare` on the before and after runs (or `skill-versions` for uncommitted skill edits) before claiming an improvement.
8. **Keep or revert, then commit** the asset or eval change together with the evidence you want to keep.
9. **Keep it healthy.** Let CI run the suite on pull requests. The plugin also ships three automations: a weekly review of evals and saved results (Mondays 09:00), a manual smoke run, and a manual comparison of the latest two runs.

## Notes for this repository

- Copilot Evals saves its own runs under `.copilot/evals/results/`, which is ignored apart from its own `.gitignore`. Runs made with `evals/evals.sh` go to each eval's `results/` folder instead.
- Copilot Evals only lets an eval set environment variables named `EVAL_*`, `FIXTURE_*` or `TEST_*`. `wrap-cfn-yaml-in-gucdk` sets `CDK_CONTEXT_JSON`, so `/eval run` refuses it. Run it with `evals/evals.sh wrap-cfn-yaml-in-gucdk` instead, or rework the eval.
- Both routes use vally with an output directory, so both produce `report.html` from `evals/reporters/html-report.mjs`, including each trial's system prompt.
