# Using vally standalone

An overview of the [vally](https://microsoft.github.io/vally) CLI and a suggested lifecycle for using it directly, without the GitHub Copilot Evals plugin described in [copilot-evals.md](copilot-evals.md). See the [glossary](#glossary) for definitions and [README.md](../evals/README.md) for a worked example.

The examples use [wrap-cfn-yaml-in-gucdk](../evals/wrap-cfn-yaml-in-gucdk/eval.yaml), the eval in this repository with both an `eval.yaml` and a `judge.yaml`. vally is pinned in [mise.toml](../mise.toml), so every command runs through `mise exec -- vally`.

## Prerequisites

### What to install

| Dependency | Notes |
| --- | --- |
| [mise](https://mise.jdx.dev) | Run `mise trust && mise install` in the repository root. It installs Node from [.tool-versions](../.tool-versions) and vally from [mise.toml](../mise.toml) |
| [GitHub CLI](https://cli.github.com) | Sign in with `gh auth login` as an account with Copilot. `../evals/evals.sh` sets `COPILOT_GITHUB_TOKEN` from `gh auth token` unless it's already set |
| jq | Optional, for the query in [Feeding the results back](#feeding-the-results-back) |

You don't need the Copilot CLI or the Copilot Evals plugin. vally drives its agents through `@github/copilot-sdk`, which it installs along with its own Copilot runtime. Check the set-up with `mise exec -- vally --version`.

### In a Copilot CLI session

No plugin or configuration is needed: Copilot runs vally through its shell like any other command.

1. Start `copilot` in the repository root, from a shell where `mise` is on the `PATH` and `gh` is signed in.
2. Ask Copilot to run an eval, for example "run `evals/evals.sh wrap-cfn-yaml-in-gucdk` in the background". A run can take up to its `timeout` per trial, so ask for it to run in the background, or run it in another terminal yourself.
3. Ask Copilot to read the run, for example "summarise the judge's findings in the newest run of wrap-cfn-yaml-in-gucdk".

The agents vally starts are separate from your session, so they don't see its context, and their credits are charged to the account behind `COPILOT_GITHUB_TOKEN`. If the session's shell is sandboxed, it needs network access to GitHub and the Copilot API.

### In a VS Code Copilot Chat session

1. Open the repository, and make sure `mise` is on the `PATH` in VS Code's integrated terminal, for example by [activating mise](https://mise.jdx.dev/getting-started.html) in your shell's start-up file.
2. Use Copilot Chat in agent mode, which can run terminal commands, and ask it to run or read an eval as in the Copilot CLI steps. Alternatively, run `evals/evals.sh` from the repository root and point Chat at the run's directory.
3. Open a run's `report.html` in a browser, or run `mise exec -- vally serve evals/results/<eval>` and open `http://127.0.0.1:3200`.

## Glossary

An eval defines one or more stimuli. A run executes one or more trials per stimulus so you can see whether the agent succeeds consistently.

| Term | Meaning |
| --- | --- |
| Eval | A repeatable test of an agent's behaviour. Its spec (`eval.yaml`) defines the stimuli, defaults and graders. |
| Asset | The component under test, such as a skill, agent, tool or instruction file. For example, the `wrap-cfn-yaml-in-gucdk` skill is the asset, and `eval.yaml` defines how to test it. |
| Stimulus (test case) | One task for the agent, such as wrapping the `flexible-restorer` template. It includes a prompt, workspace setup and the graders for that task. |
| Agent environment | The starting conditions for a stimulus: the prompt, repository and starting commit, skills, fixtures and any setup commands. A fixture is an input prepared for the task, such as a file the agent needs. |
| Trial | One attempt at one stimulus in a fresh workspace. Repeating a trial with the same setup can produce a different result. |
| Run | One execution of an eval, collecting its trials and their results in a timestamped directory. The `--runs` option sets the number of trials per stimulus, not the number of result directories. |
| Trajectory | The record of what happened during a trial, including messages, tool calls, final output and metrics such as token use. |
| Workspace diff | The changes the agent made relative to its workspace just after setup. This is evidence of what the agent did, not the reference answer. |
| Golden patch | A known-good solution recorded as a diff (`golden_patch`). It provides a reference for a judge or an oracle check, not the only acceptable solution. |
| Grader | A check that assigns a score or a pass/fail verdict based on evidence such as a trial's output or workspace diff. A deterministic grader applies a fixed rule, such as a regex, without calling a model. |
| LLM judge | A grader that asks a language model to assess quality against a rubric. In this repository, `judge.yaml` scores saved trials separately from the pass/fail verdict in `eval.yaml`. |
| Rubric | The criteria and scoring guidance the judge uses. A threshold is the minimum score required to pass. |
| Oracle | A check of the graders themselves: `vally oracle` applies the golden patch and grades the result without running the agent. |
| Baseline and treatment | The reference run and the run with a proposed change, respectively. For example, compare the same eval before and after editing a skill. |

## At a glance

| Command | Purpose | Runs an agent? | Calls a model? |
| --- | --- | --- | --- |
| [`vally init`](https://microsoft.github.io/vally/reference/cli/init/) | Scaffold a starter `eval.yaml` | No | No |
| [`vally lint`](https://microsoft.github.io/vally/reference/cli/lint/) | Static checks of skills and eval specs | No | No |
| [`vally oracle`](https://microsoft.github.io/vally/reference/cli/oracle/) | Apply a stimulus's `golden_patch` and grade it, to prove the graders accept a correct answer | No | Only for LLM graders |
| [`vally eval`](https://microsoft.github.io/vally/reference/cli/eval/) | Run each stimulus's trials against the agent, then grade them | Yes | Yes |
| [`vally grade`](https://microsoft.github.io/vally/reference/cli/grade/) | Grade saved trajectories again, possibly with a different spec | No | Only for LLM graders |
| [`vally compare`](https://microsoft.github.io/vally/reference/cli/compare/) | Compare a treatment run with a baseline run | No | Yes, a comparison judge |
| [`vally experiment run`](https://microsoft.github.io/vally/reference/cli/experiment/) | Run controlled variants of an eval, for example with and without a skill | Yes | Yes |
| [`vally serve`](https://microsoft.github.io/vally/reference/cli/serve/) | Browse results in a local analytics server | No | No |

## The files

| File | Role |
| --- | --- |
| [.vally.yaml](../evals/.vally.yaml) | Project configuration: where evals and results live, and plugins such as the [HTML reporter](../evals/reporters/html-report.mjs) |
| `<eval>/eval.yaml` | The eval: defaults (model, runs, timeout), the agent's environment (skills, git clone, files, commands), stimuli and their deterministic graders. Its graders alone decide whether a trial passes |
| `<eval>/judge.yaml` | An optional second spec, with stimuli of the same names, holding an LLM judge (`prompt` grader) with a rubric that compares each trial's diff with the golden patch |
| `<eval>/fixtures/<stimulus>/reference.diff` | The golden patch: the real commit a person made for the task |
| `evals/results/<eval>/<timestamp>/` | One run: `results.jsonl`, `judge.jsonl`, `diffs/`, `eval-results.md`, `report.html`, `otel-spans.jsonl` and session logs |

## Suggested lifecycle

```mermaid
flowchart TD
    author["Author<br/>eval.yaml, judge.yaml, fixtures"] --> lint["vally lint"]
    lint --> oracle["vally oracle<br/>(graders accept the golden patch?)"]
    oracle -- "no" --> author
    oracle -- "yes" --> run["vally eval<br/>(baseline run)"]
    run --> judge["vally grade<br/>with judge.yaml"]
    judge --> inspect["Inspect<br/>eval-results.md, report.html,<br/>judge.jsonl, diffs/"]
    inspect --> fault{"What is at fault?"}
    fault -- "a grader or the rubric" --> fixGrader["Fix eval.yaml or judge.yaml"]
    fixGrader --> regrade["vally grade<br/>(same run, no new trials)"]
    regrade --> inspect
    fault -- "the skill" --> fixSkill["Edit SKILL.md"]
    fixSkill --> rerun["vally eval + vally grade<br/>(treatment run)"]
    rerun --> compare["Compare with the baseline"]
    compare --> decide{"Better?"}
    decide -- "no" --> fixSkill
    decide -- "yes" --> promote["Promote recurring judge findings<br/>to deterministic graders"]
    promote --> commit["Commit skill and eval changes"]
```

1. **Author.** Start from `vally init <dir>` or copy an existing eval. Pin each stimulus to a real starting commit, and keep its golden patch in `fixtures/`.
2. **Lint** with `mise exec -- vally lint --eval-spec evals/<eval>/eval.yaml`. It's fast and needs no credits.
3. **Check the graders with oracle.** `mise exec -- vally oracle --eval-spec evals/<eval>/eval.yaml` sets up each stimulus, applies its golden patch and runs the graders without an agent. A grader that fails on the reference is wrong. Add `--no-golden-input` for the opposite check: with nothing applied, the graders should fail.
4. **Run a baseline** with `evals/evals.sh <eval>`, which runs `vally eval` and then the judge (see [Grading](#grading)). Use several trials per stimulus (`--runs 3`, or `defaults.runs`) to see variance.
5. **Inspect the run.** Start with `eval-results.md` for pass rates per grader, then `report.html` for each trial's diff beside the golden patch, and `judge.jsonl` for the judge's reasons. `mise exec -- vally serve evals/results/<eval>` browses runs over time.
6. **Decide what is at fault** and feed it back (see [Feeding the results back](#feeding-the-results-back)).
7. **Rerun and compare** against the baseline before claiming an improvement.
8. **Commit** the skill or eval change.

## Grading

A trial is graded in two layers. For help choosing checks for a new eval, see [Choosing a vally grader](vally-graders.md).

### Deterministic graders in eval.yaml

vally's `diff-contains` and `diff-not-contains` graders match regexes against the diff of the agent's workspace. In wrap-cfn-yaml-in-gucdk they check, for example, that the YAML is unchanged, that each expected file is changed, and that CI uploads each stage's template:

```yaml
- type: diff-contains
  name: flexible-restorer-uploaded-stage-templates
  config: { pattern: '(?s)^(?=.*\n\+\s*- cdk/cdk\.out/[^/\s]+-CODE\.template\.json\n)(?=.*\n\+\s*- cdk/cdk\.out/[^/\s]+-PROD\.template\.json\n)' }
```

These are cheap, repeatable and decide the verdict. `--require-pass` makes `vally eval` exit non-zero when a trial fails them. They're poor at judging quality, though: a file can be changed and still be wrong.

### The LLM judge in judge.yaml

[judge.yaml](../evals/wrap-cfn-yaml-in-gucdk/judge.yaml) has a `prompt` grader per stimulus. The judge scores each criterion of a `rubric` from 1 to 5 (`scoring: scale_1_5`), reading two pieces of evidence: the trial's diff and the stimulus's `golden_patch`. Its verdict passes when the normalised score reaches `threshold`. It uses a model from another family to the agent's (`judge_model: gpt-6.1-terra`), which also avoids the default judge model, which isn't available to us.

`vally eval` doesn't give a judge the golden patch, so the judge runs afterwards over the finished run:

```sh
run=evals/results/<eval>/<timestamp>
mise exec -- vally grade --eval-spec evals/<eval>/judge.yaml --run-dir "$run" --output jsonl \
  < "$run/results.jsonl" > "$run/judge.jsonl"
```

`--run-dir` lets vally find each trial's diff in `diffs/`. `../evals/evals.sh` does this for the newest run whenever an eval has a `judge.yaml`. The judge's verdicts are advisory: only `eval.yaml`'s graders decide whether a trial passes.

Because `vally grade` reads saved trajectories, you can change the rubric, prompt, threshold or judge model and grade the same run again without spending credits on new trials. The same goes for `eval.yaml`'s own graders: pass it as the `--eval-spec` instead.

## Feeding the results back

Each line of `judge.jsonl` holds a trial's trajectory and the judge's `gradeResult`. Under `gradeResult.details[].metadata.rubric_scores` there's a score and reasoning for each criterion. This lists every criterion that scored below 4, with the trial's diff:

```sh
jq -r '.trajectory.stimulus.name as $s | .trajectory.diffPath as $d
  | .gradeResult.details[].metadata.rubric_scores[]? | select(.score < 4)
  | "\($s) \($d) [\(.score)/5] \(.criterion): \(.reasoning)"' "$run/judge.jsonl"
```

For example, one flexible-restorer trial scored 2 out of 5 on the CI criterion because the template paths were indented as a separate action input rather than as part of `contentDirectories`. Each finding feeds back into one of three places.

| The finding shows | Feed it back into | Then |
| --- | --- | --- |
| The skill misled the agent or left a gap, as with the CI indentation | `SKILL.md`: add or clarify the instruction, ideally with the expected snippet | Rerun the eval and compare |
| The judge was wrong, for instance penalising a valid alternative or reading the wrong file | `judge.yaml`: reword the criterion or prompt, or adjust the threshold | Grade the same run again |
| A regex grader passed a bad trial or failed a good one | `eval.yaml`: fix the pattern, and check it with `vally oracle` | Grade the same run again |

Two further loops make the feedback stick:

- **Promote recurring findings to deterministic graders.** When the judge keeps catching the same mistake and it can be expressed as a pattern in the diff, add a `diff-contains` or `diff-not-contains` grader to `eval.yaml`. `uploaded-stage-templates` checks exactly the CI behaviour above, so a regression now fails the trial rather than only lowering an advisory score.
- **Compare before and after.** Keep the baseline run, rerun after the change, and compare the pass rates in each run's `eval-results.md` and the judge's scores in each `judge.jsonl`. `vally compare --baseline <run> --treatment <run>` pairs trials by stimulus and trial index and has a judge compare them on the rubric, reporting a signed verdict with confidence intervals. It only reads each run's output, metrics and timeline, though, not workspace diffs or golden patches, so for a skill like this one, whose result is a diff, the judge's per-criterion scores are the better evidence. With a few trials per stimulus, treat a small difference as noise.

## Notes for this repository

- `evals/evals.sh [eval] [vally eval options]` runs one eval or all of them, then the judge. It exits non-zero when a trial fails or judging errors.
- The script groups runs by eval under `evals/results/<eval>/`. Copilot Evals saves its runs under `.copilot/evals/results/` instead.
- Prompt and panel graders need `--judge-model` or `defaults.judge_model`, as vally's default judge model isn't available to our Copilot entitlement.

## References

### vally documentation

- [How vally works](https://microsoft.github.io/vally/concepts/how-it-works/) and [scoring](https://microsoft.github.io/vally/concepts/scoring/)
- [Writing eval specs](https://microsoft.github.io/vally/guides/writing-eval-specs/) and the [eval spec reference](https://microsoft.github.io/vally/reference/eval-spec/), including `golden_patch`, `rubric` and `agent_environment`
- [.vally.yaml reference](https://microsoft.github.io/vally/reference/vally-yaml/)
- [Choosing graders](https://microsoft.github.io/vally/guides/choosing-graders/), the [grader taxonomy](https://microsoft.github.io/vally/concepts/grader-taxonomy/) and the [graders reference](https://microsoft.github.io/vally/reference/graders/)
- The [`diff-contains`](https://microsoft.github.io/vally/reference/graders/diff-contains/) and [`prompt`](https://microsoft.github.io/vally/reference/graders/prompt/) graders, including how a judge reads its evidence
- [Scoring functions](https://microsoft.github.io/vally/reference/scoring-functions/), such as `scale_1_5`
- [Debugging evals](https://microsoft.github.io/vally/guides/debugging-evals/)
- [Running your first experiment](https://microsoft.github.io/vally/guides/run-your-first-experiment/) and the [experiment file reference](https://microsoft.github.io/vally/reference/experiment-file/)
- [Trajectory format](https://microsoft.github.io/vally/reference/trajectory-format/), the shape of each trial in `results.jsonl` and `judge.jsonl`
- [Writing custom reporters](https://microsoft.github.io/vally/guides/writing-custom-reporters/), as `../evals/reporters/html-report.mjs` is
- [Adding evals to CI](https://microsoft.github.io/vally/get-started/add-to-ci/)
- The [CLI reference](https://microsoft.github.io/vally/reference/cli/), and the [installation](https://microsoft.github.io/vally/get-started/install/) and [runtime setup](https://microsoft.github.io/vally/get-started/runtime-setup/) guides
- Release notes, under **Release notes** in the documentation's navigation, for the version pinned in `../mise.toml`
- [GitHub Copilot Evals](https://github.com/github/evals), the plugin and VS Code extension that drive vally through `/eval` commands

### In this repository

- [README.md](../evals/README.md): how an eval, its stimuli and its trials fit together
- [copilot-evals.md](copilot-evals.md): the GitHub Copilot Evals plugin, which drives vally through `/eval` commands
- [evals.sh](../evals/evals.sh): runs each eval, then its judge
- [wrap-cfn-yaml-in-gucdk/eval.yaml](../evals/wrap-cfn-yaml-in-gucdk/eval.yaml) and [wrap-cfn-yaml-in-gucdk/judge.yaml](../evals/wrap-cfn-yaml-in-gucdk/judge.yaml): the example eval and its judge
- [reporters/html-report.mjs](../evals/reporters/html-report.mjs): the reporter that writes `report.html`
- [mise.toml](../mise.toml): the pinned vally version
