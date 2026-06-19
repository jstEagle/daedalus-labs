# StrataCore Launch Readiness Status

Updated: 2026-06-19

## Current Slice

- Working Next.js allocator dashboard with EVM wallet connection for HyperEVM testnet.
- Deposit and withdraw panels now expose disabled, blocker, approval, and wagmi write-contract states.
- Manager and guardian panels now wire queue, CoreWriter submit, pause, and emergency-close buttons to wagmi write-contract calls while keeping them disabled until wallet, chain, and deployed addresses are ready.
- Product-local docs now include `README.md` and `docs/deployment-runbook.md`.
- Checked-in non-secret HyperEVM testnet config:
  - RPC: `https://rpcs.chain.link/hyperevm/testnet`
  - Chain ID: `998`
  - Currency: `HYPE`
  - Explorer: `https://explore-testnet.hyperpc.app/`
- ERC-4626-style Solidity vault with:
  - deposit, withdraw, preview, share transfer, and allowance paths
  - management-fee share minting
  - manager, guardian, owner, and fee-recipient roles
  - market allowlist, max notional, max leverage, pause, and emergency close controls
  - emergency close blocks deposits and manager actions while allowing withdrawals from available idle assets
  - HyperCore reader/writer interfaces plus a mock adapter for deterministic tests
  - CoreWriter submission gated by a previously queued manager action whose payload hash passed constraints
- Foundry deployment script for HyperEVM testnet.
- Playwright launch-readiness smoke test covering desktop and mobile Chromium render states.

## Testnet Addresses

No HyperEVM testnet contracts have been deployed yet.

| Contract | Address |
| --- | --- |
| MockERC20 test asset | Pending |
| MockHyperCoreAdapter | Pending |
| StrataCoreVault | Pending |

## Commands Run

All commands were run from `products/tokenized-hypercore-strategy-vaults`.

```sh
npm install
```

Outcome: passed. Installed dependencies and generated/updated `package-lock.json`.

Notes:
- npm audit reported `35 vulnerabilities (10 moderate, 25 high)` in transitive dependencies.
- npm emitted deprecation warnings from transitive wallet/connectivity packages.

```sh
npm install --save-dev @playwright/test
npx playwright install chromium
```

Outcome: passed. Added reproducible browser smoke testing and installed the matching Chromium binary.

```sh
npm run typecheck
```

Outcome: passed. Re-run after wiring live wagmi write-contract calls.

```sh
npm run lint
```

Outcome: passed. No ESLint warnings or errors after UI/runbook changes.

```sh
npm run build
```

Outcome: passed after UI/runbook changes.

Notes:
- Next.js compiled successfully.
- Remaining build warnings are third-party optional dependency warnings from wagmi connector imports:
  - `@metamask/sdk` optional `@react-native-async-storage/async-storage`
  - `pino` optional `pino-pretty`

```sh
npm run test:e2e
```

Outcome: passed after adding CoreWriter submit-button smoke coverage. `2 passed`.

Covered paths:
- desktop Chromium dashboard render
- mobile Chromium dashboard render
- no Next.js/Vite error overlay
- undeployed-vault blocker visible
- deposit button disabled until deployment
- queued CoreWriter constraint messaging visible
- CoreWriter submit button visible and disabled until a queued action id and deployment are available

Important verification note:
- Do not run `npm run build` and `npm run test:e2e` in parallel. They both touch `.next`; running them concurrently caused a transient dev-server 404/500 from missing generated chunks. Sequential runs pass.

```sh
forge fmt --check
forge build
forge test -vvv
```

Outcome: passed after UI/runbook changes. `12 passed; 0 failed; 0 skipped`.

Covered paths:
- launch deposit share accounting
- withdrawal burn and asset transfer accounting
- HyperCore reader equity inclusion
- management fee share accrual
- allowed manager action queueing
- queued CoreWriter submission with matching payload hash
- unqueued CoreWriter action rejection
- mismatched CoreWriter payload rejection
- disallowed market rejection
- excessive leverage rejection
- pause blocks deposits and manager actions
- emergency close blocks deposits and manager actions while allowing withdrawals

```sh
cast chain-id --rpc-url https://rpcs.chain.link/hyperevm/testnet
```

Outcome: passed. Returned `998`.

```sh
source /Users/justus/.zshenv >/dev/null 2>&1 || true
if [ -z "${PRIVATE_KEY:-}" ]; then
  echo "PRIVATE_KEY_NOT_SET"
else
  DEPLOYER=$(cast wallet address --private-key "$PRIVATE_KEY")
  BALANCE=$(cast balance "$DEPLOYER" --rpc-url https://rpcs.chain.link/hyperevm/testnet)
  echo "DEPLOYER=$DEPLOYER"
  echo "BALANCE_WEI=$BALANCE"
fi
```

Outcome: blocked. Returned `PRIVATE_KEY_NOT_SET`.

Latest deploy preflight re-run after the UI/runbook update:

```sh
cast chain-id --rpc-url https://rpcs.chain.link/hyperevm/testnet
```

Outcome: passed. Returned `998`.

```sh
source /Users/justus/.zshenv >/dev/null 2>&1 || true
if [ -z "${PRIVATE_KEY:-}" ]; then
  echo "PRIVATE_KEY_NOT_SET"
else
  DEPLOYER=$(cast wallet address --private-key "$PRIVATE_KEY")
  BALANCE=$(cast balance "$DEPLOYER" --rpc-url https://rpcs.chain.link/hyperevm/testnet)
  echo "DEPLOYER=$DEPLOYER"
  echo "BALANCE_WEI=$BALANCE"
fi
```

Outcome: blocked. Returned `PRIVATE_KEY_NOT_SET`.

## Deployment

Deployment script:

```sh
source /Users/justus/.zshenv
PRIVATE_KEY=<funded_testnet_deployer_key> \
STRATACORE_MANAGER=<manager_address> \
STRATACORE_GUARDIAN=<guardian_address> \
STRATACORE_FEE_RECIPIENT=<fee_recipient_address> \
npm run deploy:testnet
```

Exact blocker:
- `PRIVATE_KEY` is not set after sourcing `/Users/justus/.zshenv`.
- Because no deployer key is available, I could not check deployer HYPE balance or broadcast the deployment.

Funding blocker to resolve after a key is available:
- Hyperliquid official testnet faucet requires a mainnet deposit with the same address before claiming mock USDC at `https://app.hyperliquid-testnet.xyz/drip`.
- The deployer also needs HyperEVM testnet `HYPE` for gas.

## Remaining Gaps

- Deploy contracts to HyperEVM testnet and record addresses above plus `config/contracts.ts`.
- Replace `MockHyperCoreAdapter` with official HyperCore precompile/CoreWriter bindings after validating production addresses and action encoding.
- Execute connected-wallet approve/deposit/withdraw/manager/guardian transactions after testnet addresses exist.
- Add injected-wallet e2e coverage for connect, switch-chain, and transaction signing once a wallet test harness is selected.
- Resolve or explicitly accept transitive npm audit findings before external launch.
- Complete security review before any mainnet deployment.
