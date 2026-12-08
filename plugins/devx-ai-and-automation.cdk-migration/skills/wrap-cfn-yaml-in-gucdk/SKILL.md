---
name: wrap-cfn-yaml-in-gucdk
description: Wrap an existing CloudFormation YAML template in a GuCDK stack using CfnInclude, so the synthesised template differs from the YAML only by tags.
---

Wrap the existing CloudFormation YAML in GuCDK without changing any infrastructure, so that CDK merely wraps the template (`CDK(cfn.yaml) -> cfn.json`).

Before scaffolding, identify the stages from the repository's deployment configuration and the CloudFormation template. If there is no explicit deployment stage list, look for stage-specific template mappings and deployment references. The template's `Stage` default and `amiTags.AmigoStage` are not deployment filters: the latter selects an AMI. Do not assume PROD is the only stage when the template has explicit configuration for CODE as well.

1. If the repo has no `cdk/` project, create one with `npx @guardian/cdk@latest new --app <app> --stack <stack> --stage <STAGE> --package-manager npm --yaml-template-location <path>`, taking `<app>` and `<stack>` from the app's `riff-raff.yaml` and repeating `--stage` for each stage the YAML is deployed to, even if the rest of the repo uses yarn. Otherwise:
   - add a new `GuStack` subclass in `cdk/lib/<app>.ts`, where `<app>` is the app name from the app's `riff-raff.yaml`, whose constructor does nothing but `new CfnInclude(this, 'YamlTemplate', { templateFile: join(__dirname, '<relative path to yaml>') })`;
   - export `GuStackProps` for each stage the YAML is deployed to (with `app` and `stack` taken from the app's `riff-raff.yaml`) and instantiate one stack per stage in `cdk/bin/cdk.ts`;
   - add `cdk/lib/<app>.test.ts` with one `Template.fromStack(...).toJSON()` `toMatchSnapshot()` test per stage, mirroring the existing tests in `cdk/lib`.

   Either way, when the app's Riff-Raff deployment names its CloudFormation stack (`cloudFormationStackByTags: false`), set `cloudFormationStackName` in each stage's stack props in `cdk/bin/cdk.ts` to that live stack's name, so CDK targets the existing stack. Riff-Raff builds the name from the deployment's parameters: `cloudFormationStackName` (the deployment's name if unset), prefixed with `<stack>-` unless `prependStackToCloudFormationStackName: false`, and suffixed with `-<STAGE>` unless `appendStageToCloudFormationStackName: false`. For example, `cloudFormationStackName: Flexible-Restorer` with `prependStackToCloudFormationStackName: false` names the PROD stack `Flexible-Restorer-PROD`.

   The tests must run on Jest, so the snapshots land in `cdk/lib/__snapshots__/<app>.test.ts.snap`. If `new` generated `node:test` tests, switch them to Jest (`jest` and `ts-jest`, configured under the `jest` key of `cdk/package.json` rather than in a `jest.config.js`, with `testMatch: ["<rootDir>/lib/**/*.test.ts"]`, the `ts-jest` transform and a `jest.setup.js` in `setupFilesAfterEnv` that does `jest.mock("@guardian/cdk/lib/constants/tracking-tag")`), and unignore any Jest `.js` files in `cdk/.gitignore`, which ignores `*.js`.

   Do not modify, reformat or move the YAML's resources, parameters, outputs or logical IDs, and do not introduce any GuCDK patterns or constructs.
2. Make the app's `riff-raff.yaml` deploy the synthesised templates through a `cloud-formation` deployment with `templateStagePaths` pointing at `<StackId>-<STAGE>.template.json`:
   - if it has a `cloud-formation` deployment, switch it from `templatePath` to `templateStagePaths`;
   - if it has an `ami-cloudformation-parameter` deployment instead, replace it with a `cloud-formation` one that keeps its parameters (`cloudFormationStackName`, `amiTags`, …), adds `amiParameter` set to the YAML's AMI parameter, and that the deployments which depended on the old one now depend on.

   Then make sure its CI workflow sets up Node from an `.nvmrc` (the repo's, if CI already uses one that GuCDK supports, otherwise a new `cdk/.nvmrc` with the latest Node LTS) rather than a hardcoded version, runs `npm ci`, `npm run lint`, `npm test` and `npm run synth` in `cdk/`, and uploads each stage's `cdk/cdk.out/<StackId>-<STAGE>.template.json`, listed file by file, under that deployment's name in the Riff-Raff bundle's `contentDirectories`.
3. Run `npm run lint` and `npm test -- -u` in `cdk/`, then run `npm run diff -- --template <path to yaml> <StackId>` for each stage, where `<StackId>` is the ID passed to the stack in `cdk/bin/cdk.ts` (e.g. `Trigr-PROD` for `new Trigr(app, "Trigr-PROD", { stack: "ophan", stage: "PROD" })`). Do not set `withoutTags` on the stack props to quieten the diff.

Treat the work as done only when the diff shows nothing except added `Tags` and `gu:cdk` metadata. If it shows anything else, most often a parameter clash with GuCDK (e.g. `VpcId`, `LoggingStreamName`), stop and report it instead of changing the template to make it pass.