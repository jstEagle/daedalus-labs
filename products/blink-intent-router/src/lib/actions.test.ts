import { PublicKey, Transaction } from "@solana/web3.js";
import { describe, expect, it, vi } from "vitest";
import { defaultIntent, getIntentReadiness } from "@/lib/intent";
import {
  buildActionMetadata,
  buildActionTransaction,
  buildCommitRouteInstruction,
  intentAmountToBaseUnits,
  simulateTransaction,
} from "@/lib/solana-action";

describe("Blink Intent Router actions", () => {
  it("builds metadata with required Solana Action fields", () => {
    const metadata = buildActionMetadata(defaultIntent(), "https://blink.example");

    expect(metadata.type).toBe("action");
    expect(metadata.title).toContain("SOL -> USDC");
    expect(metadata.label).toBe("Sign intent");
    expect(metadata.links?.actions[0]?.href).toContain("/api/actions/intent?");
    expect(metadata.links?.actions[0]?.type).toBe("transaction");
    expect(metadata.links?.actions[0]?.label).toBe("Sign intent");
    expect(metadata.links?.actions[1]?.label).toBe("Refresh quote");
  });

  it("returns disabled metadata for same-token intents", () => {
    const metadata = buildActionMetadata(
      {
        ...defaultIntent(),
        outputToken: "SOL",
      },
      "https://blink.example",
    );

    expect(metadata.disabled).toBe(true);
    expect(metadata.label).toBe("Quote unavailable");
    expect(metadata.error?.message).toContain("Input and output tokens must be different");
  });

  it("rejects unsupported venues before transaction construction", async () => {
    const readiness = getIntentReadiness({
      ...defaultIntent(),
      allowedVenues: ["unknown-venue"],
    });

    expect(readiness.ok).toBe(false);
    expect(readiness.errors[0]).toContain("Unsupported venue");
    await expect(
      buildActionTransaction({
        account: "H3fKT2uEc3KUhBT2bjQfvyZLWHeNNwJFMCY6Qo8F6kxK",
        intent: {
          ...defaultIntent(),
          allowedVenues: ["unknown-venue"],
        },
        connection: {
          getLatestBlockhash: vi.fn(),
        } as never,
      }),
    ).rejects.toThrow("Unsupported venue");
  });

  it("constructs a route commitment instruction with Anchor discriminator data", () => {
    const user = new PublicKey("H3fKT2uEc3KUhBT2bjQfvyZLWHeNNwJFMCY6Qo8F6kxK");
    const quote = {
      id: "quote_test",
      expectedOutput: 10,
      minOutput: 9.5,
      feeBps: 12,
      expiresAt: "2027-01-01T00:00:00.000Z",
      route: ["mock-rfq"],
      solver: "mock-rfq",
      simulation: "passed" as const,
      routeHash: "ab".repeat(32),
    };
    const instruction = buildCommitRouteInstruction({ user, quote, amount: 1, inputToken: "SOL" });

    expect(instruction.keys).toHaveLength(4);
    expect(instruction.keys[0]?.isSigner).toBe(true);
    expect(instruction.data.byteLength).toBe(58);
    expect(instruction.data.readBigUInt64LE(50)).toBe(1_000_000_000n);
  });

  it("encodes intent amounts with the configured input token decimals", () => {
    expect(intentAmountToBaseUnits(1.25, "SOL")).toBe(1_250_000_000n);
    expect(intentAmountToBaseUnits(1.25, "USDC")).toBe(1_250_000n);
    expect(intentAmountToBaseUnits(1.25, "BONK")).toBe(125_000n);
    expect(() => intentAmountToBaseUnits(1, "UNKNOWN")).toThrow("Unsupported input token");
  });

  it("returns a signable base64 transaction for Action POST", async () => {
    const account = "H3fKT2uEc3KUhBT2bjQfvyZLWHeNNwJFMCY6Qo8F6kxK";
    const connection = {
      getLatestBlockhash: vi.fn(async () => ({
        blockhash: "EETubP5AKHgjPAhzPAFcb8BAY1hMH639CWCFTqi3hq1k",
        lastValidBlockHeight: 1,
      })),
    };

    const { response } = await buildActionTransaction({
      account,
      intent: defaultIntent(),
      connection: connection as never,
      now: new Date("2026-06-19T00:00:00Z"),
    });

    const transaction = Transaction.from(Buffer.from(response.transaction, "base64"));
    expect(response.type).toBe("transaction");
    expect(transaction.feePayer?.toBase58()).toBe(account);
    expect(transaction.instructions.length).toBe(3);
    expect(transaction.instructions[2]?.data.byteLength).toBe(58);
    expect(response.message).toContain("Preview route");
  });

  it("includes preflight simulation when requested by the wallet preview flow", async () => {
    const account = "H3fKT2uEc3KUhBT2bjQfvyZLWHeNNwJFMCY6Qo8F6kxK";
    const connection = {
      getLatestBlockhash: vi.fn(async () => ({
        blockhash: "EETubP5AKHgjPAhzPAFcb8BAY1hMH639CWCFTqi3hq1k",
        lastValidBlockHeight: 1,
      })),
      simulateTransaction: vi.fn(async () => ({
        value: {
          err: null,
          logs: ["Program log: route commitment accepted"],
          unitsConsumed: 18500,
        },
      })),
    };

    const { response } = await buildActionTransaction({
      account,
      intent: defaultIntent(),
      connection: connection as never,
      now: new Date("2026-06-19T00:00:00Z"),
      simulate: true,
    });

    expect(connection.simulateTransaction).toHaveBeenCalledOnce();
    expect(response.simulation?.status).toBe("passed");
    expect(response.simulation?.unitsConsumed).toBe(18500);
  });

  it("classifies undeployed program simulation failures as launch blockers", async () => {
    const transaction = new Transaction();
    const connection = {
      simulateTransaction: vi.fn(async () => ({
        value: {
          err: { InstructionError: [2, "ProgramFailedToComplete"] },
          logs: ["Program DWxEx9C8Sr7coYf24MZfz3fDujECPgvLEybfL8c5suRa does not exist"],
          unitsConsumed: 420,
        },
      })),
    };

    const simulation = await simulateTransaction({ transaction, connection: connection as never });

    expect(simulation.status).toBe("failed");
    expect(simulation.blocker).toBe("Settlement program is not deployed at the configured devnet program id.");
  });

  it("classifies missing devnet accounts as funding or deployment blockers", async () => {
    const transaction = new Transaction();
    const connection = {
      simulateTransaction: vi.fn(async () => ({
        value: {
          err: "AccountNotFound",
          logs: [],
          unitsConsumed: 0,
        },
      })),
    };

    const simulation = await simulateTransaction({ transaction, connection: connection as never });

    expect(simulation.status).toBe("failed");
    expect(simulation.blocker).toBe(
      "Devnet preflight could not find a required account; fund the wallet and confirm the settlement program is deployed.",
    );
  });
});
