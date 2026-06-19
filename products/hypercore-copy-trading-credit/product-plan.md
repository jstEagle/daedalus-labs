# HyperCore Copy-Trading Credit Product Plan

## Brand

Name: MeritLine

Feel:
- Credit underwriting for traders.
- Merit, limits, covenants, and live behavior are the core visuals.
- More prime brokerage than social copy trading.
- The product should make capital allocation feel deliberate.

Typography:
- Interface: IBM Plex Sans, `ui-sans-serif`, system fallback.
- Display: IBM Plex Mono for trader IDs, covenants, and risk bands.
- Scale: 12 metadata, 14 body, 16 forms, 20 cards, 28 page, 38 hero.
- Weights: 500 body, 600 headings, 700 credit line numbers.
- Line heights: 1.25 headings, 1.45 body, 1.0 metrics.

Colour system:
- Primary: `#234E52` credit teal.
- Accent: `#D6A73A` merit gold.
- Secondary: `#5B6CFF` allocation blue.
- Background: `#F7F8F5`; surface `#FFFFFF`; score `#EEF4F2`.
- Text: `#1D2528`; muted `#68767A`; border `#D8E0DE`.
- Success `#16875A`; warning `#B7791F`; danger `#C2410C`; info `#2563EB`.

Logo:
- Wordmark plus line-of-credit gauge mark.
- Icon: ascending line constrained inside two vertical covenant rails.
- Must remain legible as a 24px vault badge.

UI style:
- Dense underwriting dashboard.
- 4px controls, 6px panels, 8px dialogs.
- Trader cards emphasize drawdown, capacity, covenants, and live breach state.
- Avoid social vanity metrics unless tied to allocation decisions.

Tone:
- Analytical and accountable.
- Use: "Approve line", "Reduce capacity", "Covenant breached".
- Avoid: "follow guru", "copy genius", "guaranteed edge".
- Error sample: "Requested allocation exceeds approved credit line."

## Implementation Plan

Product scope:
- HyperEVM app for trader credit lines and copy-strategy vaults.
- EVM wallet connection.
- Solidity vault/credit-line/covenant contracts.
- Mock HyperCore performance and position readers with adapter path to
  precompiles.

Suggested stack:
- Next.js app.
- Foundry contracts under `contracts/`.
- Viem/wagmi for wallet and contract calls.
- Integration tests for credit lines, covenants, allocation, revocation.

Core milestones:
1. Scaffold underwriter dashboard, trader profile, depositor flow.
2. Implement credit vault, trader registry, covenant module, fee split.
3. Implement performance attestation adapter and mock precompile reader.
4. Add breach handling and credit-line revocation.
5. Add unit/integration tests and Playwright smoke test.
6. Deploy contracts to HyperEVM testnet and document addresses in `STATUS.md`.

Testnet target:
- Hyperliquid testnet HyperEVM.
- Testnet funding and RPC setup documented in `STATUS.md`.
