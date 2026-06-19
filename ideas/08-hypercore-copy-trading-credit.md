# HyperCore Copy-Trading Credit

Research date: 2026-06-19

## One-line idea

A HyperEVM copy-trading and undercollateralized credit protocol where vaults
extend strategy-specific credit lines to proven HyperCore traders, with real-time
position monitoring from precompiles.

## Launch chain

Hyperliquid HyperEVM.

## Motivation

Copy trading is usually a social product; lending is usually collateral-based.
Hyperliquid's integrated HyperCore/HyperEVM architecture allows a more powerful
hybrid: underwrite a trader based on verifiable HyperCore performance and limit
their borrowed capital with smart-contract-enforced strategy constraints.

Rather than "follow this wallet," users can buy senior/junior exposure to a
trader's allowed strategy with live risk controls.

## Why it could be revolutionary

Crypto has thousands of talented traders who cannot scale capital efficiently
without custody arrangements or opaque fund structures. This protocol would let
them borrow strategy capital from vaults while depositors receive constrained,
transparent exposure.

The primitive is "credit line to a strategy," not "loan to a person."

## Product surface

- Trader profile built from HyperCore fills, PnL, drawdown, liquidation history,
  funding, market selection, and time in market.
- Credit vaults that allocate to approved traders or strategies.
- Senior/junior depositor tranches.
- Onchain covenants: max leverage, max single-market exposure, stop-loss,
  liquidation buffer, allowed order types, max daily loss.
- Automatic de-risking and credit-line revocation.
- Trader fee splits based on high-water mark and realized PnL.

## Implementation sketch

1. Index HyperCore trading history for candidate trader wallets and produce
   verifiable performance reports.
2. Create HyperEVM vaults that allocate credit to strategy subaccounts or
   authorized agents.
3. Use precompiles to monitor active positions, balances, oracle prices, and
   vault equity.
4. Use CoreWriter for approved actions where the vault itself needs to move
   capital or enforce closeout.
5. Implement covenant checks before increasing exposure and emergency close
   logic when limits are breached.
6. Add reputation slashing or bond requirements for traders to reduce moral
   hazard.

## Core technical components

- Performance indexer and attribution engine.
- HyperEVM vault and tranche contracts.
- Credit-line covenant engine.
- HyperCore precompile readers.
- CoreWriter closeout/transfer actions.
- Risk bot for monitoring and enforcement.

## Monetization

- Vault management/performance fees.
- Trader onboarding and strategy listing fees.
- Data terminal subscription for trader analytics.

## Major risks

- Verifiable past PnL does not guarantee future performance.
- Traders can change behavior after receiving credit.
- Automated covenant enforcement must be faster than catastrophic losses in
  volatile markets.
- Product may sit inside securities/asset-management regulation.

## MVP

Start with fully collateralized or overcollateralized strategy vaults before
moving to undercollateralized credit. Use one market-neutral strategy type and
hard daily loss caps.

## Research notes

- HyperEVM read precompiles can query HyperCore information such as positions,
  balances, vault equity, staking delegations, oracle prices, and the L1 block
  number.
- CoreWriter can send actions from HyperEVM to HyperCore, including limit
  orders and vault transfers, subject to timing constraints.

## Sources

- https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/hyperevm/interacting-with-hypercore
- https://hyperliquid.gitbook.io/hyperliquid-docs/hypercore/vaults
- https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/info-endpoint
