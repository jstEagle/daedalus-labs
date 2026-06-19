export type OptionSide = "call" | "put";

export interface MarketConfig {
  symbol: string;
  baseAsset: string;
  quoteAsset: string;
  collateralMint: string;
  pythPriceFeedId: string;
  pythPriceAccountDevnet: string;
  spotPrice: number;
  quantityScale: number;
  priceScale: number;
  collateralDecimals: number;
  oracleConfidenceBpsLimit: number;
  staleAfterSlots: number;
  validQuoteSlots: number;
  strikes: number[];
  expiries: string[];
}

export interface OracleSnapshot {
  symbol: string;
  price: number;
  confidenceBps: number;
  slot: number;
  timestampMs: number;
}

export interface OptionSeries {
  symbol: string;
  side: OptionSide;
  strike: number;
  expiry: string;
}

export interface Quote {
  series: OptionSeries;
  markPrice: number;
  bid: number;
  ask: number;
  iv: number;
  delta: number;
  gamma: number;
  vega: number;
  validUntilSlot: number;
  stale: boolean;
  confidenceExceeded: boolean;
  inventoryBps: number;
}

export interface VaultState {
  totalCollateral: number;
  reservedCollateral: number;
  openInterest: number;
  netDelta: number;
}

export interface InstructionAccountPlan {
  name: string;
  role: "signer" | "writable" | "readonly" | "program";
  source: string;
}

export interface InstructionPlan {
  label: string;
  programId: string;
  instruction: string;
  args: Record<string, string | number>;
  accounts: InstructionAccountPlan[];
  status: "ready-after-deploy" | "blocked";
  blocker?: string;
}

export interface SplCollateralPlan {
  mint: string;
  decimals: number;
  movement: "transfer-checked";
  sourceAta: string;
  destinationAta: string;
  authority: string;
  amountUi: number;
  amountBaseUnits: number;
  status: "ready-after-token-vault" | "blocked";
  blocker?: string;
}

export interface TradeInstructionPlan {
  reserveQuote: InstructionPlan;
  settlePosition: InstructionPlan;
  collateralTransfer: SplCollateralPlan;
}
