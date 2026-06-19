# Restaked Risk Oracle NCN

Research date: 2026-06-19

## One-line idea

A Jito Restaking-powered Solana oracle network that publishes liquidation risk,
vault health, proof-of-reserves, and real-time insolvency warnings for DeFi.

## Launch chain

Solana.

## Motivation

DeFi protocols often rely on price oracles but lack independent, economically
secured risk oracles. A lending market might know token prices but still fail to
surface concentrated collateral, stale liquidations, toxic debt, oracle-market
divergence, or recursive leverage until it is too late.

Jito Restaking introduces Node Consensus Networks: decentralized services that
reach onchain consensus on offchain data or workloads, with operators, vaults,
rewards, and asset weights. That is a natural fit for risk reporting.

## Why it could be revolutionary

This would turn risk from a dashboard into a composable primitive. Protocols
could require the NCN's risk score before accepting collateral, changing LTVs,
opening vault deposits, or executing emergency mode.

The oracle is not just "SOL is $X." It answers:

- is this vault solvent under a 10 percent gap?
- is this borrow market dominated by one wallet cluster?
- are liquidations clearing fast enough?
- are CEX, DEX, and oracle prices diverging beyond tolerance?
- did a protocol's proof-of-reserves attestation fail?

## Product surface

- Onchain risk feeds for protocols: collateral haircuts, market status, vault
  health, liquidation congestion, reserve attestations.
- Public risk terminal for users and risk teams.
- Alerts API for liquidators, vault managers, and market makers.
- Slashing conditions for operators that sign stale or provably wrong risk
  reports.
- Integration SDK for lending markets, vaults, stablecoins, and perps.

## Implementation sketch

1. Define risk report schemas for each feed type.
2. Build offchain operator clients that ingest Solana account state, Pyth/market
   prices, protocol positions, DEX liquidity, bridge attestations, and CEX
   references.
3. Use a Jito NCN to coordinate operator votes and post signed consensus reports
   onchain.
4. Create protocol adapter programs that consume risk scores and enforce local
   policy: pause deposits, lower borrow caps, increase haircuts, or disable
   risky collateral.
5. Add a challenge window for data proofs where incorrect reports can be
   disputed and slashed.

## Core technical components

- Jito Restaking NCN.
- Operator client and data-ingestion pipelines.
- Onchain risk registry and feed accounts.
- Protocol adapter SDK.
- Challenge/slashing mechanism for objectively provable report types.

## Monetization

- Subscription fees from protocols consuming risk feeds.
- Insurance and liquidation bot revenue share.
- Premium analytics for funds, market makers, and risk teams.

## Major risks

- Some risk outputs are subjective and hard to slash.
- Protocols may resist delegating emergency behavior to an external feed.
- Offchain data licensing and proof quality matter.

## MVP

Start with objective, high-signal feeds: oracle/DEX divergence, lending-market
bad debt estimate, liquidation backlog, vault reserve attestation freshness, and
large-wallet concentration. Integrate with one friendly protocol in advisory
mode before enforcing policy.

## Research notes

- Jito describes NCNs as decentralized services or networks that reach onchain
  consensus on offchain data or workloads.
- NCN functionality includes operator/vault tracking, consensus coordination,
  reward distribution, and asset weight management.

## Sources

- https://www.jito.network/docs/restaking/core-concepts/ncn/
- https://github.com/jito-foundation/jito-omnidocs/blob/master/restaking/jito-restaking-overview/index.md
