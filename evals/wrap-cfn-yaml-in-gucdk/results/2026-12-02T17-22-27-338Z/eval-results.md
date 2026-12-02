## Eval Results

> Timestamp: 2026-12-02T17:25:56.696Z

What does /wrap-cfn-yaml-in-gucdk change in guardian/flexible-restorer and guardian/workflow-frontend? Each stimulus starts from the parent of a commit that wrapped a CloudFormation YAML in GuCDK (for workflow-frontend, plus the YAML it added), and invokes the skill on that YAML. Each stimulus checks the YAML is unchanged (renaming it is fine).

> **Environment**: 1 command · 1 skill · 1 env var

#### ⚠️ Warnings

- `[scoring-defaults-applied] Multiple graders with no scoring config` at scoring

| Stimulus | Environment | Skills | Graders | Pass Rate | pass@k | pass^k | Duration (median) | Tokens (median) | Turns (median) | Tool Calls (median) | Verdict |
|---|---|---|---|---|---|---|---|---|---|---|---|
| flexible-restorer | <details><summary>git: `adca2a25887bfd74723458a536958857774d37b7` · 1 command · 1 skill · 1 env var</summary>Git: clone @ `adca2a25887bfd74723458a536958857774d37b7` from `https://github.com/guardian/flexible-restorer.git`<br/>Commands: `git remote remove origin`<br/>Skills: `../../plugins/devx-ai-and-automation.cdk-migration/skills/wrap-cfn-yaml-in-gucdk`<br/>Env: `CDK_CONTEXT_JSON`</details> | `wrap-cfn-yaml-in-gucdk` (3×) | ✅ flexible-restorer-generated-diff 3/3<br>✅ flexible-restorer-yaml-unchanged 3/3<br>✅ flexible-restorer-changed-ci-yml 3/3<br>✅ flexible-restorer-changed-cdk-bin 3/3<br>✅ flexible-restorer-changed-cdk-snapshot 3/3<br>✅ flexible-restorer-changed-cdk-test 3/3<br>✅ flexible-restorer-changed-cdk-stack 3/3<br>✅ flexible-restorer-changed-cdk-package-lock 3/3<br>✅ flexible-restorer-changed-cdk-package 3/3<br>✅ flexible-restorer-changed-riff-raff 3/3<br>✅ flexible-restorer-named-live-stacks 3/3<br>✅ flexible-restorer-uploaded-stage-templates 3/3 | 3/3 | 100.0% | 100.0% | 2m 09s | 704,057 | 22 | <details><summary>22 calls (median)</summary>total across 3 trials: bash: 57, edit: 8, create: 4</details> | ✅ [^1] |
| workflow-frontend | <details><summary>git: `c66728e0e5c3c6bbd2a57735170194f2e0b52d01` · 1 file · 2 commands · 1 skill · 1 env var</summary>Git: clone @ `c66728e0e5c3c6bbd2a57735170194f2e0b52d01` from `https://github.com/guardian/workflow-frontend.git`<br/>Files: `fixtures/workflow-frontend/workflow-frontend.cfn.yaml` → `cloudformation/workflow-frontend.cfn.yaml`<br/>Commands: `git remote remove origin`, `git add cloudformation/workflow-frontend.cfn.yaml &amp;&amp; git -c user.name=eval -c user.email=eval@example.com commit -qm 'Add the CloudFormation template'`<br/>Skills: `../../plugins/devx-ai-and-automation.cdk-migration/skills/wrap-cfn-yaml-in-gucdk`<br/>Env: `CDK_CONTEXT_JSON`</details> | `wrap-cfn-yaml-in-gucdk` (3×) | ✅ workflow-frontend-generated-diff 3/3<br>✅ workflow-frontend-yaml-unchanged 3/3<br>✅ workflow-frontend-changed-ci-yml 3/3<br>✅ workflow-frontend-changed-cdk-bin 3/3<br>✅ workflow-frontend-changed-cdk-snapshot 3/3<br>✅ workflow-frontend-changed-cdk-test 3/3<br>✅ workflow-frontend-changed-cdk-stack 3/3<br>✅ workflow-frontend-changed-cdk-package-lock 3/3<br>✅ workflow-frontend-changed-cdk-package 3/3<br>✅ workflow-frontend-changed-riff-raff 3/3<br>✅ workflow-frontend-named-live-stacks 3/3<br>✅ workflow-frontend-uploaded-stage-templates 3/3 | 3/3 | 100.0% | 100.0% | 2m 02s | 680,133 | 20 | <details><summary>30 calls (median)</summary>total across 3 trials: bash: 63, edit: 21, create: 6</details> | ✅ |

[^1]: Trial durations: 1m 27s – 2m 22s


> Model: claude-sonnet-5.5 | Executor: copilot-sdk
