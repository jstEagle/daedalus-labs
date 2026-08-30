# SentryNet Status

Last updated: 2026-06-19

## Launch Readiness

- Web app: rebuilt as a polished Next.js + React + Tailwind launch-candidate surface with a landing/overview hero, product-specific risk-map visual, sticky navigation, Solana devnet wallet UX, risk terminal, operator/quorum view, consumer integration view, simulator, docs/runbook, deployment/status panels, and desktop/mobile browser smoke coverage.
- UI system: Tailwind v4 is wired through `app/styles.css` and `postcss.config.mjs`; local shadcn-style primitives live under `components/ui/` and are heavily customized for SentryNet rather than stock shadcn styling.
- Motion: GSAP powers tasteful hero entrance, radar pulse, and feed-update transitions. Hydration-sensitive wallet/time state is stabilized before client updates.
- Risk oracle/quorum prototype: Anchor program under `contracts/` with feed initialization, report accounts, authorized operator signer checks, non-empty vote evidence validation, quorum/stale/breach policy reads, and Rust unit tests for launch-critical validation.
- Operator simulator: deterministic local simulator in `scripts/operator-simulator.ts` for nominal, breach, quorum gap, stale, and empty states.
- Evidence validation: the web simulator now mirrors the contract boundary by rejecting unregistered operators, non-positive observed slots, and empty evidence references before quorum math; rejected evidence is visible in the terminal through the `Evidence check` scenario.
- Integration tests: local TypeScript quorum/config tests and Rust contract unit tests pass.
- Feed initialization: deterministic feed-id hashing, feed/report PDA derivation, and initialization-plan generation are implemented in `lib/initialization.ts` and `scripts/initialize-feeds-plan.ts`; unit coverage now verifies initialization inputs.
- Wallet-gated reporting: UI now separates wallet connection from launch gates and keeps report/challenge actions disabled until `deployment.riskOracleQuorumDeployed` and `deployment.feedsInitialized` are true.
- Local review URL: `http://127.0.0.1:3014` is running from `pnpm dev --hostname 127.0.0.1 --port 3014` in this thread.
- Docs/runbook: devnet launch runbook added at `docs/runbooks/devnet-launch.md` with preflight, deploy, feed initialization, wallet reporting check, Jito NCN migration, rollback, and known risks.
- Devnet deployment: scripted in `scripts/deploy-devnet.sh`, but not run successfully in this slice. Do not describe this product as live on devnet/mainnet yet.
- Jito NCN: not deployed. Current implementation is a Solana quorum prototype with migration notes below.

## Commands Run

```bash
cd products/restaked-risk-oracle-ncn
pnpm add -D @playwright/test
pnpm add gsap lucide-react clsx tailwind-merge class-variance-authority
pnpm add -D tailwindcss @tailwindcss/postcss postcss
pnpm lint
pnpm typecheck
pnpm test
pnpm init:plan
pnpm simulate
pnpm simulate breach
pnpm simulate quorum_gap
pnpm simulate stale
pnpm simulate empty
pnpm simulate invalid_evidence
pnpm build
pnpm test:e2e
pnpm dev --hostname 127.0.0.1 --port 3014
curl -I http://127.0.0.1:3014
node - <<'NODE'
// Playwright sanity check: open local app, click Evidence check, assert no
// console/page/network errors, and save test-results/sentrynet-product-desktop.png.
NODE

cd products/restaked-risk-oracle-ncn/contracts
cargo fmt --all
cargo check
cargo test
export PATH="/Users/justus/.local/share/solana/install/active_release/bin:$PATH" && anchor build
```

## Verified Locally

- `pnpm lint`: passed.
- `pnpm typecheck`: passed.
- `pnpm test`: passed, 10 TypeScript integration/config/initialization tests, including rejection of unauthorized and evidence-empty votes before consensus math.
- `pnpm init:plan`: passed and emitted deterministic devnet feed initialization plan:
  - `SOL-USDC-DIVERGENCE`: feed PDA `5qvsEsqNB2g1AFzQeVcTnLm5qi4qrNY9k8qnLBxpRt8K`, report PDA `DrH29hiBj14UNiZ7cdaTkvtZWq6bk3z1fSHBVphVvrbC`.
  - `LEND-BAD-DEBT`: feed PDA `C5zdAGhvgjsitQLMoVXbpR1akvbWJEWqkmsqV6gG7Eqk`, report PDA `8biEAGSu8oZUWLmLKRvn8HdfwbUz5UfqwnF9XxrLvExx`.
  - `VAULT-RESERVE-FRESHNESS`: feed PDA `HLJ45ADLgeZcU3ScCsqibkAdGH4YL94vkp1V7WRYvMt5`, report PDA `9zBJvHRakojmb9XLF2oQL694EEK4oLL3rufMxko53jkc`.
- `pnpm simulate` plus `breach`, `quorum_gap`, `stale`, `empty`, and `invalid_evidence`: passed and emitted expected consumer policy states. `invalid_evidence` rejected 2 invalid `SOL-USDC-DIVERGENCE` votes while preserving the 3 authorized votes.
- `pnpm build`: passed, production Next.js build for the rebuilt Tailwind/GSAP app.
- `pnpm test:e2e`: passed, 2 Playwright smoke tests across Chromium desktop and mobile profiles on port 3014, including product overview, terminal, launch gates, scenario transitions, wallet messaging, and rejected-evidence UI path.
- `pnpm dev --hostname 127.0.0.1 --port 3014`: running for local review.
- `curl -I http://127.0.0.1:3014`: passed, returned `HTTP/1.1 200 OK`.
- Browser sanity script against `http://127.0.0.1:3014`: passed with no console errors, page errors, or 4xx responses; screenshot saved at `test-results/sentrynet-product-desktop.png`.
- Dev-server reset/restart follow-up: previous tracked server process was already gone, port `3014` was free, a fresh `pnpm dev --hostname 127.0.0.1 --port 3014` process was started, `curl -I` returned `HTTP/1.1 200 OK`, and a browser runtime check passed with no console/page/network issues.
- `cargo fmt --all`: passed.
- `cargo check`: passed for `risk_oracle_quorum`; Anchor/Solana macro cfg warnings remain.
- `cargo test`: passed, 7 Rust unit tests, including operator vote upsert/average and vote capacity behavior.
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
- Add richer docs pages or MDX routes if the product needs public documentation beyond the in-app runbook/status surface.
