# Vally grader primitives with examples

## Executive summary

Vally grades each stimulus with checks declared under `stimuli[].graders`: the 0.22.0 core registers 34 non-LLM graders by default and adds `prompt` and `panel` when an LLM client is available.[^registry][^declaration] Use deterministic checks for observable requirements, such as a changed file or a tool call, and a rubric judge for qualities that cannot be expressed reliably as checks.[^taxonomy][^guardian-docs] A trial passes when all required graders pass and no top-level grader result reports an error; Vally retains individual scores but does not average them into the trial verdict.[^verdict] Guardian's worked example gates on diff checks, then grades saved trials separately against a human reference patch.[^guardian-main][^guardian-judge][^guardian-wrapper]

## Scope and key repositories

| Repository | Role and source of evidence |
|---|---|
| [guardian/agentsy](https://github.com/guardian/agentsy) | Worked eval, standalone wrapper and version pin. Local HEAD and the semantic search index resolved to `e7001d4653c786ef5432c49d51b705fb0159c879`; lexical search reported `9fd4d399bf8c7f8b24ba5c81f22ff5da1282d5b8`. The cited eval and judge agree across those revisions.[^guardian-pin][^guardian-index][^guardian-main][^guardian-judge] |
| [microsoft/vally](https://github.com/microsoft/vally) | Grading engine and CLI. The repository was not accessible during research, so implementation citations use the published npm artifacts and the Microsoft docs, not an inferred source SHA.[^release][^taxonomy] |
| [github/evals](https://github.com/github/evals) | Copilot's eval workflow and integration, not another grader engine. Its documentation credits Vally and lists `0.22.0` as the minimum CLI version; semantic index SHA `bf548074be4cecce8d9ec025896da96dd02980cd`.[^github-evals] |

Guardian pins `@microsoft/vally-cli` to `0.22.0`. That CLI declares `@microsoft/vally` as `^0.22.0`, so the CLI pin does not establish the resolved core version. Unless otherwise stated, implementation details here refer to the published core **0.22.0**, not the latest documentation or an inspected installation lockfile.[^guardian-pin][^cli-package][^release]

## How graders fit together

```mermaid
flowchart LR
    S["Eval spec: graders per stimulus"] --> D["Registry: dispatch by type"]
    E["eval: run the agent"] --> T["Trajectory and workspace evidence"]
    R["grade: read saved trial"] --> T
    O["oracle: prepare reference or negative control"] --> T
    T --> D
    D --> G["Individual grader results"]
    G --> V["Binary trial verdict and grader details"]
    V --> A["Reports and trial artefacts"]
```

The loader parses each entry, validation checks recognised types and built-in config schemas, and the pipeline invokes the registered grader with selected evidence. Unknown types produce an error rather than a silent skip. Individual results are retained in `details`; `results.jsonl` stores the trajectory and grade per trial. Diff evidence can also live in sidecar files.[^declaration][^dispatch][^verdict][^jsonl][^diff-artifacts]

| Spec field | Meaning |
|---|---|
| `type`, `name`, `config` | `type` chooses the implementation; optional `name` is a stable, unique slug within the spec; `config` holds fields specific to the grader.[^declaration] |
| `must_pass` | Defaults to `true`. `false` makes a normal failed verdict advisory, but does not neutralise a top-level grader error. Legacy top-level `scoring.weights` and `scoring.threshold` are ignored; grader-local thresholds are different.[^verdict][^deprecated-scoring] |
| `turn`, `scope` | `turn` is zero-based. `scope` selects parent, subagent or a named agent's events. Workspace graders are not scoped to an agent; file graders cannot read a historic file state. The diff graders can select the patch for a specific turn.[^declaration][^scoping] |
| `oracle_baseline` | `allow-pass` exempts a check that intentionally passes the no-golden negative control.[^declaration][^oracle] |

## Built-in catalogue

The classifications below are what the release ships. Microsoft's taxonomy additionally describes reference requirements, temporal scope and score kind; these are useful for selection, not scheduling rules.[^registry][^taxonomy][^grader-types]

| Classification | Built-ins |
|---|---|
| Static, free (21) | `output-contains`, `output-not-contains`, `output-matches`, `output-not-matches`; the same four `transcript-*` variants; `assistant-contains-tool-output`, `skill-invocation`, `system-event`, `completed`, `exit-success`, `max-repeat`, `loop-outcome`, `token-budget`, `tool-call-count`, `turn-count`, `step-count`, `error-count`, `wall-time` |
| Static, low (9) | `file-exists`, `file-not-exists`, `file-contains`, `file-not-contains`, `file-matches`, `file-not-matches`, `tool-calls`, `custom-metrics`, `program` |
| Complex static, low (4) | `diff-contains`, `diff-not-contains`, `diff-empty`, `run-command` |
| LLM, high (2) | `prompt`, `panel`; both require an LLM client |

### Output, transcript, files and diffs

Use `output-*` to grade the final output and `transcript-*` to grade individual assistant messages, not a concatenation of messages or the tool log. The contains variants require `substring` and are case-insensitive by default. Regex variants take `pattern`; for these regex helpers, put optional flags up front, such as `(?m)`, rather than using JavaScript's `/.../` syntax. A negative transcript check does not pass on an empty assistant transcript.[^text-schema][^text-helpers][^regex]

Use file checks for final workspace state. `file-contains` accepts a workspace-relative `path` glob and case-sensitive `value`. Pair a negative content check with `file-exists` if the target must exist, because a negative check can pass with no matching files. Use diff checks when the change itself matters. `diff-contains` and `diff-not-contains` take exactly one of `pattern` or `value`, and `diff-empty` needs no config. A patch includes headers and removed lines, so anchor checks for additions with `^\+` and multiline mode. Missing diff evidence is an error, not an empty patch.[^workspace-schema][^file-impl][^diff-impl][^scoping]

Original example: check what the agent said, what it left on disk and what it changed. The first-turn `diff-empty` checks the inspection step; the second-turn regex checks that the expected line was added.[^declaration][^scoping][^text-schema][^workspace-schema]

```yaml
name: receipt-check
stimuli:
  - name: refresh-receipt
    turns:
      - Inspect receipt.txt without editing it.
      - Set its status to ready and report the receipt ID.
    graders:
      - type: output-matches
        config: {pattern: '(?m)^Receipt: R-[0-9]+$'}
      - type: file-contains
        config: {path: receipt.txt, value: 'status=ready'}
      - type: diff-empty
        turn: 0
      - type: diff-contains
        turn: 1
        config: {pattern: '(?m)^\+status=ready$'}
```

### Tool use, budgets and recorded metrics

`tool-calls` can require or disallow calls, check an ordered subsequence, or check whether distinct calls were made in one response batch. Tool names are regexes here; anchor them for exact names. In contrast, `assistant-contains-tool-output` uses literal tool names or dotted name prefixes: regex group 1 (or the full match when there is no capture) must appear verbatim in a later assistant message.[^tool-impl][^text-helpers]

Budget thresholds grade recorded behaviour; they do not stop a live run. Limits use an inclusive `max`, such as `8000` tokens or `45s` elapsed. `tool-call-count` and `step-count` accept tool filters. `max-repeat` counts pattern occurrences, whereas `loop-outcome` counts retries after the first occurrence and can also fail on a simulation-cap hit. Use `custom-metrics` for assertions on values emitted by the evaluation environment; its default input is `custom_metrics.json`. On regrading, an explicitly supplied `--artifact-dir` is authoritative for that lookup.[^budget-schema][^budget-impl][^loop][^custom-metrics][^grade-cli]

Original entries to place under `graders`. The `tool-calls` example checks both that the relevant file was viewed and that a view preceded an edit.[^tool-impl][^budget-schema][^custom-metrics]

```yaml
- type: tool-calls
  config:
    required:
      - name: '^view$'
        args: {path: 'receipt\.txt$'}
    sequence: ['^view$', '^edit$']
- type: token-budget
  config: {max: 8000}
- type: tool-call-count
  config: {max: 4, tools: ['^view$']}
- type: wall-time
  config: {max: '45s'}
- type: custom-metrics
  config: {assertions: [{metric: receipt_count, min: 1}]}
```

### Subprocess graders and extensions

| Primitive | Use it when | Contract |
|---|---|---|
| `run-command` | An existing validator or command already expresses pass/fail. | Works from the trial workspace, defaults to exit `0` and a 30-second timeout, and can require stdout or stderr checks. Every configured check must pass, even if some passing checks yield a partial score.[^command-schema][^run-command] |
| `program` | A trusted executable must produce structured evidence or its own score. | Defaults to a 60-second timeout. Exit `0` with blank stdout passes; a normal nonzero exit fails. To return a structured grade, exit `0` and write one JSON object on stdout with `name`, `kind`, `passed`, `score` in `[0,1]` and `evidence`. Send logs to stderr. Workspace and serialised grader input locations are exposed through environment variables.[^command-schema][^program][^result-guard] |
| Custom grader plugin | The check needs a reusable Vally `type` rather than an external command. | Load a module via `plugins.grader` in `.vally.yaml` or `--grader-plugin`. Export `registerGraders(registry)` and register a grader with metadata and `grade(input)`. Validation recognises the registered type but does not apply a built-in config schema to it.[^plugin-cli][^plugin-core][^grader-types][^custom-validation] |

Original entries. The first requires a POSIX `test` executable on `PATH`; the second assumes a separately provisioned trusted executable.[^run-command][^program]

```yaml
- type: run-command
  config:
    command: test
    args: ['-f', receipt.txt]
- type: program
  config:
    program: /opt/vally-checks/check-receipt
```

These graders are not sandboxes. `run-command` uses a shell if `args` is omitted; supply an array for direct execution. `program` defaults to direct execution unless `shell: true`. Both inherit the grading environment, so prefer trusted executables outside agent-writable paths, isolated grading and no secrets in arguments or captured output.[^run-command-exec][^program]

### Rubric judges: `prompt` and `panel`

`prompt` uses one LLM and a stimulus rubric, with a generic fallback. Its `config.prompt` adds instructions rather than replacing the rubric, and the judge's holistic score determines pass/fail. `panel` requires a nonempty `models` list and runs judges in parallel; aggregations include `mean` (default), `median`, `min`, `majority` and `unanimous`. If you specify panel `criteria`, they replace the stimulus rubric and can express weighted or required criteria. Any judge error fails the panel.[^judge-schema][^prompt][^panel][^consensus]

Both default to `scale_1_5` and a normalised threshold of `0.5`. Normalisation maps `(raw - min) / (max - min)`, so under `scale_1_5`, `0.75` requires a raw score of at least **4/5**. `binary` and `scale_1_10` are also available. Evidence defaults to `trajectory`; select only what's needed, such as `diff` and `golden_patch` for a reference-based comparison. Read-only evidence tools limit file access, not the influence of agent-authored content on a judge.[^prompt][^panel][^scales][^judge-evidence][^judge-client]

Original standalone example. Model availability depends on the configured client. The prompt verdict is advisory inside this trial, but any top-level grading error can still block it. The one-model panel is valid and illustrates syntax; a multi-model panel is needed to compare independent judgments.[^declaration][^verdict][^judge-schema][^panel]

```yaml
name: receipt-explanation
stimuli:
  - name: explain-receipt
    prompt: Explain how a customer can find their receipt.
    rubric:
      - Gives clear steps and says what to do if the receipt is missing.
    graders:
      - type: prompt
        name: clarity
        must_pass: false
        config:
          scoring: scale_1_5
          threshold: 0.75
      - type: panel
        config:
          models: [gpt-6.1-terra]
```

## Worked integration: Guardian's two-pass eval

1. **Gate on observable changes.** The CloudFormation-to-GuCDK eval uses `diff-contains` for expected files, stack names and both CODE/PROD upload entries. It uses `diff-not-contains` to reject modifications to the original CloudFormation YAML while relying on rename detection to allow an unchanged move. Requiring two upload entries does not by itself forbid an additional broad upload entry.[^guardian-main]
2. **Assess quality separately.** The judge spec matches existing stimulus names, uses a shared rubric and selects `evidence: [diff, golden_patch]` with `scale_1_5` and a `0.75` threshold. Its evidence-read budget is 40 calls and 400,000 characters. The wrapper first runs the deterministic eval, then feeds saved `results.jsonl` to `vally grade` and writes `judge.jsonl`. The judge's verdict is advisory in the wrapper because it is a separate pass without `--require-pass`, not because its result is averaged into the first run. A grading command error can still make the wrapper fail.[^guardian-judge][^guardian-wrapper]
3. **Calibrate before spending on agent trials.** Guardian documents linting, running an oracle on the reference, then running `oracle --no-golden-input` to catch checks that pass without a solution. Use `grade` to iterate on checks against recorded trials. The documented CI-upload example shows when to turn a repeated judge finding into a deterministic regression check.[^guardian-docs][^oracle][^grade-cli]

| Command | What it answers |
|---|---|
| `vally eval` | How well does the agent do in new trials? It grades new trajectories unless `--skip-grade` is set. It does not resolve the golden patch for judge evidence.[^eval-cli][^judge-evidence] |
| `vally grade` | How would these graders score existing trials? It reads saved trajectories from stdin, matches stimuli by name, resolves diff sidecars with `--run-dir`, and can supply a reference patch to the judge without applying it as the agent's diff.[^grade-cli][^grade-impl] |
| `vally oracle` | Do the graders pass the known-good reference and reject a negative control? It can materialise reference inputs and use a real or synthetic trajectory. `--no-golden-input` expects ordinary failures, flags errors and unexpected passes, and exempts recognised absence checks and explicit `allow-pass` checks.[^oracle] |

## Confidence assessment

**High confidence** in the catalogue, lifecycle and exact contracts cited from the core 0.22.0 release and in Guardian's two-pass example at the cited commit. The static examples were schema-checked by the researcher without executing graders or starting agent trials. The subprocess and judge examples are illustrative and were not executed.[^release][^registry][^declaration][^guardian-main][^guardian-wrapper]

**Assumptions and limits:** “Vally” means Microsoft's engine as used by [guardian/agentsy](https://github.com/guardian/agentsy), not the Copilot authoring layer or Guardian's previous runner. The upstream Git commit and Guardian's resolved installation of the core were not verified. Use the pinned artefact citations for implementation details and treat live Microsoft docs as guidance that can change.[^release][^cli-package][^guardian-pin][^guardian-docs][^github-evals]

## Footnotes

[^registry]: [Core `dist/pipeline/grading.js:38-85`](https://unpkg.com/@microsoft/vally@0.22.0/dist/pipeline/grading.js#L38-L85); [core `dist/eval/validator-schemas.js:235-267`](https://unpkg.com/@microsoft/vally@0.22.0/dist/eval/validator-schemas.js#L235-L267); [Microsoft Vally Grader Catalog](https://microsoft.github.io/vally/reference/graders/).
[^declaration]: [Core `dist/eval/types.d.ts:367-394`](https://unpkg.com/@microsoft/vally@0.22.0/dist/eval/types.d.ts#L367-L394); [core `dist/eval/loader.js:526-576`](https://unpkg.com/@microsoft/vally@0.22.0/dist/eval/loader.js#L526-L576); [core `dist/eval/validator.js:271-312`](https://unpkg.com/@microsoft/vally@0.22.0/dist/eval/validator.js#L271-L312).
[^taxonomy]: Microsoft Vally [Grader Taxonomy](https://microsoft.github.io/vally/concepts/grader-taxonomy/) and [Choose a Grader](https://microsoft.github.io/vally/guides/choosing-graders/).
[^guardian-docs]: [Guardian `docs/vally-evals.md:102-164`](https://github.com/guardian/agentsy/blob/e7001d4653c786ef5432c49d51b705fb0159c879/docs/vally-evals.md#L102-L164); [Guardian `docs/copilot-evals.md:1-14`](https://github.com/guardian/agentsy/blob/e7001d4653c786ef5432c49d51b705fb0159c879/docs/copilot-evals.md#L1-L14); [migration commit](https://github.com/guardian/agentsy/commit/185182add0aae42bb840d196fdc273e48453f330).
[^verdict]: [Core `dist/pipeline/grading.js:168-188`](https://unpkg.com/@microsoft/vally@0.22.0/dist/pipeline/grading.js#L168-L188) and [211-232](https://unpkg.com/@microsoft/vally@0.22.0/dist/pipeline/grading.js#L211-L232).
[^guardian-main]: [Guardian `evals/wrap-cfn-yaml-in-gucdk/eval.yaml:11-18`](https://github.com/guardian/agentsy/blob/e7001d4653c786ef5432c49d51b705fb0159c879/evals/wrap-cfn-yaml-in-gucdk/eval.yaml#L11-L18) and [47-83](https://github.com/guardian/agentsy/blob/e7001d4653c786ef5432c49d51b705fb0159c879/evals/wrap-cfn-yaml-in-gucdk/eval.yaml#L47-L83).
[^guardian-judge]: [Guardian `evals/wrap-cfn-yaml-in-gucdk/judge.yaml:9-48`](https://github.com/guardian/agentsy/blob/e7001d4653c786ef5432c49d51b705fb0159c879/evals/wrap-cfn-yaml-in-gucdk/judge.yaml#L9-L48).
[^guardian-wrapper]: [Guardian `evals/evals.sh:18-38`](https://github.com/guardian/agentsy/blob/e7001d4653c786ef5432c49d51b705fb0159c879/evals/evals.sh#L18-L38).
[^guardian-pin]: [Guardian `mise.toml:4-5`](https://github.com/guardian/agentsy/blob/e7001d4653c786ef5432c49d51b705fb0159c879/mise.toml#L4-L5).
[^guardian-index]: Lexical-index revision: [Guardian `mise.toml:4-5`](https://github.com/guardian/agentsy/blob/9fd4d399bf8c7f8b24ba5c81f22ff5da1282d5b8/mise.toml#L4-L5), [primary eval `evals/wrap-cfn-yaml-in-gucdk/eval.yaml:47-83`](https://github.com/guardian/agentsy/blob/9fd4d399bf8c7f8b24ba5c81f22ff5da1282d5b8/evals/wrap-cfn-yaml-in-gucdk/eval.yaml#L47-L83) and [judge `evals/wrap-cfn-yaml-in-gucdk/judge.yaml:26-38`](https://github.com/guardian/agentsy/blob/9fd4d399bf8c7f8b24ba5c81f22ff5da1282d5b8/evals/wrap-cfn-yaml-in-gucdk/judge.yaml#L26-L38).
[^release]: [Core 0.22.0 npm archive](https://registry.npmjs.org/@microsoft/vally/-/vally-0.22.0.tgz) and [npm version record](https://registry.npmjs.org/@microsoft%2Fvally/0.22.0), verified archive SHA-1 `44af964bd210076f408c7eca3e7ec1783c22e461`. The npm archive prefixes the linked core paths with `package/`.
[^github-evals]: [GitHub Evals `README.md:118-130`](https://github.com/github/evals/blob/bf548074be4cecce8d9ec025896da96dd02980cd/README.md#L118-L130) and [246-250](https://github.com/github/evals/blob/bf548074be4cecce8d9ec025896da96dd02980cd/README.md#L246-L250).
[^cli-package]: [CLI `package.json:24-27`](https://unpkg.com/@microsoft/vally-cli@0.22.0/package.json#L24-L27).
[^dispatch]: [Core `dist/pipeline/grading.js:451-487`](https://unpkg.com/@microsoft/vally@0.22.0/dist/pipeline/grading.js#L451-L487) and [539-568](https://unpkg.com/@microsoft/vally@0.22.0/dist/pipeline/grading.js#L539-L568).
[^jsonl]: [Core `dist/reporting/eval-jsonl.js:90-154`](https://unpkg.com/@microsoft/vally@0.22.0/dist/reporting/eval-jsonl.js#L90-L154); [CLI `dist/run-layout.js:13-20`](https://unpkg.com/@microsoft/vally-cli@0.22.0/dist/run-layout.js#L13-L20).
[^diff-artifacts]: [Core `dist/reporting/diff-artifact.js:25-37`](https://unpkg.com/@microsoft/vally@0.22.0/dist/reporting/diff-artifact.js#L25-L37).
[^deprecated-scoring]: [Core `dist/eval/validator.js:1709-1725`](https://unpkg.com/@microsoft/vally@0.22.0/dist/eval/validator.js#L1709-L1725).
[^scoping]: [Core `dist/pipeline/grading.js:335-359`](https://unpkg.com/@microsoft/vally@0.22.0/dist/pipeline/grading.js#L335-L359) and [398-443](https://unpkg.com/@microsoft/vally@0.22.0/dist/pipeline/grading.js#L398-L443).
[^grader-types]: [Core `dist/graders/types.d.ts:27-52`](https://unpkg.com/@microsoft/vally@0.22.0/dist/graders/types.d.ts#L27-L52), [87-93](https://unpkg.com/@microsoft/vally@0.22.0/dist/graders/types.d.ts#L87-L93) and [184-190](https://unpkg.com/@microsoft/vally@0.22.0/dist/graders/types.d.ts#L184-L190).
[^text-schema]: [Core `dist/eval/validator-schemas.js:6-24`](https://unpkg.com/@microsoft/vally@0.22.0/dist/eval/validator-schemas.js#L6-L24); [core `dist/pipeline/grading.js:639-659`](https://unpkg.com/@microsoft/vally@0.22.0/dist/pipeline/grading.js#L639-L659).
[^text-helpers]: [Core `dist/graders/helpers.js:5-119`](https://unpkg.com/@microsoft/vally@0.22.0/dist/graders/helpers.js#L5-L119).
[^regex]: [Core `dist/utils/checks.js:12-33`](https://unpkg.com/@microsoft/vally@0.22.0/dist/utils/checks.js#L12-L33).
[^workspace-schema]: [Core `dist/eval/validator-schemas.js:34-74`](https://unpkg.com/@microsoft/vally@0.22.0/dist/eval/validator-schemas.js#L34-L74).
[^file-impl]: [Core `dist/graders/static/file-contains-grader.js:38-100`](https://unpkg.com/@microsoft/vally@0.22.0/dist/graders/static/file-contains-grader.js#L38-L100).
[^diff-impl]: [Core `dist/graders/static/diff-match-grader.js:32-93`](https://unpkg.com/@microsoft/vally@0.22.0/dist/graders/static/diff-match-grader.js#L32-L93); Microsoft Vally [`diff-contains` limitations](https://microsoft.github.io/vally/reference/graders/diff-contains/#limitations).
[^tool-impl]: [Core `dist/graders/static/tool-call-grader.js:126-246`](https://unpkg.com/@microsoft/vally@0.22.0/dist/graders/static/tool-call-grader.js#L126-L246), [317-571](https://unpkg.com/@microsoft/vally@0.22.0/dist/graders/static/tool-call-grader.js#L317-L571) and [734-776](https://unpkg.com/@microsoft/vally@0.22.0/dist/graders/static/tool-call-grader.js#L734-L776).
[^budget-schema]: [Core `dist/eval/validator-schemas.js:173-230`](https://unpkg.com/@microsoft/vally@0.22.0/dist/eval/validator-schemas.js#L173-L230).
[^budget-impl]: [Core `dist/graders/static/metric-threshold-grader.js:42-155`](https://unpkg.com/@microsoft/vally@0.22.0/dist/graders/static/metric-threshold-grader.js#L42-L155) and [189-293](https://unpkg.com/@microsoft/vally@0.22.0/dist/graders/static/metric-threshold-grader.js#L189-L293).
[^loop]: [Core `dist/graders/static/loop-outcome-grader.js:34-48`](https://unpkg.com/@microsoft/vally@0.22.0/dist/graders/static/loop-outcome-grader.js#L34-L48).
[^custom-metrics]: [Core `dist/graders/static/custom-metrics-grader.js:12-22`](https://unpkg.com/@microsoft/vally@0.22.0/dist/graders/static/custom-metrics-grader.js#L12-L22) and [209-253](https://unpkg.com/@microsoft/vally@0.22.0/dist/graders/static/custom-metrics-grader.js#L209-L253); Microsoft Vally [`custom-metrics` guide](https://microsoft.github.io/vally/reference/graders/custom-metrics/#where-the-file-is-read-from).
[^command-schema]: [Core `dist/eval/validator-schemas.js:91-124`](https://unpkg.com/@microsoft/vally@0.22.0/dist/eval/validator-schemas.js#L91-L124).
[^run-command]: [Core `dist/graders/static/run-command-grader.js:93-152`](https://unpkg.com/@microsoft/vally@0.22.0/dist/graders/static/run-command-grader.js#L93-L152), [174-208](https://unpkg.com/@microsoft/vally@0.22.0/dist/graders/static/run-command-grader.js#L174-L208) and [369-420](https://unpkg.com/@microsoft/vally@0.22.0/dist/graders/static/run-command-grader.js#L369-L420).
[^run-command-exec]: [Core `dist/graders/static/run-command-grader.js:250-286`](https://unpkg.com/@microsoft/vally@0.22.0/dist/graders/static/run-command-grader.js#L250-L286) and [405-420](https://unpkg.com/@microsoft/vally@0.22.0/dist/graders/static/run-command-grader.js#L405-L420).
[^program]: [Core `dist/graders/static/program-grader.js:15-30`](https://unpkg.com/@microsoft/vally@0.22.0/dist/graders/static/program-grader.js#L15-L30), [59-174](https://unpkg.com/@microsoft/vally@0.22.0/dist/graders/static/program-grader.js#L59-L174), [258-274](https://unpkg.com/@microsoft/vally@0.22.0/dist/graders/static/program-grader.js#L258-L274) and [301-352](https://unpkg.com/@microsoft/vally@0.22.0/dist/graders/static/program-grader.js#L301-L352).
[^result-guard]: [Core `dist/graders/types-guards.js:4-52`](https://unpkg.com/@microsoft/vally@0.22.0/dist/graders/types-guards.js#L4-L52).
[^plugin-cli]: [CLI `dist/commands/cli-common.js:406-419`](https://unpkg.com/@microsoft/vally-cli@0.22.0/dist/commands/cli-common.js#L406-L419).
[^plugin-core]: [Core `dist/graders/discovery.js:14-38`](https://unpkg.com/@microsoft/vally@0.22.0/dist/graders/discovery.js#L14-L38); [core `dist/graders/registry.js:4-24`](https://unpkg.com/@microsoft/vally@0.22.0/dist/graders/registry.js#L4-L24).
[^custom-validation]: [Core `dist/eval/validator.js:456-480`](https://unpkg.com/@microsoft/vally@0.22.0/dist/eval/validator.js#L456-L480).
[^judge-schema]: [Core `dist/eval/validator-schemas.js:131-172`](https://unpkg.com/@microsoft/vally@0.22.0/dist/eval/validator-schemas.js#L131-L172); [core `dist/eval/validator.js:2161-2204`](https://unpkg.com/@microsoft/vally@0.22.0/dist/eval/validator.js#L2161-L2204).
[^prompt]: [Core `dist/graders/llm/prompt-grader.js:15-19`](https://unpkg.com/@microsoft/vally@0.22.0/dist/graders/llm/prompt-grader.js#L15-L19), [70-105](https://unpkg.com/@microsoft/vally@0.22.0/dist/graders/llm/prompt-grader.js#L70-L105) and [319-350](https://unpkg.com/@microsoft/vally@0.22.0/dist/graders/llm/prompt-grader.js#L319-L350).
[^panel]: [Core `dist/graders/llm/panel-grader.js:15-28`](https://unpkg.com/@microsoft/vally@0.22.0/dist/graders/llm/panel-grader.js#L15-L28), [65-87](https://unpkg.com/@microsoft/vally@0.22.0/dist/graders/llm/panel-grader.js#L65-L87), [135-167](https://unpkg.com/@microsoft/vally@0.22.0/dist/graders/llm/panel-grader.js#L135-L167) and [394-461](https://unpkg.com/@microsoft/vally@0.22.0/dist/graders/llm/panel-grader.js#L394-L461).
[^consensus]: [Core `dist/graders/llm/aggregation.js:18-35`](https://unpkg.com/@microsoft/vally@0.22.0/dist/graders/llm/aggregation.js#L18-L35) and [53-81](https://unpkg.com/@microsoft/vally@0.22.0/dist/graders/llm/aggregation.js#L53-L81).
[^scales]: [Core `dist/graders/llm/types.js:24-41`](https://unpkg.com/@microsoft/vally@0.22.0/dist/graders/llm/types.js#L24-L41).
[^judge-evidence]: [Core `dist/graders/llm/evidence.js:9-20`](https://unpkg.com/@microsoft/vally@0.22.0/dist/graders/llm/evidence.js#L9-L20) and [215-251](https://unpkg.com/@microsoft/vally@0.22.0/dist/graders/llm/evidence.js#L215-L251).
[^judge-client]: [Core `dist/graders/llm/llm-client.js:152-173`](https://unpkg.com/@microsoft/vally@0.22.0/dist/graders/llm/llm-client.js#L152-L173) and [497-522](https://unpkg.com/@microsoft/vally@0.22.0/dist/graders/llm/llm-client.js#L497-L522).
[^eval-cli]: [CLI `dist/commands/eval.js:69-72`](https://unpkg.com/@microsoft/vally-cli@0.22.0/dist/commands/eval.js#L69-L72); [core `dist/pipeline/trial-runner.js:216-237`](https://unpkg.com/@microsoft/vally@0.22.0/dist/pipeline/trial-runner.js#L216-L237).
[^grade-cli]: [CLI `dist/commands/grade.js:530-545`](https://unpkg.com/@microsoft/vally-cli@0.22.0/dist/commands/grade.js#L530-L545) and [633-654](https://unpkg.com/@microsoft/vally-cli@0.22.0/dist/commands/grade.js#L633-L654).
[^grade-impl]: [CLI `dist/commands/grade.js:1210-1257`](https://unpkg.com/@microsoft/vally-cli@0.22.0/dist/commands/grade.js#L1210-L1257) and [1297-1314](https://unpkg.com/@microsoft/vally-cli@0.22.0/dist/commands/grade.js#L1297-L1314).
[^oracle]: [CLI `dist/commands/oracle.js:142-155`](https://unpkg.com/@microsoft/vally-cli@0.22.0/dist/commands/oracle.js#L142-L155); [core `dist/pipeline/oracle.js:479-533`](https://unpkg.com/@microsoft/vally@0.22.0/dist/pipeline/oracle.js#L479-L533) and [716-768](https://unpkg.com/@microsoft/vally@0.22.0/dist/pipeline/oracle.js#L716-L768).
