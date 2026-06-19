import { traderProfiles } from "@/src/config/traders";
import { hyperCoreReaderConfig, type HyperCoreReaderMode } from "@/src/config/reader";

export type HyperCorePosition = {
  trader: `0x${string}`;
  market: string;
  notionalUsd: number;
  leverageBps: number;
  liquidationBufferBps: number;
  dailyPnlUsd: number;
  source: HyperCoreReaderMode;
  observedAt: string;
};

export async function readHyperCorePositions(): Promise<HyperCorePosition[]> {
  if (hyperCoreReaderConfig.activeMode !== "mock-adapter") {
    throw new Error(`${hyperCoreReaderConfig.activeMode} reader is configured but not implemented in this build.`);
  }

  return traderProfiles.map((trader, index) => ({
    trader: trader.address,
    market: trader.markets[0],
    notionalUsd: index === 0 ? 148_500 : index === 1 ? 62_400 : 92_800,
    leverageBps: index === 0 ? 24_000 : index === 1 ? 29_500 : 36_000,
    liquidationBufferBps: index === 0 ? 2_200 : index === 1 ? 1_650 : 980,
    dailyPnlUsd: index === 0 ? -1_180 : index === 1 ? -3_950 : -6_700,
    source: hyperCoreReaderConfig.activeMode,
    observedAt: new Date("2026-06-19T00:00:00.000Z").toISOString()
  }));
}

export function formatBps(value: number) {
  return `${(value / 100).toFixed(1)}%`;
}
