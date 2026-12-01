# How waza works

[Waza](https://github.com/microsoft/waza) is a cli tool for running evals. It runs a set of tasks performed by independent copilot agents, evaluates the results using graders, and records the outcome in a json blob.


To illustrate the architecture, let's dive into the [wrap-cfn-yaml-in-gucdk](wrap-cfn-yaml-in-gucdk/eval.yaml) eval as an example.

An eval defines configuration and a set of tasks.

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

Each task defines input configuration and a set of graders. Here's what the [flexible-restorer](wrap-cfn-yaml-in-gucdk/tasks/flexible-restorer.yaml) task looks like.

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

 Given LLMs are non-deterministic, the system is set up to run multiple "trials" per task, so as to calculate a % reliability for completing the task successfully.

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
