# Real-Time Volatility AMM

Research date: 2026-06-19

## One-line idea

A Solana options and volatility protocol whose AMM reprices every block from
ultra-low-latency oracle feeds, order-book liquidity, and realized volatility.

## Launch chain

Solana.

## Motivation

Most onchain options markets are slow, thin, and stale. They quote wide because
LPs fear being picked off by faster centralized venues. Solana's execution speed
plus low-latency price feeds create a credible path to an options AMM that
updates volatility surfaces and hedge targets almost continuously.

Pyth Pro, previously known as Lazer, is positioned for institutions and advanced
use cases with ultra-low-latency, customizable channels. This is exactly the
kind of feed a serious onchain derivatives venue needs.

## Why it could be revolutionary

If onchain options can quote near real-time, they stop being a novelty and
become infrastructure:

- DeFi vaults can buy automated crash protection.
- Perp traders can hedge gamma without leaving Solana.
- LPs can sell volatility with explicit margin and circuit breakers.
- Structured products can package variance, covered calls, collars, and
  knockouts.

## Product surface

- Perpetual options or short-dated listed options on SOL, BTC, ETH, HYPE, and
  major memecoins.
- Volatility AMM with dynamic spreads, skew, inventory limits, and oracle
  confidence checks.
- LP vaults segmented by risk: covered-call vaults, put underwriting vaults,
  delta-neutral volatility vaults.
- One-click hedges for spot/perp positions.
- Strategy builder for collars, call spreads, put spreads, and event hedges.

## Implementation sketch

1. Build a margin and options settlement program with deterministic expiry and
   exercise rules.
2. Use low-latency oracle feeds for mark prices and confidence intervals.
3. Maintain an offchain quoting engine that publishes quote parameters onchain:
   implied vol surface, skew, inventory, max size, and valid-until slot.
4. Require trades to verify quote freshness, oracle confidence, max slippage,
   and margin availability.
5. Hedge LP delta through integrated Solana perps or spot liquidity.
6. Add circuit breakers for oracle divergence, volatility jumps, and inventory
   concentration.

## Core technical components

- Options clearing/margin program.
- Low-latency oracle integration.
- Offchain market-making engine.
- LP vault accounting.
- Risk engine for Greeks, portfolio margin, liquidation, and settlement.

## Monetization

- Trading fees.
- LP performance fees.
- Premium institutional feeds, RFQ access, and structured product issuance.

## Major risks

- Options margining is correctness-critical and liquidation edge cases are hard.
- Oracle outages or delayed updates can cause toxic fills.
- Hedging integrations must be robust under volatile conditions.

## MVP

Start with cash-settled, fully collateralized weekly covered calls and puts on
SOL. Add portfolio margin and delta hedging only after expiry, settlement, and
liquidation accounting are battle-tested.

## Research notes

- Pyth Pro is the current name for the product previously known as Lazer.
- Pyth positions it for institutions and advanced use cases with ultra-low
  latency, customizable channels, and crypto/equity/index data.
- Pyth Core remains the decentralized oracle product with deterministic
  onchain delivery.

## Sources

- https://docs.pyth.network/
- https://forum.pyth.network/t/passed-co-pip-5-release-pyth-lazer-on-solana-mainnet/1881
- https://solana.com/docs
