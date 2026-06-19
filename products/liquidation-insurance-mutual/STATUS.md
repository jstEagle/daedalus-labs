# MarginShield Launch Status

Updated: 2026-06-19

## Current State

- Web app: Vite/React launch console with HyperEVM wallet connection, deployment-aware disabled states, policy quote flow, premium approval, policy purchase, LP deposit approval, LP deposit, claim submission, risk-pool panel, claims audit trail, and checked-in testnet configuration display.
- Contracts: Solidity policy manager, share-accounted risk pool, claims controller, mock USDC, HyperCore trigger adapter interface, deterministic mock adapter, and deployable `ReportedHyperCoreTriggerAdapter`.
- Deployment: Foundry script exists at `contracts/script/DeployHyperEvmTestnet.s.sol` and now deploys `ReportedHyperCoreTriggerAdapter` instead of the mock adapter. The deployer becomes the initial reporter with a 10-minute max observation age.
- Testnet config: HyperEVM testnet RPC, chain ID, currency, explorer, and faucet URL are checked in under `config/chains.json`. The app reads chain/deployment metadata from checked-in config files rather than hardcoded env values.
- Automated tests: Vitest quote-model unit tests, Foundry lifecycle/accounting tests, and Playwright desktop/mobile smoke tests.
- Runbook: Product-local deployment runbook added at `docs/deployment-runbook.md`.

## Verification Commands

```bash
npm run test
```

Result: pass on 2026-06-19. 1 Vitest file, 3 quote-model tests passed under Vitest `4.1.9`.

```bash
forge test
```

Result: pass on 2026-06-19. 13 contract tests passed, covering LP deposits, policy purchase, claim payout/audit trail, stale or unmet triggers, expiry release, invalid durations, overbooking, non-holder claims, locked-capital withdrawal protection, pro-rata LP loss accounting, reporter authorization, reported-adapter claim payout, and stale reported observations.

```bash
npm run build
```

Result: pass on 2026-06-19. TypeScript build and Vite `8.0.16` production build completed. Output included `dist/index.html`, CSS, and bundled app assets.

```bash
npm run test:e2e
```

Result: pass on 2026-06-19. 4 Playwright tests passed across desktop and mobile projects, covering launch-console rendering, deployment-aware disabled states, disabled approve/purchase/deposit buttons, claims deployment warning, and quote/risk-state updates.

```bash
forge build
```

Result: pass on 2026-06-19. Foundry emitted timestamp-manipulation lint warnings for expiry and observation-age comparisons in `PolicyManager`, `HyperCoreTriggerAdapter`, and `ReportedHyperCoreTriggerAdapter`; these are known because expiry and parametric trigger checks intentionally depend on block time.

```bash
forge fmt --check
```

Result: pass on 2026-06-19 after running `forge fmt`.

```bash
cast chain-id --rpc-url https://rpcs.chain.link/hyperevm/testnet
```

Result: pass on 2026-06-19. RPC returned chain ID `998`.

```bash
npm audit --audit-level=critical
```

Result: pass on 2026-06-19 after upgrading to Vite `8.0.16`, `@vitejs/plugin-react` `6.0.2`, Vitest `4.1.9`, wagmi `3.6.17`, and viem `2.52.2`. Critical vulnerabilities reduced from 1 to 0.

```bash
npm audit --json
```

Result: fail on 2026-06-19. Remaining audit total is 5 high vulnerabilities, all through the direct wallet/RPC stack path: `wagmi`, `@wagmi/core`, `@wagmi/connectors`, `viem`, and `ws`. npm's available fix still proposes breaking major-version downgrades to `wagmi@0.12.19` and `viem@0.2.1`, so this remains a launch risk to resolve or waive before public use.

```bash
if test -n "$PRIVATE_KEY"; then echo "PRIVATE_KEY present"; else echo "PRIVATE_KEY missing"; fi
```

Result: `PRIVATE_KEY missing`.

```bash
npm run deploy:testnet
```

Result: fail on 2026-06-19 before broadcast. Foundry reverted at `vm.envUint("PRIVATE_KEY")` with `environment variable "PRIVATE_KEY" not found`. No private key was present and no deployment transaction was sent.

## Local App

`npm run test:e2e` started the configured Playwright web server and verified the local Vite app in Chromium desktop and mobile projects. No long-running dev server was left running from this pass.

## HyperEVM Testnet Addresses

No deployment has been broadcast yet.

| Contract | Address |
| --- | --- |
| MockUSDC | Not deployed |
| RiskPool | Not deployed |
| ReportedHyperCoreTriggerAdapter | Not deployed |
| ClaimsController | Not deployed |
| PolicyManager | Not deployed |

After deployment, update both this section and `config/deployments.json`.

## Deployment Command

```bash
source /Users/justus/.zshenv
PRIVATE_KEY=<funded_hyperevm_testnet_deployer_key> npm run deploy:testnet
```

The private key must stay in the environment and must not be committed.

## Funding Blocker

Deployment is blocked until a funded HyperEVM testnet deployer key is available. The official Hyperliquid testnet faucet requires a mainnet deposit from the same address before claiming 1,000 mock USDC at:

```text
https://app.hyperliquid-testnet.xyz/drip
```

No funded `PRIVATE_KEY` was present in this workspace. `npm run deploy:testnet` was attempted only to confirm the blocker and failed before broadcast while reading `PRIVATE_KEY`; no transaction was sent.

## Remaining Gaps

- Deploy to HyperEVM testnet, record addresses in `config/deployments.json`, then rerun the wallet approve/purchase/deposit/claim flows against live testnet contracts.
- Wire the reported trigger adapter to a hardened production reporter that reads HyperCore state, or replace it with a direct precompile/CoreWriter-compatible adapter once exact HyperEVM interfaces are finalized.
- Add an address-backed wallet smoke test after deployment addresses exist; current Playwright coverage verifies the undeployed disabled state only.
- Add mainnet config before describing the product as mainnet-ready.
- Resolve or consciously waive the 5 remaining high npm audit findings before public launch.
- Add independent security review for claim triggering, pool share accounting, admin controls, and correlated liquidation loss assumptions before any mainnet deployment.
