# CDK migration

Use [`/wrap-cfn-yaml-in-gucdk`](skills/wrap-cfn-yaml-in-gucdk/SKILL.md) to wrap
an existing CloudFormation YAML template in a GuCDK stack using `CfnInclude`, so
the synthesised template differs from the YAML only by tags.
