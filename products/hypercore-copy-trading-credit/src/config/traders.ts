export type TraderProfile = {
  address: `0x${string}`;
  label: string;
  markets: string[];
  meritScore: number;
  maxDrawdown: string;
  realizedPnl30d: string;
  timeInMarket: string;
  proposedLine: string;
  requestedDraw: string;
  seniorCapacity: string;
  juniorCapacity: string;
  feeSplit: string;
  covenantSummary: string;
  covenantState: "clear" | "watch" | "breached";
};

export const traderProfiles: TraderProfile[] = [
  {
    address: "0x8bD0d2C6bF7A922b62542182C2E8376255f2Ee7A",
    label: "Delta-neutral BTC basis",
    markets: ["BTC-PERP", "ETH-PERP"],
    meritScore: 86,
    maxDrawdown: "4.8%",
    realizedPnl30d: "+$42,800",
    timeInMarket: "71%",
    proposedLine: "$200,000",
    requestedDraw: "$120,000",
    seniorCapacity: "$140,000",
    juniorCapacity: "$60,000",
    feeSplit: "18% over HWM",
    covenantSummary: "Within leverage, exposure, buffer, and daily-loss limits.",
    covenantState: "clear"
  },
  {
    address: "0x3e4A0b414A3Cc8d4E5D4c3dA854D2A72a843bB6c",
    label: "ETH momentum scalper",
    markets: ["ETH-PERP"],
    meritScore: 73,
    maxDrawdown: "8.9%",
    realizedPnl30d: "+$19,440",
    timeInMarket: "44%",
    proposedLine: "$85,000",
    requestedDraw: "$40,000",
    seniorCapacity: "$55,000",
    juniorCapacity: "$30,000",
    feeSplit: "12% over HWM",
    covenantSummary: "Near liquidation-buffer floor; underwriter review required.",
    covenantState: "watch"
  },
  {
    address: "0x6F5b31b1769A4D6E0D7F5D1F95e7518a8597d9B8",
    label: "SOL breakout intraday",
    markets: ["SOL-PERP"],
    meritScore: 58,
    maxDrawdown: "13.6%",
    realizedPnl30d: "-$7,900",
    timeInMarket: "62%",
    proposedLine: "$0",
    requestedDraw: "$0",
    seniorCapacity: "$0",
    juniorCapacity: "$0",
    feeSplit: "paused",
    covenantSummary: "Daily loss stop breached; allocation and draw requests disabled.",
    covenantState: "breached"
  }
];
