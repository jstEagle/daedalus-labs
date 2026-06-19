import { appConfig } from "../config";
import type { MarketConfig, OracleSnapshot, Quote, SplCollateralPlan, TradeInstructionPlan } from "../types";
import { programCollateralRequired, settlementValue, toProgramPrice, toProgramQuantity } from "./amm";

const TOKEN_PROGRAM_ID = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";

export function buildTradeInstructionPlan(params: {
  market: MarketConfig;
  quote: Quote;
  oracle: OracleSnapshot;
  quantity: number;
  limitPrice: number;
  maxSlippageBps: number;
  expirySpot: number;
  walletAddress: string | null;
  deployedProgram: boolean;
}): TradeInstructionPlan {
  const { market, quote, oracle, quantity, limitPrice, maxSlippageBps, expirySpot, walletAddress, deployedProgram } = params;
  const trader = walletAddress ?? "connected-wallet";
  const marketPda = `pda:market:${market.symbol}`;
  const vaultPda = `pda:vault:${market.symbol}`;
  const position = "generated-position-keypair";
  const tokenVaultAta = `ata:${vaultPda}:${market.collateralMint}`;
  const traderAta = walletAddress ? `ata:${walletAddress}:${market.collateralMint}` : "ata:connected-wallet:collateral-mint";
  const premium = toProgramPrice(quote.ask * quantity, market.priceScale);
  const takerLimitPremium = toProgramPrice(limitPrice * quantity, market.priceScale);
  const quantityLots = toProgramQuantity(quantity, market.quantityScale);
  const collateralUnits = programCollateralRequired(quote.series, quantity, market.priceScale, market.quantityScale);
  const collateralBaseUnits = toCollateralBaseUnits(collateralUnits, market.priceScale, market.collateralDecimals);
  const expiryPrice = toProgramPrice(expirySpot, market.priceScale);
  const deployBlocker = deployedProgram ? undefined : "Program is not deployed on devnet yet.";
  const walletBlocker = walletAddress ? undefined : "Wallet is not connected.";

  return {
    reserveQuote: {
      label: "Reserve quote",
      programId: appConfig.programId,
      instruction: "reserve_quote",
      status: deployedProgram && walletAddress ? "ready-after-deploy" : "blocked",
      blocker: walletBlocker ?? deployBlocker,
      args: {
        side: quote.series.side,
        strike_price: toProgramPrice(quote.series.strike, market.priceScale),
        quantity: quantityLots,
        premium,
        taker_limit_premium: takerLimitPremium,
        max_slippage_bps: maxSlippageBps,
        oracle_price: toProgramPrice(oracle.price, market.priceScale),
        oracle_confidence_bps: oracle.confidenceBps,
        oracle_slot: oracle.slot,
        expiry_slot: expiryToDevnetSlot(quote.series.expiry, oracle.slot),
      },
      accounts: [
        { name: "trader", role: "signer", source: trader },
        { name: "market", role: "readonly", source: marketPda },
        { name: "vault", role: "writable", source: vaultPda },
        { name: "position", role: "signer", source: position },
        { name: "system_program", role: "program", source: "11111111111111111111111111111111" },
      ],
    },
    settlePosition: {
      label: "Settle position",
      programId: appConfig.programId,
      instruction: "settle_position",
      status: deployedProgram ? "ready-after-deploy" : "blocked",
      blocker: deployBlocker,
      args: {
        expiry_price: expiryPrice,
        preview_payout: toProgramPrice(settlementValue(quote.series, expirySpot) * quantity, market.priceScale),
      },
      accounts: [
        { name: "market", role: "readonly", source: marketPda },
        { name: "vault", role: "writable", source: vaultPda },
        { name: "position", role: "writable", source: position },
      ],
    },
    collateralTransfer: buildSplCollateralTransferPlan({
      market,
      sourceAta: traderAta,
      destinationAta: tokenVaultAta,
      authority: trader,
      amountUi: quote.ask * quantity,
      deployedProgram,
      walletAddress,
    }),
  };
}

export function buildSplCollateralTransferPlan(params: {
  market: MarketConfig;
  sourceAta: string;
  destinationAta: string;
  authority: string;
  amountUi: number;
  deployedProgram: boolean;
  walletAddress: string | null;
}): SplCollateralPlan {
  const walletBlocker = params.walletAddress ? undefined : "Wallet is not connected.";
  const deployBlocker = params.deployedProgram ? undefined : "Program token vault has not been initialized on devnet.";

  return {
    mint: params.market.collateralMint,
    decimals: params.market.collateralDecimals,
    movement: "transfer-checked",
    sourceAta: params.sourceAta,
    destinationAta: params.destinationAta,
    authority: params.authority,
    amountUi: round(params.amountUi),
    amountBaseUnits: toCollateralBaseUnits(params.amountUi, 1, params.market.collateralDecimals),
    status: params.deployedProgram && params.walletAddress ? "ready-after-token-vault" : "blocked",
    blocker: walletBlocker ?? deployBlocker,
  };
}

export function toCollateralBaseUnits(amount: number, amountScale: number, decimals: number): number {
  return Math.round((amount / amountScale) * 10 ** decimals);
}

export function tokenProgramId(): string {
  return TOKEN_PROGRAM_ID;
}

function expiryToDevnetSlot(expiry: string, currentSlot: number): number {
  const expiryTime = Date.parse(`${expiry}T21:00:00.000Z`);
  if (!Number.isFinite(expiryTime)) return currentSlot + 216_000;
  const now = Date.now();
  const slotsUntilExpiry = Math.max(216_000, Math.ceil((expiryTime - now) / 400));
  return currentSlot + slotsUntilExpiry;
}

function round(value: number): number {
  return Math.round(value * 10_000) / 10_000;
}
