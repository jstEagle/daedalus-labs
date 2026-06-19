# VeilCredit Devnet Deployment Runbook

## Scope

This runbook covers the launch-readiness devnet path for VeilCredit:

- verify Solana devnet and Token-2022 availability
- build the Anchor vault prototype
- fund a product-local payer without committing secrets
- deploy the Anchor vault prototype
- deploy Token-2022 tranche mints
- record addresses and transaction evidence

## Prerequisites

- Node dependencies installed with `npm install`
- Solana CLI and Anchor CLI available locally
- A devnet payer keypair stored outside Git tracking
- No private key, seed phrase, RPC credential, or API key committed to this
  repository

The product-local ignored keypair path used during current work is:

```bash
.solana/veilcredit-devnet.json
```

## Preflight

```bash
npm run test
npm run contract:test
npm run contract:build
npm run build
npm run devnet:check
```

Expected `devnet:check` evidence before deployment:

- `token2022Executable=true`
- `rwaVaultProgram` matches `config/vault.config.ts`
- payer balance is high enough for mint rent and fees

The checked-in non-secret RPC URL is
`https://solana-devnet.api.onfinality.io/public`. The Solana Foundation public
devnet endpoint rate-limited this workspace during the latest launch pass.

## Funding

Use a devnet-only payer. Keep the keypair file ignored.

```bash
solana airdrop 2 --url devnet --keypair .solana/veilcredit-devnet.json
SOLANA_PAYER_PUBKEY=$(solana-keygen pubkey .solana/veilcredit-devnet.json) npm run devnet:check
```

If the faucet rate-limits the payer, do not replace config with secrets. Fund
the same payer from another devnet source, then rerun `devnet:check`.

## Deploy Anchor Program

```bash
anchor deploy --provider.cluster https://solana-devnet.api.onfinality.io/public --provider.wallet .solana/veilcredit-devnet.json
```

If deployment simulation fails with `Detected sbpf_version required by the
executable which are not enabled`, do not mark the program as live. Record the
failure in `STATUS.md`, keep the configured program ID aligned with
`target/deploy/rwa_vault-keypair.json`, and rebuild with a devnet-compatible
Solana/Anchor toolchain before retrying.

## Deploy Token-2022 Mints

```bash
SOLANA_KEYPAIR_PATH=.solana/veilcredit-devnet.json npm run devnet:deploy
```

The script deploys senior and junior prototype mints with:

- `DefaultAccountState`
- `TransferFeeConfig`

It also records the current confidential-transfer caveat because the installed
`@solana/spl-token` package exposes the extension type but not a mint
initializer helper.

## Record Evidence

After a successful deploy:

1. Open `deployments/devnet-latest.json`.
2. Confirm each signature on a Solana devnet explorer.
3. Update `STATUS.md` with payer, mint addresses, signatures, and unresolved
   caveats.
4. If the app config should point at those mints, update
   `config/vault.config.ts` with the non-secret addresses.
5. Run `npm run test`, `npm run build`, and `npm run test:smoke`.

## Rollback And Pause

The current prototype does not expose a production pause authority. Until that
exists, rollback means:

- do not publish the new mint addresses in `STATUS.md` or app config
- leave prior `deployments/*.json` receipts as immutable evidence
- record the failed signature or address in `STATUS.md` with the reason it is
  not used

Before public testnet use, add explicit pause, freeze, transfer-hook admin, and
auditor authority rotation instructions.
