import { GuEc2App } from "@guardian/cdk";
import { AccessScope } from "@guardian/cdk/lib/constants";
import type { GuStackProps } from "@guardian/cdk/lib/constructs/core";
import { GuStack } from "@guardian/cdk/lib/constructs/core";
import type { App } from "aws-cdk-lib";
import { InstanceClass, InstanceSize, InstanceType } from "aws-cdk-lib/aws-ec2";

export class MyService extends GuStack {
  constructor(scope: App, id: string, props: GuStackProps) {
    super(scope, id, props);

    const app = "myservice";

    new GuEc2App(this, {
      app,
      applicationPort: 9000,
      access: { scope: AccessScope.PUBLIC },
      instanceType: InstanceType.of(InstanceClass.T4G, InstanceSize.MICRO),
      certificateProps: { domainName: "myservice.example.com" },
      monitoringConfiguration: { noMonitoring: true },
      scaling: { minimumInstances: 1, maximumInstances: 2 },
      userData: {
        distributable: {
          fileName: "myservice.tgz",
          executionStatement: "tar -xzf myservice.tgz && ./myservice/bin/myservice",
        },
      },
      roleConfiguration: { additionalPolicies: [] },
    });
  }
}
