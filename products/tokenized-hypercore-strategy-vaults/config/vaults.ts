export type VaultStatus = "open" | "guarded" | "paused";

export type StrategyVault = {
  id: string;
  name: string;
  symbol: string;
  status: VaultStatus;
  manager: string;
  assets: string;
  sharePrice: string;
  targetApr: string;
  drawdown: string;
  leverage: string;
  funding: string;
  capacity: string;
  constraints: string[];
  markets: string[];
  lastAction: string;
};

export const strategyVaults: StrategyVault[] = [
  {
    id: "basis-hype-usdc",
    name: "HYPE Cash-and-Carry",
    symbol: "scHYPE-BASIS",
    status: "open",
    manager: "0x8f3C...91d2",
    assets: "$1.84M",
    sharePrice: "$1.0214",
    targetApr: "11.8%",
    drawdown: "-1.6%",
    leverage: "1.25x",
    funding: "+8.4% annualized",
    capacity: "72%",
    constraints: [
      "Max leverage 1.50x",
      "HYPE-PERP only",
      "Daily withdrawal window",
      "Guardian pause enabled"
    ],
    markets: ["HYPE spot", "HYPE-PERP"],
    lastAction: "Reduced short notional by 2.4% after basis compression"
  },
  {
    id: "btc-neutral",
    name: "BTC Funding Neutral",
    symbol: "scBTC-FUND",
    status: "guarded",
    manager: "0x31a9...f044",
    assets: "$920K",
    sharePrice: "$0.9988",
    targetApr: "7.1%",
    drawdown: "-2.9%",
    leverage: "1.10x",
    funding: "+4.2% annualized",
    capacity: "44%",
    constraints: [
      "Max drawdown 5.0%",
      "BTC-PERP only",
      "No discretionary markets",
      "Order size cap $75K"
    ],
    markets: ["BTC spot", "BTC-PERP"],
    lastAction: "Guardian review required before next rebalance"
  },
  {
    id: "eth-momentum-hedged",
    name: "ETH Momentum Hedged",
    symbol: "scETH-MOMO",
    status: "paused",
    manager: "0xdC42...701b",
    assets: "$410K",
    sharePrice: "$1.0049",
    targetApr: "14.3%",
    drawdown: "-4.7%",
    leverage: "0.82x",
    funding: "-1.1% annualized",
    capacity: "33%",
    constraints: [
      "Manager actions paused",
      "ETH-PERP only",
      "Max turnover 25% daily",
      "Emergency close available"
    ],
    markets: ["ETH spot", "ETH-PERP"],
    lastAction: "Paused after volatility guardrail breach"
  }
];

export const selectedVaultId = "basis-hype-usdc";
