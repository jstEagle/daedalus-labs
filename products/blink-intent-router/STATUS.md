# Blink Intent Router Status

Updated: 2026-06-19

## Current Build

- Next.js + React product app rebuilt into a launch-candidate surface with Tailwind CSS, customized shadcn-style primitives, and GSAP transitions.
- First viewport now has a product-specific intent-routing visual, clear offer, route packet preview, and live quote metrics.
- App sections now cover overview, intent router console, Actions/Blinks preview, wallet simulation, deployment status, and operator runbook.
- Wallet connection remains implemented through Solana wallet adapter for Phantom and Solflare.
- Intent console supports swap, limit-buy, vault-deposit, and repay-loan intent shapes with invalid, empty, warning, ready, expired, loading, blocked, signed, and error states.
- Action flow now explicitly gates signing on a passed devnet preflight; failed or blocked simulation leaves `Sign intent` disabled.
- Mock solver still returns deterministic quotes, route hashes, expiry, fees, and route provenance.
- Solana Actions API implemented:
  - `GET /actions.json`
  - `GET /api/actions/intent`
  - `POST /api/actions/intent`
  - `OPTIONS /api/actions/intent`
- Action POST constructs a base64 Solana transaction response with `type: "transaction"`, compute-budget instructions, and a route-commitment instruction.
- Route commitment instruction now uses a 32-byte route hash in the real quote path, matching the Anchor `[u8; 32]` argument.
- Route commitment amount encoding uses configured input token decimals.
- Non-secret devnet values, including RPC URL and creator fee recipient, are sourced from `config/deployment.devnet.json`.
- Anchor settlement/referral prototype remains under `contracts/`.

## Local URL

- Running locally at `http://127.0.0.1:3100`.
- Dev server was reset and restarted on `http://127.0.0.1:3100` on 2026-06-19.
- The fresh dev server is intentionally left running for review.

## Commands

```bash
cd products/blink-intent-router
npm install
npm run dev -- --hostname 127.0.0.1 --port 3100
npm run typecheck
npm run lint
npm test
npm run build
npm run e2e
npm run check:actions http://127.0.0.1:3100
```

Contract commands after installing the Solana and Anchor CLIs:

```bash
cd products/blink-intent-router
export PATH="/Users/justus/.local/share/solana/install/active_release/bin:$PATH"
cd contracts
anchor test --validator legacy
```

## Testnet Addresses

- Cluster: devnet
- RPC: `https://solana-devnet.api.onfinality.io/public`
- Settlement program id: `CgMNmExLkZznKC4i2CULvyVG9KgJWPAScGBeoxqAnGac`
- Devnet payer / creator recipient: `DDVtiUetxxks7LfFUxngLj1jD5huPxmJ9urNCVUKQpvq`
- Deployment signature: not deployed yet
- Upgrade authority: not created yet

## Blockers

- Settlement program is not deployed on devnet; `solana program show CgMNmExLkZznKC4i2CULvyVG9KgJWPAScGBeoxqAnGac` returned account not found on the responsive devnet RPC.
- A deploy attempt against `https://api.devnet.solana.com` reached `anchor program deploy` and then stalled; separate reads against that RPC also stalled.
- After interrupting the stalled deploy, the responsive RPC reported payer balance `0.10210432 SOL`, which is not enough to retry deployment confidently.
- `solana airdrop 2 DDVtiUetxxks7LfFUxngLj1jD5huPxmJ9urNCVUKQpvq` returned `airdrop request failed. This can happen when the rate limit is reached.`
- Latest Action smoke against `http://127.0.0.1:3100` returned `preflightStatus: failed` and blocker `Devnet preflight could not find a required account; fund the wallet and confirm the settlement program is deployed.`
- Web dependency audit is not launch-clean: `npm audit --audit-level=critical` reports 21 vulnerabilities, including one critical transitive finding through the Solana wallet/web3 dependency chain.
- Contract dependency audit reports 8 vulnerabilities, including a high severity test-tooling finding through Mocha/serialize-javascript.
- Live Jupiter, AMM, lending, and vault adapters are not connected; solver output remains deterministic mock data.

## Verification

- `npm run typecheck` passed on 2026-06-19.
- `npm run lint` passed on 2026-06-19.
- `npm test` passed on 2026-06-19: 9 Vitest tests covering Action metadata, invalid intent handling, unsupported venues, route-commitment instruction construction, token-decimal amount encoding, Action POST transaction serialization, optional preflight simulation, undeployed-program blocker classification, missing-account blocker classification, and the real transaction instruction data length.
- `npm run build` passed on 2026-06-19 with Next.js production output.
- `npm run e2e` passed on 2026-06-19: 4 Playwright checks across desktop Chromium and mobile Chrome profiles for overview, console, Blinks, wallet prompt, disabled signing/submission, and invalid-intent state.
- `npm run check:actions http://127.0.0.1:3100` passed on 2026-06-19: metadata returned `swap: SOL -> USDC`, POST returned a transaction with 3 instructions, and preflight returned the expected undeployed-program/account blocker.
- Direct Playwright browser check passed on 2026-06-19: page rendered, Blinks section rendered, no framework overlay, no console errors, and `Sign intent` was disabled.
- Post-restart browser check passed on 2026-06-19: page rendered at `http://127.0.0.1:3100`, no framework overlay, no console errors.
- Post-restart `npm run check:actions http://127.0.0.1:3100` passed on 2026-06-19 with the expected undeployed-program/account preflight blocker.
- `cargo test` passed for the Anchor program crate on 2026-06-19. It still emits Anchor macro `unexpected_cfgs` warnings from generated macro cfgs.
- `anchor build` passed with Anchor CLI 1.0.2 and `anchor-lang` 1.0.2.
- `anchor test --validator legacy` passed on 2026-06-19: 1 integration test initializes config, commits a route, and rejects unsafe commitments.
- `npm audit --audit-level=critical` failed for the web app on 2026-06-19 due to the unresolved dependency findings listed above.
- `npm audit --audit-level=critical` passed the critical threshold for `contracts/`, but the full report still includes a high severity test-tooling finding.

## Remaining Launch Gaps

- Fund or recover enough devnet SOL, deploy the settlement program, and record program id, deployer, signature, and initialization transaction.
- Initialize onchain config PDA and add a status check for it.
- Replace the mock solver with verified Jupiter, AMM, lending, and vault adapters behind allowlisted interfaces.
- Persist link creation, quote refreshes, executions, simulation failures, and solver quality events.
- Add creator/referral settlement beyond route commitment metadata.
- Add connected-wallet browser tests with injected wallet mocks for passed-preflight signing behavior.
- Resolve or explicitly waive dependency audit findings before public launch.
- Add a real submission path only after devnet deployment evidence and passed preflight are recorded.
