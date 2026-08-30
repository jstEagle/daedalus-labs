export type Severity = "nominal" | "watch" | "breach";

export type FeedDefinition = {
  id: string;
  name: string;
  kind: string;
  protocol: string;
  unit: string;
  description: string;
  thresholds: {
    warn: number;
    critical: number;
  };
  policyAction: string;
  consumer: string;
};

export type OperatorDefinition = {
  id: string;
  label: string;
  publicKey: string;
  weight: number;
};

export type RiskVote = {
  feedId: string;
  operatorId: string;
  slot: number;
  observedAtUnix: number;
  value: number;
  evidenceUri: string;
};

export type RejectedRiskVote = {
  vote: RiskVote;
  reason: string;
};

export type ConsensusReport = {
  feedId: string;
  slot: number;
  value: number;
  severity: Severity;
  votes: RiskVote[];
  rejectedVotes: RejectedRiskVote[];
  quorumMet: boolean;
  stale: boolean;
  policyAction: string;
  updatedAtUnix: number;
};

export type QuorumConfig = {
  requiredVotes: number;
  staleAfterSeconds: number;
};

export type ScenarioMode =
  | "nominal"
  | "breach"
  | "quorum_gap"
  | "stale"
  | "empty"
  | "invalid_evidence";

export type ConsumerPolicyState = {
  allowed: boolean;
  label: string;
  reason: string;
};

export type ConfigValidationResult = {
  ok: boolean;
  errors: string[];
};

export function validateRiskConfig(
  feeds: FeedDefinition[],
  operators: OperatorDefinition[],
  quorum: QuorumConfig,
): ConfigValidationResult {
  const errors: string[] = [];
  const operatorIds = new Set<string>();
  const operatorKeys = new Set<string>();
  const feedIds = new Set<string>();

  if (quorum.requiredVotes <= 0) {
    errors.push("Quorum must require at least one operator vote.");
  }

  if (quorum.staleAfterSeconds <= 0) {
    errors.push("Stale threshold must be a positive number of seconds.");
  }

  if (quorum.requiredVotes > operators.length) {
    errors.push("Quorum requires more votes than configured operators.");
  }

  for (const operator of operators) {
    if (operatorIds.has(operator.id)) {
      errors.push(`Duplicate operator id: ${operator.id}.`);
    }
    operatorIds.add(operator.id);

    if (operatorKeys.has(operator.publicKey)) {
      errors.push(`Duplicate operator public key: ${operator.publicKey}.`);
    }
    operatorKeys.add(operator.publicKey);

    if (operator.weight <= 0) {
      errors.push(`Operator ${operator.id} must have positive weight.`);
    }

    if (!isLikelyBase58PublicKey(operator.publicKey)) {
      errors.push(`Operator ${operator.id} has an invalid public key.`);
    }
  }

  for (const feed of feeds) {
    if (feedIds.has(feed.id)) {
      errors.push(`Duplicate feed id: ${feed.id}.`);
    }
    feedIds.add(feed.id);

    if (feed.thresholds.warn > feed.thresholds.critical) {
      errors.push(`Feed ${feed.id} warn threshold exceeds critical threshold.`);
    }
  }

  return {
    ok: errors.length === 0,
    errors,
  };
}

export function classifySeverity(feed: FeedDefinition, value: number): Severity {
  if (value >= feed.thresholds.critical) {
    return "breach";
  }

  if (value >= feed.thresholds.warn) {
    return "watch";
  }

  return "nominal";
}

export function normalizeFeedVotes(feedId: string, votes: RiskVote[]): RiskVote[] {
  const latestByOperator = new Map<string, RiskVote>();

  for (const vote of votes) {
    if (vote.feedId !== feedId) {
      continue;
    }

    const existing = latestByOperator.get(vote.operatorId);
    if (
      !existing ||
      vote.observedAtUnix > existing.observedAtUnix ||
      (vote.observedAtUnix === existing.observedAtUnix && vote.slot > existing.slot)
    ) {
      latestByOperator.set(vote.operatorId, vote);
    }
  }

  return [...latestByOperator.values()].sort((a, b) =>
    a.operatorId.localeCompare(b.operatorId),
  );
}

export function validateRiskVotes(
  feedId: string,
  votes: RiskVote[],
  operators: OperatorDefinition[],
): { accepted: RiskVote[]; rejected: RejectedRiskVote[] } {
  const authorizedOperators = new Set(operators.map((operator) => operator.id));
  const accepted: RiskVote[] = [];
  const rejected: RejectedRiskVote[] = [];

  for (const vote of votes) {
    if (vote.feedId !== feedId) {
      continue;
    }

    if (!authorizedOperators.has(vote.operatorId)) {
      rejected.push({
        vote,
        reason: "Signer is not authorized for this feed.",
      });
      continue;
    }

    if (vote.slot <= 0) {
      rejected.push({
        vote,
        reason: "Observed slot must be greater than zero.",
      });
      continue;
    }

    if (vote.evidenceUri.trim().length === 0) {
      rejected.push({
        vote,
        reason: "Evidence reference must not be empty.",
      });
      continue;
    }

    accepted.push(vote);
  }

  return { accepted, rejected };
}

export function aggregateVotes(
  feed: FeedDefinition,
  votes: RiskVote[],
  quorum: QuorumConfig,
  nowUnix: number,
  operators: OperatorDefinition[] = [],
): ConsensusReport {
  const { accepted, rejected } =
    operators.length > 0
      ? validateRiskVotes(feed.id, votes, operators)
      : { accepted: votes, rejected: [] };
  const feedVotes = normalizeFeedVotes(feed.id, accepted);
  const latestVoteUnix = feedVotes.reduce(
    (latest, vote) => Math.max(latest, vote.observedAtUnix),
    0,
  );
  const value =
    feedVotes.length === 0
      ? 0
      : Number(
          (
            feedVotes.reduce((sum, vote) => sum + vote.value, 0) /
            feedVotes.length
          ).toFixed(2),
        );
  const latestSlot = feedVotes.reduce(
    (latest, vote) => Math.max(latest, vote.slot),
    0,
  );
  const stale =
    latestVoteUnix === 0 || nowUnix - latestVoteUnix > quorum.staleAfterSeconds;
  const quorumMet = feedVotes.length >= quorum.requiredVotes;

  return {
    feedId: feed.id,
    slot: latestSlot,
    value,
    severity: classifySeverity(feed, value),
    votes: feedVotes,
    rejectedVotes: rejected,
    quorumMet,
    stale,
    policyAction: feed.policyAction,
    updatedAtUnix: latestVoteUnix,
  };
}

export function shouldAllowConsumerAction(report: ConsensusReport): boolean {
  return report.quorumMet && !report.stale && report.severity !== "breach";
}

export function getConsumerPolicyState(
  report: ConsensusReport,
): ConsumerPolicyState {
  if (!report.quorumMet) {
    return {
      allowed: false,
      label: "Paused",
      reason: "Feed quorum not met. Policy action is paused.",
    };
  }

  if (report.stale) {
    return {
      allowed: false,
      label: "Paused",
      reason: "Report stale. Policy action is paused.",
    };
  }

  if (report.severity === "breach") {
    return {
      allowed: false,
      label: "Paused",
      reason: "Risk threshold breached. Policy action is paused.",
    };
  }

  return {
    allowed: true,
    label: "Ready",
    reason: "Consensus reached. Consumer policy read is allowed.",
  };
}

export function buildDemoVotes(
  feeds: FeedDefinition[],
  operators: OperatorDefinition[],
  nowUnix: number,
  scenario: ScenarioMode = "nominal",
): RiskVote[] {
  if (scenario === "empty") {
    return [];
  }

  const demoVotes = feeds.flatMap((feed, feedIndex) => {
    const operatorCount =
      scenario === "quorum_gap"
        ? Math.max(0, sentryRequiredOperatorCount(operators.length) - 1)
        : Math.min(operators.length, 3 + (feedIndex % 2));
    const observedAtOffset =
      scenario === "stale" ? 620 : feedIndex * 70;

    return operators.slice(0, operatorCount).map((operator, operatorIndex) => {
      const baseline =
        scenario === "breach"
          ? feed.thresholds.critical + feed.thresholds.warn * 0.24
          : feed.thresholds.warn * 0.62 + feedIndex;
      const pressure = operatorIndex * 0.35 + feedIndex * 0.72;

      return {
        feedId: feed.id,
        operatorId: operator.id,
        slot: 279000000 + feedIndex * 100 + operatorIndex,
        observedAtUnix: nowUnix - observedAtOffset - operatorIndex * 8,
        value: Number((baseline + pressure).toFixed(2)),
        evidenceUri: `ipfs://sentrynet/${feed.id}/${operator.id}`,
      };
    });
  });

  if (scenario !== "invalid_evidence" || feeds.length === 0) {
    return demoVotes;
  }

  return [
    ...demoVotes,
    {
      feedId: feeds[0].id,
      operatorId: "op-unregistered",
      slot: 279900001,
      observedAtUnix: nowUnix,
      value: feeds[0].thresholds.critical * 9,
      evidenceUri: "ipfs://sentrynet/unregistered",
    },
    {
      feedId: feeds[0].id,
      operatorId: operators[0]?.id ?? "op-missing",
      slot: 279900002,
      observedAtUnix: nowUnix,
      value: feeds[0].thresholds.critical * 9,
      evidenceUri: "",
    },
  ];
}

function sentryRequiredOperatorCount(operatorCount: number): number {
  return Math.min(operatorCount, 3);
}

function isLikelyBase58PublicKey(value: string): boolean {
  return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(value);
}
