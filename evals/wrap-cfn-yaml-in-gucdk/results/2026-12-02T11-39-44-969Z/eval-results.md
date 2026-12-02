## Eval Results

> Timestamp: 2026-12-02T11:42:00.407Z

What does /wrap-cfn-yaml-in-gucdk change in guardian/flexible-restorer and guardian/workflow-frontend? Each stimulus starts from the parent of a commit that wrapped a CloudFormation YAML in GuCDK (for workflow-frontend, plus the YAML it added), and invokes the skill on that YAML. Each stimulus checks the YAML is unchanged (renaming it is fine), and the results.html next to this file shows the agent's diff next to the real commit's (fixtures/&lt;stimulus&gt;/reference.diff) and the full trace.

> **Environment**: 1 skill · 1 env var

#### ⚠️ Warnings

- `[scoring-defaults-applied] Multiple graders with no scoring config` at scoring

| Stimulus | Environment | Skills | Graders | Pass Rate | Duration | Tokens | Turns | Tool Calls | Verdict |
|---|---|---|---|---|---|---|---|---|---|
| flexible-restorer | <details><summary>git: `adca2a25887bfd74723458a536958857774d37b7` · 1 skill · 1 env var</summary>Git: worktree @ `adca2a25887bfd74723458a536958857774d37b7` from `.repos/flexible-restorer`<br/>Skills: `../../plugins/devx-ai-and-automation.cdk-migration/skills/wrap-cfn-yaml-in-gucdk`<br/>Env: `CDK_CONTEXT_JSON`</details> | `wrap-cfn-yaml-in-gucdk` | ✅ flexible-restorer-generated-diff 1/1<br>✅ flexible-restorer-yaml-unchanged 1/1<br>✅ flexible-restorer-no-files-missing-from-diff 1/1 | 1/1 | 1m 57s | 282,252 | 10 | <details><summary>11 calls</summary>bash: 9, edit: 2</details> | ✅ |
| workflow-frontend | <details><summary>git: `59c2298f62506a01de8e84d8466c173e06822fa4` · 1 skill · 1 env var</summary>Git: worktree @ `59c2298f62506a01de8e84d8466c173e06822fa4` from `.repos/workflow-frontend`<br/>Skills: `../../plugins/devx-ai-and-automation.cdk-migration/skills/wrap-cfn-yaml-in-gucdk`<br/>Env: `CDK_CONTEXT_JSON`</details> | `wrap-cfn-yaml-in-gucdk` | ✅ workflow-frontend-generated-diff 1/1<br>✅ workflow-frontend-yaml-unchanged 1/1<br>✅ workflow-frontend-no-files-missing-from-diff 1/1 | 1/1 | 2m 13s | 465,558 | 15 | <details><summary>16 calls</summary>bash: 13, create: 3</details> | ✅ |

> Model: claude-sonnet-5.5 | Executor: copilot-sdk
