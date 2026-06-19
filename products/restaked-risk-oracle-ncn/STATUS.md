# SentryNet Status

Last updated: 2026-06-19

## Launch Readiness

- Web app: Next.js risk terminal with Solana devnet wallet connection, scenario controls, operator quorum view, consumer policy states, config/RPC warnings, and desktop/mobile browser smoke coverage.
- Risk oracle/quorum prototype: Anchor program under `contracts/` with feed initialization, report accounts, authorized operator signer checks, non-empty vote evidence validation, quorum/stale/breach policy reads, and Rust unit tests for launch-critical validation.
- Operator simulator: deterministic local simulator in `scripts/operator-simulator.ts` for nominal, breach, quorum gap, stale, and empty states.
- Integration tests: local TypeScript quorum/config tests and Rust contract unit tests pass.
- Feed initialization: deterministic feed-id hashing, feed/report PDA derivation, and initialization-plan generation are implemented in `lib/initialization.ts` and `scripts/initialize-feeds-plan.ts`; unit coverage now verifies initialization inputs.
- Wallet-gated reporting: UI now separates wallet connection from launch gates and keeps report/challenge actions disabled until `deployment.riskOracleQuorumDeployed` and `deployment.feedsInitialized` are true.
- Docs/runbook: devnet launch runbook added at `docs/runbooks/devnet-launch.md` with preflight, deploy, feed initialization, wallet reporting check, Jito NCN migration, rollback, and known risks.
- Devnet deployment: scripted in `scripts/deploy-devnet.sh`, but not run successfully in this slice. Do not describe this product as live on devnet/mainnet yet.
- Jito NCN: not deployed. Current implementation is a Solana quorum prototype with migration notes below.

## Commands Run

```bash
cd products/restaked-risk-oracle-ncn
pnpm add -D @playwright/test
pnpm lint
pnpm typecheck
pnpm test
pnpm init:plan
pnpm simulate
pnpm simulate breach
pnpm simulate quorum_gap
pnpm simulate stale
pnpm simulate empty
pnpm build
pnpm test:e2e

cd products/restaked-risk-oracle-ncn/contracts
cargo fmt --all
cargo check
cargo test
export PATH="/Users/justus/.local/share/solana/install/active_release/bin:$PATH" && anchor build
```

## Verified Locally

- `pnpm lint`: passed.
- `pnpm typecheck`: passed.
- `pnpm test`: passed, 9 TypeScript integration/config/initialization tests.
- `pnpm init:plan`: passed and emitted deterministic devnet feed initialization plan:
  - `SOL-USDC-DIVERGENCE`: feed PDA `5qvsEsqNB2g1AFzQeVcTnLm5qi4qrNY9k8qnLBxpRt8K`, report PDA `DrH29hiBj14UNiZ7cdaTkvtZWq6bk3z1fSHBVphVvrbC`.
  - `LEND-BAD-DEBT`: feed PDA `C5zdAGhvgjsitQLMoVXbpR1akvbWJEWqkmsqV6gG7Eqk`, report PDA `8biEAGSu8oZUWLmLKRvn8HdfwbUz5UfqwnF9XxrLvExx`.
  - `VAULT-RESERVE-FRESHNESS`: feed PDA `HLJ45ADLgeZcU3ScCsqibkAdGH4YL94vkp1V7WRYvMt5`, report PDA `9zBJvHRakojmb9XLF2oQL694EEK4oLL3rufMxko53jkc`.
- `pnpm simulate` plus `breach`, `quorum_gap`, `stale`, and `empty`: passed and emitted expected consumer policy states.
- `pnpm build`: passed, production Next.js build.
- `pnpm test:e2e`: passed, 2 Playwright smoke tests across Chromium desktop and mobile profiles on port 3014.
- `cargo fmt --all`: passed.
- `cargo check`: passed for `risk_oracle_quorum`; Anchor/Solana macro cfg warnings remain.
- `cargo test`: passed, 5 Rust unit tests.
- `anchor build`: passed and produced SBF/IDL artifacts locally. It still emits Anchor/Solana macro cfg warnings and SBF post-processing warnings about undefined syscall symbols; treat those as follow-up before deployment.

## Configured Program IDs

Configured prototype program IDs in `config/sentrynet.config.json`:

- `riskOracleQuorum`: `87oRxQg25fMzRWxB8dYL5oJ6Uf63REqHojVovVdCkXDn`
- `policyConsumerMock`: `Policy11111111111111111111111111111111111111`

These are configuration metadata, not proof of devnet deployment. Replace and record actual deployed addresses after `anchor deploy`.

Deployment flags in `config/sentrynet.config.json` are currently:

- `riskOracleQuorumDeployed`: `false`
- `feedsInitialized`: `false`
- `jitoNcnIntegrated`: `false`

Wallet report/challenge actions intentionally remain disabled while these launch gates are false.

## Current Blockers

- No devnet deployment or feed initialization was performed in this slice.
- `deploy-devnet.sh` still needs a live run with a funded devnet deployer. The script now records non-secret deploy state and prints `pnpm init:plan` output after a successful deploy.
- Feed initialization instructions are planned but not sent onchain; each configured feed still needs `initialize_feed` and `initialize_report` transactions recorded.
- Full Jito Restaking NCN integration is not implemented: NCN account setup, operator/vault registration, stake weighting, reward distribution, and slashing/challenge wiring remain.
- Wallet actions are disabled until deployed program and initialized feed state exists; the program client wiring for signed submit/challenge transactions is still pending.
- Real protocol adapters for lending bad debt, DEX divergence, reserve freshness, and historical alert APIs are not yet connected.

## Jito NCN Migration

1. Create the Jito NCN and operator/vault accounts for SentryNet.
2. Map registered NCN operators to the configured `RiskFeed.operator_authorities` signer set.
3. Replace equal-weight prototype votes with NCN-managed operator authorization and stake weights.
4. Add slashing/challenge instructions for objective reports with evidence hashes.
5. Wire reward distribution for operators whose reports land inside quorum tolerance.
6. Update `config/sentrynet.config.json` and this file with deployed devnet addresses.

## Remaining Gaps

- Add Anchor TypeScript tests against a local validator once deployment/initialization scripts are exercised.
- Deploy the quorum program to devnet and initialize configured feeds.
- Wire wallet-gated report submission and challenge transactions to the deployed program.
- Add a consumer mock program/client path that reads real onchain report accounts.
- Add signed alerts and historical feed reads.
