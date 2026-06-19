# Volta Status

Updated: 2026-06-19

## Current Slice

- Working web app scaffold: Vite/React app in this product directory.
- Wallet provider: browser Solana provider via `window.solana`, with Phantom install fallback.
- Primary flow: fresh oracle snapshot -> option quote -> fixed-point Anchor instruction preview -> SPL collateral transfer preview -> valid-until slot -> wallet-gated quote reservation -> settlement preview.
- Contract prototype: Anchor-style fully collateralized option market with market init, vault collateral, vault top-up, quote reservation, stale/confidence oracle checks, taker slippage bounds, deterministic expiry slot, and settlement.
- Oracle adapter: config-backed mock Pyth adapter for deterministic devnet/local testing, with checked-in devnet Pyth SOL/USD feed config documented as the replacement path.
- Web-to-program path: typed instruction plans now build the intended `reserve_quote`, `settle_position`, and SPL `transferChecked` collateral movement arguments/accounts for the connected wallet.
- Devnet script: `npm run devnet:deploy` validates `solana` and `anchor`, builds, deploys, and writes `deployments/devnet-addresses.json` with deployer evidence after a successful deploy.
- Runbook: `docs/devnet-runbook.md` documents funding, deploy, post-deploy verification, SPL token CPI follow-up, Pyth adapter follow-up, and operational rollback.
- Browser coverage: Playwright desktop and mobile Chromium journeys cover wallet connection, reserve/settle preview, and stale oracle pause behavior.

## Commands

```bash
cd products/realtime-volatility-amm
npm install
npm run build
npm test
npm run test:e2e
npm run devnet:deploy
cargo fmt --manifest-path contracts/programs/volta_amm/Cargo.toml --all
cargo test --manifest-path contracts/programs/volta_amm/Cargo.toml
cd contracts && anchor build
export PATH="/Users/justus/.local/share/solana/install/active_release/bin:$PATH"
solana config set -ud
solana address || solana-keygen new --no-bip39-passphrase -o ~/.config/solana/id.json
solana airdrop 2
npm run devnet:deploy
```

## Testnet Addresses

- Cluster: Solana devnet
- RPC: `https://api.devnet.solana.com`
- Configured Program ID: `9zcL9sReX6LdN3k1i6WbuJ78q1Z97WMQEsyQLaFXs6HF`
- Deployer: `DDVtiUetxxks7LfFUxngLj1jD5huPxmJ9urNCVUKQpvq`
- Devnet USDC mint: `4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU`
- Pyth SOL/USD devnet price account: `J83w4HKfqDxXJdAxTq1HZsqPomfxy6wBDnULzGmD6Fkb`
- Deployed program: not confirmed executable on devnet.
- Deployment evidence config: `config/devnet-deployment.json`

## Verification

- `npm install --save-dev @playwright/test` passes and `npm audit` reports 0 vulnerabilities.
- 2026-06-19: `npm run build` passes: TypeScript project build plus Vite production build.
- 2026-06-19: `npm test` passes: 2 files, 13 Vitest unit/component tests, including instruction-plan and SPL collateral base-unit coverage.
- 2026-06-19: `npm run test:e2e` passes: 4 Playwright tests across desktop Chromium and mobile Chromium.
- 2026-06-19 08:15Z: `solana address` returns `DDVtiUetxxks7LfFUxngLj1jD5huPxmJ9urNCVUKQpvq`; `solana balance --url devnet` returns `3.6369088 SOL`. The reported 5 SOL funding was not present by the time this machine checked, but the payer was above the deploy script's 2 SOL threshold.
- 2026-06-19 08:17Z: `npm run devnet:deploy` starts, `solana airdrop 2` receives HTTP 429, then the script fails on `solana balance` because the public devnet RPC is rate-limited.
- 2026-06-19 08:21Z: manual deploy using `solana program deploy --use-rpc --max-sign-attempts 1 --program-id target/deploy/volta_amm-keypair.json target/deploy/volta_amm.so --url devnet --output json` reaches program data writes, then fails with `Data writes to account failed: Custom error: Max retries exceeded`; no transaction signature is produced. The failed attempt reports recoverable intermediate buffer account `7akhZ85pQbLmkzEQMSWjJY7TEXooTTbjE4dvS18wjkSe`. The ephemeral buffer seed phrase was intentionally not recorded in repo docs.
- 2026-06-19 08:23Z: direct JSON-RPC `getBalance` against `https://api.devnet.solana.com` returns `429 Connection rate limits exceeded`; Tatum's public devnet gateway rejects `getBalance` without a paid plan.
- 2026-06-19 08:25Z: local review server started on `http://127.0.0.1:5174/` because port 5173 was already occupied. Playwright smoke confirms page content, title `Volta`, no Vite overlay, and no console errors; screenshot saved at `test-results/local-review-5174.png`.
- `cargo fmt --manifest-path contracts/programs/volta_amm/Cargo.toml --all` passes.
- `cargo fmt --manifest-path contracts/programs/volta_amm/Cargo.toml --all -- --check` passes.
- `cargo test --manifest-path contracts/programs/volta_amm/Cargo.toml` passes: 10 Rust tests. Anchor/Solana macro cfg warnings are still emitted.
- `cd contracts && anchor build` passes with Anchor CLI 1.0.2. It still emits current Anchor/Solana cfg warnings during macro expansion and a post-processing warning about unresolved syscall symbols.

## Blockers

- Official Solana public devnet RPC is currently rate-limiting this machine. A funded payer was confirmed at `3.6369088 SOL`, but deploy data writes failed with max retries before a transaction signature was produced.
- `appConfig.deployedProgram` remains `false` until `solana program show 9zcL9sReX6LdN3k1i6WbuJ78q1Z97WMQEsyQLaFXs6HF --url devnet` confirms an executable program.
- On-chain SPL collateral movement is planned in the web instruction model, but the Anchor program still needs token accounts and SPL Token CPI before real collateral custody is live.
- Anchor SBF output should be smoke-tested on a funded devnet deploy because the current toolchain emits unresolved syscall post-processing warnings even though `anchor build` exits successfully.

## Oracle And Devnet Limitations

- The current oracle adapter is a deterministic mock Pyth-style feed; it validates freshness and confidence behavior but does not consume real Pyth/Pyth Pro accounts yet. The devnet Pyth SOL/USD price account is now checked into `config/markets.json` for the adapter replacement.
- Devnet deployment can prove program build/deploy and app configuration, but it does not provide production liquidity, real USDC collateral, or institution-grade low-latency oracle channels.
- The first deployed address must be copied into `src/config.ts`, `appConfig.deployedProgram` must only be set to `true` after `solana program show` confirms an executable devnet program, and the deployed address must be recorded here after `npm run devnet:deploy` succeeds.

## Remaining Gaps

- Retry the devnet deployment with a reliable Solana devnet RPC endpoint or after the public RPC rate limits clear, then record the program deploy signature and `solana program show` output.
- Add SPL token-account based collateral movement in Anchor instead of prototype accounting-only vault updates.
- Add Anchor client integration tests once local validator and CLI tooling are available.
- Convert the current web instruction plans into signed `@solana/web3.js` transactions after devnet deployment and token vault initialization.
- Replace mock Pyth adapter with a real Pyth/Pyth Pro config-backed adapter after devnet deployment is stable.
- Add mainnet config after devnet deployment evidence exists.
