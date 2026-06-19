import { describe, expect, it } from "vitest";
import { liquidationDistancePct, premiumDue, riskBand, type QuoteInput } from "./quotes";

const baseQuote: QuoteInput = {
  market: "BTC-PERP",
  notional: 100_000,
  liquidationPrice: 60_000,
  currentMark: 64_200,
  durationHours: 24,
  payoutCap: 10_000,
};

describe("quote model", () => {
  it("matches the contract premium basis-point schedule", () => {
    expect(premiumDue(baseQuote)).toBe(250);
    expect(premiumDue({ ...baseQuote, durationHours: 6 })).toBe(62);
    expect(premiumDue({ ...baseQuote, durationHours: 1 })).toBe(50);
    expect(premiumDue({ ...baseQuote, durationHours: 168 })).toBe(1_750);
  });

  it("calculates liquidation distance from current mark", () => {
    expect(liquidationDistancePct(baseQuote)).toBeCloseTo(6.542, 3);
    expect(liquidationDistancePct({ ...baseQuote, currentMark: 0 })).toBe(0);
  });

  it("labels policy stress bands", () => {
    expect(riskBand(6).label).toBe("Eligible");
    expect(riskBand(3).label).toBe("Stressed");
    expect(riskBand(1).label).toBe("Critical");
  });
});
