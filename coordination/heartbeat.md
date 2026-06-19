# Product Launch Heartbeat

Started: 2026-06-19

Purpose: keep the ten DeFi products moving toward launch-ready testnet products
with strong brands, polished docs, high-quality UI, wallet integration,
contracts, integration tests, and honest deployment evidence.

This heartbeat is the coordinator source of truth. It is not a substitute for
Codex UI-visible project threads. Each visible product thread should report back
using `coordination/worker-checkin-template.md`, and this file should be updated
after every coordinator pass.

## Cadence

- Active build rounds: check every 30 minutes while product threads are running.
- Daily launch push: one morning planning pass and one evening verification pass.
- After any deployment attempt: update product `STATUS.md`, this heartbeat, and
  the readiness matrix immediately.
- Do not mark anything launch-ready from memory. Require current command output,
  deployed addresses, and a browser or integration verification note.

## Coordinator Loop

1. Read newest check-ins from every visible product thread.
2. For each product, inspect `products/<slug>/STATUS.md` and any changed files.
3. Classify the product as `blocked`, `build`, `verify`, `deploy`, or
   `launch-ready`.
4. Push exactly one next action per product back to its thread.
5. Run or request the narrowest useful verification command after material
   changes.
6. Update the matrix below and append a dated entry to
   `coordination/heartbeat-log.md`.

## Launch-Ready Definition

A product is launch-ready only when all gates are complete:

- Brand: name, positioning, visual system, UI tokens, and docs match the
  product plan.
- Web app: primary user journey is complete, responsive, performant, and free of
  placeholder-only core flows.
- Wallets: intended Solana or HyperEVM wallet connection works, wrong-chain and
  disconnected states are clear, and signing flows are tested.
- Contracts: programs/contracts compile, accounting-critical paths are tested,
  admin/emergency controls are explicit, and unsafe defaults are removed.
- Integration: web app can talk to deployed testnet contracts/programs or has an
  intentionally disabled undeployed state with follow-up deployment task.
- Tests: unit, contract, integration, build, and browser smoke suites pass from
  clean install.
- Docs: README, `STATUS.md`, deployment runbook, config notes, and known-risk
  sections are current.
- Testnet: deployed addresses and transaction signatures are recorded. No
  product can be launch-ready without real testnet deployment evidence.
- Security: known audit issues, dependency advisories, oracle assumptions,
  custody/admin risks, and regulatory concerns are documented before public use.

## Current Readiness Matrix

| Product | Chain | Phase | Next management action |
| --- | --- | --- | --- |
| Blink Intent Router | Solana | Verified local slice, deploy blocked | Fund `DDVtiUetxxks7LfFUxngLj1jD5huPxmJ9urNCVUKQpvq`, rerun `npm run deploy:devnet`, then enable submitted transaction path after passed preflight. |
| Confidential RWA Credit Vault | Solana | Verified local slice, deploy blocked | Fund `D2scCuEMPh62yvkWteyKmuJHNuJdEubJSjfBWJFJLXwK`, deploy Anchor program and Token-2022 mints, then add local-validator instruction tests. |
| Compressed Micro-Vaults | Solana | Verified local slice, deploy blocked | Fund `DDVtiUetxxks7LfFUxngLj1jD5huPxmJ9urNCVUKQpvq`, rerun `npm run devnet:deploy`, then replace configured receipt adapter path with live Bubblegum/ZK Compression minting. |
| Restaked Risk Oracle NCN | Solana | Verified local slice, deploy blocked | Run funded devnet deployment, initialize feeds from `pnpm init:plan`, then move the quorum prototype toward Jito NCN accounts and stake weighting. |
| Real-Time Volatility AMM | Solana | Verified local slice, deploy blocked | Fund `DDVtiUetxxks7LfFUxngLj1jD5huPxmJ9urNCVUKQpvq`, rerun `npm run devnet:deploy`, then add SPL Token custody and real Pyth adapter wiring. |
| HIP-3 Perp Market Factory | HyperEVM | Verified local slice, deploy blocked | Provide funded `DEPLOYER_PRIVATE_KEY` plus owner, fee-recipient, and oracle-updater addresses; deploy and test HIP-3 payload flow against deployed contracts. |
| Tokenized HyperCore Strategy Vaults | HyperEVM | Verified local slice, deploy blocked | Provide funded `PRIVATE_KEY`, deploy asset/adapter/vault, record addresses, then run connected wallet signing tests. |
| HyperCore Copy-Trading Credit | HyperEVM | Verified local slice, deploy blocked | Provide funded `PRIVATE_KEY`, deploy covenant/vault stack, record addresses, and replace mock reader with production adapter path. |
| Liquidation Insurance Mutual | HyperEVM | Verified local slice, deploy blocked plus high audit findings | Provide funded `PRIVATE_KEY`, deploy stack, record addresses, test approve/purchase/deposit/claim, then resolve or waive remaining high audit findings. |
| Funding Rate Bonds | HyperEVM | Verified local slice, deploy blocked | Provide funded `PRIVATE_KEY`, deploy issuer/vault/adapter, record addresses, then confirm production HyperCore funding/basis ABI and browser automation path. |

## Management Rules

- One product owner thread owns one product directory.
- Product owner threads may edit only their product directory unless the
  coordinator approves a shared change.
- Non-secret chain/app config must live in checked-in config files. Secrets,
  deployer keys, API keys, and credentials stay in env or secret stores.
- Every product thread must keep `STATUS.md` current with commands, outcomes,
  blockers, deployed addresses, and remaining gaps.
- Do not hide blockers. A beautiful disabled state is acceptable; pretending an
  undeployed flow is live is not.
- Do not run build and browser dev-server checks concurrently in Next.js apps
  when both mutate `.next`.

## Coordinator Prompts

Use these one-line nudges when a product thread stalls:

- `Report current phase, last command run, failing gate, and next unblocker.`
- `Before adding features, update STATUS.md with exact verification evidence.`
- `Focus only on getting the primary wallet-to-contract flow deployed on testnet.`
- `Replace placeholder/mock claims with explicit disabled states or real adapter work.`
- `Run the smallest verification suite that proves the changed behavior.`
