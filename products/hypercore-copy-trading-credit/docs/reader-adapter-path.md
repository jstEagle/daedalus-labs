# HyperCore Reader Adapter Path

## Current Adapter

The app and contracts currently use a mock reader:

- Web source: `src/lib/hypercoreReader.ts`
- Contract source: `contracts/src/MockHyperCoreReader.sol`
- Active mode: `mock-adapter`

The mock path is acceptable for UI and contract tests only. It is not acceptable
for launch with public funds because an arbitrary caller can seed snapshots.

## Promotion Path

1. `hyperliquid-info-api`
   - Pull position, leverage, liquidation buffer, and daily PnL from
     Hyperliquid Info API responses.
   - Store the source payload hash as the trader's performance evidence.
   - Require deterministic market encoding and timestamp normalization.
   - Keep the UI in read-only or staged mode unless contract snapshots are
     backed by verifiable evidence.
2. `hyperevm-precompile`
   - Replace the mock contract reader with a verified HyperEVM precompile or
     CoreWriter-aware adapter.
   - Return `HyperCoreSnapshot` using the exact units expected by
     `CovenantPolicy`: USDC `1e6`, basis points, signed daily PnL, and Unix
     seconds.
   - Add tests for missing markets, stale observations, future timestamps,
     leverage breach, exposure breach, buffer breach, and daily-loss breach.

## Promotion Gate

Do not change `hyperCoreReaderConfig.activeMode` away from `mock-adapter` until
all of the following are complete:

- The production adapter is deployed or the off-chain reader has signed,
  reproducible evidence.
- `MeritLineCreditVault.setReader` has been tested against the promoted reader.
- Browser smoke proves the UI no longer labels the path as mock-only.
- `STATUS.md` records deployed addresses, transaction hashes, and the exact
  verification commands.
