import type { OptionSeries } from "../types";

const SQRT_2PI = Math.sqrt(2 * Math.PI);

function normalPdf(x: number): number {
  return Math.exp(-0.5 * x * x) / SQRT_2PI;
}

function normalCdf(x: number): number {
  const k = 1 / (1 + 0.2316419 * Math.abs(x));
  const poly =
    k *
    (0.31938153 +
      k * (-0.356563782 + k * (1.781477937 + k * (-1.821255978 + 1.330274429 * k))));
  const approx = 1 - normalPdf(x) * poly;
  return x >= 0 ? approx : 1 - approx;
}

export function yearsToExpiry(expiry: string, now = new Date()): number {
  const expiryMs = new Date(`${expiry}T20:00:00Z`).getTime();
  const ms = Math.max(expiryMs - now.getTime(), 60_000);
  return ms / (365 * 24 * 60 * 60 * 1000);
}

export function impliedVolatility(series: OptionSeries, spot: number, inventoryBps: number): number {
  const moneyness = Math.log(series.strike / spot);
  const wing = Math.min(Math.abs(moneyness) * 0.38, 0.22);
  const putSkew = series.side === "put" && series.strike < spot ? 0.05 : 0;
  const callSkew = series.side === "call" && series.strike > spot ? 0.025 : 0;
  const inventory = Math.min(Math.abs(inventoryBps) / 10_000, 0.16);
  return 0.54 + wing + putSkew + callSkew + inventory;
}

export function blackScholes(series: OptionSeries, spot: number, iv: number, rate = 0.04, now = new Date()) {
  const t = yearsToExpiry(series.expiry, now);
  const sqrtT = Math.sqrt(t);
  const d1 = (Math.log(spot / series.strike) + (rate + 0.5 * iv * iv) * t) / (iv * sqrtT);
  const d2 = d1 - iv * sqrtT;
  const discountedStrike = series.strike * Math.exp(-rate * t);

  const call = spot * normalCdf(d1) - discountedStrike * normalCdf(d2);
  const put = discountedStrike * normalCdf(-d2) - spot * normalCdf(-d1);
  const price = series.side === "call" ? call : put;
  const delta = series.side === "call" ? normalCdf(d1) : normalCdf(d1) - 1;
  const gamma = normalPdf(d1) / (spot * iv * sqrtT);
  const vega = (spot * normalPdf(d1) * sqrtT) / 100;

  return {
    price: Math.max(price, 0.01),
    delta,
    gamma,
    vega,
  };
}
