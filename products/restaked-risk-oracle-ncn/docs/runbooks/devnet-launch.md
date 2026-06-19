# SentryNet Devnet Launch Runbook

This runbook is for the Solana devnet quorum prototype. It is not proof that
SentryNet is live; `STATUS.md` must include current command output, deployed
addresses, feed initialization transactions, and verification notes before the
product is marked launch-ready.

## Prerequisites

- Solana CLI configured for devnet.
- Anchor CLI available on `PATH`.
- `pnpm install` completed in `products/restaked-risk-oracle-ncn`.
- A funded devnet deployer keypair. Use `SENTRYNET_DEPLOYER_KEYPAIR` when the
  deployer is not `~/.config/solana/id.json`.
- No private keys, RPC API keys, or operator secrets committed to the repo.

## Preflight

```bash
cd products/restaked-risk-oracle-ncn
pnpm lint
pnpm typecheck
pnpm test
pnpm simulate
pnpm build

cd contracts
cargo fmt --all
cargo test
anchor build
```

## Deploy Quorum Program

```bash
cd products/restaked-risk-oracle-ncn
SENTRYNET_DEPLOYER_KEYPAIR=/path/to/devnet-deployer.json pnpm deploy:devnet
```

The script:

- selects Solana devnet
- builds and deploys `risk_oracle_quorum`
- writes the deployed program ID and deployer address to
  `config/sentrynet.config.json`
- leaves `deployment.feedsInitialized` as `false`
- prints the deterministic feed initialization plan

Record the deployed program address, deployer, and deployment transaction in
`STATUS.md`.

## Feed Initialization

Generate the deterministic plan without deploying:

```bash
cd products/restaked-risk-oracle-ncn
pnpm init:plan
```

For each feed in the plan, call `initialize_feed` with:

- `feed_id`: `feedIdBytesHex`
- `required_votes`: `requiredVotes`
- `stale_after_seconds`: `staleAfterSeconds`
- `warn_threshold_bps`: `warnThreshold`
- `critical_threshold_bps`: `criticalThreshold`
- `operator_authorities`: `operatorAuthorities`

Then call `initialize_report` for the feed PDA. Record every transaction hash in
`config/sentrynet.config.json` under `deployment.transactions` and in
`STATUS.md`. Only set `deployment.feedsInitialized` to `true` after every
configured feed has a feed PDA and report PDA initialized on devnet.

## Wallet-Gated Reporting Check

After deployment and feed initialization:

1. Start the app with `pnpm dev`.
2. Connect a devnet Phantom or Solflare wallet.
3. Confirm the launch gates show the program and feeds as ready.
4. Submit or challenge one report through the wired client path.
5. Record the signature, selected feed, and browser smoke result in
   `STATUS.md`.

Until the client sends real program instructions, the UI must keep report and
challenge actions disabled or explicitly marked as staged.

## Jito NCN Migration Path

The prototype uses equal-weight configured operators. Production NCN migration
requires:

1. Create Jito NCN, operator, and vault accounts.
2. Map NCN operators to `RiskFeed.operator_authorities`.
3. Replace equal-weight quorum with NCN stake-weighted voting.
4. Add objective-report challenge and slashing instructions.
5. Wire operator rewards for reports inside quorum tolerance.
6. Record NCN account addresses and migration transactions in `STATUS.md`.

## Rollback And Pause

The prototype has no explicit pause authority yet. If a bad feed is initialized,
leave `deployment.feedsInitialized` false, disable wallet actions in config/UI,
and redeploy or reinitialize with corrected feed IDs. Before public testnet use,
add explicit pause/admin controls or document a signed waiver in `STATUS.md`.

## Known Launch Risks

- No Jito NCN stake weighting, rewards, or slashing is live.
- Report/challenge client instructions are not wired to deployed accounts yet.
- Real protocol adapters are still mocked.
- The prototype contract has no upgrade, pause, or guardian flow documented in
  code.
