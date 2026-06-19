# MeritLine

HyperCore copy-trading credit lines with enforceable HyperEVM covenants.

## Local Development

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

## Verification

```bash
npm run lint
npm run build
npm run test:e2e
source /Users/justus/.zshenv && forge build && forge test
```

The Playwright smoke test starts its own Next dev server on
`http://127.0.0.1:3317` to avoid collisions with other product threads.

## Contracts

```bash
source /Users/justus/.zshenv && forge test
```

Deploy to HyperEVM testnet after funding the deployer:

```bash
source /Users/justus/.zshenv && PRIVATE_KEY=<deployer-key> npm run deploy:hyperevm:testnet
```

Non-secret HyperEVM settings live in `contracts/config/hyperevm-testnet.json` and `src/config/chains.ts`.
Secrets such as `PRIVATE_KEY` and explorer keys belong only in the environment.

## Launch Docs

- `docs/launch-runbook.md` records the deploy, initialize, smoke, and rollback
  flow.
- `docs/reader-adapter-path.md` records the mock-reader boundary and production
  promotion gate.
