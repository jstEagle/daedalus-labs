import deploymentDevnet from "../../config/deployment.devnet.json";

export type TokenConfig = {
  symbol: string;
  mint: string;
  decimals: number;
};

export type RouterConfig = {
  appName: string;
  baseUrl: string;
  cluster: "devnet" | "testnet" | "mainnet-beta";
  rpcUrl: string;
  settlementProgramId: string;
  feeBps: number;
  creatorFeeShareBps: number;
  quoteTtlSeconds: number;
  priorityFeeMicroLamports: number;
  computeUnitLimit: number;
  creatorFeeRecipient: string;
  supportedTokens: TokenConfig[];
  allowedVenues: string[];
};

const deploymentCluster = deploymentDevnet.cluster as RouterConfig["cluster"];

export const routerConfig: RouterConfig = {
  appName: "Blink Intent Router",
  baseUrl: "http://localhost:3000",
  cluster: deploymentCluster,
  rpcUrl: deploymentDevnet.rpcUrl,
  settlementProgramId: deploymentDevnet.settlementProgramId,
  feeBps: deploymentDevnet.feeBps,
  creatorFeeShareBps: deploymentDevnet.creatorFeeShareBps,
  quoteTtlSeconds: deploymentDevnet.quoteTtlSeconds,
  priorityFeeMicroLamports: deploymentDevnet.priorityFeeMicroLamports,
  computeUnitLimit: deploymentDevnet.computeUnitLimit,
  creatorFeeRecipient: deploymentDevnet.creatorFeeRecipient,
  supportedTokens: [
    {
      symbol: "SOL",
      mint: "So11111111111111111111111111111111111111112",
      decimals: 9,
    },
    {
      symbol: "USDC",
      mint: "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU",
      decimals: 6,
    },
    {
      symbol: "BONK",
      mint: "DezXAZ8z7PnrnRJjz3VhGxbs1pPB263ebuY3fpBo4HBa",
      decimals: 5,
    },
  ],
  allowedVenues: ["mock-rfq", "jupiter-adapter", "direct-amm-adapter"],
};
