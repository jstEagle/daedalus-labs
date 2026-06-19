# Blink Intent Router

Research date: 2026-06-19

## One-line idea

A Solana-native intent network where any trade, hedge, deposit, borrow, or
vault rebalance can be executed from a shareable Blink, with solvers competing
to return the best signed transaction.

## Launch chain

Solana.

## Motivation

Solana Actions let an API endpoint return a transaction for a wallet to preview,
sign, and submit. Blinks turn those Actions into shareable links that can render
inside wallets, websites, bots, and social surfaces. That means DeFi can move
from "open a dapp, connect wallet, find the right tab" to "click the intent
where the context already exists."

The product is not another swap UI. It is a distribution layer for onchain
execution:

- traders post "buy SOL under X with max slippage Y" links in group chats;
- vault managers post one-click deposit/withdraw/rebalance links;
- protocols embed liquidation protection, collateral migration, and claim flows
  directly in notifications;
- analysts publish executable strategy cards from research posts.

## Why it could be revolutionary

The hard part in DeFi is not only liquidity; it is user routing. Blinks create a
native, wallet-mediated execution surface across the internet. Combining that
with an intent solver layer turns every link into a mini RFQ venue.

If it works, distribution stops being gated by dapp frontends. The protocol
becomes a transaction compiler and solver auction that any app can call.

## Product surface

- Intent builder for common DeFi actions: swaps, DCA, TWAP, limit orders,
  lending deposits, collateral migration, staking, vault deposits.
- Blink generator that produces shareable links with human-readable metadata,
  disabled states, expiry, slippage bounds, and simulation results.
- Solver auction API that accepts user constraints and asks integrated routers
  and market makers for a fill path.
- Wallet preview showing exactly which programs are called, expected out, fees,
  expiry, and route provenance.
- Creator dashboard for analysts, protocols, and communities to publish
  executable cards.

## Implementation sketch

1. Build an Actions server with `GET` metadata responses and `POST` transaction
   construction responses.
2. Define an intent schema: input token, output token, side, amount, constraints,
   expiry, allowed venues, creator, referral fee, and user-provided parameters.
3. Run a solver service that queries Jupiter-style routing, direct AMMs, RFQ
   market makers, lending protocols, and custom vault instructions.
4. Return a versioned Solana transaction with compute-budget settings, priority
   fee policy, slippage guard accounts, and a short-lived quote commitment.
5. Add a settlement program for fee splitting, creator attribution, solver
   bond accounting, and dispute evidence.
6. Add offchain reputation for solvers based on simulated vs executed outcomes.

## Core technical components

- Solana Actions and Blinks API.
- Transaction simulation and route verification service.
- Solana program for referral fees, solver bonds, and route commitments.
- Integrations with major Solana DEX, lending, staking, and vault protocols.
- Indexer for link creation, execution, failed simulations, and solver quality.

## Monetization

- Basis-point fee on executed volume.
- Creator/researcher referral splits.
- Solver registration bonds and premium routing access.
- Protocol SaaS for notification-driven DeFi actions.

## Major risks

- Wallet/client support and registry requirements determine how much of the
  experience unfurls automatically.
- Solver abuse, stale quotes, and malicious route construction require clear
  simulation, allowlists, and transaction previews.
- Users may not understand execution risk when trades appear in social feeds.

## MVP

Start with swap, limit-buy, vault-deposit, and repay-loan intents. Ship a
hosted Blink generator plus a solver that routes to existing Solana liquidity.
Do not custody funds. Do not support arbitrary programs until route validation
is mature.

## Research notes

- Solana Actions are specification-compliant APIs that return transactions for
  users to preview, sign, and submit.
- Blinks convert Actions into metadata-rich links that can be rendered by
  Action-aware clients.
- Production Actions need `actions.json`, CORS support, GET metadata responses,
  POST transaction responses, and client/wallet verification considerations.

## Sources

- https://solana.com/developers/guides/advanced/actions
- https://solana.com/solutions/actions
- https://docs.phantom.com/developer-powertools/solana-actions-and-blinks
