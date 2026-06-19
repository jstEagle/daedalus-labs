import rawMarkets from "../config/markets.json";
import type { MarketConfig } from "./types";

export const markets = rawMarkets as MarketConfig[];

export const appConfig = {
  appName: "Volta",
  solanaCluster: "devnet",
  rpcEndpoint: "https://api.devnet.solana.com",
  defaultMarket: "SOL-USD",
  programName: "volta_amm",
  programId: "9zcL9sReX6LdN3k1i6WbuJ78q1Z97WMQEsyQLaFXs6HF",
  deployedProgram: false,
};
