import { describe, expect, it } from "vitest";
import { markets } from "../src/config";
import {
  canFillQuote,
  collateralRequired,
  fromProgramAmount,
  programCollateralRequired,
  quoteFillBlockers,
  quoteSeries,
  settlementValue,
  toProgramPrice,
  toProgramQuantity,
  tradeInputBlockers,
} from "../src/lib/amm";
import { buildSplCollateralTransferPlan, buildTradeInstructionPlan, toCollateralBaseUnits, tokenProgramId } from "../src/lib/instructions";
import { MockPythOracleAdapter } from "../src/lib/oracle";
import type { VaultState } from "../src/types";

describe("Volta primary quote flow", () => {
  const market = markets[0];
  const adapter = new MockPythOracleAdapter();
  const vault: VaultState = {
    totalCollateral: 500_000,
    reservedCollateral: 125_000,
    openInterest: 240,
    netDelta: -18,
  };

  it("builds a tradeable SOL call quote from a fresh oracle update", () => {
    const currentSlot = 1_920_000;
    const oracle = adapter.latest(market, currentSlot);
    const quote = quoteSeries(
      { symbol: market.symbol, side: "call", strike: 150, expiry: market.expiries[0] },
      market,
      oracle,
      vault,
      currentSlot,
    );

    expect(quote.ask).toBeGreaterThan(quote.bid);
    expect(quote.validUntilSlot).toBe(currentSlot + market.validQuoteSlots);
    expect(quote.stale).toBe(false);
    expect(quote.confidenceExceeded).toBe(false);
    expect(canFillQuote(quote, currentSlot, 100, quote.ask)).toBe(true);
  });

  it("rejects quotes when oracle confidence exceeds the market limit", () => {
    const currentSlot = 1_920_000;
    const oracle = { ...adapter.latest(market, currentSlot), confidenceBps: market.oracleConfidenceBpsLimit + 1 };
    const quote = quoteSeries(
      { symbol: market.symbol, side: "put", strike: 140, expiry: market.expiries[0] },
      market,
      oracle,
      vault,
      currentSlot,
    );

    expect(quote.confidenceExceeded).toBe(true);
    expect(canFillQuote(quote, currentSlot, 100, quote.ask)).toBe(false);
    expect(quoteFillBlockers(quote, currentSlot, 100, quote.ask)).toContain("Oracle confidence exceeded limit.");
  });

  it("blocks expired quotes before the broader stale oracle limit", () => {
    const oracleSlot = 1_920_000;
    const currentSlot = oracleSlot + market.validQuoteSlots + 1;
    const oracle = adapter.latest(market, oracleSlot);
    const quote = quoteSeries(
      { symbol: market.symbol, side: "call", strike: 150, expiry: market.expiries[0] },
      market,
      oracle,
      vault,
      currentSlot,
    );

    expect(quote.stale).toBe(false);
    expect(quoteFillBlockers(quote, currentSlot, 100, quote.ask)).toContain("Quote valid-until slot has passed.");
    expect(canFillQuote(quote, currentSlot, 100, quote.ask)).toBe(false);
  });

  it("blocks stale oracle updates and limit prices outside slippage", () => {
    const currentSlot = 1_920_050;
    const oracle = adapter.latest(market, currentSlot - market.staleAfterSlots - 1);
    const quote = quoteSeries(
      { symbol: market.symbol, side: "put", strike: 150, expiry: market.expiries[0] },
      market,
      oracle,
      vault,
      currentSlot,
    );

    expect(quote.stale).toBe(true);
    expect(quoteFillBlockers(quote, currentSlot, 25, quote.ask * 0.9)).toEqual(
      expect.arrayContaining(["Oracle update is stale.", "Quote valid-until slot has passed.", "Limit price is outside max slippage."]),
    );
  });

  it("computes fully collateralized notional and expiry settlement", () => {
    const series = { symbol: market.symbol, side: "put" as const, strike: 140, expiry: market.expiries[0] };

    expect(collateralRequired(series, 3)).toBe(420);
    expect(settlementValue(series, 128)).toBe(12);
  });

  it("matches the Anchor fixed-point collateral scale used by reserve_quote", () => {
    const series = { symbol: market.symbol, side: "call" as const, strike: 150, expiry: market.expiries[0] };
    const programCollateral = programCollateralRequired(series, 2, market.priceScale, market.quantityScale);

    expect(toProgramPrice(series.strike, market.priceScale)).toBe(1_500_000);
    expect(toProgramQuantity(2, market.quantityScale)).toBe(20_000);
    expect(programCollateral).toBe(3_000_000);
    expect(fromProgramAmount(programCollateral, market.priceScale)).toBe(300);
  });

  it("blocks invalid ticket quantities before reserving a quote", () => {
    expect(tradeInputBlockers(0, 1_000, 150)).toContain("Contract quantity must be greater than zero.");
    expect(tradeInputBlockers(1.5, 1_000, 225)).toContain("Contract quantity must be a whole number.");
    expect(tradeInputBlockers(51, 10_000, 7_650)).toContain("Contract quantity exceeds the local risk cap.");
    expect(tradeInputBlockers(3, 100, 450)).toContain("Vault free collateral is below the selected notional.");
  });

  it("builds web-to-program reserve and settle instruction plans from the selected quote", () => {
    const currentSlot = 1_920_000;
    const oracle = adapter.latest(market, currentSlot);
    const quote = quoteSeries(
      { symbol: market.symbol, side: "call", strike: 150, expiry: market.expiries[0] },
      market,
      oracle,
      vault,
      currentSlot,
    );
    const plan = buildTradeInstructionPlan({
      market,
      quote,
      oracle,
      quantity: 2,
      limitPrice: quote.ask * 1.0075,
      maxSlippageBps: 75,
      expirySpot: 165,
      walletAddress: "Volta111111111111111111111111111111111111",
      deployedProgram: false,
    });

    expect(plan.reserveQuote.instruction).toBe("reserve_quote");
    expect(plan.reserveQuote.status).toBe("blocked");
    expect(plan.reserveQuote.blocker).toBe("Program is not deployed on devnet yet.");
    expect(plan.reserveQuote.args.strike_price).toBe(1_500_000);
    expect(plan.reserveQuote.args.quantity).toBe(20_000);
    expect(plan.reserveQuote.accounts.map((account) => account.name)).toEqual([
      "trader",
      "market",
      "vault",
      "position",
      "system_program",
    ]);
    expect(plan.settlePosition.instruction).toBe("settle_position");
    expect(plan.settlePosition.args.expiry_price).toBe(1_650_000);
    expect(plan.collateralTransfer.movement).toBe("transfer-checked");
    expect(plan.collateralTransfer.mint).toBe(market.collateralMint);
    expect(plan.collateralTransfer.destinationAta).toContain("pda:vault:SOL-USD");
  });

  it("converts SPL collateral movement to mint base units", () => {
    const transfer = buildSplCollateralTransferPlan({
      market,
      sourceAta: "ata:trader:usdc",
      destinationAta: "ata:vault:usdc",
      authority: "Volta111111111111111111111111111111111111",
      amountUi: 12.345678,
      deployedProgram: true,
      walletAddress: "Volta111111111111111111111111111111111111",
    });

    expect(tokenProgramId()).toBe("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");
    expect(toCollateralBaseUnits(12.345678, 1, market.collateralDecimals)).toBe(12_345_678);
    expect(transfer.amountBaseUnits).toBe(12_345_678);
    expect(transfer.status).toBe("ready-after-token-vault");
  });
});
