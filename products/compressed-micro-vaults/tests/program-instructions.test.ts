import { PublicKey, type Connection } from "@solana/web3.js";
import { describe, expect, it } from "vitest";
import { BubblegumReceiptAdapter } from "@/lib/compression-adapter";
import {
  buildCreateGoalTransaction,
  buildGoalMutationTransaction,
  deriveVaultAccounts,
  getProgramDeploymentState
} from "@/lib/program-instructions";
import { getProgramId } from "@/lib/solana";
import { createGoal, receiptHashBytes } from "@/lib/vault";

const owner = new PublicKey("11111111111111111111111111111112");
const fakeConnection = {
  getAccountInfo: async () => null,
  getLatestBlockhash: async () => ({
    blockhash: "11111111111111111111111111111111",
    lastValidBlockHeight: 1
  })
} as unknown as Connection;

describe("PocketVault program instruction bridge", () => {
  it("uses the reconciled deploy keypair address as the checked-in program id", () => {
    expect(getProgramId().toBase58()).toBe("FquzzQ4acbjdD7VyHuwibho9sGDwcWPwgFvT5zxZafJa");
    expect(getProgramDeploymentState()).toEqual({
      deployed: false,
      reason: "The program identity is reconciled, but no devnet deployment signature has been recorded."
    });
  });

  it("derives stable pool and goal PDAs from the owner and 32-byte receipt hash", () => {
    const goal = createGoal({
      owner: owner.toBase58(),
      title: "Emergency cash",
      targetLamports: 1_000_000_000,
      now: new Date("2026-06-19T00:00:00.000Z")
    });
    const accounts = deriveVaultAccounts(owner, goal);

    expect(accounts.pool.toBase58()).toMatch(/^[1-9A-HJ-NP-Za-km-z]+$/);
    expect(accounts.goal.toBase58()).toMatch(/^[1-9A-HJ-NP-Za-km-z]+$/);
    expect(receiptHashBytes(goal)).toHaveLength(32);
  });

  it("builds Anchor-compatible create, deposit, settle, and withdraw transactions", async () => {
    const goal = createGoal({
      owner: owner.toBase58(),
      title: "Tax reserve",
      targetLamports: 2_000_000_000,
      now: new Date("2026-06-19T00:00:00.000Z")
    });

    const createTx = await buildCreateGoalTransaction(fakeConnection, owner, goal);
    const depositTx = await buildGoalMutationTransaction(fakeConnection, owner, goal, "deposit", 50_000_000);
    const settleTx = await buildGoalMutationTransaction(fakeConnection, owner, goal, "settle");
    const withdrawTx = await buildGoalMutationTransaction(fakeConnection, owner, goal, "withdraw", 10_000_000);

    expect(createTx.instructions).toHaveLength(2);
    expect(Array.from(createTx.instructions[0]!.data.subarray(0, 8))).toEqual([95, 180, 10, 172, 84, 174, 232, 40]);
    expect(Array.from(createTx.instructions[1]!.data.subarray(0, 8))).toEqual([229, 63, 42, 239, 1, 226, 219, 196]);
    expect(Array.from(depositTx.instructions[0]!.data.subarray(0, 8))).toEqual([2, 138, 166, 37, 238, 32, 81, 142]);
    expect(Array.from(settleTx.instructions[0]!.data.subarray(0, 8))).toEqual([22, 2, 21, 223, 225, 122, 163, 214]);
    expect(Array.from(withdrawTx.instructions[0]!.data.subarray(0, 8))).toEqual([183, 18, 70, 156, 148, 109, 161, 34]);
    expect(createTx.instructions.every((instruction) => instruction.programId.equals(getProgramId()))).toBe(true);
  });

  it("reports Bubblegum as not configured until a funded Merkle tree address exists", async () => {
    const goal = createGoal({
      owner: owner.toBase58(),
      title: "Receipt path",
      targetLamports: 1_000_000_000,
      now: new Date("2026-06-19T00:00:00.000Z")
    });
    const receipt = await new BubblegumReceiptAdapter().mintGoalReceipt(goal);

    expect(receipt.adapter).toBe("bubblegum");
    expect(receipt.merkleTree).toBe("unconfigured-devnet-merkle-tree");
    expect(receipt.proofStatus).toBe("not_configured");
    expect(receipt.productionPath.join(" ")).toContain("compression.merkleTreeAddress");
  });
});
