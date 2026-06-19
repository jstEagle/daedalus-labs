export type QuoteInput = {
  market: string;
  notional: number;
  liquidationPrice: number;
  currentMark: number;
  durationHours: number;
  payoutCap: number;
};

export function liquidationDistancePct(input: QuoteInput) {
  if (input.currentMark <= 0) return 0;
  return ((input.currentMark - input.liquidationPrice) / input.currentMark) * 100;
}

export function premiumDue(input: QuoteInput) {
  const durationScaledBps = Math.max((250 * input.durationHours) / 24, 50);
  return Math.floor((input.payoutCap * durationScaledBps) / 10_000);
}

export function riskBand(distancePct: number) {
  if (distancePct < 2) return { label: "Critical", className: "danger" };
  if (distancePct < 5) return { label: "Stressed", className: "warning" };
  return { label: "Eligible", className: "success" };
}
