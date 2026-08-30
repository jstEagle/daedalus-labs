# PocketVault

PocketVault is a Solana devnet micro-savings product surface for creating small
named goal vaults with compressed receipt paths. The app is a Next.js + React +
Tailwind launch-candidate UI with shadcn-style local primitives, GSAP motion,
wallet status, dashboard flows, compression explainer, runbook, and deployment
status details.

## Local Commands

```bash
npm install
npm run dev
npm run typecheck
npm test
npm run lint
npm run build
npm run test:e2e
npm run devnet:balance
```

Contract checks:

```bash
cargo fmt --manifest-path contracts/Cargo.toml
cargo test --manifest-path contracts/Cargo.toml
cd contracts && anchor build
```

## Configuration

Non-secret app and chain config lives in
`config/pocketvault.config.json`. Private deployer wallets and program keypairs
must stay out of git and should be provided through local files or secret
stores.

Visual-system notes live in `brand.md`. Tailwind tokens and app-level CSS live
in `src/app/styles.css`; local shadcn-style primitives live under
`src/components/ui/`.

Current devnet program identity:

- Program ID: `FquzzQ4acbjdD7VyHuwibho9sGDwcWPwgFvT5zxZafJa`
- Local keypair address expected by config:
  `FquzzQ4acbjdD7VyHuwibho9sGDwcWPwgFvT5zxZafJa`
- Local keypair path: `contracts/target/deploy/micro_vaults-keypair.json`
- Deployment status: `not_deployed`

The app will construct Anchor-compatible transactions for pool initialization,
goal creation, deposit queueing, settlement, and withdrawal. It will only ask a
wallet to sign those transactions after `deployment.status` is changed to
`deployed` with a real devnet deploy signature recorded.

## Devnet Deployment Runbook

Prerequisites:

- Solana CLI and Anchor CLI installed.
- A funded devnet deployer keypair.
- A program keypair whose public address matches `config.programId`.

Steps:

1. Fund the deployer with devnet SOL.
2. Confirm spendable deployer balance with `npm run devnet:balance`.
3. Confirm the program keypair address matches `config.programId`.
4. Run `npm run devnet:deploy`.
5. Record the deployed program ID, deployer address, deploy signature, and any
   initialized pool or receipt tree addresses in `STATUS.md`.
6. Change `deployment.status` to `deployed` only after the deploy command
   succeeds and the program can be fetched from devnet.

Rollback:

- If deployment fails before a program is visible on devnet, keep
  `deployment.status` as `not_deployed`.
- If the program ID must rotate, update `config/pocketvault.config.json`,
  `contracts/Anchor.toml`, `contracts/programs/micro_vaults/src/lib.rs`, and
  `STATUS.md` together.

## Compression Path

`StubReceiptAdapter` is the default and returns deterministic local receipts.
`BubblegumReceiptAdapter` records the production path but remains
`not_configured` until a funded devnet Merkle tree address is set in
`compression.merkleTreeAddress`.

Before public use, the product still needs live Bubblegum mint instructions,
proof fetching through the configured compression API, token transfer support,
and testnet deployment evidence.
