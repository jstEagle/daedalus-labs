# MeritLine Status

Updated: 2026-06-19

## Current State

- Product directory contains a working Next.js dashboard for HyperCore copy-trading credit underwriting.
- Web app now covers underwriter, depositor, and trader action flows with explicit wallet, reader, deployment, empty, loading, error, success, disabled, watch, and breached covenant states.
- EVM wallet connection uses the injected provider, attempts `wallet_switchEthereumChain`, falls back to `wallet_addEthereumChain`, and requires HyperEVM testnet chain `998`.
- Solidity contracts cover a mock USDC asset, trader registry, covenant policy, HyperCore reader adapter, mock reader, and credit vault.
- Contract hardening now rejects zero-value credit actions, rejects line reductions below outstanding debt, and rejects missing, future, or stale HyperCore snapshots using the checked-in `maxSnapshotAgeSeconds` covenant config.
- Foundry tests cover deposits, tranche accounting, credit allocation, credit-limit failure, covenant breach failure, stale snapshot failure, invalid line reduction, zero-value actions, repayment, and revocation.
- HyperEVM testnet chain and default covenant config are checked in at `contracts/config/hyperevm-testnet.json`.
- Deployment script exists at `contracts/script/DeployHyperEvmTestnet.s.sol`.
- Browser smoke coverage exists at `tests/e2e/meritline.spec.ts` and now covers disconnected wallet messaging plus an injected-wallet HyperEVM switch/staged-action path.
- Product-local launch docs now exist at `docs/launch-runbook.md` and `docs/reader-adapter-path.md`.
- Reader mode is checked in at `src/config/reader.ts`; the active mode remains `mock-adapter` with an explicit promotion path through `hyperliquid-info-api` and `hyperevm-precompile`.

## Commands

Run from `products/hypercore-copy-trading-credit`.

```bash
npm install
npm run dev
npm run lint
npm run build
npm run test:e2e
source /Users/justus/.zshenv && forge build && forge test
source /Users/justus/.zshenv && PRIVATE_KEY=<deployer-key> npm run deploy:hyperevm:testnet
```

## Verification Run

- `npm install`: passed. npm reported 7 dependency audit findings from the generated Next/Playwright dependency tree: 1 moderate, 6 high.
- `npm run lint`: passed with no warnings or errors on 2026-06-19.
- `npm run build`: passed on 2026-06-19. Next `14.2.35` generated the static home route and completed TypeScript validation.
- `npm run test:e2e`: passed on 2026-06-19. Playwright started a product-local Next dev server on `http://127.0.0.1:3317`; 2 chromium tests passed, covering launch dashboard states, role switching, breached-line disabled state, no-wallet error messaging, injected-wallet connection, `wallet_switchEthereumChain`, reader-path visibility, and connected-wallet staged approval.
- `source /Users/justus/.zshenv && forge build && forge test`: passed on 2026-06-19. Foundry compiled successfully and 9 tests passed. `forge build` warned about `block.timestamp` comparisons in `CovenantPolicy`; this is expected for the freshness guard but remains an audit item.
- `if [ -z "${PRIVATE_KEY:-}" ]; then echo "PRIVATE_KEY missing"; else echo "PRIVATE_KEY present"; fi`: returned `PRIVATE_KEY missing` on 2026-06-19.
- `source /Users/justus/.zshenv && npm run deploy:hyperevm:testnet`: failed on 2026-06-19 before broadcast with `vm.envUint: environment variable "PRIVATE_KEY" not found`.
- `npm audit --json`: failed on 2026-06-19 with 7 findings: 6 high, 1 moderate. Findings are rooted in `next`, `eslint-config-next`/`glob`, `postcss`, and `viem`/`ws`. npm reports available fixes only through major Next/eslint-config-next `16.2.9` upgrades or a viem `0.2.1` downgrade path, so no dependency change was made in this pass.

## HyperEVM Testnet

- RPC: `https://rpcs.chain.link/hyperevm/testnet`
- Chain ID: `998`
- Currency: `HYPE`
- Explorer: `https://explore-testnet.hyperpc.app/`
- Faucet: `https://app.hyperliquid-testnet.xyz/drip`
- Default covenant config: max leverage `30000` bps, max single-market exposure `250000e6`, min liquidation buffer `1500` bps, max daily loss `5000e6`, max snapshot age `120` seconds.

## Testnet Addresses

No testnet deployment has been completed yet.

| Contract | Address |
| --- | --- |
| MockUsdc | pending |
| TraderRegistry | pending |
| CovenantPolicy | pending |
| MockHyperCoreReader | pending |
| MeritLineCreditVault | pending |

## Deployment Blockers

- Exact current blocker: `PRIVATE_KEY` is not available in this shell, so no funded HyperEVM deployer key is available for broadcast.
- Last deploy attempt: `source /Users/justus/.zshenv && npm run deploy:hyperevm:testnet` on 2026-06-19 reached script execution and reverted at `vm.envUint("PRIVATE_KEY")`; no transaction was broadcast.
- A funded HyperEVM testnet deployer wallet is required.
- Hyperliquid official testnet faucet requires a mainnet deposit with the same address before claiming 1,000 mock USDC at `https://app.hyperliquid-testnet.xyz/drip`.
- `PRIVATE_KEY` must be supplied from the environment for deployment. It is intentionally not stored in repo config.
- Explorer verification may require `HYPEREVM_EXPLORER_API_KEY` if verification is added to the deploy flow.

## Remaining Gaps

- Replace `MockHyperCoreReader` with a production HyperEVM precompile/CoreWriter-aware reader adapter; the documented promotion path is in `docs/reader-adapter-path.md`.
- Add deployment artifact writing after first successful testnet deployment and wire generated ABI/address config into the web app.
- Add a live wallet-profile browser test for successful signing once contracts are deployed. The current smoke covers injected-wallet connection and staged actions without broadcasting.
- Add emergency closeout/CoreWriter execution design and tests; current contracts only gate new allocations and revocation.
- Expand covenant coverage for order type restrictions, rolling drawdown, high-water mark fees, trader bond/slashing, and senior/junior loss waterfall behavior.
- Resolve or explicitly accept npm audit findings before public launch; current audit is 6 high and 1 moderate.
- Review regulatory, securities, and asset-management implications before any mainnet or public-money launch.
