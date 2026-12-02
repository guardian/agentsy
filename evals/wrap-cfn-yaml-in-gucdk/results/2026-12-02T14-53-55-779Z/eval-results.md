## Eval Results

> Timestamp: 2026-12-02T14:55:10.156Z

What does /wrap-cfn-yaml-in-gucdk change in guardian/flexible-restorer and guardian/workflow-frontend? Each stimulus starts from the parent of a commit that wrapped a CloudFormation YAML in GuCDK (for workflow-frontend, plus the YAML it added), and invokes the skill on that YAML. Each stimulus checks the YAML is unchanged (renaming it is fine), and each run's report.html shows the agent's diff next to the real commit's (fixtures/&lt;stimulus&gt;/reference.diff) and the full trace.

> **Environment**: 1 command · 1 skill · 1 env var

#### ⚠️ Warnings

- `[scoring-defaults-applied] Multiple graders with no scoring config` at scoring

| Stimulus | Environment | Skills | Graders | Pass Rate | Duration | Tokens | Turns | Tool Calls | Verdict |
|---|---|---|---|---|---|---|---|---|---|
| flexible-restorer | <details><summary>git: `adca2a25887bfd74723458a536958857774d37b7` · 1 command · 1 skill · 1 env var</summary>Git: clone @ `adca2a25887bfd74723458a536958857774d37b7` from `https://github.com/guardian/flexible-restorer.git`<br/>Commands: `git remote remove origin`<br/>Skills: `../../plugins/devx-ai-and-automation.cdk-migration/skills/wrap-cfn-yaml-in-gucdk`<br/>Env: `CDK_CONTEXT_JSON`</details> | `wrap-cfn-yaml-in-gucdk` | ✅ flexible-restorer-generated-diff 1/1<br>✅ flexible-restorer-yaml-unchanged 1/1<br>✅ flexible-restorer-changed-ci-yml 1/1<br>✅ flexible-restorer-changed-cdk-bin 1/1<br>✅ flexible-restorer-changed-cdk-snapshot 1/1<br>✅ flexible-restorer-changed-cdk-test 1/1<br>✅ flexible-restorer-changed-cdk-stack 1/1<br>✅ flexible-restorer-changed-cdk-package-lock 1/1<br>✅ flexible-restorer-changed-cdk-package 1/1<br>✅ flexible-restorer-changed-riff-raff 1/1<br>✅ flexible-restorer-named-live-stacks 1/1<br>✅ flexible-restorer-uploaded-stage-templates 1/1 | 1/1 | 1m 12s | 328,289 | 11 | <details><summary>13 calls</summary>bash: 9, create: 3, edit: 1</details> | ✅ |
| workflow-frontend | <details><summary>git: `c66728e0e5c3c6bbd2a57735170194f2e0b52d01` · 1 file · 2 commands · 1 skill · 1 env var</summary>Git: clone @ `c66728e0e5c3c6bbd2a57735170194f2e0b52d01` from `https://github.com/guardian/workflow-frontend.git`<br/>Files: `fixtures/workflow-frontend/workflow-frontend.cfn.yaml` → `cloudformation/workflow-frontend.cfn.yaml`<br/>Commands: `git remote remove origin`, `git add cloudformation/workflow-frontend.cfn.yaml &amp;&amp; git -c user.name=eval -c user.email=eval@example.com commit -qm 'Add the CloudFormation template'`<br/>Skills: `../../plugins/devx-ai-and-automation.cdk-migration/skills/wrap-cfn-yaml-in-gucdk`<br/>Env: `CDK_CONTEXT_JSON`</details> | `wrap-cfn-yaml-in-gucdk` | ✅ workflow-frontend-generated-diff 1/1<br>✅ workflow-frontend-yaml-unchanged 1/1<br>✅ workflow-frontend-changed-ci-yml 1/1<br>✅ workflow-frontend-changed-cdk-bin 1/1<br>✅ workflow-frontend-changed-cdk-snapshot 1/1<br>✅ workflow-frontend-changed-cdk-test 1/1<br>✅ workflow-frontend-changed-cdk-stack 1/1<br>✅ workflow-frontend-changed-cdk-package-lock 1/1<br>✅ workflow-frontend-changed-cdk-package 1/1<br>✅ workflow-frontend-changed-riff-raff 1/1<br>✅ workflow-frontend-named-live-stacks 1/1<br>✅ workflow-frontend-uploaded-stage-templates 1/1 | 1/1 | 1m 09s | 324,501 | 11 | <details><summary>10 calls</summary>bash: 10</details> | ✅ |

> Model: claude-sonnet-5.5 | Executor: copilot-sdk
