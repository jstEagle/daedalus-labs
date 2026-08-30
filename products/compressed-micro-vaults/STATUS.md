# PocketVault Status

Updated: 2026-06-19

## Launch Readiness

- Web app: fully remade as a polished Next.js + React + Tailwind product
  surface with shadcn-style local primitives, GSAP motion, a product-specific
  vault/compression visual asset, landing overview, saver dashboard, lifecycle
  flow, compression adapter explainer, runbook, and deployment/status details.
- Primary flow: create goal, mint deterministic compressed-receipt stub, queue a
  deposit as pending, settle pending deposits into available pooled accounting,
  and withdraw from settled balances.
- Local inspection: app includes enough seeded data, status pills, disabled
  controls, notices, receipt details, and launch checks to inspect the whole
  product without live deployment.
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
- Wallet balance UX: connected wallets now show a devnet SOL balance check from
  the configured RPC; disconnected users see an explicit demo state instead of
  copy implying that wallet signing was prepared.
- Compression path: adapter interface remains explicit. Stub mode is the default;
  Bubblegum mode now reports `not_configured` until a funded devnet Merkle tree
  address is recorded in config.
- Docs: `README.md` documents local commands, stack, config ownership, devnet
  deployment runbook, rollback, and compression follow-up. `brand.md` captures
  the working visual system.

## Changes In This Pass

- Rebuilt `src/components/pocketvault-app.tsx` into a multi-section launch
  candidate: sticky nav, landing hero, saver dashboard, goal controls,
  lifecycle cards, compression status, runbook, and launch readiness panel.
- Added Tailwind v4 through `@tailwindcss/postcss`, replacing the old custom CSS
  card page with tokenized Tailwind utilities in `src/app/styles.css`.
- Added local shadcn-style primitives under `src/components/ui/` (`Button`,
  `Input`, `Card`, `Badge`) plus `src/lib/utils.ts` and `components.json`.
- Added GSAP hero entrance and dashboard state-change animations with
  reduced-motion safeguards.
- Added product-specific visual asset
  `public/pocketvault-vault-system.svg`.
- Added `brand.md` for future visual-system continuity.
- Updated Playwright coverage for the launch shell, dashboard, receipt creation,
  and deposit/settle/withdraw path.
- Updated `README.md` to describe the new stack and visual-system ownership.

## Verified Locally

From `products/compressed-micro-vaults`:

- Local dev server: running at `http://127.0.0.1:3040`.
- `npm run typecheck`: passed.
- `npm test`: passed, 12 Vitest tests across 2 files.
- `npm run lint`: passed.
- `npm run build`: passed, production Next.js build completed.
- `npm run test:e2e`: passed, 4 Playwright flows across Chromium and mobile
  WebKit.
- Browser smoke against `http://127.0.0.1:3040`: passed; title `PocketVault`,
  hero content rendered, deposit notice appeared after click, no failed
  resources, no console errors. Screenshot saved at
  `test-results/pocketvault-launch-candidate.png`.
- Fresh dev-server restart verification: stopped no unrelated services, started
  `npm run dev` on `http://127.0.0.1:3040`, verified title `PocketVault`, hero
  content, deposit interaction, no failed resources, and no console errors.
- `npm audit --audit-level=critical`: failed; npm reports 21 vulnerabilities
  total, including 19 moderate, 1 high, and 1 critical. Reported chains include
  `next`/`postcss`, `vitest`/`vite`/`esbuild`, and Solana wallet dependencies
  through `@solana/web3.js`/`uuid`.

From `products/compressed-micro-vaults` contract commands:

- `cargo fmt --manifest-path contracts/Cargo.toml --all -- --check`: passed.
- `cargo test --manifest-path contracts/Cargo.toml`: passed, 3 host Rust tests;
  Anchor macro `unexpected cfg` warnings remain.
- `npm run devnet:balance`: passed; configured deployer
  `DDVtiUetxxks7LfFUxngLj1jD5huPxmJ9urNCVUKQpvq` showed `2.5003386 SOL` on
  `https://solana-devnet.api.onfinality.io/public` before deployment attempts.
- `npm run devnet:deploy`: `anchor build --ignore-keys` passed, then
  `anchor program deploy` failed with `Detected sbpf_version required by the
  executable which are not enabled`.
- `cd contracts && anchor build --no-idl --ignore-keys -- --arch v1`: passed,
  but retained undefined syscall post-processing warnings.
- `cd contracts && anchor program deploy --provider.cluster
  https://solana-devnet.api.onfinality.io/public --provider.wallet
  /Users/justus/.config/solana/id.json --program-keypair
  /Users/justus/Documents/Programming/daedalus-labs/products/compressed-micro-vaults/contracts/target/deploy/micro_vaults-keypair.json
  -- --max-sign-attempts 20 --use-rpc`: failed with insufficient lamports after
  prior allocation attempts: `Transfer: insufficient lamports 102094320, need
  1365364080`.
- `npm run devnet:airdrop`: failed because the devnet faucet was rate limited.

## Current Devnet State

- Checked-in program ID:
  `FquzzQ4acbjdD7VyHuwibho9sGDwcWPwgFvT5zxZafJa`.
- Local generated program keypair address:
  `FquzzQ4acbjdD7VyHuwibho9sGDwcWPwgFvT5zxZafJa`.
- Devnet deployer address used by script:
  `DDVtiUetxxks7LfFUxngLj1jD5huPxmJ9urNCVUKQpvq`.
- Devnet deployer balance observed before deploy attempts:
  `2.5003386 SOL`.
- Devnet deployment attempts consumed or reserved balance; later deploy attempt
  observed only `102094320` lamports available where `1365364080` lamports were
  needed.
- Devnet deployment: not completed.
- Live cNFT receipts: not deployed or minted.
- Live token transfers: not wired.

## Blockers

- Resolve devnet deploy compatibility for the current Agave/Solana CLI
  `3.1.10`/Anchor `1.0.2` toolchain. Default `anchor build` produced an
  executable requiring an SBF version not enabled on devnet; `--arch v1
  --no-idl` built but still emitted undefined syscall warnings and could not be
  fully deployed before the deployer balance was exhausted.
- Restore enough spendable devnet SOL on deployer
  `DDVtiUetxxks7LfFUxngLj1jD5huPxmJ9urNCVUKQpvq`; the faucet attempt was rate
  limited.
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
