# Tokenized HyperCore Strategy Vaults

Research date: 2026-06-19

## One-line idea

EIP-4626-style HyperEVM vaults that trade directly on HyperCore via CoreWriter,
with onchain share accounting, strategy constraints, and transparent position
reads from HyperCore precompiles.

## Launch chain

Hyperliquid HyperEVM.

## Motivation

Hyperliquid's docs describe vaults as a general case enabled by HyperEVM,
CoreWriter, and precompiles: builders can tokenize vaults with customizable
accounting, read/write HyperCore, and access spot and HIP-3 markets.

That is a powerful primitive: the vault share token can live in Solidity while
the actual trading venue remains HyperCore's order book.

## Why it could be revolutionary

Today, many "onchain strategy vaults" are either slow AMM wrappers or opaque
offchain trading accounts. HyperEVM vaults could be the middle path:

- deposits and shares are smart-contract native;
- strategy limits are enforced onchain;
- positions, equity, and balances are readable from HyperCore state;
- orders can be sent to HyperCore from the vault control plane;
- vault shares can plug into lending, collateral, and structured products.

## Product surface

- Vault marketplace for market-neutral basis, funding capture, momentum,
  liquidity provision, cash-and-carry, and hedged basket strategies.
- Strategy cards showing live exposure, leverage, drawdown, funding, fees,
  turnover, and order history.
- Share tokens usable as collateral in HyperEVM DeFi.
- Manager permissions with hard constraints: max leverage, markets, order size,
  drawdown stop, and kill switch.
- DAO or allocator tooling for strategy approvals.

## Implementation sketch

1. Implement an ERC-4626-compatible vault share contract where possible.
2. Use precompiles to read vault equity, positions, spot balances, perp
   positions, oracle prices, and account state.
3. Use CoreWriter to execute allowed HyperCore actions such as limit orders,
   vault transfers, staking, or delegation where needed.
4. Separate roles: depositor, manager, risk guardian, fee recipient, and
   emergency council.
5. Build strategy modules that encode allowed markets, max notional, max
   leverage, max funding exposure, and rebalance cadence.
6. Run offchain managers or bots, but require every action to pass onchain vault
   constraints.

## Core technical components

- Solidity vault contracts.
- HyperCore precompile readers.
- CoreWriter action encoder.
- Strategy constraint modules.
- Keeper/manager bot.
- Accounting indexer and analytics frontend.

## Monetization

- Management and performance fees.
- Strategy marketplace listing fees.
- Institutional vault analytics and API.
- White-label vault infrastructure for trading teams.

## Major risks

- CoreWriter order and vault-transfer timing must be modeled carefully.
- Strategy managers can still lose money within allowed constraints.
- Vault share pricing must handle pending actions, delayed fills, funding, and
  liquidation risk.

## MVP

Start with one conservative market-neutral vault: long spot or staked asset,
short perp, bounded leverage, no discretionary markets, no rehypothecation, and
daily withdrawal windows. Prove accounting before adding manager marketplace
features.

## Research notes

- Hyperliquid docs explicitly call out tokenized HyperEVM vaults with
  customizable accounting.
- Vaults can trade onchain via CoreWriter and use precompiles for accounting.
- HyperCore features available to vaults include spot and HIP-3 markets.

## Sources

- https://hyperliquid.gitbook.io/hyperliquid-docs/hypercore/vaults
- https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/hyperevm/interacting-with-hypercore
- https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/hyperevm/interaction-timings
