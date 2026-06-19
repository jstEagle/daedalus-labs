import { sentryNetConfig } from "../lib/config";
import { buildInitializationPlan } from "../lib/initialization";

const plan = buildInitializationPlan({
  cluster: sentryNetConfig.cluster.name,
  feeds: sentryNetConfig.feeds,
  operators: sentryNetConfig.operators,
  programId: sentryNetConfig.programs.riskOracleQuorum,
  quorum: sentryNetConfig.quorum,
});

console.log(JSON.stringify(plan, null, 2));
