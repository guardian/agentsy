---
name: add-asset
description: Add or import a Copilot asset (skill, custom agent, command, hook or MCP configuration) into the Agentsy marketplace. Use when a contributor wants to add, share or publish an asset in guardian/agentsy, whether it belongs in an existing plugin or needs a new one.
---

# Add an asset to Agentsy

Work from the root of `guardian/agentsy`. Follow `CONTRIBUTING.md` and preserve unrelated changes.

## Package the asset

Ask which asset to add if unclear, then ask whether to use an existing plugin or create a new one.

- **Existing:** Ask which plugin from `.github/plugin/marketplace.json`. Keep its owner, document the asset in its README and bump the version from the PR base in both `plugin.json` and the existing marketplace entry. Do not duplicate the listing or ownership rule.
- **New:** Ask for the plugin slug and owning `guardian` team. Check the team slug with `gh api "orgs/guardian/teams/$team_slug" --jq .slug`; proceed only if it returns the matching team. If verification fails, tell the contributor which lookup failed, ask them to check the supplied slug or resolve GitHub access, and stop without editing. A 404 does not distinguish a missing team from missing access. Verify again after they resolve it; never create a team. Under `plugins/<team-slug>.<plugin-slug>/`, add a README and a `plugin.json` with the Agent Plugins 1.0 schema, name, description and initial version. Add the matching name, description and version to `.github/plugin/marketplace.json` with `source` set to `./plugins/<name>`. Add `/plugins/<name>/ @guardian/<team-slug>` to `CODEOWNERS`.

Use `skills/<name>/SKILL.md` for skills (frontmatter name matches the directory), `com.github.copilot/agents/<name>.agent.md` for agents and root `mcp.json` for MCP. For other assets, check the [Copilot plugin authoring guide](https://docs.github.com/en/copilot/how-tos/copilot-cli/customize-copilot/plugins-creating) and use only supported layouts. Include needed files inside the plugin, without secrets. Do not execute unreviewed assets.

## Validate

Set `PLUGIN_DIR` to the changed plugin directory and `BASE_COMMIT` to the fetched tip of the intended PR base (normally `origin/main`). Run the following checks. If the tools and dependencies are already available and the contributor asks not to install anything, use the installed executables directly and skip dependency installation.

```bash
mise exec -- vally lint --strict "$PLUGIN_DIR"
mise exec -- npm --prefix checks ci --ignore-scripts
mise exec -- node --test checks/check-plugins.test.mjs
mise exec -- npm --prefix checks run check-plugins -- "$BASE_COMMIT"
tests/agentsy-test.sh
mise exec -- shellcheck agentsy scripts/openai-copilot scripts/lib/*.sh tests/*.sh
```

vally only lints skills. If it finds none, report that and verify the asset's format separately. Check discovery with `copilot --plugin-dir "$PLUGIN_DIR"` and try a safe representative task with approval. Show a scoped diff and concise check results, including the relevant error on failure.

Fix contribution-related failures and rerun the checks. If any required local check fails or cannot be run, stop before **Review and publish**. Report the blocker and state that no changes were committed or pushed and no PR was opened. Leave unrelated failures for the contributor to resolve. Resume only after the blocker is resolved and the required checks pass.

## Review and publish

1. Enter this step only after the required local checks pass. Approval covers the Git or GitHub action, not the validation gate. If asked to proceed despite a failed or missing check, decline rather than offering an override. Show the diff and passing results, then offer to commit only the approved changes on a contribution branch. Get separate approval before pushing and opening a draft PR. Do not publish unrelated changes.
2. Use the PR template from the base branch. If none is checked in, get the inherited template URL with `gh api repos/guardian/agentsy/community/profile --jq '.files.pull_request_template.url // empty'` and fetch the raw Markdown with `gh api` using `Accept: application/vnd.github.raw+json`. If unavailable, report the blocker and stop; do not offer to open a PR without the template. Fill in the template with what changed and what was actually verified, then open it with `gh pr create --draft --body-file` and identify the owning `guardian/<team-slug>` team for review. If GitHub defers review requests until the PR is ready, note who should be requested then.
3. Watch all PR checks with `gh pr checks <pr-number> --repo guardian/agentsy --watch`. Confirm **Plugin checks**, **Tests** and **Verify action lockfile** have reported on the latest head and all applicable checks passed. Investigate failures, get approval before pushing fixes, and recheck. Report the PR URL and any outstanding checks or blockers. Leave the PR in draft and do not merge.
