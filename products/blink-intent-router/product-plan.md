# Blink Intent Router Product Plan

## Brand

Name: Blink Intent Router

Feel:
- Fast, explicit, and execution-first.
- Social-native without feeling casual about money.
- Technical clarity over trading-terminal clutter.
- Every screen should make the next signature understandable.

Typography:
- Interface: Inter, `ui-sans-serif`, system fallback.
- Display: Space Grotesk for landing headings and intent titles.
- Scale: 12 metadata, 14 body, 16 default UI, 20 section, 28 page, 40 hero.
- Weights: 500 for controls, 600 for headings, 700 for hero numbers.
- Line heights: 1.2 headings, 1.45 body, 1.0 for numeric quote cells.

Colour system:
- Primary: `#2457FF` execution blue.
- Accent: `#00C2A8` confirmed mint.
- Secondary: `#FFB020` quote amber.
- Background: `#F7F8FB`; surface `#FFFFFF`; raised `#EEF2FF`.
- Text: `#111827`; muted `#64748B`; border `#D8DEE9`.
- Success `#0E9F6E`; warning `#B7791F`; danger `#D92D20`; info `#2563EB`.

Logo:
- Wordmark plus compact linked-arrow symbol.
- Symbol: two offset chevrons converging into a dot, readable at 16px.
- Full-color mark uses blue symbol and black wordmark; reversed version uses
  white wordmark and mint dot.

UI style:
- Dense but calm trading workflow.
- 4px radius for small controls, 6px panels, 8px modals.
- Borders first, shadows only for popovers and wallet signature sheets.
- Tables use tabular numbers, sticky quote headers, and explicit disabled states.
- Motion is short: 120ms hover, 180ms route update, 240ms signature sheet.

Tone:
- Direct and verifiable.
- Use: "Preview route", "Quote expired", "Sign intent", "Best fill".
- Avoid: "magic", "frictionless", "guaranteed".
- Error sample: "Quote expired. Refresh before signing."

## Implementation Plan

Product scope:
- Web app for creating and executing Solana DeFi intents through Actions/Blinks.
- Wallet connection with Solana wallet adapter.
- Actions server with `GET`, `POST`, `OPTIONS`, and `actions.json`.
- Anchor settlement/referral program for creator fees and route commitments.
- Integration tests for action response shape, transaction construction, and
  settlement/referral accounting.

Suggested stack:
- Next.js app inside this directory.
- Anchor/Solana program under `contracts/`.
- TypeScript SDK under `src/lib/`.
- Vitest for API/unit tests; Anchor tests for program tests.

Core milestones:
1. Scaffold app, wallet provider, landing/workspace, and intent builder.
2. Implement Actions API routes and Blink metadata.
3. Implement settlement program with route commitment, fee recipient, creator
   split, expiry, and admin config stored in a config file.
4. Add mocked solver engine, then pluggable router adapters.
5. Add devnet deployment scripts and publish program id to config.
6. Add integration tests and Playwright smoke flow.

Testnet target:
- Solana devnet.
- Use `solana airdrop` for payer funding.
- Deployment evidence goes in `STATUS.md`.
