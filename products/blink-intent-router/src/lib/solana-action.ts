import {
  ComputeBudgetProgram,
  Connection,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
} from "@solana/web3.js";
import { createHash } from "crypto";
import { routerConfig } from "@/config/app.config";
import { buildQuote, getIntentReadiness, type IntentInput, type Quote } from "@/lib/intent";

export type ActionMetadata = {
  type: "action";
  icon: string;
  title: string;
  description: string;
  label: string;
  disabled?: boolean;
  links?: {
    actions: Array<{
      type: "transaction" | "post" | "external-link" | "message";
      label: string;
      href: string;
      parameters?: Array<{
        name: string;
        label: string;
        required?: boolean;
      }>;
    }>;
  };
  error?: {
    message: string;
  };
};

export type ActionPostResponse = {
  type: "transaction";
  transaction: string;
  message: string;
  simulation?: ActionSimulation;
};

export type ActionSimulation = {
  status: "passed" | "failed" | "blocked";
  error: string | null;
  logs: string[];
  unitsConsumed?: number;
  blocker?: string;
};

export const actionHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type,Authorization,Accept-Encoding",
  "Content-Type": "application/json",
};

export function buildActionMetadata(intent: IntentInput, origin: string): ActionMetadata {
  const readiness = getIntentReadiness(intent);
  if (!readiness.ok) {
    const message = readiness.errors.join(" ");
    return {
      type: "action",
      icon: `${origin}/api/og/intent?pair=Invalid%20intent`,
      title: "Intent unavailable",
      description: message,
      label: "Quote unavailable",
      disabled: true,
      error: { message },
    };
  }

  const quote = buildQuote(intent);
  const pair = `${intent.inputToken} -> ${intent.outputToken}`;
  const warning = readiness.warnings.length > 0 ? ` ${readiness.warnings.join(" ")}` : "";
  const href = `${origin}/api/actions/intent?${new URLSearchParams(stringifyIntent(intent))}`;

  return {
    type: "action",
    icon: `${origin}/api/og/intent?pair=${encodeURIComponent(pair)}`,
    title: `${intent.intentType.replace("-", " ")}: ${pair}`,
    description: `Best fill ${quote.expectedOutput} ${intent.outputToken}; min ${quote.minOutput}; route ${quote.route.join(" + ")}; expires ${new Date(quote.expiresAt).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}.${warning}`,
    label: "Sign intent",
    links: {
      actions: [
        {
          type: "transaction",
          label: "Sign intent",
          href,
        },
        {
          type: "transaction",
          label: "Refresh quote",
          href: `${href}&refresh=1`,
        },
      ],
    },
  };
}

export async function buildActionTransaction(args: {
  account: string;
  intent: IntentInput;
  connection?: Connection;
  now?: Date;
  simulate?: boolean;
}): Promise<{ response: ActionPostResponse; quote: Quote }> {
  const { transaction, quote, connection } = await buildUnsignedActionTransaction(args);
  const simulation = args.simulate ? await simulateTransaction({ transaction, connection }) : undefined;

  return {
    quote,
    response: {
      type: "transaction",
      transaction: transaction.serialize({ requireAllSignatures: false }).toString("base64"),
      message: `Preview route ${quote.id}. Min output ${quote.minOutput} ${args.intent.outputToken}; quote expires ${quote.expiresAt}.`,
      ...(simulation ? { simulation } : {}),
    },
  };
}

export async function buildUnsignedActionTransaction(args: {
  account: string;
  intent: IntentInput;
  connection?: Connection;
  now?: Date;
}): Promise<{ transaction: Transaction; quote: Quote; connection: Connection }> {
  const user = new PublicKey(args.account);
  const quote = buildQuote(args.intent, args.now);
  const connection = args.connection ?? new Connection(routerConfig.rpcUrl, "confirmed");
  const blockhash = await connection.getLatestBlockhash();
  const transaction = new Transaction({
    feePayer: user,
    recentBlockhash: blockhash.blockhash,
  });

  transaction.add(
    ComputeBudgetProgram.setComputeUnitLimit({ units: routerConfig.computeUnitLimit }),
    ComputeBudgetProgram.setComputeUnitPrice({ microLamports: routerConfig.priorityFeeMicroLamports }),
    buildCommitRouteInstruction({
      user,
      quote,
      amount: args.intent.amount,
      inputToken: args.intent.inputToken,
    }),
  );

  return { transaction, quote, connection };
}

export async function simulateTransaction(args: {
  transaction: Transaction;
  connection?: Connection;
}): Promise<ActionSimulation> {
  const connection = args.connection ?? new Connection(routerConfig.rpcUrl, "confirmed");

  try {
    const result = await connection.simulateTransaction(args.transaction);
    const value = result.value;
    const logs = value.logs ?? [];
    const error = value.err ? formatSimulationError(value.err) : null;

    if (!error) {
      return {
        status: "passed",
        error: null,
        logs,
        unitsConsumed: value.unitsConsumed,
      };
    }

    return {
      status: "failed",
      error,
      logs,
      unitsConsumed: value.unitsConsumed,
      blocker: classifySimulationBlocker(error, logs),
    };
  } catch (error) {
    return {
      status: "blocked",
      error: error instanceof Error ? error.message : "Simulation RPC request failed.",
      logs: [],
      blocker: "RPC preflight could not be completed; retry with a healthy devnet RPC before enabling submission.",
    };
  }
}

function formatSimulationError(error: unknown): string {
  if (typeof error === "string") return error;
  return JSON.stringify(error);
}

function classifySimulationBlocker(error: string, logs: string[]): string | undefined {
  const text = `${error}\n${logs.join("\n")}`.toLowerCase();
  if (text.includes("program") && (text.includes("not found") || text.includes("does not exist"))) {
    return "Settlement program is not deployed at the configured devnet program id.";
  }
  if (text.includes("insufficient") || text.includes("no record of a prior credit")) {
    return "Wallet or payer lacks devnet SOL for account creation and fees.";
  }
  if (text.includes("accountnotfound") || text.includes("account not found")) {
    return "Devnet preflight could not find a required account; fund the wallet and confirm the settlement program is deployed.";
  }
  if (text.includes("blockhash")) {
    return "Recent blockhash expired before simulation; rebuild the transaction.";
  }

  return undefined;
}

export function serializeActionTransaction(transaction: Transaction, quote: Quote, intent: IntentInput): ActionPostResponse {
  return {
    type: "transaction",
    transaction: transaction.serialize({ requireAllSignatures: false }).toString("base64"),
    message: `Preview route ${quote.id}. Min output ${quote.minOutput} ${intent.outputToken}; quote expires ${quote.expiresAt}.`,
  };
}

export function buildCommitRouteInstruction(args: {
  user: PublicKey;
  quote: Quote;
  amount: number;
  inputToken: string;
}): TransactionInstruction {
  const programId = new PublicKey(routerConfig.settlementProgramId);
  const creator = new PublicKey(routerConfig.creatorFeeRecipient);
  const routeHash = Buffer.from(args.quote.routeHash, "hex").subarray(0, 32);
  const [routeCommitment] = PublicKey.findProgramAddressSync(
    [Buffer.from("route"), args.user.toBuffer(), routeHash],
    programId,
  );
  const data = Buffer.concat([
    anchorDiscriminator("global:commit_route"),
    routeHash,
    writeU16Le(routerConfig.feeBps),
    writeI64Le(Math.floor(new Date(args.quote.expiresAt).getTime() / 1000)),
    writeU64Le(intentAmountToBaseUnits(args.amount, args.inputToken)),
  ]);

  return new TransactionInstruction({
    programId,
    keys: [
      { pubkey: args.user, isSigner: true, isWritable: true },
      { pubkey: routeCommitment, isSigner: false, isWritable: true },
      { pubkey: creator, isSigner: false, isWritable: true },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data,
  });
}

export function intentAmountToBaseUnits(amount: number, inputTokenSymbol: string): bigint {
  const inputToken = routerConfig.supportedTokens.find((token) => token.symbol === inputTokenSymbol);
  if (!inputToken) {
    throw new Error(`Unsupported input token ${inputTokenSymbol}.`);
  }

  const decimals = inputToken.decimals;
  const baseUnits = BigInt(Math.round(amount * 10 ** decimals));

  if (baseUnits <= 0n) {
    throw new Error("Intent amount must encode to at least one base unit.");
  }

  return baseUnits;
}

function stringifyIntent(intent: IntentInput): Record<string, string> {
  return {
    intentType: intent.intentType,
    inputToken: intent.inputToken,
    outputToken: intent.outputToken,
    amount: String(intent.amount),
    slippageBps: String(intent.slippageBps),
    expiryMinutes: String(intent.expiryMinutes),
    creator: intent.creator,
    allowedVenues: intent.allowedVenues.join(","),
    ...(intent.limitPrice ? { limitPrice: String(intent.limitPrice) } : {}),
  };
}

function anchorDiscriminator(name: string): Buffer {
  return createHash("sha256").update(name).digest().subarray(0, 8);
}

function writeU16Le(value: number): Buffer {
  const buffer = Buffer.alloc(2);
  buffer.writeUInt16LE(value);
  return buffer;
}

function writeI64Le(value: number): Buffer {
  const buffer = Buffer.alloc(8);
  buffer.writeBigInt64LE(BigInt(value));
  return buffer;
}

function writeU64Le(value: number | bigint): Buffer {
  const buffer = Buffer.alloc(8);
  buffer.writeBigUInt64LE(BigInt(value));
  return buffer;
}
