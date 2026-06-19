# StrataCore HyperEVM Testnet Deployment Runbook

## Preconditions

- Use HyperEVM testnet chain id `998`.
- Keep the deployer private key outside the repo. Pass it as `PRIVATE_KEY` only
  in the local shell or secret store.
- Set non-secret deployment role addresses explicitly:
  - `STRATACORE_MANAGER`
  - `STRATACORE_GUARDIAN`
  - `STRATACORE_FEE_RECIPIENT`
- Ensure the deployer has HyperEVM testnet `HYPE` for gas.
- If mock USDC is needed through the Hyperliquid faucet, use the official
  testnet drip flow at `https://app.hyperliquid-testnet.xyz/drip`. The current
  known constraint is that the faucet requires a mainnet deposit with the same
  address before claiming mock USDC.

## Preflight Verification

Run from `products/tokenized-hypercore-strategy-vaults`:

```sh
npm run typecheck
npm run lint
npm run build
npm run test:e2e
forge fmt --check
forge build
forge test -vvv
cast chain-id --rpc-url https://rpcs.chain.link/hyperevm/testnet
```

Expected chain id output:

```text
998
```

Check deployer address and gas balance without printing the private key:

```sh
source /Users/justus/.zshenv >/dev/null 2>&1 || true
DEPLOYER=$(cast wallet address --private-key "$PRIVATE_KEY")
BALANCE=$(cast balance "$DEPLOYER" --rpc-url https://rpcs.chain.link/hyperevm/testnet)
echo "DEPLOYER=$DEPLOYER"
echo "BALANCE_WEI=$BALANCE"
```

Do not continue if `PRIVATE_KEY` is unset or `BALANCE_WEI` is `0`.

## Deploy

```sh
PRIVATE_KEY=<funded_testnet_deployer_key> \
STRATACORE_MANAGER=<manager_address> \
STRATACORE_GUARDIAN=<guardian_address> \
STRATACORE_FEE_RECIPIENT=<fee_recipient_address> \
npm run deploy:testnet
```

The script deploys:

1. `MockERC20` test asset.
2. `MockHyperCoreAdapter`.
3. `StrataCoreVault`.
4. The allowed `HYPE-PERP` market constraint.

## Address Recording

After deployment, record:

- Deployer address.
- Deployment transaction hashes.
- `MockERC20` address.
- `MockHyperCoreAdapter` address.
- `StrataCoreVault` address.

Update both:

- `config/contracts.ts`
- `STATUS.md`

Use the explorer root from `config/chains.ts`:

```text
https://explore-testnet.hyperpc.app/
```

## Post-Deploy Verification

Run the local checks again:

```sh
npm run typecheck
npm run lint
npm run build
npm run test:e2e
forge test -vvv
```

Then verify against testnet:

```sh
cast call <vault_address> "totalAssets()(uint256)" --rpc-url https://rpcs.chain.link/hyperevm/testnet
cast call <vault_address> "maxLeverageBps()(uint256)" --rpc-url https://rpcs.chain.link/hyperevm/testnet
cast call <vault_address> "maxOrderNotional()(uint256)" --rpc-url https://rpcs.chain.link/hyperevm/testnet
```

Browser smoke criteria:

- Wallet connects.
- Wrong-chain state asks for HyperEVM testnet.
- Approval and deposit buttons are enabled after wallet, chain, and addresses
  are ready.
- Withdraw button is enabled for the deployed vault path.
- Manager queue and CoreWriter submit controls are visible and gated.
- Guardian pause and emergency close controls are visible and gated.

## Pause And Emergency Process

Guardian or owner can pause deposits and manager actions:

```sh
cast send <vault_address> "setPause(bool)" true \
  --rpc-url https://rpcs.chain.link/hyperevm/testnet \
  --private-key "$PRIVATE_KEY"
```

Guardian or owner can emergency-close the vault:

```sh
cast send <vault_address> "emergencyClose()" \
  --rpc-url https://rpcs.chain.link/hyperevm/testnet \
  --private-key "$PRIVATE_KEY"
```

Emergency close stops deposits and manager actions. Withdrawals can continue
only for idle assets available in the vault contract.

## Known Risks Before Public Launch

- `MockHyperCoreAdapter` is not a production adapter.
- Official HyperCore precompile addresses and CoreWriter action encoding must be
  validated before claiming live trading integration.
- The app does not yet have automated injected-wallet signing tests.
- npm audit findings must be resolved or explicitly accepted in `STATUS.md`
  before public launch.
- This is testnet-only software and is not mainnet-ready.
