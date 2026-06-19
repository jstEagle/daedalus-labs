# Liquidation Insurance Mutual

Research date: 2026-06-19

## One-line idea

A HyperEVM mutual insurance protocol that sells liquidation-gap protection to
perp traders and vaults, funded by LP risk pools that can hedge directly on
HyperCore.

## Launch chain

Hyperliquid HyperEVM.

## Motivation

Perp traders face gap risk, oracle/mark divergence, funding spikes, exchange
congestion, and liquidation cascades. Existing DeFi insurance usually covers
protocol exploits, not trader-specific liquidation events.

HyperEVM can read HyperCore positions and oracle prices through precompiles, and
CoreWriter can write actions to HyperCore. That allows insurance to be specific,
parametric, and near-real-time.

## Why it could be revolutionary

The product turns liquidation risk into a tradable market:

- traders pay premiums for defined protection bands;
- LPs sell protection with explicit max loss;
- vaults buy portfolio-level drawdown protection;
- liquidators and makers hedge the mutual's book;
- risk pricing becomes a transparent DeFi primitive.

## Product surface

- Policy builder: account, market, protected notional, liquidation buffer,
  duration, trigger condition, payout cap.
- Risk pool marketplace by asset and leverage range.
- Real-time premium quotes based on volatility, funding, OI, account margin,
  and liquidation distance.
- Automatic payout when the account crosses a covered liquidation or margin
  event.
- Hedging bot that offsets aggregate mutual exposure on HyperCore.

## Implementation sketch

1. Define parametric policy contracts with objective triggers: liquidation event,
   margin ratio breach, mark price crossing, or vault equity drawdown.
2. Use precompiles to read account position, margin, vault equity, and oracle
   state at policy creation and trigger.
3. Price premiums offchain using realized volatility, funding, order-book
   liquidity, and account leverage.
4. Hold LP collateral in segmented risk pools with per-market and per-duration
   limits.
5. Use CoreWriter to hedge aggregate exposure or unwind positions when policy
   constraints require it.
6. Add dispute windows only for non-objective triggers; keep first triggers
   purely mechanical.

## Core technical components

- HyperEVM policy and risk-pool contracts.
- HyperCore position/oracle/equity precompile readers.
- Premium engine and quote API.
- Hedging manager using HyperCore actions.
- Claims and payout indexer.

## Monetization

- Premium spread.
- Pool management fees.
- Hedging execution fees.
- Institutional API for vault-level insurance.

## Major risks

- Correlated events can wipe LP pools if risk caps are wrong.
- Objective trigger design must avoid ambiguity and manipulation.
- Hedging can fail during the exact stress events when it is needed most.

## MVP

Launch with simple, short-duration policies on isolated BTC/ETH/SOL perp
positions. Cover only a fixed payout if a liquidation event occurs within a
window. Do not offer portfolio insurance until the event and payout mechanics
are proven.

## Research notes

- HyperEVM contracts can read HyperCore state through precompiles.
- CoreWriter supports sending transactions from HyperEVM to HyperCore.
- Interaction timing matters: CoreWriter actions are processed after EVM block
  construction and have documented ordering constraints.

## Sources

- https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/hyperevm/interacting-with-hypercore
- https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/hyperevm/interaction-timings
- https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/info-endpoint/perpetuals
