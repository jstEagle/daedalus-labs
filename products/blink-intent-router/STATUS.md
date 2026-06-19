# Blink Intent Router Status

Updated: 2026-06-19

## Current Build

- Working Next.js app scaffolded in this product directory.
- Wallet connection implemented with Solana wallet adapter for Phantom and Solflare.
- Intent builder supports swap, limit-buy, vault-deposit, and repay-loan intent shapes.
- UI exposes ready, invalid, quote-expired, loading, signing, signed, and error states for the local wallet preview flow.
- Desktop and mobile Playwright smoke coverage verifies the core builder, wallet prompt, disabled submit state, and invalid-intent state.
- Mock solver returns deterministic quotes, route hashes, expiry, fees, and route provenance.
- Solana Actions API implemented:
  - `GET /actions.json`
  - `GET /api/actions/intent`
  - `POST /api/actions/intent`
  - `OPTIONS /api/actions/intent`
- Action metadata includes explicit transaction-type linked actions for signing and quote refresh.
- Action POST constructs a base64 Solana transaction response with `type: "transaction"`, compute-budget instructions, and a route-commitment instruction.
- Route commitment amount encoding now uses the configured input token decimals instead of a fixed decimal scale.
- Non-secret devnet deployment values are sourced from `config/deployment.devnet.json` by `src/config/app.config.ts`.
- Action POST accepts `simulate: true` for wallet preview preflight and returns a simulation status/blocker without broadcasting.
- UI now displays preflight status and the exact blocker before local signing, with deterministic hydration for the quote hash and Blink URL.
- Anchor settlement/referral prototype added under `contracts/`.
- Devnet deployment and Actions check scripts added.
- Product README/runbook added with local setup, verification, devnet deployment, and known-risk notes.

## Commands

```bash
cd products/blink-intent-router
npm install
npm run dev
npm run typecheck
npm run lint
npm test
npm run build
npm run e2e
npm run check:actions http://localhost:3000
```

Contract commands after installing the Solana and Anchor CLIs:

```bash
cd products/blink-intent-router
export PATH="/Users/justus/.local/share/solana/install/active_release/bin:$PATH"
npm run deploy:devnet
cd contracts
anchor test
```

## Testnet Addresses

- Cluster: devnet
- RPC: `https://api.devnet.solana.com`
- Settlement program id: `DWxEx9C8Sr7coYf24MZfz3fDujECPgvLEybfL8c5suRa`
- Devnet payer: `DDVtiUetxxks7LfFUxngLj1jD5huPxmJ9urNCVUKQpvq`
- Deployment signature: not deployed yet
- Upgrade authority: not created yet

## Blockers

- Anchor CLI is available as `anchor-cli 1.0.2` after exporting `/Users/justus/.local/share/solana/install/active_release/bin`.
- Solana CLI is available as `solana-cli 3.1.10` after exporting `/Users/justus/.local/share/solana/install/active_release/bin`.
- Settlement program has not been deployed to devnet because the devnet payer has `0 SOL`.
- `npm run deploy:devnet` ran `solana config set -ud`, printed payer `DDVtiUetxxks7LfFUxngLj1jD5huPxmJ9urNCVUKQpvq`, attempted `solana airdrop 2`, and the faucet returned: `airdrop request failed. This can happen when the rate limit is reached.`
- Latest `npm run deploy:devnet` on 2026-06-19 exited 1 after printing payer `DDVtiUetxxks7LfFUxngLj1jD5huPxmJ9urNCVUKQpvq`, balance `0 SOL`, faucet failure `airdrop request failed. This can happen when the rate limit is reached.`, and script blocker `devnet payer has 0 SOL after airdrop attempt; fund the printed address before deploying`.
- Latest Action preflight smoke against `http://127.0.0.1:3100` returned `preflightStatus: failed` and `preflightBlocker: Devnet preflight could not find a required account; fund the wallet and confirm the settlement program is deployed.`
- A deploy attempt after successful build failed with: `Account allocation failed: RPC response error -32002: Transaction simulation failed: Attempt to debit an account but found no record of a prior credit.`
- Program id has been generated and synced locally; deployment signature is still missing.
- Live DEX/lending/vault adapters are not connected; solver output is deterministic mock data.

## Verification

- `npm install` previously completed for the web app; no new dependencies were added in this pass.
- `npm run typecheck` passed on 2026-06-19.
- `npm run lint` passed on 2026-06-19.
- `npm test` passed on 2026-06-19: 9 Vitest tests covering Action metadata, invalid intent handling, unsupported venues, route-commitment instruction construction, token-decimal amount encoding, Action POST transaction serialization, optional preflight simulation, undeployed-program blocker classification, and missing-account blocker classification.
- `npm run build` passed on 2026-06-19 with Next.js production output.
- `npm run e2e` passed on 2026-06-19: 4 Playwright checks across desktop Chromium and mobile Chrome profiles.
- `npm run check:actions http://127.0.0.1:3100` passed on 2026-06-19 against a local dev server: metadata returned `swap: SOL -> USDC`, POST returned a transaction with 3 instructions, and preflight returned `failed` with blocker `Devnet preflight could not find a required account; fund the wallet and confirm the settlement program is deployed.`
- `npm run deploy:devnet` failed on 2026-06-19 before deployment because payer `DDVtiUetxxks7LfFUxngLj1jD5huPxmJ9urNCVUKQpvq` has `0 SOL` and the devnet faucet request was rate-limited.
- `cargo test` passed for the Anchor program crate on 2026-06-19. It still emits Anchor macro `unexpected_cfgs` warnings from generated macro cfgs.
- `anchor build` passed with Anchor CLI 1.0.2 and `anchor-lang` 1.0.2.
- `anchor test --validator legacy` passed: 1 integration test initializes config and commits a route.

## Remaining Launch Gaps

- Replace the mock solver with verified Jupiter, AMM, lending, and vault adapters.
- Require a passed preflight simulation before enabling signed transaction submission.
- Add allowlist and route provenance checks for every non-mock venue.
- Persist link creation, quote refreshes, executions, and simulation failures.
- Add creator/referral settlement beyond route commitment metadata.
- Deploy to devnet, update `config/deployment.devnet.json`, and record program id/signature here.
- Add a submission path after devnet deployment evidence exists; current web flow intentionally signs locally only and keeps submission disabled.
- Add wallet-adapter browser tests with injected wallet mocks for connected-wallet signing behavior.
