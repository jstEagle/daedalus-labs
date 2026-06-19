# CurveCarry Funding Rate Bonds Status

Updated: 2026-06-19

## Current Vertical Slice

- Web app: Next.js dashboard with CurveCarry brand tokens, maturity ladder,
  issuance panel, wallet connect via injected EVM wallet, HyperEVM testnet chain
  config, allowance-aware approve/issue flow, signing states, disabled states,
  success/error notices, and a live-stack panel for deployed contract addresses.
- Contracts: Solidity mock USDC, ERC-4626-style `BasisVault`,
  `MockHyperCoreFundingAdapter`, production-facing `HyperCoreFundingAdapter`
  with authorized reporter and staleness guard, and `CurveCarryNoteIssuer` with
  paired fixed and floating notes per series.
- Tests: Foundry coverage for vault deposit/adapter reads, note issuance,
  maturity gating, fixed coupon redemption, reserve shortfall, floating residual
  redemption, fixed-first ordering, cap checks, and production adapter
  authorization/staleness checks.
- Deployment: Foundry script exists for HyperEVM testnet deployment and creates
  collateral, adapter, vault, issuer, and one 30-day ETH-PERP series.
- Docs: README, deployment runbook, HyperCore adapter path, and
  security/dependency notes are product-local under this directory.

## Commands Run

From `products/funding-rate-bonds`:

```sh
npm install
npm run build
npm run typecheck
npm audit --omit=dev
npm run dev -- --port 3042
agent-browser open http://localhost:3042
npx playwright install chromium
curl -sS http://localhost:3042 | tr '<' '\n' | \
  rg -n "CurveCarry|Live Stack|Approve mUSDC|Issue fixed|Pending|HyperEVM"
source /Users/justus/.zshenv >/dev/null 2>&1; forge fmt --root contracts
source /Users/justus/.zshenv >/dev/null 2>&1; forge build --root contracts
source /Users/justus/.zshenv >/dev/null 2>&1; forge test --root contracts -vvv
source /Users/justus/.zshenv >/dev/null 2>&1; \
  if [ -n "${PRIVATE_KEY:-}" ]; then echo PRIVATE_KEY_PRESENT; \
  else echo PRIVATE_KEY_ABSENT; fi
curl -sS -X POST https://rpcs.chain.link/hyperevm/testnet \
  -H 'content-type: application/json' \
  --data '{"jsonrpc":"2.0","id":1,"method":"eth_chainId","params":[]}'
```

## Verification Results

- `npm run build`: passed. Route `/` built as an App Router static route.
- `npm run typecheck`: passed.
- `npm audit --omit=dev`: passed with `found 0 vulnerabilities`.
- `npm run dev -- --port 3042`: passed; Next.js served `/` with HTTP 200.
- `agent-browser open http://localhost:3042`: blocked because
  `agent-browser` is not on PATH in this shell.
- `npx playwright install chromium`: exited 0 but did not install the matching
  browser for the transitive Playwright copy available to the Node REPL; browser
  automation remained blocked by missing
  `chromium_headless_shell-1200/chrome-headless-shell-mac-arm64`.
- `curl -sS http://localhost:3042 | tr '<' '\n' | rg ...`: passed; SSR output
  included `CurveCarry`, `HyperEVM Testnet`, `Approve mUSDC`, `Issue fixed and
  floating notes`, `Live Stack`, and pending deployment rows.
- `forge fmt --root contracts`: passed.
- `forge build --root contracts`: passed. Foundry reports timestamp warnings for
  maturity checks in `CurveCarryNoteIssuer` and the staleness check in
  `HyperCoreFundingAdapter`; those are expected for this fixed maturity/staleness
  MVP and should be revisited before audited mainnet contracts.
- `forge test --root contracts -vvv`: passed, 14 tests.
- Private key precheck: `PRIVATE_KEY_ABSENT`; no deployment attempted.
- HyperEVM RPC smoke: passed with `eth_chainId` result `0x3e6`, matching chain
  ID `998`.

## HyperEVM Testnet Config

- RPC: `https://rpcs.chain.link/hyperevm/testnet`
- Chain ID: `998`
- Currency: `HYPE`
- Explorer: `https://explore-testnet.hyperpc.app/`
- Hyperliquid testnet faucet: `https://app.hyperliquid-testnet.xyz/drip`

Non-secret chain and product config is checked into:

- `config/hyperevm-testnet.json`
- `config/deployments.testnet.json`

## Deployment

Deployment command, once a funded deployer key is available:

```sh
source /Users/justus/.zshenv
PRIVATE_KEY=<funded_hyperevm_testnet_key> forge script \
  --root contracts \
  script/DeployHyperEVMTestnet.s.sol:DeployHyperEVMTestnet \
  --rpc-url https://rpcs.chain.link/hyperevm/testnet \
  --chain-id 998 \
  --broadcast
```

Current testnet addresses:

- Collateral: pending
- Funding adapter: pending
- Basis vault: pending
- Note issuer: pending
- Default series ID: pending

Exact deployment blocker: `PRIVATE_KEY` is absent in the current shell after
loading `/Users/justus/.zshenv`, and no funded HyperEVM testnet deployer key was
available. Hyperliquid's official testnet faucet requires a mainnet deposit from
the same address before claiming 1,000 mock USDC at
`https://app.hyperliquid-testnet.xyz/drip`, so deployment was not attempted.

## Remaining Gaps

- Deploy to HyperEVM testnet and write addresses into
  `config/deployments.testnet.json`.
- Replace `MockHyperCoreFundingAdapter` in the deployment script with the
  production adapter once the funded deployer and final HyperCore
  funding/basis/position read path are available. The interim production-facing
  adapter and path are documented in `docs/hypercore-adapter-path.md`.
- Add Playwright wallet-flow smoke once a browser wallet/test account is
  available and a matching Playwright browser binary is installed.
- Security review is required before any mainnet or real-collateral deployment.

## Latest Worker Update - 2026-06-19

- Added allowance read UX so issuance is disabled until mock USDC allowance
  covers the selected principal.
- Added Live Stack UI for collateral, funding adapter, basis vault, note issuer,
  and default series ID from checked-in deployment config.
- Added `HyperCoreFundingAdapter` production-facing reporter path with
  authorization and staleness checks while keeping the mock adapter isolated for
  local/testnet deployment.
- Added product README, deployment runbook, HyperCore adapter path, and
  security/dependency status docs.
- Verification run:
  - `npm run typecheck`: passed.
  - `npm audit --omit=dev`: passed, `found 0 vulnerabilities`.
  - `forge fmt --root contracts`: passed.
  - `forge build --root contracts`: passed with timestamp warnings noted above.
  - First `forge test --root contracts -vvv`: failed because the new stale
    snapshot test expected only the selector while Foundry returned the full
    custom-error payload.
  - Fixed the stale snapshot expectation and reran
    `forge test --root contracts -vvv`: passed, 14 tests.
  - `npm run build`: passed.
  - `npm run dev -- --port 3042`: passed; local server returned HTTP 200.
  - Browser automation was attempted through `agent-browser` and Node
    REPL/Playwright, but blocked by missing browser tooling in the current
    shell/cache. SSR smoke via `curl` confirmed the key UI text and pending live
    stack rendered.
  - Private key precheck after loading `/Users/justus/.zshenv` returned
    `PRIVATE_KEY_ABSENT`.
  - HyperEVM RPC smoke returned `{"jsonrpc":"2.0","id":1,"result":"0x3e6"}`.
- Blocker remains deployment: no funded HyperEVM testnet deployer private key is
  available in the current shell, and private keys must stay out of the repo.
