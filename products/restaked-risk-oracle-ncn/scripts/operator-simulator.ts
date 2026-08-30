import { sentryNetConfig } from "../lib/config";
import {
  aggregateVotes,
  buildDemoVotes,
  getConsumerPolicyState,
  type ScenarioMode,
  shouldAllowConsumerAction,
  validateRiskConfig,
} from "../lib/risk";

const scenario = parseScenario(process.argv[2]);
const configHealth = validateRiskConfig(
  sentryNetConfig.feeds,
  sentryNetConfig.operators,
  sentryNetConfig.quorum,
);

if (!configHealth.ok) {
  throw new Error(`Invalid SentryNet config: ${configHealth.errors.join(" ")}`);
}

const nowUnix = Math.floor(Date.now() / 1000);
const votes = buildDemoVotes(
  sentryNetConfig.feeds,
  sentryNetConfig.operators,
  nowUnix,
  scenario,
);

const reports = sentryNetConfig.feeds.map((feed) =>
  aggregateVotes(
    feed,
    votes,
    sentryNetConfig.quorum,
    nowUnix,
    sentryNetConfig.operators,
  ),
);

console.log("SentryNet operator simulator");
console.log(`cluster=${sentryNetConfig.cluster.name}`);
console.log(`scenario=${scenario}`);
console.log(`requiredVotes=${sentryNetConfig.quorum.requiredVotes}`);

for (const report of reports) {
  console.log(
    [
      report.feedId,
      `value=${report.value}`,
      `severity=${report.severity}`,
      `votes=${report.votes.length}`,
      `rejected=${report.rejectedVotes.length}`,
      `quorum=${report.quorumMet}`,
      `stale=${report.stale}`,
      `consumerAllowed=${shouldAllowConsumerAction(report)}`,
      `policy="${getConsumerPolicyState(report).reason}"`,
    ].join(" "),
  );
}

function parseScenario(value: string | undefined): ScenarioMode {
  const scenarios: ScenarioMode[] = [
    "nominal",
    "breach",
    "quorum_gap",
    "stale",
    "empty",
    "invalid_evidence",
  ];

  if (!value) {
    return "nominal";
  }

  if (scenarios.includes(value as ScenarioMode)) {
    return value as ScenarioMode;
  }

  throw new Error(
    `Unknown scenario "${value}". Use one of: ${scenarios.join(", ")}`,
  );
}
