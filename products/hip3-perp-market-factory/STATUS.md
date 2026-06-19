# ForgePerps Status

Last updated: 2026-06-19

## Vertical Slice

- Web app: Next.js launch console with HyperEVM wallet connection, explicit
  connecting/error/wrong-chain states, per-gate launch checklist, seed-market
  cards, proposal readiness gating, and copyable unsigned HIP-3 payload.
- Contracts: `ForgePerpsFactory`, `LaunchChecklist`, `FeeRouter`,
  `CoreWriterAdapter`, and `HyperCorePrecompileAdapter`.
- HIP-3 payload: typed builder emits variant-correct `registerAsset2`,
  `registerAsset`, sorted `setOpenInterestCaps`, sorted `setMarginModes`,
  `setFeeScale`, and annotation actions. Unresolved deployer, fee recipient,
  oracle updater, and auction gas inputs are explicit signing blockers.
- CoreWriter safety: raw CoreWriter writes remain owner-gated and now reject
  malformed envelopes, unsupported versions, and unsupported action IDs before
  calling the HyperEVM system contract.
- Tests: Foundry unit tests cover launch creation, invalid launch inputs,
  market/status failure paths, checklist completion edges, fee split validation,
  fee distribution, CoreWriter write gating, and malformed CoreWriter action
  envelopes. Node payload tests cover HIP-3 action shape and tuple sorting.
- Browser smoke: Playwright validates the primary dashboard flow, checklist
  gating, missing-wallet error state, and a mocked connected-wallet proposal
  path.
- Deployment: TypeScript deployment script exists for HyperEVM testnet using
  compiled Foundry artifacts.
- RPC smoke: TypeScript script checks HyperEVM testnet chain ID and latest block.

## Commands

```bash
npm install
npm run typecheck
npm run lint
npm run test:payload
npm run build
source /Users/justus/.zshenv && forge fmt
source /Users/justus/.zshenv && npm run contracts:build
source /Users/justus/.zshenv && npm run contracts:test
npm run smoke:web
npm run smoke:testnet
npm audit --audit-level=moderate
DEPLOYER_PRIVATE_KEY=0x... FACTORY_OWNER=0x... npm run deploy:testnet
```

`FACTORY_OWNER` is optional. If omitted, the deployer address becomes the owner.

## HyperEVM Testnet Config

- Chain ID: `998`
- Currency: `HYPE`
- RPC: `https://rpc.hyperliquid-testnet.xyz/evm`
- Fallback RPC: `https://rpcs.chain.link/hyperevm/testnet`
- Explorer: `https://explore-testnet.hyperpc.app/`
- CoreWriter system contract: `0x3333333333333333333333333333333333333333`
- HYPE transfer system address: `0x2222222222222222222222222222222222222222`
- Perp oracle price read precompile: `0x0000000000000000000000000000000000000807`
- HIP-3 deployer action reference:
  `https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/hip-3-deployer-actions`
- HyperCore/CoreWriter reference:
  `https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/hyperevm/interacting-with-hypercore`

## Funding

Official Hyperliquid testnet funding currently requires a mainnet deposit from
the same address before claiming `1,000` mock USDC at:

`https://app.hyperliquid-testnet.xyz/drip`

This remains a deployment blocker until the deployer address is funded with
testnet HYPE for gas.

## Verification Results

- `npm run typecheck`: passed.
- `npm run lint`: passed with no warnings or errors.
- `npm run test:payload`: passed; 2 Node tests verify HIP-3 payload action
  variants, tuple sorting, and unresolved signing blockers.
- `npm run build`: passed; Next.js generated a static route for `/`.
- `source /Users/justus/.zshenv && forge fmt`: passed.
- `source /Users/justus/.zshenv && npm run contracts:build`: passed; compiled
  changed Solidity with solc `0.8.28` and no warnings.
- `source /Users/justus/.zshenv && npm run contracts:test`: passed; 14 tests
  across 4 suites.
- `npm run smoke:web`: passed; 2 Chromium Playwright tests.
- `npm run smoke:testnet`: passed against chain ID `998`; latest observed block
  during verification was `56587358`.
- `npm audit --audit-level=moderate`: passed with `0` vulnerabilities.
- `npm run deploy:testnet`: not run because no funded `DEPLOYER_PRIVATE_KEY` was
  provided.

## Testnet Addresses

No contracts deployed yet.

| Contract | Address | Transaction |
| --- | --- | --- |
| ForgePerpsFactory | TBD | TBD |
| LaunchChecklist | TBD | TBD |
| CoreWriterAdapter | TBD | TBD |

## Remaining Gaps

- Fund deployer on HyperEVM testnet and run `npm run deploy:testnet`.
- Replace unsigned HIP-3 payload display with signed Hyperliquid API action
  workflow.
- Resolve concrete fee recipient and oracle updater addresses before signing
  the HIP-3 deployer payload.
- Add market proposal persistence beyond local UI state.
- Add production governance ownership pattern, likely multisig plus timelock.
- Add real oracle-source validation and mark/oracle divergence monitors.
- Add deployed contract addresses after testnet deployment.
- Add a real injected-wallet E2E path once a funded test wallet is available.
