# VeilCredit Status

Updated: 2026-06-19

## Current State

- Working web app scaffolded with Vite, React, Solana wallet adapter, and a
  pool dashboard for issuer, investor, auditor, transfer-policy, and waterfall
  surfaces.
- Product README and devnet deployment runbook now document local setup,
  verification, funding, Token-2022 mint deployment, evidence recording, and
  known launch risks.
- Token-2022/RWA vault prototype implemented in
  `contracts/prototype/rwaVault.ts` with tranche mint planning, investor
  credential checks, concentration caps, public pool reporting, and repayment
  waterfall accounting.
- Integration tests cover Token-2022 mint plan generation, transfer-hook policy
  approvals/blocks, waterfall ordering, and pool reporting.
- Minimal Anchor program added under `programs/rwa_vault` for pool
  initialization, investor credential registration, and transfer eligibility
  checks. The checked-in non-secret program ID is
  `6m7yFVyMq1Wh7PzawMnn2cNivSdmL1yFuSX7kBjvRdoJ`.
- Devnet scripts exist for capability checks and Token-2022 prototype mint
  deployment. The deploy script now performs a payer-balance preflight,
  initializes supported Token-2022 default-frozen and transfer-fee extensions,
  records confidential-transfer initializer support as a blocker, and writes
  `deployments/devnet-latest.json` on successful deployment.
- Senior and junior Token-2022 prototype tranche mints are deployed on devnet
  and recorded in `config/vault.config.ts` plus `deployments/devnet-latest.json`.
- Wallet UX now makes the disconnected, eligibility-blocked, and
  deployed-transaction-disabled states explicit before subscription intent
  signing.

## Verification

- `npm install` completed and produced `package-lock.json`.
- `npm run build` passes. Vite reports wallet-adapter dependency warnings for
  browser-externalized `crypto`/`stream` modules and a large chunk warning.
- `npm run test` passes 11 TypeScript integration tests.
- `npm run contract:test` passes 6 Rust/Anchor unit tests.
- `npm run contract:build` passes. The current SBF toolchain emits undefined
  syscall warnings during post-processing, but the command exits successfully.
- `npm run devnet:check` confirms devnet Token-2022 is executable at slot
  `470478980`; the configured vault program ID is not executable on devnet yet.
- `solana balance --url https://solana-devnet.api.onfinality.io/public
  --keypair .solana/veilcredit-devnet.json` reports `3.6234554 SOL` for payer
  `D2scCuEMPh62yvkWteyKmuJHNuJdEubJSjfBWJFJLXwK` after the failed Anchor deploy
  attempt and successful Token-2022 mint deployment.
- `anchor deploy --provider.cluster https://solana-devnet.api.onfinality.io/public
  --provider.wallet .solana/veilcredit-devnet.json` reached transaction
  simulation but failed before deployment with
  `Detected sbpf_version required by the executable which are not enabled`.
- `cargo-build-sbf --manifest-path programs/rwa_vault/Cargo.toml --sbf-out-dir
  target/deploy --tools-version v1.51` could not produce a compatible fallback
  artifact because the current dependency graph requires Cargo edition 2024
  support that platform-tools v1.51 does not provide.
- `SOLANA_KEYPAIR_PATH=.solana/veilcredit-devnet.json npm run devnet:deploy`
  deployed the senior and junior Token-2022 prototype mints and wrote
  `deployments/devnet-latest.json`.
- `npm run test:smoke` passes on desktop Chromium and Pixel 7 mobile projects.
  The smoke test now scrolls mobile workflow controls into a tap-safe visual
  position before clicking.

## Commands

```bash
cd products/confidential-rwa-credit-vault
npm install
npm run dev
npm run test
npm run build
npm run contract:test
npm run contract:build
npm run devnet:check
npm run test:smoke
```

Devnet mint deployment requires a funded payer keypair path as a secret-bearing
local file reference:

```bash
cd products/confidential-rwa-credit-vault
SOLANA_KEYPAIR_PATH=/path/to/devnet-keypair.json npm run devnet:deploy
```

Optional payer balance check:

```bash
SOLANA_PAYER_PUBKEY=<public-key> npm run devnet:check
```

## Testnet Addresses

Solana cluster: devnet

| Component | Address | Status |
| --- | --- | --- |
| RWA vault Anchor program | `6m7yFVyMq1Wh7PzawMnn2cNivSdmL1yFuSX7kBjvRdoJ` | Built locally; devnet deploy blocked by SBPF executable version mismatch |
| Product-local devnet payer | `D2scCuEMPh62yvkWteyKmuJHNuJdEubJSjfBWJFJLXwK` | Funded; `3.6234554 SOL` after deploy attempts |
| Registry program | Pending | Covered by minimal RWA vault prototype, not deployed |
| Transfer-hook program | Pending | Covered by minimal RWA vault prototype, not deployed |
| Waterfall program | Pending | TypeScript prototype only |
| Senior tranche mint | `8D4uVtjP26JNgwF5DDsbN6oJf5gopxF3JmPGJkoWXiz2` | Deployed with `DefaultAccountState` and `TransferFeeConfig`; signature `xtHBaZP5t4RTf8hBPzDzreA2jpR7PJX4mUWXT7qSMy1VDX5dTcYVe1VgoswuHbFJiuEuNnspcgFEXgxMp3bkeEC` |
| Junior tranche mint | `6PhXZZY6EJz3aWQXQpybqy7CmtHDsp6V2CgtZJsVfn6W` | Deployed with `DefaultAccountState` and `TransferFeeConfig`; signature `jqNTHDeJ47FUo5mk6NSprST9RdUs9W4npSPXdyqdkKgLYQJnqKTKs7afaqZ74iDoBykACKPPeroTyTu1VYDKzEa` |
| Repayment escrow | Pending | Requires onchain program deployment |
| Auditor view authority | Pending | Requires key management decision |

## Blockers

- The product uses an ignored local payer keypair at
  `.solana/veilcredit-devnet.json` to avoid changing global Solana CLI config
  outside this product directory.
- The Anchor program compiles and has Rust unit tests, but it is not executable
  on devnet because the current Solana/Agave 3.1.10 platform-tools v1.52 SBF
  artifact requires an SBPF executable version that devnet rejected during
  simulation. Rebuilding with platform-tools v1.51 is blocked by edition-2024
  dependency requirements.
- The TypeScript prototype models repayment waterfall accounting until that
  logic is ported into the Anchor program.
- Token-2022 confidential transfer UX remains wallet-dependent. The installed
  `@solana/spl-token` package exposes the confidential-transfer extension type
  but not a mint initializer helper, so the deploy script does not yet initialize
  that extension on devnet.
- Transfer hook and repayment escrow programs need Solana program IDs before
  tranche mints can enforce real movement rules.

## Remaining Gaps

- Port the prototype policy and waterfall logic into Anchor programs:
  credential registry, transfer hook, and repayment waterfall.
- Add local-validator Anchor integration tests once the deployed executable
  blocker is resolved.
- Deploy the Anchor program on devnet and record the program deployment
  signature once the SBPF compatibility issue is resolved.
- Add document custody integration for offchain invoices and auditor report
  hashes.
- Add investor onboarding persistence and issuer approval workflow.
