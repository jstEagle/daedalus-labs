import { describe, expect, it } from "vitest";
import { createReceiptAdapter } from "@/lib/compression-adapter";
import {
  createGoal,
  depositToGoal,
  parseSolToLamports,
  settleBatch,
  withdrawFromGoal,
  type VaultLedger
} from "@/lib/vault";

describe("PocketVault vertical flow", () => {
  it("creates a goal, mints a stub receipt, deposits, settles, and withdraws", async () => {
    const goal = createGoal({
      owner: "DevnetOwner111111111111111111111111111111111",
      title: "Emergency cash",
      targetLamports: 1_000_000_000,
      now: new Date("2026-06-19T00:00:00.000Z")
    });
    const receipt = await createReceiptAdapter().mintGoalReceipt(goal);
    let ledger: VaultLedger = {
      pooledLamports: 0,
      pendingBatchLamports: 0,
      goals: [goal]
    };

    ledger = depositToGoal(ledger, goal.id, 50_000_000, 10_000);

    expect(receipt.assetId).toBe(goal.receiptId);
    expect(ledger.pendingBatchLamports).toBe(50_000_000);
    expect(ledger.goals[0]?.pendingDepositLamports).toBe(50_000_000);
    expect(ledger.goals[0]?.depositedLamports).toBe(0);
    expect(ledger.goals[0]?.status).toBe("settling");

    ledger = settleBatch(ledger);
    ledger = withdrawFromGoal(ledger, goal.id, 10_000_000);

    expect(ledger.pooledLamports).toBe(40_000_000);
    expect(ledger.goals[0]?.depositedLamports).toBe(40_000_000);
    expect(ledger.goals[0]?.pendingDepositLamports).toBe(0);
    expect(ledger.goals[0]?.status).toBe("active");
  });

  it("settles only per-goal pending amounts into available balances", () => {
    const emergency = createGoal({
      owner: "DevnetOwner111111111111111111111111111111111",
      title: "Emergency cash",
      targetLamports: 1_000_000_000,
      now: new Date("2026-06-19T00:00:00.000Z")
    });
    const rent = createGoal({
      owner: "DevnetOwner111111111111111111111111111111111",
      title: "Rent",
      targetLamports: 1_000_000_000,
      now: new Date("2026-06-19T00:01:00.000Z")
    });

    let ledger = depositToGoal(
      { pooledLamports: 0, pendingBatchLamports: 0, goals: [emergency, rent] },
      emergency.id,
      25_000_000,
      10_000
    );
    ledger = depositToGoal(ledger, rent.id, 75_000_000, 10_000);
    ledger = settleBatch(ledger);

    expect(ledger.pendingBatchLamports).toBe(0);
    expect(ledger.pooledLamports).toBe(100_000_000);
    expect(ledger.goals.map((goal) => goal.depositedLamports)).toEqual([25_000_000, 75_000_000]);
    expect(ledger.goals.every((goal) => goal.pendingDepositLamports === 0)).toBe(true);
  });

  it("blocks deposits below the configured minimum", () => {
    const goal = createGoal({
      owner: "DevnetOwner111111111111111111111111111111111",
      title: "Rent",
      targetLamports: 1_000_000_000,
      now: new Date("2026-06-19T00:00:00.000Z")
    });

    expect(() =>
      depositToGoal(
        { pooledLamports: 0, pendingBatchLamports: 0, goals: [goal] },
        goal.id,
        5,
        10_000
      )
    ).toThrow("Deposit must be at least 10000 lamports.");
  });

  it("blocks repeat deposits and withdrawals while a goal is settling", () => {
    const goal = createGoal({
      owner: "DevnetOwner111111111111111111111111111111111",
      title: "Trading bankroll",
      targetLamports: 2_000_000_000,
      now: new Date("2026-06-19T00:00:00.000Z")
    });
    const ledger = depositToGoal(
      { pooledLamports: 0, pendingBatchLamports: 0, goals: [goal] },
      goal.id,
      20_000,
      10_000
    );

    expect(() => depositToGoal(ledger, goal.id, 20_000, 10_000)).toThrow(
      "This goal has pending settlement. Try again after the batch closes."
    );
    expect(() => withdrawFromGoal(ledger, goal.id, 10_000)).toThrow(
      "This goal has pending settlement. Try again after the batch closes."
    );
  });

  it("blocks settlement when no deposits are pending", () => {
    const goal = createGoal({
      owner: "DevnetOwner111111111111111111111111111111111",
      title: "Emergency cash",
      targetLamports: 1_000_000_000,
      now: new Date("2026-06-19T00:00:00.000Z")
    });

    expect(() =>
      settleBatch({ pooledLamports: 0, pendingBatchLamports: 0, goals: [goal] })
    ).toThrow("This batch has no pending deposits to settle.");
  });

  it("does not allow negative pending batch accounting during settlement", () => {
    const goal = {
      ...createGoal({
        owner: "DevnetOwner111111111111111111111111111111111",
        title: "Emergency cash",
        targetLamports: 1_000_000_000,
        now: new Date("2026-06-19T00:00:00.000Z")
      }),
      pendingDepositLamports: 20_000,
      status: "settling" as const
    };

    expect(() =>
      settleBatch({ pooledLamports: 0, pendingBatchLamports: 10_000, goals: [goal] })
    ).toThrow("Pending batch accounting is inconsistent.");
  });

  it("does not hide an insufficient pooled vault balance", () => {
    const goal = {
      ...createGoal({
        owner: "DevnetOwner111111111111111111111111111111111",
        title: "Vacation",
        targetLamports: 1_000_000_000,
        now: new Date("2026-06-19T00:00:00.000Z")
      }),
      depositedLamports: 50_000_000,
      pendingDepositLamports: 0
    };

    expect(() =>
      withdrawFromGoal(
        { pooledLamports: 20_000_000, pendingBatchLamports: 0, goals: [goal] },
        goal.id,
        30_000_000
      )
    ).toThrow("Pooled vault balance is too low for this withdrawal.");
  });

  it("parses SOL input exactly to lamports", () => {
    expect(parseSolToLamports("0.000000001")).toBe(1);
    expect(parseSolToLamports("1.25")).toBe(1_250_000_000);
    expect(() => parseSolToLamports("0.0000000001")).toThrow("Enter a positive SOL amount with up to 9 decimals.");
    expect(() => parseSolToLamports("-1")).toThrow("Enter a positive SOL amount with up to 9 decimals.");
  });
});
