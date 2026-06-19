# MeritLine Launch Runbook

## Scope

This runbook covers the HyperEVM testnet path for MeritLine. It intentionally
keeps deployer private keys, explorer keys, and wallet seed material out of the
repo.

## Prerequisites

- Fund a HyperEVM testnet deployer on chain `998`.
- Export `PRIVATE_KEY` only in the shell or secret store used for deployment.
- Keep non-secret chain settings in `contracts/config/hyperevm-testnet.json`
  and `src/config/chains.ts`.
- Confirm the deployer can use the Hyperliquid testnet drip flow when mock USDC
  or HYPE funding is needed.

## Preflight

```bash
npm install
npm run lint
npm run build
npm run test:e2e
source /Users/justus/.zshenv && forge build && forge test
npm audit --json
```

Record every command outcome in `STATUS.md`.

## Deploy

```bash
source /Users/justus/.zshenv
PRIVATE_KEY=<deployer-key> npm run deploy:hyperevm:testnet
```

After broadcast, record the deployer address, transaction hashes, block numbers,
and deployed addresses for:

- `MockUsdc`
- `TraderRegistry`
- `CovenantPolicy`
- `MockHyperCoreReader` or the promoted production reader
- `MeritLineCreditVault`

## Initialize

1. Confirm the default covenant matches
   `contracts/config/hyperevm-testnet.json`.
2. Approve the first trader in `TraderRegistry` using a durable
   `performanceHash`.
3. Seed a fresh HyperCore snapshot through the active reader path.
4. Approve the first credit line only after the snapshot clears policy.
5. Update checked-in non-secret web config with deployed addresses.

## Browser Smoke

Run:

```bash
npm run test:e2e
```

The smoke suite must prove:

- disconnected wallet messaging
- injected-wallet connection
- HyperEVM network switch request
- connected-wallet staged action state
- breached covenant disabled state

After live addresses are configured, add a signing smoke that proves wallet
simulation against the deployed vault.

## Pause And Rollback

- Use `revokeCredit(trader, reason)` to block new allocations for a trader.
- Use `disableTrader(trader)` in `TraderRegistry` to remove registry access.
- Use `disableCovenant(covenantId)` when a policy configuration is unsafe.
- Use `setReader(reader)` only from the admin wallet, and only after the new
  reader has passed snapshot freshness and market encoding tests.

## Launch Blockers

- No launch-ready claim is valid without testnet deployment evidence.
- The mock reader must not be used for public funds.
- Critical or high dependency advisories require upgrade, mitigation, or an
  explicit written waiver in `STATUS.md`.
- Regulatory, custody, and copy-trading/asset-management risks need review
  before any public-money launch.
