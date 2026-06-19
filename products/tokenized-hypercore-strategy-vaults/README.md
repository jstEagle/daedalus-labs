# StrataCore

Tokenized HyperCore Strategy Vaults is a HyperEVM allocator dashboard and
contract prototype for constrained strategy vaults.

The product combines:

- ERC-4626-style vault shares for allocator deposits and withdrawals.
- Explicit manager, guardian, owner, and fee-recipient roles.
- Onchain constraint checks for market allowlists, max notional, leverage,
  pause, and emergency close controls.
- HyperCore reader and CoreWriter interfaces, currently backed by a deterministic
  mock adapter until official testnet bindings are validated.
- A Next.js allocator UI that connects to HyperEVM testnet and gates signing
  flows on wallet, chain, and checked-in deployed addresses.

## Local Setup

```sh
npm install
npm run typecheck
npm run lint
npm run build
npm run test:e2e
forge fmt --check
forge build
forge test -vvv
```

Run the app locally:

```sh
npm run dev
```

The app uses checked-in non-secret HyperEVM testnet config from
`config/chains.ts` and deployed contract addresses from `config/contracts.ts`.
Private keys, RPC keys, and wallet credentials must stay in environment
variables or secret stores.

## Primary Flow

1. Connect an injected EVM wallet.
2. Switch to HyperEVM testnet, chain id `998`.
3. After deployment, record asset, adapter, and vault addresses in
   `config/contracts.ts`.
4. Approve mock USDC spending.
5. Deposit into the selected vault.
6. Withdraw available idle assets.
7. For manager operations, queue a constrained action, then submit the matching
   CoreWriter payload with the queued action id.
8. Guardian controls can pause manager/deposit flow or trigger emergency close.

Until deployed addresses are recorded, signing controls remain disabled and the
dashboard shows the deploy blocker.

## Architecture Notes

- `contracts/StrataCoreVault.sol` holds vault accounting, share movement, role
  checks, constraint checks, and CoreWriter queue submission.
- `contracts/MockHyperCoreAdapter.sol` implements both HyperCore reader and
  writer interfaces for deterministic local tests.
- `script/DeployStrataCore.s.sol` deploys mock USDC, mock adapter, and the vault
  stack on HyperEVM testnet.
- `app/page.tsx` uses wagmi `writeContract` calls for approval, deposit,
  withdraw, manager queue, CoreWriter submission, pause, and emergency close.

## Known Launch Gaps

- HyperEVM testnet deployment is blocked until a funded deployer key is provided
  outside the repo.
- The mock adapter must be replaced with official HyperCore precompile and
  CoreWriter bindings after validating production addresses and action encoding.
- Injected-wallet e2e coverage still needs a wallet harness for connect,
  switch-chain, and signing.
- Dependency audit findings remain unresolved and must be fixed or explicitly
  accepted before external launch.
