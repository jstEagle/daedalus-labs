# ForgePerps

ForgePerps is a HyperEVM testnet launch console for HIP-3 builder-deployed perp
DEXs. The app prepares an unsigned deployer action bundle, keeps CoreWriter raw
writes disabled by default, and makes unresolved launch inputs explicit before a
funded deployer signs anything.

## Local Setup

```bash
npm install
npm run typecheck
npm run lint
npm run test:payload
source /Users/justus/.zshenv && npm run contracts:build
source /Users/justus/.zshenv && npm run contracts:test
npm run build
npm run smoke:web
```

Start the console with:

```bash
npm run dev
```

## HyperEVM Testnet

- Chain ID: `998`
- Native token: `HYPE`
- Primary RPC: `https://rpc.hyperliquid-testnet.xyz/evm`
- Fallback RPC: `https://rpcs.chain.link/hyperevm/testnet`
- Explorer: `https://explore-testnet.hyperpc.app`
- CoreWriter system contract: `0x3333333333333333333333333333333333333333`

Non-secret chain configuration lives in `config/`. Private keys and deployer
credentials must stay in the shell environment or a secret store.

## Deploy

1. Build contracts with `source /Users/justus/.zshenv && npm run contracts:build`.
2. Fund the deployer with HyperEVM testnet HYPE for gas.
3. Export secrets only in the shell:

```bash
export DEPLOYER_PRIVATE_KEY=0x...
export FACTORY_OWNER=0x... # optional; defaults to deployer address
npm run deploy:testnet
```

4. Record deployed addresses and transaction hashes in `STATUS.md`.
5. Run `npm run smoke:testnet` and a browser smoke against the deployed config.

## Launch Flow

The web app builds a HIP-3 unsigned action bundle with:

- `registerAsset2` for the initial DEX plus first market.
- `registerAsset` for additional markets.
- sorted `setOpenInterestCaps` and `setMarginModes` tuple lists.
- `setFeeScale` and per-market annotations.

The bundle is intentionally blocked from signing until concrete fee recipient,
oracle updater, signer, and deploy auction gas inputs are provided. CoreWriter
raw actions are a separate HyperEVM-to-HyperCore path and remain gated in
`CoreWriterAdapter` until the owner enables writes.

## Risks

- No contracts are deployed until a funded testnet deployer is provided.
- HIP-3 operator actions need current deploy auction pricing before signing.
- Oracle update automation and mark/external price divergence monitoring remain
  launch blockers for live markets.
- Governance ownership should move to a multisig and timelock before public use.
- Dependency audit findings are tracked in `STATUS.md` and must be resolved or
  explicitly waived before launch-ready status.
