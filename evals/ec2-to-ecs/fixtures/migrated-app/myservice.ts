import { GuLoadBalancedAppExperimental } from "@guardian/cdk/lib/experimental/patterns/gu-load-balanced-app";
import { AccessScope } from "@guardian/cdk/lib/constants";
import type { GuStackProps } from "@guardian/cdk/lib/constructs/core";
import { GuStack } from "@guardian/cdk/lib/constructs/core";
import type { App } from "aws-cdk-lib";
import { InstanceClass, InstanceSize, InstanceType } from "aws-cdk-lib/aws-ec2";

export class MyService extends GuStack {
  constructor(scope: App, id: string, props: GuStackProps) {
    super(scope, id, props);

    const app = "myservice";

    new GuLoadBalancedAppExperimental(this, {
      app,
      applicationPort: 9000,
      access: { scope: AccessScope.PUBLIC },
      certificateProps: { domainName: "myservice.example.com" },
      monitoringConfiguration: { noMonitoring: true },
      ec2Props: {
        instanceType: InstanceType.of(InstanceClass.T4G, InstanceSize.MICRO),
        scaling: { minimumInstances: 1, maximumInstances: 2 },
        userData: [
          "#!/bin/bash -ev",
          "mkdir -p /etc/myservice /opt/myservice",
          `aws s3 cp s3://myservice-config/${props.stage}/application.conf /etc/myservice/application.conf`,
          `aws s3 cp s3://myservice-config/${props.stage}/settings.conf /etc/myservice/settings.conf`,
          `aws s3 cp s3://myservice-config/${props.stage}/logback.xml /opt/myservice/logback.xml`,
          `aws s3 cp s3://myservice-artifacts/${props.stage}/myservice.tgz /opt/myservice/myservice.tgz`,
          "tar -xzf /opt/myservice/myservice.tgz -C /opt/myservice",
          "/opt/myservice/bin/myservice -Dconfig.file=/etc/myservice/application.conf",
        ].join("\n"),
      },
    });
  }
}
