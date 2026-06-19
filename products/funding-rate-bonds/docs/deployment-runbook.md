# CurveCarry HyperEVM Testnet Deployment Runbook

## Prerequisites

- Funded HyperEVM testnet deployer wallet with HYPE gas.
- Private key available only in the shell as `PRIVATE_KEY`.
- Foundry available in the shell.
- HyperEVM RPC reachable at `https://rpcs.chain.link/hyperevm/testnet`.
- Chain ID `998`.

Use the Hyperliquid testnet faucet only from the wallet owner flow:
`https://app.hyperliquid-testnet.xyz/drip`.

## Deploy

From `products/funding-rate-bonds`:

```sh
source /Users/justus/.zshenv
PRIVATE_KEY=<funded_hyperevm_testnet_key> forge script \
  --root contracts \
  script/DeployHyperEVMTestnet.s.sol:DeployHyperEVMTestnet \
  --rpc-url https://rpcs.chain.link/hyperevm/testnet \
  --chain-id 998 \
  --broadcast
```

After broadcast, record:

- deployer address
- transaction hashes
- collateral address
- funding adapter address
- basis vault address
- note issuer address
- default series ID

Update `config/deployments.testnet.json` with the addresses and `lastUpdated`.
Update `STATUS.md` with the command output and explorer links.

## Verify

```sh
npm run contracts:build
npm run contracts:test
npm run typecheck
npm run build
curl -sS -X POST https://rpcs.chain.link/hyperevm/testnet \
  -H 'content-type: application/json' \
  --data '{"jsonrpc":"2.0","id":1,"method":"eth_chainId","params":[]}'
```

Manual wallet smoke after deployment:

1. Open the app with an injected EVM wallet.
2. Connect on HyperEVM testnet.
3. Confirm the Live Stack panel shows deployed addresses.
4. Approve mock USDC for the note issuer.
5. Issue the default ETH-PERP fixed/floating note.
6. Confirm the transaction appears in the HyperEVM explorer.

## Pause Or Rollback

Use `CurveCarryNoteIssuer.setSeriesActive(seriesId, false)` from the deployer or
future owner multisig to stop new issuance. Existing redemptions remain governed
by maturity, funding pool reserves, and fixed-first settlement.
