# CurveCarry Funding Rate Bonds

CurveCarry is a HyperEVM testnet product for issuing funding-rate cashflows as
paired fixed and floating notes. A user approves mock USDC, issues a fixed note
for principal plus coupon, and receives a floating residual token for remaining
funding after senior redemption.

## Local Commands

```sh
npm install
npm run build
npm run typecheck
npm run contracts:build
npm run contracts:test
npm audit --omit=dev
```

The web app runs with:

```sh
npm run dev
```

Non-secret chain and deployment config is checked into `config/`. Private keys
must stay in the shell, wallet, or secret store and must never be committed.

## Architecture

- `src/` contains the Next.js dashboard, HyperEVM wallet config, allowance-aware
  issuance UX, and pending-live deployment state.
- `contracts/src/BasisVault.sol` holds collateral and reads a funding adapter.
- `contracts/src/CurveCarryNoteIssuer.sol` creates fixed and floating note
  contracts per series, gates issuance by cap/maturity, and enforces fixed-first
  redemption.
- `contracts/src/HyperCoreFundingAdapter.sol` contains the mock test adapter and
  the production-facing authorized reporter adapter with staleness checks.
- `contracts/script/DeployHyperEVMTestnet.s.sol` deploys collateral, mock
  adapter, vault, issuer, and the first ETH-PERP 30-day series.

## Launch State

The product is not launch-ready until HyperEVM testnet addresses and transaction
hashes are recorded in `STATUS.md` and `config/deployments.testnet.json`.
Current deployment is blocked on a funded testnet deployer key. See
`docs/deployment-runbook.md` for the exact deployment flow.
