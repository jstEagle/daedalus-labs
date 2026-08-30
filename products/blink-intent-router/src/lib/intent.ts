import { z } from "zod";
import { routerConfig } from "@/config/app.config";

export const intentSchema = z.object({
  intentType: z.enum(["swap", "limit-buy", "vault-deposit", "repay-loan"]),
  inputToken: z.string().min(2),
  outputToken: z.string().min(2),
  amount: z.coerce.number().positive(),
  limitPrice: z.coerce.number().positive().optional(),
  slippageBps: z.coerce.number().int().min(1).max(500),
  expiryMinutes: z.coerce.number().int().min(1).max(240),
  creator: z.string().min(1).max(80),
  allowedVenues: z.array(z.string()).min(1),
});

export type IntentInput = z.infer<typeof intentSchema>;

export type Quote = {
  id: string;
  expectedOutput: number;
  minOutput: number;
  feeBps: number;
  expiresAt: string;
  route: string[];
  solver: string;
  simulation: "passed" | "not-run";
  routeHash: string;
};

export type IntentReadiness = {
  ok: boolean;
  errors: string[];
  warnings: string[];
};

export function defaultIntent(): IntentInput {
  return {
    intentType: "swap",
    inputToken: "SOL",
    outputToken: "USDC",
    amount: 1,
    slippageBps: 50,
    expiryMinutes: 10,
    creator: "research-desk",
    allowedVenues: ["mock-rfq", "jupiter-adapter"],
  };
}

export function getIntentReadiness(intent: IntentInput): IntentReadiness {
  const result = intentSchema.safeParse(intent);
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!result.success) {
    errors.push(...result.error.issues.map((issue) => issue.message));
    return { ok: false, errors, warnings };
  }

  const parsed = result.data;
  const supportedSymbols = new Set(routerConfig.supportedTokens.map((token) => token.symbol));
  const allowedVenueSet = new Set(routerConfig.allowedVenues);
  const unsupportedVenues = parsed.allowedVenues.filter((venue) => !allowedVenueSet.has(venue));

  if (!supportedSymbols.has(parsed.inputToken)) {
    errors.push(`Input token ${parsed.inputToken} is not supported.`);
  }
  if (!supportedSymbols.has(parsed.outputToken)) {
    errors.push(`Output token ${parsed.outputToken} is not supported.`);
  }
  if (parsed.inputToken === parsed.outputToken) {
    errors.push("Input and output tokens must be different.");
  }
  if (unsupportedVenues.length > 0) {
    errors.push(`Unsupported venue: ${unsupportedVenues.join(", ")}.`);
  }
  if (!parsed.allowedVenues.includes("mock-rfq")) {
    warnings.push("Only mock-rfq is deterministic in this build; other adapters are placeholders.");
  }

  return { ok: errors.length === 0, errors, warnings };
}

export function buildQuote(intent: IntentInput, now = new Date()): Quote {
  const parsed = intentSchema.parse(intent);
  const readiness = getIntentReadiness(parsed);

  if (!readiness.ok) {
    throw new Error(readiness.errors.join(" "));
  }

  const input = routerConfig.supportedTokens.find((token) => token.symbol === parsed.inputToken);
  const output = routerConfig.supportedTokens.find((token) => token.symbol === parsed.outputToken);

  if (!input || !output) {
    throw new Error("Unsupported token pair");
  }

  const baseRates: Record<string, number> = {
    "SOL/USDC": 137.42,
    "USDC/SOL": 1 / 138.1,
    "SOL/BONK": 5_800_000,
    "BONK/SOL": 1 / 5_900_000,
    "USDC/BONK": 42_000,
    "BONK/USDC": 1 / 42_600,
  };

  const pair = `${input.symbol}/${output.symbol}`;
  const rate = baseRates[pair] ?? 1;
  const grossOutput = parsed.amount * rate;
  const feeAdjustedOutput = grossOutput * (1 - routerConfig.feeBps / 10_000);
  const minOutput = feeAdjustedOutput * (1 - parsed.slippageBps / 10_000);
  const expiresAt = new Date(now.getTime() + parsed.expiryMinutes * 60_000).toISOString();
  const route = parsed.allowedVenues;
  const routePayload = JSON.stringify({
    pair,
    amount: parsed.amount,
    minOutput,
    route,
    expiresAt,
    feeBps: routerConfig.feeBps,
  });
  const routeHash = stableHexHash(routePayload);

  return {
    id: `quote_${routeHash.slice(0, 12)}`,
    expectedOutput: roundQuote(feeAdjustedOutput),
    minOutput: roundQuote(minOutput),
    feeBps: routerConfig.feeBps,
    expiresAt,
    route,
    solver: route[0] ?? "mock-rfq",
    simulation: "passed",
    routeHash,
  };
}

export function encodeIntentParams(intent: IntentInput): URLSearchParams {
  const params = new URLSearchParams();
  params.set("intentType", intent.intentType);
  params.set("inputToken", intent.inputToken);
  params.set("outputToken", intent.outputToken);
  params.set("amount", String(intent.amount));
  params.set("slippageBps", String(intent.slippageBps));
  params.set("expiryMinutes", String(intent.expiryMinutes));
  params.set("creator", intent.creator);
  params.set("allowedVenues", intent.allowedVenues.join(","));
  if (intent.limitPrice) params.set("limitPrice", String(intent.limitPrice));
  return params;
}

export function decodeIntentParams(params: URLSearchParams): IntentInput {
  return intentSchema.parse({
    intentType: params.get("intentType") ?? "swap",
    inputToken: params.get("inputToken") ?? "SOL",
    outputToken: params.get("outputToken") ?? "USDC",
    amount: params.get("amount") ?? "1",
    limitPrice: params.get("limitPrice") ?? undefined,
    slippageBps: params.get("slippageBps") ?? "50",
    expiryMinutes: params.get("expiryMinutes") ?? "10",
    creator: params.get("creator") ?? "research-desk",
    allowedVenues: (params.get("allowedVenues") ?? "mock-rfq,jupiter-adapter")
      .split(",")
      .map((venue) => venue.trim())
      .filter(Boolean),
  });
}

function roundQuote(value: number): number {
  if (value >= 1000) return Math.round(value);
  if (value >= 1) return Number(value.toFixed(4));
  return Number(value.toPrecision(6));
}

function stableHexHash(value: string): string {
  const seeds = [
    0x811c9dc5, 0x01000193, 0x85ebca6b, 0xc2b2ae35,
    0x27d4eb2f, 0x165667b1, 0xd3a2646c, 0xfd7046c5,
  ];

  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    for (let seedIndex = 0; seedIndex < seeds.length; seedIndex += 1) {
      const mixed = code + index + seedIndex * 131;
      seeds[seedIndex] ^= mixed;
      seeds[seedIndex] = Math.imul(seeds[seedIndex], 0x01000193 + seedIndex * 2);
      seeds[seedIndex] ^= seeds[seedIndex] >>> 13;
    }
  }

  return seeds.map(toHex).join("");
}

function toHex(value: number): string {
  return (value >>> 0).toString(16).padStart(8, "0");
}
