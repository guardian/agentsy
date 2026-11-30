# How waza works

[Waza](https://github.com/microsoft/waza) runs an agent against a set of tasks, checks what it did with graders and records the outcome of each run. The diagrams use the [wrap-cfn-yaml-in-gucdk](wrap-cfn-yaml-in-gucdk/eval.yaml) eval as an example.

```mermaid
flowchart TB
    subgraph skill["<b>Skill</b> · wrap-cfn-yaml-in-gucdk"]
        skillmd["SKILL.md"]
    end
    subgraph eval["<b>Eval</b> · wrap-cfn-yaml-in-gucdk"]
        direction TB
        config["<b>Config</b><br/>model: claude-sonnet-5.5<br/>trials_per_task: 1 · timeout_seconds: 1800"]
        flexible["<b>Task</b> · flexible-restorer<br/>Run prompt #quot;/wrap-cfn-yaml-in-gucdk cloudformation/restorer.yaml#quot;"]
        workflow["<b>Task</b> · workflow-frontend<br/>Run prompt #quot;/wrap-cfn-yaml-in-gucdk cloudformation/workflow-frontend.cfn.yaml#quot;"]
        config ~~~ flexible & workflow
    end
```

The [flexible-restorer](wrap-cfn-yaml-in-gucdk/tasks/flexible-restorer.yaml) task defines the agent's inputs and the graders that check its work.

```mermaid
flowchart TB
    subgraph task["<b>Task</b> · flexible-restorer"]
        direction TB
        inputs["<b>Inputs</b><br/>prompt: #quot;/wrap-cfn-yaml-in-gucdk cloudformation/restorer.yaml#quot;<br/>repo: guardian/flexible-restorer at adca2a25"]
        generated_diff["<b>Grader</b> · generated_diff<br/>Records the agent's diff (fails if empty)"]
        yaml_unchanged["<b>Grader</b> · yaml_unchanged<br/>restorer.yaml is unchanged, or only renamed"]
        no_missing["<b>Grader</b> · no_files_missing_from_diff<br/>cdk/ project, ci.yml and riff-raff.yaml are changed"]
        inputs ~~~ generated_diff & yaml_unchanged & no_missing
    end
```

Each task is then run `trials_per_task` times, and each of those trials goes through the following steps.

```mermaid
flowchart TB
    subgraph run["<b>Run</b> · flexible-restorer"]
        direction TB
        inputs["<b>Task inputs</b><br/>prompt, repo"] --> trial{"<b>Trial</b>"}
        config["<b>Eval config</b><br/>model, timeout"] --> trial
        skill["<b>Skill</b><br/>wrap-cfn-yaml-in-gucdk"] --> trial
        trial --> outputs["<b>Outputs</b><br/>output text<br/>transcript (tool calls, events)<br/>session metadata (token counts, tools used)<br/><b>workspace directory</b> (files on disk)"]
        outputs --> graders{"<b>Graders</b>"}
        graders --> result["<b>Trial result JSON</b>"]
    end
```

## Vocabulary

- An **eval** (`eval.yaml`, which waza's docs also call a suite) selects task-file paths, runtime settings and graders.
- A **task** supplies a prompt, inputs and expected behaviour, and it can have follow-ups and checkpoints.
- A **trial** is one measured run of a task. Independently repeated trials (`trials_per_task`) produce separate run results rather than a preserved retry history.
- An **attempt** is one execution within a trial, and `max_attempts` permits retries within that same trial rather than adding independent trials.
- A **scenario** declares a workflow under eval schema `2.0`, while task and result formats remain separately versioned as `1.x`. Legacy skill suites still work.
- **Skills** (`SKILL.md`) and **custom agents** (`.agent.md`) provide optional instructions and tool policy, but they are not a substitute for the task's checks.

## Retries

For ordinary retries, the trial result keeps the final attempt's response, grader verdicts and status, together with the number of attempts (`attempts`). Earlier attempt outputs and verdicts are not kept in that trial's result, so a later success can replace an earlier failure. When retries occurred, opt-in evidence records `prior_attempts: not_preserved` rather than a full attempt history. Usage accounting still includes the reported usage of discarded attempts, because discarding their outputs does not undo their costs or any external side effects.
