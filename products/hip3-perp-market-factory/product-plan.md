# HIP-3 Perp Market Factory Product Plan

## Brand

Name: ForgePerps

Feel:
- Industrial market infrastructure.
- Launchpad, risk console, and builder dashboard in one.
- Strong enough for exchange operators, not a meme launch form.
- The brand should imply precision, heat, and controlled issuance.

Typography:
- Interface: Inter, `ui-sans-serif`, system fallback.
- Display: Archivo for public headings and market names.
- Scale: 12 meta, 14 body, 16 controls, 21 section, 30 page, 42 hero.
- Weights: 500 body, 600 headings, 800 launch metrics.
- Line heights: 1.2 headings, 1.45 body, 1.05 market numbers.

Colour system:
- Primary: `#B63A1B` forge red.
- Accent: `#2DD4BF` liquidity cyan.
- Secondary: `#F2B84B` auction gold.
- Background: `#F7F5F2`; surface `#FFFFFF`; metal `#ECE7DF`.
- Text: `#1D1B18`; muted `#6B665F`; border `#D8D0C5`.
- Success `#15803D`; warning `#B7791F`; danger `#C2410C`; info `#2563EB`.

Logo:
- Wordmark with an anvil/orderbook glyph.
- Icon: three horizontal orderbook bars entering a forge aperture.
- Small mark must distinguish from generic flame icons.

UI style:
- Technical builder dashboard with launch checklist.
- 4px controls, 6px panels, 8px dialogs.
- Parameter diff views are central: before/after OI caps, fee scales, margin.
- Use badges for auction, live, halted, growth mode, and risk review.

Tone:
- Builder-grade and precise.
- Use: "Deploy DEX", "Set OI cap", "Review oracle", "Halt market".
- Avoid: "instant perps", "riskless launch", "guaranteed liquidity".
- Error sample: "Oracle source missing. Market cannot enter review."

## Implementation Plan

Product scope:
- HyperEVM web app for configuring HIP-3-style perp DEX launches.
- EVM wallet connection.
- Solidity contracts for factory registry, market proposal governance, fee
  routing, and launch checklist state.
- Hyperliquid testnet integration adapters for precompile reads/CoreWriter
  encoding where available.

Suggested stack:
- Next.js app.
- Foundry contracts under `contracts/`.
- Viem/wagmi wallet stack.
- Integration tests with Anvil plus HyperEVM testnet deployment scripts.

Core milestones:
1. Scaffold builder dashboard and EVM wallet connection.
2. Implement Solidity registry, proposal, fee split, and launch-check contracts.
3. Add Hyperliquid testnet RPC config in a config file.
4. Implement precompile/CoreWriter adapter interfaces with tests.
5. Add deployment scripts and smoke tests against HyperEVM testnet RPC.
6. Record deployed addresses in `STATUS.md`.

Testnet target:
- Hyperliquid testnet HyperEVM.
- Faucet/testnet funding path must be documented in `STATUS.md`; use official
  docs and CLI/API where available.
