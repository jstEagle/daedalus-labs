import { describe, expect, it } from "vitest";
import { buildInitializationPlan, encodeFeedId } from "../lib/initialization";
import {
  aggregateVotes,
  buildDemoVotes,
  getConsumerPolicyState,
  normalizeFeedVotes,
  shouldAllowConsumerAction,
  validateRiskConfig,
  type FeedDefinition,
  type OperatorDefinition,
  type RiskVote,
} from "../lib/risk";

const feed: FeedDefinition = {
  id: "SOL-USDC-DIVERGENCE",
  name: "SOL/USDC Oracle-DEX Divergence",
  kind: "oracle_dex_divergence",
  protocol: "Pyth + Phoenix",
  unit: "bps",
  description:
    "Compares oracle price to executable DEX midprice and flags divergence.",
  thresholds: {
    warn: 3,
    critical: 6,
  },
  policyAction: "raise collateral haircut",
  consumer: "Mock lending market",
};

const nowUnix = 1_820_000_000;
const operators: OperatorDefinition[] = [
  { id: "op-a", label: "Atlas", publicKey: "HN49ci1FeBVSydHT6TgvB6MaaziLPg4a47CFgXBcF7PZ", weight: 1 },
  { id: "op-b", label: "Keystone", publicKey: "4pH2aXSFbrCGsLN6Dp6xKZu9GUMEq7No1NW8bfiMfZwn", weight: 1 },
  { id: "op-c", label: "Vector", publicKey: "2SVEmE8LxNmV4VAQQFfQcU7bMK5VAgESBm4uE5iVA2BG", weight: 1 },
  { id: "op-d", label: "Nadir", publicKey: "AqSi5ebFtji5i2aVWzzfxNaR5DDzErDt1L8vV5HA1c6b", weight: 1 },
];

function vote(operatorId: string, value: number, observedAtUnix = nowUnix): RiskVote {
  return {
    feedId: feed.id,
    operatorId,
    slot: 42,
    observedAtUnix,
    value,
    evidenceUri: `ipfs://test/${operatorId}`,
  };
}

describe("risk quorum integration", () => {
  it("reaches quorum and returns a consumer-readable report", () => {
    const report = aggregateVotes(
      feed,
      [vote("op-a", 2.8), vote("op-b", 3.2), vote("op-c", 3.1)],
      { requiredVotes: 3, staleAfterSeconds: 300 },
      nowUnix,
      operators,
    );

    expect(report.quorumMet).toBe(true);
    expect(report.stale).toBe(false);
    expect(report.value).toBe(3.03);
    expect(report.severity).toBe("watch");
    expect(shouldAllowConsumerAction(report)).toBe(true);
    expect(getConsumerPolicyState(report)).toEqual({
      allowed: true,
      label: "Ready",
      reason: "Consensus reached. Consumer policy read is allowed.",
    });
  });

  it("deduplicates operator updates before calculating consensus", () => {
    const report = aggregateVotes(
      feed,
      [
        vote("op-a", 9.9, nowUnix - 10),
        vote("op-a", 2.4, nowUnix),
        vote("op-b", 2.7),
        vote("op-c", 2.8),
      ],
      { requiredVotes: 3, staleAfterSeconds: 300 },
      nowUnix,
      operators,
    );

    expect(normalizeFeedVotes(feed.id, report.votes)).toHaveLength(3);
    expect(report.value).toBe(2.63);
    expect(report.severity).toBe("nominal");
    expect(report.quorumMet).toBe(true);
  });

  it("pauses consumer policy when quorum is missing", () => {
    const report = aggregateVotes(
      feed,
      [vote("op-a", 2.2), vote("op-b", 2.1)],
      { requiredVotes: 3, staleAfterSeconds: 300 },
      nowUnix,
      operators,
    );

    expect(report.quorumMet).toBe(false);
    expect(shouldAllowConsumerAction(report)).toBe(false);
    expect(getConsumerPolicyState(report).reason).toBe(
      "Feed quorum not met. Policy action is paused.",
    );
  });

  it("marks reports stale after the configured threshold", () => {
    const report = aggregateVotes(
      feed,
      [
        vote("op-a", 1.2, nowUnix - 301),
        vote("op-b", 1.1, nowUnix - 301),
        vote("op-c", 1.3, nowUnix - 301),
      ],
      { requiredVotes: 3, staleAfterSeconds: 300 },
      nowUnix,
      operators,
    );

    expect(report.stale).toBe(true);
    expect(shouldAllowConsumerAction(report)).toBe(false);
    expect(getConsumerPolicyState(report).reason).toBe(
      "Report stale. Policy action is paused.",
    );
  });

  it("pauses consumer policy on risk threshold breach", () => {
    const report = aggregateVotes(
      feed,
      [vote("op-a", 6.5), vote("op-b", 6.1), vote("op-c", 6.2)],
      { requiredVotes: 3, staleAfterSeconds: 300 },
      nowUnix,
      operators,
    );

    expect(report.severity).toBe("breach");
    expect(shouldAllowConsumerAction(report)).toBe(false);
    expect(getConsumerPolicyState(report).reason).toBe(
      "Risk threshold breached. Policy action is paused.",
    );
  });

  it("marks an empty feed as stale and unavailable to consumers", () => {
    const report = aggregateVotes(
      feed,
      [],
      { requiredVotes: 3, staleAfterSeconds: 300 },
      nowUnix,
      operators,
    );

    expect(report.value).toBe(0);
    expect(report.votes).toHaveLength(0);
    expect(report.quorumMet).toBe(false);
    expect(report.stale).toBe(true);
    expect(shouldAllowConsumerAction(report)).toBe(false);
  });

  it("builds simulator scenarios for breach, quorum gap, stale, and empty states", () => {
    const quorum = { requiredVotes: 3, staleAfterSeconds: 300 };
    const breachReport = aggregateVotes(
      feed,
      buildDemoVotes([feed], operators, nowUnix, "breach"),
      quorum,
      nowUnix,
      operators,
    );
    const quorumGapReport = aggregateVotes(
      feed,
      buildDemoVotes([feed], operators, nowUnix, "quorum_gap"),
      quorum,
      nowUnix,
      operators,
    );
    const staleReport = aggregateVotes(
      feed,
      buildDemoVotes([feed], operators, nowUnix, "stale"),
      quorum,
      nowUnix,
      operators,
    );
    const emptyReport = aggregateVotes(
      feed,
      buildDemoVotes([feed], operators, nowUnix, "empty"),
      quorum,
      nowUnix,
      operators,
    );
    const evidenceReport = aggregateVotes(
      feed,
      buildDemoVotes([feed], operators, nowUnix, "invalid_evidence"),
      quorum,
      nowUnix,
      operators,
    );

    expect(breachReport.severity).toBe("breach");
    expect(quorumGapReport.quorumMet).toBe(false);
    expect(staleReport.stale).toBe(true);
    expect(emptyReport.votes).toHaveLength(0);
    expect(evidenceReport.rejectedVotes).toHaveLength(2);
    expect(evidenceReport.quorumMet).toBe(true);
  });

  it("rejects unauthorized and evidence-empty votes before consensus math", () => {
    const report = aggregateVotes(
      feed,
      [
        vote("op-a", 2.1),
        vote("op-b", 2.2),
        vote("op-c", 2.3),
        vote("op-x", 99),
        { ...vote("op-d", 99), evidenceUri: "" },
      ],
      { requiredVotes: 3, staleAfterSeconds: 300 },
      nowUnix,
      operators,
    );

    expect(report.rejectedVotes.map((rejected) => rejected.reason)).toEqual([
      "Signer is not authorized for this feed.",
      "Evidence reference must not be empty.",
    ]);
    expect(report.value).toBe(2.2);
    expect(report.severity).toBe("nominal");
    expect(shouldAllowConsumerAction(report)).toBe(true);
  });

  it("validates quorum, operator, and threshold config before launch", () => {
    expect(
      validateRiskConfig([feed], operators, {
        requiredVotes: 3,
        staleAfterSeconds: 300,
      }),
    ).toEqual({ ok: true, errors: [] });

    const invalid = validateRiskConfig(
      [
        {
          ...feed,
          thresholds: { warn: 9, critical: 3 },
        },
      ],
      [
        operators[0],
        {
          ...operators[0],
          label: "Duplicate Atlas",
          publicKey: "not-a-solana-public-key",
        },
      ],
      { requiredVotes: 3, staleAfterSeconds: 0 },
    );

    expect(invalid.ok).toBe(false);
    expect(invalid.errors).toContain(
      "Stale threshold must be a positive number of seconds.",
    );
    expect(invalid.errors).toContain(
      "Quorum requires more votes than configured operators.",
    );
    expect(invalid.errors).toContain("Duplicate operator id: op-a.");
    expect(invalid.errors).toContain(
      "Operator op-a has an invalid public key.",
    );
    expect(invalid.errors).toContain(
      "Feed SOL-USDC-DIVERGENCE warn threshold exceeds critical threshold.",
    );
  });

  it("builds deterministic feed initialization inputs for devnet launch", () => {
    const plan = buildInitializationPlan({
      cluster: "devnet",
      feeds: [feed],
      operators,
      programId: "87oRxQg25fMzRWxB8dYL5oJ6Uf63REqHojVovVdCkXDn",
      quorum: { requiredVotes: 3, staleAfterSeconds: 300 },
    });

    expect(encodeFeedId(feed.id)).toHaveLength(32);
    expect(plan.feeds).toHaveLength(1);
    expect(plan.feeds[0]).toMatchObject({
      feedId: feed.id,
      requiredVotes: 3,
      staleAfterSeconds: 300,
      warnThreshold: 3,
      criticalThreshold: 6,
      operatorAuthorities: operators.map((operator) => operator.publicKey),
    });
    expect(plan.feeds[0].feedIdBytesHex).toHaveLength(64);
    expect(plan.feeds[0].feedPda).not.toBe(plan.feeds[0].reportPda);
  });
});
