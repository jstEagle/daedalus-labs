# VeilCredit

VeilCredit is a Solana devnet prototype for permissioned private-credit vaults.
It models Token-2022 tranche mints, transfer-hook eligibility, confidential
balance caveats, issuer asset approval, auditor disclosure, and repayment
waterfall accounting.

## Local Setup

```bash
npm install
npm run dev
```

The app runs at `http://127.0.0.1:5173`.

## Verification

```bash
npm run test
npm run build
npm run contract:test
npm run contract:build
npm run devnet:check
npm run test:smoke
```

`npm run devnet:check` uses checked-in non-secret config from
`config/vault.config.ts`. Private keypairs and RPC credentials must stay in
local files, environment variables, or secret stores.

## Devnet Deployment

The current deploy path creates senior and junior Token-2022 prototype mints
with default-frozen accounts and transfer-fee config. The checked-in Anchor
program ID is `6m7yFVyMq1Wh7PzawMnn2cNivSdmL1yFuSX7kBjvRdoJ`.

```bash
anchor deploy --provider.cluster https://solana-devnet.api.onfinality.io/public --provider.wallet .solana/veilcredit-devnet.json
```

The latest Token-2022 mints are recorded in checked-in config and
`STATUS.md`. The Anchor program is not launch-ready until a devnet executable
deployment succeeds and its signature is recorded.

```bash
SOLANA_KEYPAIR_PATH=.solana/veilcredit-devnet.json npm run devnet:deploy
```

On success the deploy script writes `deployments/devnet-latest.json` with
non-secret addresses and transaction signatures. Copy those values into
`STATUS.md` after confirming explorer state.

## Architecture

- `src/` contains the React investor, issuer, and auditor workspace.
- `config/vault.config.ts` contains non-secret pool, tranche, network, and
  address config.
- `contracts/prototype/rwaVault.ts` contains deterministic TypeScript policy
  and waterfall logic used by the UI and tests.
- `programs/rwa_vault` contains the Anchor prototype for pool terms,
  credentials, transfer eligibility, and waterfall accounting.
- `scripts/` contains devnet readiness and deployment helpers.

## Known Risks

- The current Solana/Agave 3.1.10 SBF artifact is rejected by devnet with an
  SBPF executable-version mismatch during Anchor deployment simulation.
- Confidential-transfer mint initialization is wallet and package-version
  dependent; the deploy script records the current initializer caveat.
- Transfer hook and repayment escrow are still represented by the current
  Anchor prototype, not separate deployed production programs.
- This is a permissioned RWA credit product and needs legal, compliance,
  custody, oracle, and security review before any public or mainnet use.
