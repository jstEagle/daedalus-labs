import { describe, expect, it } from "vitest";
import { vaultConfig } from "../config/vault.config";
import {
  calculateWaterfall,
  evaluateTransferPolicy,
  getLaunchReadiness,
  getPoolSummary,
  getTransactionReadiness,
  mockCredentials,
  token2022MintPlan,
} from "../contracts/prototype/rwaVault";

describe("confidential RWA credit vault prototype", () => {
  it("builds a Token-2022 mint plan with confidential transfer and hook controls", () => {
    const [senior, junior] = token2022MintPlan(vaultConfig);

    expect(senior.trancheId).toBe("senior");
    expect(junior.trancheId).toBe("junior");
    expect(senior.extensions.confidentialTransfer).toBe(true);
    expect(senior.extensions.transferHook).toBe(true);
    expect(senior.extensions.defaultAccountStateFrozen).toBe(true);
    expect(senior.extensions.transferFeeBasisPoints).toBe(vaultConfig.pool.transferFeeBps);
  });

  it("blocks unapproved investors in the transfer hook policy", () => {
    const decision = evaluateTransferPolicy({
      amountUsd: 50_000,
      trancheId: "senior",
      investor: mockCredentials[2],
      config: vaultConfig,
    });

    expect(decision.allowed).toBe(false);
    expect(decision.reason).toMatch(/not approved/i);
  });

  it("approves eligible investors within concentration limits", () => {
    const decision = evaluateTransferPolicy({
      amountUsd: 100_000,
      trancheId: "senior",
      investor: mockCredentials[0],
      config: vaultConfig,
    });

    expect(decision.allowed).toBe(true);
    expect(decision.reason).toMatch(/Senior notes/);
  });

  it("blocks transfers for unknown tranche identifiers", () => {
    const decision = evaluateTransferPolicy({
      amountUsd: 100_000,
      trancheId: "mezzanine",
      investor: mockCredentials[0],
      config: vaultConfig,
    });

    expect(decision.allowed).toBe(false);
    expect(decision.reason).toMatch(/not configured/i);
  });

  it("blocks eligible investors when the order breaches concentration limits", () => {
    const decision = evaluateTransferPolicy({
      amountUsd: 1_000_000,
      trancheId: "senior",
      investor: mockCredentials[1],
      config: vaultConfig,
    });

    expect(decision.allowed).toBe(false);
    expect(decision.reason).toMatch(/concentration/i);
  });

  it("pays servicing, senior interest, senior principal, reserves, then junior principal", () => {
    const result = calculateWaterfall(vaultConfig.repaymentScenario);

    expect(result.distributions.map((row) => row.recipient)).toEqual([
      "Servicing fee",
      "Senior interest",
      "Senior principal",
      "Reserve top-up",
      "Junior principal",
      "Issuer residual",
    ]);
    expect(result.distributions[0].amountUsd).toBe(18_000);
    expect(result.distributions[2].amountUsd).toBe(600_000);
    expect(result.residualUsd).toBe(0);
    expect(result.unpaidUsd).toBe(0);
  });

  it("records waterfall shortfalls without paying junior capital before senior obligations", () => {
    const result = calculateWaterfall({
      ...vaultConfig.repaymentScenario,
      incomingPaymentUsd: 100_000,
    });

    expect(result.distributions).toEqual([
      { recipient: "Servicing fee", amountUsd: 18_000 },
      { recipient: "Senior interest", amountUsd: 64_000 },
      { recipient: "Senior principal", amountUsd: 18_000 },
      { recipient: "Reserve top-up", amountUsd: 0 },
      { recipient: "Junior principal", amountUsd: 0 },
    ]);
    expect(result.unpaidUsd).toBe(802_000);
  });

  it("rejects negative waterfall inputs", () => {
    expect(() =>
      calculateWaterfall({
        ...vaultConfig.repaymentScenario,
        seniorPrincipalDueUsd: -1,
      }),
    ).toThrow(/non-negative/i);
  });

  it("computes pool-level public reporting without exposing investor balances", () => {
    const summary = getPoolSummary(vaultConfig);

    expect(summary.totalPrincipalUsd).toBe(5_400_000);
    expect(summary.netAssetValueUsd).toBeGreaterThan(4_000_000);
    expect(summary.weightedMaturityDays).toBe(55);
    expect(summary.delinquencyBps).toBeGreaterThan(0);
  });

  it("derives launch readiness from deployment addresses without claiming the Anchor program is live", () => {
    const readiness = getLaunchReadiness(vaultConfig);

    expect(readiness.find((item) => item.label === "Anchor vault")?.state).toBe("prototype");
    expect(readiness.find((item) => item.label === "Wallet UX")?.state).toBe("ready");
    expect(readiness.find((item) => item.label === "Token-2022 mints")?.state).toBe("ready");
    expect(readiness.find((item) => item.label === "Transfer policy")?.state).toBe("prototype");
  });

  it("separates local intent signing from disabled devnet transaction submission", () => {
    const readiness = getTransactionReadiness(vaultConfig);

    expect(readiness.canStageIntent).toBe(true);
    expect(readiness.canSubmitDevnetTransaction).toBe(false);
    expect(readiness.missingComponents).toEqual([
      "registry program",
      "transfer-hook program",
      "repayment waterfall program",
      "repayment escrow",
      "auditor view authority",
    ]);
    expect(readiness.blockerText).toMatch(/devnet transaction submission is disabled/i);
    expect(readiness.blockerText).not.toMatch(/funding/i);
  });

  it("keeps non-secret devnet program configuration checked in", () => {
    expect(vaultConfig.network.cluster).toBe("devnet");
    expect(vaultConfig.addresses.rwaVaultProgram).toMatch(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/);
    expect(vaultConfig.addresses.seniorTrancheMint).toMatch(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/);
    expect(vaultConfig.addresses.juniorTrancheMint).toMatch(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/);
  });
});
