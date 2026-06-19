# Real-Time Volatility AMM Product Plan

## Brand

Name: Volta

Feel:
- High-performance derivatives desk.
- Sharp, measured, and mathematical.
- Volatility should feel alive but not chaotic.
- Screens prioritize Greeks, margin, and quote freshness.

Typography:
- Interface: Neue Haas Grotesk-style stack using `Inter`, `Arial`, sans-serif.
- Display: JetBrains Mono for vol surface labels and option symbols.
- Scale: 11 quote cells, 13 metadata, 15 body, 18 controls, 26 page, 38 hero.
- Weights: 500 body, 600 headings, 700 strikes and IV.
- Line heights: 1.15 tables, 1.35 body, 1.0 numbers.

Colour system:
- Primary: `#5B3FFF` volatility violet.
- Accent: `#00A88F` hedge green.
- Secondary: `#FF5C35` stress orange.
- Background: `#F8F8FC`; surface `#FFFFFF`; chart `#11131A`.
- Text: `#15151D`; muted `#697386`; border `#DADDEC`.
- Success `#078B66`; warning `#B76E00`; danger `#D92D20`; info `#3B82F6`.

Logo:
- Wordmark with sine-wave V symbol.
- Icon: angular wave inside a square strike grid.
- Must work in monochrome for exchange/integration listings.

UI style:
- Compact professional trading interface.
- 3px table cells, 5px controls, 8px modals.
- Charts use restrained color overlays and clear legends.
- Quote freshness has a persistent visible timer and disabled stale states.

Tone:
- Quantitative and controlled.
- Use: "Quote valid", "Hedge delta", "Settle option", "IV surface".
- Avoid: "lottery", "moonshot", "free protection".
- Error sample: "Oracle confidence exceeded limit. Trading is paused."

## Implementation Plan

Product scope:
- Solana options/volatility AMM prototype with wallet connection.
- Anchor contracts for fully collateralized option vault, quote validation,
  trade settlement, and expiry settlement.
- Pyth-style oracle adapter with mocked devnet feed for integration tests.
- Web UI for option chain, LP vault, trade preview, and settlement.

Suggested stack:
- Next.js app.
- Anchor contracts under `contracts/`: option mint/series registry, vault,
  quote guard, settlement.
- TypeScript pricing library and oracle adapter.
- Integration tests for collateral, trade, expiry, and stale oracle rejection.

Core milestones:
1. Scaffold option chain UI and wallet connection.
2. Implement fully collateralized weekly call/put contract.
3. Implement quote validity and oracle confidence checks.
4. Add LP vault deposit/withdraw and exposure dashboard.
5. Add local validator tests and devnet deploy scripts.
6. Record devnet addresses and test evidence in `STATUS.md`.

Testnet target:
- Solana devnet.
- Use `solana airdrop`.
- Pyth Pro/Lazer production integration remains a config-backed adapter after
  the devnet prototype works.
