# Choosing a vally grader

Start with one requirement and ask what evidence would prove it. Prefer the final result to the steps the agent took unless those steps are themselves a requirement. Use a deterministic check whenever you can state a reliable rule and reserve LLM judges for qualities that code cannot reliably assess.

```mermaid
flowchart TD
    start["Pick one requirement and identify its evidence"] --> exact{"Can a reliable rule decide whether it passes?"}
    exact -- "Yes" --> evidence{"What do you need to check?"}
    evidence -- "Text" --> text{"Where does the text appear?"}
    text -- "Final response" --> output["output-contains for literal text<br/>output-matches for regex"]
    text -- "Any or a selected assistant turn" --> transcript["transcript-contains for literal text<br/>transcript-matches for regex"]
    evidence -- "Workspace" --> workspace{"What proves the result?"}
    workspace -- "File existence or contents" --> files["file-exists / file-not-exists<br/>file-contains / file-matches"]
    workspace -- "Changes made" --> diff["diff-contains / diff-not-contains<br/>diff-empty if nothing should change"]
    workspace -- "A test, build or other command" --> command["run-command: check its exit status or output"]
    evidence -- "How the agent acted" --> actions["tool-calls for tool use<br/>skill-invocation for skills<br/>system-event for runtime events"]
    evidence -- "Cost, time or activity limits" --> budgets["token-budget / wall-time<br/>tool-call-count / turn-count<br/>step-count / error-count"]
    evidence -- "Metrics emitted as JSON" --> metrics["custom-metrics"]
    evidence -- "Run health" --> health["completed"]
    evidence -- "No built-in fits" --> custom{"Is a local script enough?"}
    custom -- "Yes" --> program["program: return an exit code or a GraderResult"]
    custom -- "No: package for reuse or use typed trajectory data directly" --> plugin["Custom grader: implement metadata and grade()"]
    exact -- "No: quality needs judgement" --> rubric["Write a rubric for the quality you want to assess"]
    rubric --> panelChoice{"Is one judge too inconsistent and is consensus worth the extra calls?"}
    panelChoice -- "No: start with one judge" --> prompt["prompt"]
    panelChoice -- "Yes: several judges for one run" --> panel["panel"]
```

Use `prompt`, rather than `panel`, for a head-to-head baseline versus treatment comparison with `vally compare`, e.g. comparing with and without a skill. To check that text is absent, see the grader catalogue for the [*-not-contains](https://microsoft.github.io/vally/reference/graders/) and [*-not-matches](https://microsoft.github.io/vally/reference/graders/) variants.

## Combining and scoring checks

- **Check different requirements separately.** For example, `file-exists` proves an artefact was created, `run-command` can verify that it works and `prompt` can assess whether its explanation is clear.
- **Decide what determines the trial.** Graders are must-pass by default. Set `must_pass: false` for a result you want to report without blocking the trial.  Grader and execution errors still fail the trial. For `prompt` and `panel`, `config.threshold` is a normalised cutoff: the default `0.5` means at least 3 out of 5 on the default scale.
- **Match the grader to the feedback loop.** Favour [static](https://microsoft.github.io/vally/concepts/grader-taxonomy/#determinism) and [complex-static](https://microsoft.github.io/vally/concepts/grader-taxonomy/#determinism) graders for CI. Use higher-cost, non-deterministic LLM judges for broader quality evaluation with repeated trials to judge consistency.

## References

- [Choosing graders](https://microsoft.github.io/vally/guides/choosing-graders/)
- [Grader catalogue](https://microsoft.github.io/vally/reference/graders/)
- [Grader taxonomy](https://microsoft.github.io/vally/concepts/grader-taxonomy/)
- [Scoring](https://microsoft.github.io/vally/concepts/scoring/)
- [Writing custom graders](https://microsoft.github.io/vally/guides/writing-custom-graders/)
