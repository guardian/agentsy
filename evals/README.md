# How vally works

[Vally](https://microsoft.github.io/vally) is a CLI tool for running evals. It sends a set of stimuli (prompts) to independent Copilot agents, scores what they did using graders, and records the outcome in a `results.jsonl` file.

Run every eval with `evals/evals.sh`, or just one with `evals/evals.sh <eval>`. Each run writes its results into a directory under the eval's `results/`. For the lifecycle of using vally directly, and how grading results feed back into skills and evals, see [vally-lifecycle.md](vally-lifecycle.md).

To illustrate the architecture, let's dive into the [wrap-cfn-yaml-in-gucdk](wrap-cfn-yaml-in-gucdk/eval.yaml) eval as an example.

An eval defines defaults and a set of stimuli.

```mermaid
flowchart TB
    subgraph skill["<b>Skill</b> · wrap-cfn-yaml-in-gucdk"]
        skillmd["SKILL.md"]
    end
    subgraph eval["<b>Eval</b> · wrap-cfn-yaml-in-gucdk"]
        direction TB
        config["<b>Defaults</b><br/>model: claude-sonnet-5.5<br/>runs: 3 · timeout: 30m"]
        flexible["<b>Stimulus</b> · flexible-restorer<br/>Run prompt #quot;/wrap-cfn-yaml-in-gucdk cloudformation/restorer.yaml#quot;"]
        workflow["<b>Stimulus</b> · workflow-frontend<br/>Run prompt #quot;/wrap-cfn-yaml-in-gucdk cloudformation/workflow-frontend.cfn.yaml#quot;"]
        config ~~~ flexible & workflow
    end
```

Each stimulus defines the agent's environment and a set of graders. Here's what the flexible-restorer stimulus looks like.

```mermaid
flowchart TB
    subgraph task["<b>Stimulus</b> · flexible-restorer"]
        direction TB
        inputs["<b>Agent environment</b><br/>prompt: #quot;/wrap-cfn-yaml-in-gucdk cloudformation/restorer.yaml#quot;<br/>shallow git clone: guardian/flexible-restorer at adca2a25"]
        golden["<b>Golden patch</b><br/>fixtures/flexible-restorer/reference.diff<br/>Shown in report.html and used by the judge"]
        generated_diff["<b>Grader</b> · generated-diff<br/>The agent changed something"]
        yaml_unchanged["<b>Grader</b> · yaml-unchanged<br/>restorer.yaml is unchanged, or only renamed"]
        no_missing["<b>Graders</b> · changed-*<br/>cdk/ project, ci.yml and riff-raff.yaml are changed, one grader each"]
        live_stacks["<b>Grader</b> · named-live-stacks<br/>The CODE and PROD stacks name their live CloudFormation stacks"]
        stage_templates["<b>Grader</b> · uploaded-stage-templates<br/>CI uploads the CODE and PROD templates, not all of cdk.out"]
        inputs ~~~ golden
        golden ~~~ generated_diff & yaml_unchanged & no_missing & live_stacks & stage_templates
    end
```

Given LLMs are non-deterministic, vally can run multiple trials (`runs`) per stimulus, so as to calculate a % reliability for completing it successfully.

```mermaid
flowchart TB
    subgraph run["<b>Run</b> · flexible-restorer"]
        direction TB
        inputs["<b>Stimulus</b><br/>prompt, git clone"] --> trial{"<b>Trial</b>"}
        config["<b>Eval defaults</b><br/>model, timeout"] --> trial
        skill["<b>Skill</b><br/>wrap-cfn-yaml-in-gucdk"] --> trial
        trial --> outputs["<b>Trajectory</b><br/>output text<br/>events (messages, tool calls)<br/>metrics (token counts, tool calls)<br/><b>workspace directory</b> (files on disk)"]
        outputs --> graders{"<b>Graders</b>"}
        graders --> result["<b>Trial result</b> in results.jsonl<br/>workspace.patch, the agent's diff"]
    end
```

The graders are vally's built-in `diff-contains` and `diff-not-contains`, which match regexes against the diff of the agent's workspace from just before the agent starts. That diff leaves out the skills vally copies into the workspace and any setup, such as a commit made by `commands`.

## Judging against the reference

The regex graders only check which files the agent changed. An eval can also have a `judge.yaml`, as [wrap-cfn-yaml-in-gucdk](wrap-cfn-yaml-in-gucdk/judge.yaml) does, in which an LLM judge (vally's `prompt` grader) scores each trial's diff against a rubric, comparing it with the stimulus's `golden_patch`, the real commit's `fixtures/<stimulus>/reference.diff`.

`vally eval` can't give a judge the golden patch, so once the eval has run, `evals.sh` judges the run with `vally grade --eval-spec <eval>/judge.yaml`, writing `judge.jsonl` next to `results.jsonl`. Only `eval.yaml`'s graders decide whether a trial passes, but an error in judging fails `evals.sh`.

To judge a run again, for instance after changing the rubric:

```sh
mise exec -- vally grade --eval-spec evals/<eval>/judge.yaml --run-dir <run> --output jsonl < <run>/results.jsonl > <run>/judge.jsonl
```
