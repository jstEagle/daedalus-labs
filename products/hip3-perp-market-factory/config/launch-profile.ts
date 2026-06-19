export type MarginMode = "strictIsolated" | "noCross" | "normal";

export type MarketDraft = {
  coin: string;
  displayName: string;
  category: string;
  szDecimals: number;
  oraclePx: string;
  marginTableId: number;
  marginMode: MarginMode;
  notionalOiCap: number;
  description: string;
};

export const defaultLaunchProfile = {
  dexCode: "FRGE",
  fullName: "ForgePerps Crypto Factors",
  collateralTokenIndex: 0,
  feeScale: "1.0",
  oracleUpdaterRole: "operator-multisig",
  feeRecipientRole: "fee-router-contract",
  makerProgram: {
    targetDepthUsd: 250000,
    maxSpreadBps: 35,
    initialRebateBps: 1.5
  },
  checks: [
    "Factory owner set to launch multisig",
    "Fee recipient routed through FeeRouter",
    "Oracle updater isolated from treasury",
    "First three markets pass risk review",
    "OI caps fit seed liquidity",
    "CoreWriter action payloads generated but not auto-sent"
  ],
  markets: [
    {
      coin: "AIIDX",
      displayName: "AI Basket Perp",
      category: "AI",
      szDecimals: 2,
      oraclePx: "100.0",
      marginTableId: 1,
      marginMode: "strictIsolated",
      notionalOiCap: 1000000,
      description: "Equal-weight liquid AI infrastructure basket."
    },
    {
      coin: "SOLX",
      displayName: "SOL Ecosystem Perp",
      category: "Layer 1",
      szDecimals: 2,
      oraclePx: "100.0",
      marginTableId: 1,
      marginMode: "strictIsolated",
      notionalOiCap: 1000000,
      description: "Basket for high-liquidity SOL ecosystem exposure."
    },
    {
      coin: "DEXREV",
      displayName: "Perp DEX Revenue Perp",
      category: "Revenue",
      szDecimals: 2,
      oraclePx: "100.0",
      marginTableId: 1,
      marginMode: "strictIsolated",
      notionalOiCap: 1000000,
      description: "Index tracking perp DEX fee and revenue proxies."
    }
  ] satisfies MarketDraft[]
} as const;
