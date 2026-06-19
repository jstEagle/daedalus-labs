# Launch Readiness Checklist

Use this checklist for every product under `products/`. A product is not
launch-ready until every required item is complete or explicitly waived with a
reason in that product's `STATUS.md`.

## Brand And Product

- Product name, logo direction, colors, typography, spacing, and UI tone are
  defined in `product-plan.md`.
- Brand tokens are implemented in the app theme/CSS, not only described in docs.
- The first viewport communicates the product's actual job-to-be-done.
- Product docs explain motivation, target users, protocol mechanics, risks, and
  why the idea is meaningfully different.

## Web App

- App installs from a clean checkout.
- App starts locally with a documented command.
- Primary user journey works without placeholder-only core screens.
- Wallet connect works on the intended testnet.
- Wrong-chain, disconnected, loading, empty, disabled, success, and error states
  are implemented for signing flows.
- Responsive layout works on mobile and desktop.
- UI is visually polished, performant, and avoids text overlap.
- Browser smoke or Playwright coverage verifies the critical screen and primary
  action path.

## Contracts

- Contracts/programs compile from a clean checkout.
- State is explicit and hard to misuse.
- Accounting, fills, timestamps, ordering, and share math have tests.
- Admin, guardian, upgrade, pause, and emergency controls are documented.
- Failure paths are tested, not just happy paths.
- Mock adapters are isolated behind interfaces with a documented production
  replacement path.

## Chain Integration

- Solana products include devnet config, payer setup, airdrop/deployer
  instructions, program ID handling, and deployment scripts.
- HyperEVM products include chain ID `998`, RPC config, deploy scripts, explorer
  config, and Hyperliquid faucet/funding notes.
- Testnet addresses, deployer address, transaction hashes, and initialization
  steps are recorded after deployment.
- Web app reads deployed addresses from checked-in non-secret config.
- Secrets, private keys, RPC API keys, and credentials are not committed.

## Verification

- Unit tests pass.
- Contract tests pass.
- Integration tests pass where the product has cross-layer behavior.
- Web build passes.
- Browser smoke passes on desktop and mobile.
- Dependency audit status is documented; critical findings are resolved or
  explicitly waived before public launch.
- `STATUS.md` lists exact commands run and outcomes.

## Docs And Runbooks

- README explains local setup, commands, architecture, and launch flow.
- `STATUS.md` is current.
- Deployment runbook covers prerequisites, funding, deploy command, verification,
  rollback or pause process, and address recording.
- Known risks cover smart contracts, oracle assumptions, wallet UX, regulatory
  exposure, custody/admin controls, and unresolved audit findings.

## Mainnet Readiness

- Testnet deployment is proven first.
- Mainnet config is checked in or explicitly planned.
- External dependency assumptions are documented.
- Security review or audit-required areas are called out.
- Product is not described as mainnet-ready unless testnet deployment evidence
  exists and remaining gaps are small and explicit.
