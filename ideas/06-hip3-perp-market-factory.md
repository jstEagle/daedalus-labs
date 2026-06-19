# HIP-3 Perp Market Factory

Research date: 2026-06-19

## One-line idea

A HyperEVM platform for launching thematic perp DEXs and exotic perpetual
markets on Hyperliquid HIP-3, with Solidity-governed risk, fee, and collateral
modules.

## Launch chain

Hyperliquid HyperEVM.

## Motivation

Hyperliquid's HIP-3 lets builders deploy perpetual markets that inherit the
HyperCore stack, including high-performance margining and order books. Each
perp DEX has independent margining, order books, and deployer settings, and the
first assets in a DEX do not require auction participation.

That suggests a new product category: "perp launchpad as protocol." Instead of
every team learning Hyperliquid market deployment from scratch, they use a
factory that handles collateral design, risk controls, oracle validation, fee
sharing, and launch liquidity.

## Why it could be revolutionary

Perps are the most expressive crypto market primitive. HIP-3 can turn
Hyperliquid into a venue for markets that do not exist elsewhere:

- AI index perps;
- DePIN revenue perps;
- validator yield perps;
- funding-rate basket perps;
- pre-token launch perps;
- prediction-adjacent economic perps;
- crypto equity factor perps.

The factory would let communities and funds launch serious markets without
building a full exchange.

## Product surface

- Launch wizard for a new perp DEX: collateral asset, oracle source, margin
  parameters, deployer fee scale, first three markets, open-interest caps, and
  market-maker program.
- Governance module for parameter changes.
- Liquidity bootstrapping vault for makers.
- Risk dashboard for OI caps, skew, funding, mark/oracle divergence, and
  liquidation load.
- Fee-sharing contracts for deployer, market creators, makers, and insurance.

## Implementation sketch

1. Deploy Solidity contracts on HyperEVM that own/control launch configuration,
   governance, fee routing, and market registry.
2. Use HyperCore/HIP-3 deployer actions to create markets and set open-interest
   caps.
3. Use HyperEVM precompiles to read HyperCore state: oracle prices, positions,
   vault equity, balances, and market state.
4. Use CoreWriter where relevant for onchain-controlled actions that need to
   touch HyperCore.
5. Add offchain risk monitors for oracle sanity, liquidity, funding bounds, and
   collateral health.
6. Provide market-maker SDKs and rebate schedules.

## Core technical components

- HyperEVM Solidity factory contracts.
- HIP-3 deployer action integrations.
- Precompile readers for HyperCore state.
- CoreWriter action support.
- Oracle governance and market-risk modules.
- Launch liquidity vaults.

## Monetization

- Share of deployer fees.
- Market launch fees.
- Liquidity vault performance fees.
- Premium risk tooling for market creators and makers.

## Major risks

- Mainnet HIP-3 staking requirements can be capital intensive.
- Bad oracle design can destroy a perp market quickly.
- Exotic perps may attract manipulation if underlying markets are illiquid.
- Governance changes must not become a hidden rug vector.

## MVP

Start with one thematic DEX: a crypto factor perp venue with three initial
markets, such as "AI basket," "SOL ecosystem basket," and "perp DEX revenue
basket." Use conservative OI caps and market-maker onboarding before opening
permissionless market creation.

## Research notes

- HIP-3 assets use the same unified trading API schema as other HyperCore
  actions.
- A qualifying deployer can deploy one perp DEX with independent margining,
  order books, and deployer settings.
- The first three assets in a perp DEX do not require auction participation.

## Sources

- https://hyperliquid.gitbook.io/hyperliquid-docs/hyperliquid-improvement-proposals-hips/hip-3-builder-deployed-perpetuals
- https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/hip-3-deployer-actions
- https://hyperliquid.gitbook.io/hyperliquid-docs/trading/fees
