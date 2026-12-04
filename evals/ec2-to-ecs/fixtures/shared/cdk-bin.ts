import { GuRoot } from "@guardian/cdk/lib/constructs/root";
import { MyService } from "../lib/myservice";

const app = new GuRoot();
new MyService(app, "MyService-CODE", { stack: "example", stage: "CODE" });
new MyService(app, "MyService-PROD", { stack: "example", stage: "PROD" });
