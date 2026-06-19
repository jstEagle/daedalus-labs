# Liquidation Insurance Mutual Product Plan

## Brand

Name: MarginShield

Feel:
- Parametric insurance for high-risk traders.
- Protective, mechanical, and premium-priced.
- The interface should show exact trigger rules before any policy purchase.
- Stress states should be obvious and sober.

Typography:
- Interface: Inter, `ui-sans-serif`, system fallback.
- Display: Space Grotesk for policy names and marketing headlines.
- Scale: 12 labels, 14 body, 16 controls, 20 sections, 30 page, 40 hero.
- Weights: 500 body, 600 headings/buttons, 750 policy payout values.
- Line heights: 1.25 headings, 1.45 body, 1.0 numeric policy terms.

Colour system:
- Primary: `#143D59` shield blue.
- Accent: `#35C2A1` protected green.
- Secondary: `#F26A4B` liquidation coral.
- Background: `#F5F8FA`; surface `#FFFFFF`; policy `#EAF3F7`.
- Text: `#17212B`; muted `#637381`; border `#D4DEE6`.
- Success `#0E9F6E`; warning `#B7791F`; danger `#D92D20`; info `#2563EB`.

Logo:
- Shield with a margin-ratio diagonal line.
- Icon must not look like generic cybersecurity; include a small liquidation
  threshold marker.

UI style:
- Policy quote workflow with exact trigger previews.
- 4px controls, 6px policy cards, 8px modals.
- Use stress bands and payout ladders; no decorative insurance mascots.
- Claims state should have an audit trail timeline.

Tone:
- Contractual and exact.
- Use: "Covered trigger", "Payout cap", "Premium due", "Policy expired".
- Avoid: "safe leverage", "never liquidated", "guaranteed recovery".
- Error sample: "Position is too close to liquidation for this policy."

## Implementation Plan

Product scope:
- HyperEVM parametric policy marketplace for liquidation events.
- EVM wallet connection.
- Solidity policy, risk-pool, premium, and claims contracts.
- HyperCore state-reader adapter for objective trigger verification.

Suggested stack:
- Next.js app.
- Foundry contracts under `contracts/`.
- Viem/wagmi wallet integration.
- Unit/integration tests for policy lifecycle, pool accounting, claims.

Core milestones:
1. Scaffold policy builder, LP pool dashboard, claims page.
2. Implement policy purchase, premium collection, and risk-pool accounting.
3. Implement mock trigger oracle and adapter interface for HyperCore reads.
4. Implement payout and expiry flows.
5. Add tests for correlated claims, insufficient pool, expiry, and trigger.
6. Deploy to HyperEVM testnet and record addresses in `STATUS.md`.

Testnet target:
- Hyperliquid testnet HyperEVM.
- Funding and official RPC details documented in `STATUS.md`.
