export type HyperCoreReaderMode = "mock-adapter" | "hyperliquid-info-api" | "hyperevm-precompile";

export const hyperCoreReaderConfig = {
  activeMode: "mock-adapter" as HyperCoreReaderMode,
  productionPromotionPath: ["hyperliquid-info-api", "hyperevm-precompile"] as const,
  freshnessSeconds: 120,
  promotionGate:
    "Do not switch from mock-adapter until snapshots are backed by signed Hyperliquid Info API evidence or a verified HyperEVM precompile/CoreWriter reader."
} as const;
