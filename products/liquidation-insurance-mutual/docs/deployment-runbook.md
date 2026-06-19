# MarginShield HyperEVM Testnet Deployment Runbook

## Scope

This runbook covers the HyperEVM testnet launch path for MarginShield. It keeps
private keys out of the repo and records only public addresses and transaction
hashes in checked-in files.

## Prerequisites

- Node.js 24 or newer.
- Foundry with `forge` and `cast` on `PATH`.
- A funded HyperEVM testnet deployer.
- `PRIVATE_KEY` exported only in the shell running the deploy command.
- HyperEVM testnet RPC configured in `foundry.toml` as `hyperevm_testnet`.

The checked-in chain config is `config/chains.json`:

- Chain ID: `998`
- RPC: `https://rpcs.chain.link/hyperevm/testnet`
- Explorer: `https://explore-testnet.hyperpc.app/`
- Faucet: `https://app.hyperliquid-testnet.xyz/drip`

## Preflight

```bash
npm install
npm run test
npm run build
forge build
forge test
cast chain-id --rpc-url https://rpcs.chain.link/hyperevm/testnet
test -n "$PRIVATE_KEY"
cast wallet address --private-key "$PRIVATE_KEY"
cast balance "$(cast wallet address --private-key "$PRIVATE_KEY")" --rpc-url https://rpcs.chain.link/hyperevm/testnet
```

The deployer balance must be non-zero. Do not paste the private key into any
checked-in file.

## Deploy

```bash
PRIVATE_KEY=<funded_hyperevm_testnet_deployer_key> npm run deploy:testnet
```

The script deploys:

- `MockUSDC`
- `RiskPool`
- `ClaimsController`
- `ReportedHyperCoreTriggerAdapter`
- `PolicyManager`

The reported adapter starts with the deployer address as its reporter and a
10-minute max observation age. Use `setReporter` after deployment if reporting
should move to a dedicated operations key.

## Address Recording

After broadcast, record public deployment metadata in:

- `config/deployments.json`
- `STATUS.md`

Required fields:

- deployer address
- deployment timestamp
- transaction hash or broadcast hash
- `MockUSDC`
- `RiskPool`
- `ReportedHyperCoreTriggerAdapter`
- `ClaimsController`
- `PolicyManager`

## Live Flow Verification

Run the app against the recorded addresses:

```bash
npm run dev
```

Then verify from a wallet on HyperEVM testnet:

1. Approve premium USDC to `PolicyManager`.
2. Purchase a policy.
3. Approve LP deposit USDC to `RiskPool`.
4. Deposit USDC into the risk pool.
5. Report a covered market observation through `ReportedHyperCoreTriggerAdapter.reportObservation`.
6. Submit a claim from the policy holder wallet.

Record transaction hashes and outcomes in `STATUS.md`.

## Pause And Rollback

The current contracts do not include a global pause. If testnet behavior is
wrong, remove deployed addresses from `config/deployments.json` to force the app
back into its disabled undeployed state, then redeploy corrected contracts.

## Known Launch Risks

- The reported adapter is a production path for HyperCore-derived observations,
  but it still depends on an authorized reporter until exact direct HyperEVM
  reader interfaces are finalized.
- There is no upgrade proxy or pause control.
- `MockUSDC` is for testnet only.
- Public launch requires resolving or explicitly waiving remaining wallet stack
  dependency advisories.
