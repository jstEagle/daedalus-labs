# Volta Devnet Runbook

## Scope

This runbook covers the Solana devnet launch path for Volta, the real-time
volatility AMM prototype. It is not a mainnet runbook.

## Prerequisites

- Solana CLI installed and on `PATH`.
- Anchor CLI installed and on `PATH`.
- A devnet keypair at `~/.config/solana/id.json`.
- At least `2 SOL` on the devnet deployer before running the deploy script.
- Product dependencies installed with `npm install` from this directory.

Secrets and keypair files must stay out of git. Non-secret addresses and adapter
config belong in checked-in config files.

## Checked-In Devnet Config

- App config: `src/config.ts`
- Market config: `config/markets.json`
- Anchor config: `contracts/Anchor.toml`
- Program ID: `9zcL9sReX6LdN3k1i6WbuJ78q1Z97WMQEsyQLaFXs6HF`
- Devnet RPC: `https://api.devnet.solana.com`
- Devnet USDC mint: `4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU`
- Pyth SOL/USD devnet price account: `J83w4HKfqDxXJdAxTq1HZsqPomfxy6wBDnULzGmD6Fkb`

## Preflight

```bash
cd products/realtime-volatility-amm
npm install
npm run build
npm test
cargo fmt --manifest-path contracts/programs/volta_amm/Cargo.toml --all
cargo test --manifest-path contracts/programs/volta_amm/Cargo.toml
cd contracts && anchor build
```

The current Anchor build can emit Solana macro cfg warnings and unresolved
syscall post-processing warnings while still exiting successfully. A funded
devnet deploy is required before treating the SBF artifact as proven.

## Funding

```bash
export PATH="/Users/justus/.local/share/solana/install/active_release/bin:$PATH"
solana config set -ud
solana address
solana balance
solana airdrop 2
```

If devnet airdrop is rate-limited, fund the printed deployer address from
another devnet wallet or faucet and rerun `solana balance`.

## Deploy

```bash
cd products/realtime-volatility-amm
npm run devnet:deploy
```

The script:

- validates `solana` and `anchor` availability
- selects devnet
- creates a local devnet keypair if missing
- checks deployer balance
- builds the Anchor program
- deploys `volta_amm` with the checked-in program keypair
- writes `deployments/devnet-addresses.json`

## Post-Deploy Verification

Record these in `STATUS.md` after deployment:

- deployer address
- deployer balance before and after deploy
- deployed program address
- transaction signature from `solana program deploy`
- `solana program show <PROGRAM_ID> -u devnet`
- `npm run build`
- `npm test`
- `npm run test:e2e`

After deployment, set `appConfig.deployedProgram` to `true` only when
`solana program show` confirms the configured program is executable on devnet.

## SPL Collateral Movement

The web app now builds an explicit SPL `transferChecked` plan for devnet USDC.
The Anchor program still needs token accounts and token CPI before collateral
movement is live on-chain.

Required program follow-up:

- add SPL Token account constraints for trader collateral ATA and vault ATA
- initialize the vault collateral ATA during market/vault setup
- CPI `transfer_checked` premium/collateral into the vault before
  `reserve_quote` mutates position state
- CPI payout from the vault during `settle_position`
- add local-validator tests for insufficient token balance, wrong mint, wrong
  authority, and payout failure

## Pyth Adapter Path

Current app behavior uses a deterministic Pyth-style mock adapter. The
production adapter should be config-backed and read the checked-in devnet Pyth
SOL/USD account before the quote path is called live.

Required adapter follow-up:

- add a Pyth price account reader behind the existing `OracleAdapter` interface
- map Pyth price, confidence, exponent, publish slot, and publish time into
  `OracleSnapshot`
- keep stale/confidence checks in both the web preview and Anchor instruction
  args
- add tests for stale Pyth updates, exponent conversion, and confidence caps

## Pause And Rollback

Until pause controls are implemented on-chain, rollback is operational:

- set `appConfig.deployedProgram` to `false`
- redeploy the web app with the disabled trading state
- document the reason and affected program address in `STATUS.md`

Before public devnet use, add an explicit program pause or guardian control and
test that reserve and settle instructions fail while paused.
