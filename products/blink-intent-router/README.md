# Blink Intent Router

Solana devnet Blink for compiling intent links into wallet-visible route
commitment transactions. The current build is intentionally testnet-gated:
wallets can build, preflight, and locally sign the transaction, but submission
stays disabled until the Anchor program is deployed and recorded in config.

## Local Setup

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. Non-secret Solana config lives in
`config/deployment.devnet.json` and is imported by `src/config/app.config.ts`.
Do not put RPC URLs, program IDs, fee bps, or deployment timestamps in env vars.
Only private keys, API keys, and credentials belong in env or secret stores.

## Verification

```bash
npm run typecheck
npm run lint
npm test
npm run build
npm run e2e
npm run check:actions http://127.0.0.1:3100
```

Contract checks require Solana and Anchor CLIs:

```bash
export PATH="/Users/justus/.local/share/solana/install/active_release/bin:$PATH"
cd contracts
anchor build
anchor test --validator legacy
```

## Devnet Deployment Runbook

1. Export the Solana CLI path:

   ```bash
   export PATH="/Users/justus/.local/share/solana/install/active_release/bin:$PATH"
   ```

2. Confirm the deployer and balance:

   ```bash
   solana config set -ud
   solana address
   solana balance
   ```

3. Fund the printed devnet payer. The deployment script attempts an airdrop,
   but faucet rate limits can leave the payer at `0 SOL`.

4. Deploy:

   ```bash
   npm run deploy:devnet
   ```

5. Record the deployed program id, deployment signature, deployer address, and
   timestamp in `config/deployment.devnet.json` and `STATUS.md`.

6. Restart the web app and run:

   ```bash
   npm run check:actions http://127.0.0.1:3100
   ```

7. In the browser, connect a devnet wallet, build the transaction, confirm
   preflight is `passed`, sign locally, then enable and test submission in a
   separate change.

## Known Risks

- The solver is deterministic mock data. Jupiter, AMM, lending, and vault
  adapters need allowlisted production interfaces before public use.
- The settlement program currently commits route metadata only. Creator/referral
  settlement and custody-moving instructions are not complete.
- Submission is disabled until devnet deployment evidence and successful
  preflight are recorded.
- Preflight uses devnet RPC simulation and can be blocked by RPC health,
  undeployed program IDs, stale blockhashes, or unfunded wallets.
