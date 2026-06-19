# Compressed Micro-Vaults Product Plan

## Brand

Name: PocketVault

Feel:
- Consumer-friendly but financially serious.
- Small balances should feel worth protecting.
- Bright, plain, and goal-oriented.
- The app should feel like a savings tool, not a protocol console.

Typography:
- Interface: Geist Sans, `ui-sans-serif`, system fallback.
- Display: Fraunces for goal titles and campaign pages.
- Scale: 12 metadata, 14 body, 16 controls, 20 card title, 30 page, 42 hero.
- Weights: 450 body, 600 buttons/headings, 700 savings amounts.
- Line heights: 1.25 headings, 1.45 body, 1.0 numeric balances.

Colour system:
- Primary: `#1B7F6B` vault teal.
- Accent: `#F4B740` goal yellow.
- Secondary: `#EF6F6C` warm coral.
- Background: `#FAFAF7`; surface `#FFFFFF`; soft `#EDF7F4`.
- Text: `#1F2933`; muted `#667085`; border `#D9E2DF`.
- Success `#12805C`; warning `#B76E00`; danger `#C33A32`; info `#2F6FED`.

Logo:
- Wordmark with coin-slot icon.
- Icon: rounded square safe door with one small progress tick.
- Favicon should read as a teal safe/slot, not initials.

UI style:
- Balanced consumer app density.
- 8px app cards, 6px buttons, 4px tags.
- Progress rings and goal bars are allowed; avoid decorative blobs.
- Use fixed-size goal tiles so balance changes do not shift layout.

Tone:
- Clear, encouraging, never childish.
- Use: "Add to goal", "Withdraw", "Goal receipt", "Available now".
- Avoid: "moon", "passive income", "free yield".
- Error sample: "This goal has pending settlement. Try again after the batch closes."

## Implementation Plan

Product scope:
- Solana web app for creating small goal vaults and receiving cNFT-style goal
  receipts.
- Wallet connection with devnet support.
- Anchor prototype for pooled vault accounting and goal metadata.
- Compression integrations staged behind adapters/mocks when local tooling is
  unavailable, with clear paths for ZK Compression/Bubblegum.

Suggested stack:
- Next.js product app.
- Anchor contracts under `contracts/`: vault pool, goal registry, batch
  settlement.
- TypeScript service for compressed token/cNFT adapter.
- Integration tests for goal creation, deposit, batch settlement, withdrawal.

Core milestones:
1. Scaffold goal dashboard, create-goal flow, deposit/withdraw flow.
2. Implement pooled accounting contract and goal registry.
3. Add compressed receipt adapter interface and devnet-compatible stub.
4. Add Bubblegum/ZK Compression setup scripts where tooling is available.
5. Add Playwright flow and Anchor integration tests.
6. Deploy devnet program and record addresses in `STATUS.md`.

Testnet target:
- Solana devnet.
- Use `solana airdrop`.
- Compression limitations must be explicit in `STATUS.md`.
