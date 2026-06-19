import type { MarketConfig, OptionSeries, OracleSnapshot, Quote, VaultState } from "../types";
import { blackScholes, impliedVolatility } from "./pricing";

export function inventoryBps(vault: VaultState): number {
  if (vault.totalCollateral <= 0) return 0;
  return Math.round((vault.reservedCollateral / vault.totalCollateral) * 10_000);
}

export function quoteSeries(
  series: OptionSeries,
  market: MarketConfig,
  oracle: OracleSnapshot,
  vault: VaultState,
  currentSlot: number,
): Quote {
  const inv = inventoryBps(vault);
  const iv = impliedVolatility(series, oracle.price, inv);
  const greeks = blackScholes(series, oracle.price, iv);
  const freshnessPenalty = Math.max(0, currentSlot - oracle.slot) * 0.0015;
  const spreadBps = 95 + Math.abs(inv) / 55 + oracle.confidenceBps * 1.7 + freshnessPenalty * 10_000;
  const halfSpread = greeks.price * (spreadBps / 10_000) * 0.5;
  const stale = currentSlot - oracle.slot > market.staleAfterSlots;
  const confidenceExceeded = oracle.confidenceBps > market.oracleConfidenceBpsLimit;

  return {
    series,
    markPrice: roundCurrency(greeks.price),
    bid: roundCurrency(Math.max(0.01, greeks.price - halfSpread)),
    ask: roundCurrency(greeks.price + halfSpread),
    iv,
    delta: greeks.delta,
    gamma: greeks.gamma,
    vega: greeks.vega,
    validUntilSlot: oracle.slot + market.validQuoteSlots,
    stale,
    confidenceExceeded,
    inventoryBps: inv,
  };
}

export function settlementValue(series: OptionSeries, expirySpot: number): number {
  if (series.side === "call") return roundCurrency(Math.max(0, expirySpot - series.strike));
  return roundCurrency(Math.max(0, series.strike - expirySpot));
}

export function collateralRequired(series: OptionSeries, quantity: number): number {
  const perContract = series.side === "call" ? series.strike : series.strike;
  return roundCurrency(perContract * quantity);
}

export function toProgramPrice(price: number, priceScale: number): number {
  return Math.round(price * priceScale);
}

export function toProgramQuantity(quantity: number, quantityScale: number): number {
  return Math.round(quantity * quantityScale);
}

export function programCollateralRequired(series: OptionSeries, quantity: number, priceScale: number, quantityScale: number): number {
  const strikePrice = toProgramPrice(series.strike, priceScale);
  const scaledQuantity = toProgramQuantity(quantity, quantityScale);
  return Math.floor((strikePrice * scaledQuantity) / quantityScale);
}

export function fromProgramAmount(amount: number, priceScale: number): number {
  return roundCurrency(amount / priceScale);
}

export function canFillQuote(quote: Quote, currentSlot: number, maxSlippageBps: number, takerLimitPrice: number): boolean {
  if (quoteFillBlockers(quote, currentSlot, maxSlippageBps, takerLimitPrice).length > 0) return false;
  return true;
}

export function quoteFillBlockers(
  quote: Quote,
  currentSlot: number,
  maxSlippageBps: number,
  takerLimitPrice: number,
): string[] {
  const blockers: string[] = [];
  if (quote.stale) blockers.push("Oracle update is stale.");
  if (quote.confidenceExceeded) blockers.push("Oracle confidence exceeded limit.");
  if (currentSlot > quote.validUntilSlot) blockers.push("Quote valid-until slot has passed.");
  if (maxSlippageBps < 0) blockers.push("Max slippage must be non-negative.");
  if (takerLimitPrice <= 0) blockers.push("Limit price must be greater than zero.");
  if (!Number.isFinite(maxSlippageBps)) blockers.push("Max slippage must be a finite number.");
  if (!Number.isFinite(takerLimitPrice)) blockers.push("Limit price must be a finite number.");

  const slippageBps = ((quote.ask - takerLimitPrice) / quote.ask) * 10_000;
  if (slippageBps > maxSlippageBps) blockers.push("Limit price is outside max slippage.");
  return blockers;
}

export function tradeInputBlockers(quantity: number, freeCollateral: number, requiredCollateral: number): string[] {
  const blockers: string[] = [];
  if (!Number.isFinite(quantity) || quantity <= 0) blockers.push("Contract quantity must be greater than zero.");
  if (!Number.isInteger(quantity)) blockers.push("Contract quantity must be a whole number.");
  if (quantity > 50) blockers.push("Contract quantity exceeds the local risk cap.");
  if (requiredCollateral > freeCollateral) blockers.push("Vault free collateral is below the selected notional.");
  return blockers;
}

function roundCurrency(value: number): number {
  return Math.round(value * 10_000) / 10_000;
}
