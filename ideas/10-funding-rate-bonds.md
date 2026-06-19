# Funding Rate Bonds

Research date: 2026-06-19

## One-line idea

A DeFi fixed-income product that packages expected perp funding into tradeable
bond-like tokens: fixed funding receivers, floating funding receivers, and
principal-protected funding notes.

## Launch chain

Hyperliquid HyperEVM first; Solana version possible for Solana perp venues.

## Motivation

Funding rates are one of crypto's native yield streams, but they are usually
accessed by active traders running basis strategies. That makes them operational
rather than productized.

Hyperliquid is especially suitable because HyperEVM vaults can tokenize
strategies while reading and writing HyperCore state. A vault can hold the basis
trade, and HyperEVM contracts can split the cashflows into different risk
claims.

## Why it could be revolutionary

Funding becomes a yield curve:

- fixed-rate users buy predictable returns from expected funding;
- floating-rate users speculate on funding spikes;
- LPs provide principal to basis vaults;
- protocols can hedge funding exposure;
- markets can imply forward leverage demand by asset.

This creates a native crypto rates market, not a wrapper around Treasury bills.

## Product surface

- Funding vaults for BTC, ETH, SOL, HYPE, and thematic baskets.
- Fixed funding notes with maturity, coupon, and seniority.
- Floating funding tokens that receive residual upside after fixed coupons.
- Zero-coupon funding bonds sold at discount.
- Secondary market for notes.
- Analytics terminal showing implied funding curves, basis spreads, drawdown,
  collateral utilization, and hedge quality.

## Implementation sketch

1. Build a HyperEVM vault that runs a delta-neutral basis strategy on HyperCore:
   spot/linear exposure against perp exposure, bounded leverage, and strict
   collateral controls.
2. Tokenize vault cashflows into tranches: senior fixed coupon, mezzanine, and
   residual floating funding.
3. Use precompiles to read positions, oracle prices, balances, and vault equity.
4. Use CoreWriter or authorized agents to rebalance basis exposure and manage
   collateral.
5. Accrue realized funding into a distribution contract.
6. Price new notes from observed funding, implied volatility, liquidity, and
   risk reserves.

## Core technical components

- EIP-4626-style funding vault.
- Cashflow-splitting tranche contracts.
- HyperCore read precompiles.
- CoreWriter or agent-based rebalance flow.
- Funding and basis analytics indexer.
- Secondary-market AMM or order book for notes.

## Monetization

- Issuance fee on new notes.
- Vault management/performance fees.
- Secondary trading fees.
- Institutional analytics for implied funding curves.

## Major risks

- Funding can flip negative and remain negative.
- Basis trades can lose money from liquidity, liquidation, borrow, and execution
  failures.
- "Principal protected" requires reserve design and must not be marketed as
  risk-free.

## MVP

Start with one BTC or ETH funding vault and two tokens: fixed funding note and
residual floating token. Keep leverage low, maturities short, and distributions
mechanical.

## Research notes

- HyperEVM vaults can tokenize accounting while interacting with HyperCore.
- HyperCore includes perp markets, spot, HIP-3 markets, and vault equity reads.
- Hyperliquid's fee model also includes deployer economics for HIP-3, which
  could support future funding-note markets around builder-deployed perps.

## Sources

- https://hyperliquid.gitbook.io/hyperliquid-docs/hypercore/vaults
- https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/hyperevm/interacting-with-hypercore
- https://hyperliquid.gitbook.io/hyperliquid-docs/hyperliquid-improvement-proposals-hips/hip-3-builder-deployed-perpetuals
