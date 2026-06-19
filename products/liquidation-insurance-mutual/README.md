# MarginShield

Parametric liquidation-gap protection for HyperEVM perp traders and vaults.

## Local Web App

```bash
npm install
npm run dev
```

The app reads non-secret chain metadata from `config/chains.json` and connects
wallets to HyperEVM testnet chain ID `998`.

## Verification

```bash
npm run test
npm run build
npm run test:e2e
forge build
forge test
```

Playwright covers the undeployed launch-console state on desktop and mobile.
After testnet addresses are recorded in `config/deployments.json`, add an
address-backed wallet smoke test for approve, purchase, deposit, and claim
transactions.

## Contracts

```bash
forge test
```

The testnet deployment path uses `ReportedHyperCoreTriggerAdapter`, a
reporter-authorized adapter for HyperCore-derived mark observations. The mock
adapter is kept for deterministic local tests only.

Deploy to HyperEVM testnet after funding the deployer:

```bash
source /Users/justus/.zshenv
PRIVATE_KEY=... npm run deploy:testnet
```

Record deployed addresses in `config/deployments.json` and `STATUS.md`.

## Deployment Runbook

Use `docs/deployment-runbook.md` for preflight checks, funding, deployment,
address recording, live approve/purchase/deposit/claim verification, and known
rollback limits.
