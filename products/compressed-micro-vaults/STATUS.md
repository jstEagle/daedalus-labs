# PocketVault Status

Updated: 2026-06-19

## Launch Readiness

- Web app: Next.js app with Solana devnet wallet provider, demo-mode callout,
  goal creation, deposit queueing, settlement, withdrawal, receipt-adapter, and
  empty/loading/error/success states for the local flow.
- Primary flow: create goal, mint deterministic compressed-receipt stub, queue a
  deposit as pending, settle pending deposits into available pooled accounting,
  and withdraw from settled balances.
- Contract prototype: Anchor `micro_vaults` program covers pool initialization,
  goal creation, deposit queueing, per-goal settlement, and withdrawal
  accounting.
- Program identity: reconciled to the local generated program keypair address
  `FquzzQ4acbjdD7VyHuwibho9sGDwcWPwgFvT5zxZafJa` across app config,
  `Anchor.toml`, and `declare_id!`. The private keypair remains local at
  `contracts/target/deploy/micro_vaults-keypair.json` and is not launch
  evidence by itself.
- Wallet signing path: app now builds Anchor-compatible wallet transactions for
  initialize pool, create goal, queue deposit, settle batch, and withdraw. It
  refuses to request wallet signatures while `deployment.status` is
  `not_deployed`.
- Compression path: adapter interface remains explicit. Stub mode is the default;
  Bubblegum mode now reports `not_configured` until a funded devnet Merkle tree
  address is recorded in config.
- Docs: `README.md` now documents local commands, config ownership, devnet
  deployment runbook, rollback, and compression follow-up.

## Changes In This Pass

- Rotated checked-in program ID from
  `FZm84an8Qxumds8yqdXovH9TytWkM5RNSs5gpscfrpYy` to
  `FquzzQ4acbjdD7VyHuwibho9sGDwcWPwgFvT5zxZafJa`, matching the local generated
  deploy keypair address.
- Added `deployment` and `compression.merkleTreeAddress` fields to checked-in
  non-secret config.
- Added `src/lib/program-instructions.ts` for PDA derivation and
  Anchor-compatible transaction builders.
- Wired the UI to submit wallet transactions only when config marks the program
  deployed; otherwise it continues local demo accounting with explicit blocked
  signing copy.
- Added deterministic 32-byte receipt hash derivation for goal PDA seeds.
- Improved Bubblegum adapter reporting so unconfigured tree/proof state is
  visible instead of appearing like a live cNFT mint.
- Added unit coverage for program ID reconciliation, PDA derivation,
  instruction discriminators, and Bubblegum not-configured behavior.
- Added product README/deployment runbook.

## Verified Locally

From `products/compressed-micro-vaults`:

- `npm run typecheck`: passed.
- `npm test`: passed, 10 Vitest tests across 2 files.
- `npm run lint`: passed.
- `npm run build`: passed, production Next.js build completed.
- `npm run test:e2e`: passed, 4 Playwright flows across Chromium and mobile
  WebKit.
- `npm audit --audit-level=critical`: failed; npm reports 21 vulnerabilities
  total, including 19 moderate, 1 high, and 1 critical. Reported chains include
  `next`/`postcss`, `vitest`/`vite`/`esbuild`, and Solana wallet dependencies
  through `@solana/web3.js`/`uuid`.

From `products/compressed-micro-vaults` contract commands:

- `cargo fmt --manifest-path contracts/Cargo.toml --all -- --check`: passed.
- `cargo test --manifest-path contracts/Cargo.toml`: passed, 3 host Rust tests;
  Anchor macro `unexpected cfg` warnings remain.
- `cd contracts && anchor build`: passed without the previous program ID
  mismatch. Warnings remain for `cdylib` + `lib`, Anchor/Solana `unexpected cfg`,
  and undefined syscall post-processing warnings.
- `npm run devnet:deploy`: reached `anchor deploy`, then failed because deployer
  `DDVtiUetxxks7LfFUxngLj1jD5huPxmJ9urNCVUKQpvq` has `0 SOL` on devnet.
  Exact deploy error: `Account allocation failed: RPC response error -32002:
  Transaction simulation failed: Attempt to debit an account but found no record
  of a prior credit.`

## Current Devnet State

- Checked-in program ID:
  `FquzzQ4acbjdD7VyHuwibho9sGDwcWPwgFvT5zxZafJa`.
- Local generated program keypair address:
  `FquzzQ4acbjdD7VyHuwibho9sGDwcWPwgFvT5zxZafJa`.
- Devnet deployer address used by script:
  `DDVtiUetxxks7LfFUxngLj1jD5huPxmJ9urNCVUKQpvq`.
- Devnet deployer balance observed by script: `0 SOL`.
- Devnet deployment: not completed.
- Live cNFT receipts: not deployed or minted.
- Live token transfers: not wired.

## Blockers

- Fund the devnet deployer
  `DDVtiUetxxks7LfFUxngLj1jD5huPxmJ9urNCVUKQpvq`, then rerun
  `npm run devnet:deploy` and record the deploy signature before changing
  `deployment.status` to `deployed`.
- Dependency audit is not clean: npm currently reports 21 findings, including 1
  high and 1 critical. These need resolution or explicit waiver before public
  launch.
- ZK Compression and Bubblegum are still adapter paths, not live devnet
  integrations.
- The web app still uses local React state for goals and balances rather than
  reading/writing program accounts after confirmed transactions.

## Remaining Gaps

- Deploy the reconciled program to devnet and record program/deploy evidence.
- After deployment, initialize a real pool and verify wallet-signed
  create/deposit/settle/withdraw transactions against program accounts.
- Add real token transfer/accounting support for deposits and withdrawals.
- Replace the stub receipt adapter with funded Bubblegum tree creation, cNFT
  minting, and ZK Compression proof verification.
- Record deployed program, vault pool, Merkle tree, compression service, and
  stablecoin mint addresses only after real devnet deployment evidence exists.
