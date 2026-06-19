import type { MarketConfig, OracleSnapshot } from "../types";

export interface OracleAdapter {
  latest(market: MarketConfig, slot?: number): OracleSnapshot;
  isTradeable(snapshot: OracleSnapshot, market: MarketConfig, currentSlot: number): boolean;
}

export class MockPythOracleAdapter implements OracleAdapter {
  latest(market: MarketConfig, slot = 1_920_000): OracleSnapshot {
    const wave = Math.sin(slot / 17) * 0.006;
    const price = market.spotPrice * (1 + wave);
    const confidenceBps = 28 + Math.round(Math.abs(Math.sin(slot / 11)) * 22);

    return {
      symbol: market.symbol,
      price: Number(price.toFixed(4)),
      confidenceBps,
      slot,
      timestampMs: Date.now(),
    };
  }

  isTradeable(snapshot: OracleSnapshot, market: MarketConfig, currentSlot: number): boolean {
    const age = currentSlot - snapshot.slot;
    return age <= market.staleAfterSlots && snapshot.confidenceBps <= market.oracleConfidenceBpsLimit;
  }
}

export function buildOracleAdapter(): OracleAdapter {
  return new MockPythOracleAdapter();
}
