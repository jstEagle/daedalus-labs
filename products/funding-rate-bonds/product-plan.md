# Funding Rate Bonds Product Plan

## Brand

Name: CurveCarry

Feel:
- Native crypto rates market.
- Yield-curve clarity with derivatives-grade risk disclosure.
- Precise, quiet, and income-oriented.
- The user should always see fixed, floating, maturity, and basis risk.

Typography:
- Interface: Inter, `ui-sans-serif`, system fallback.
- Display: Source Serif 4 for public research pages.
- Scale: 12 metadata, 14 body/table, 16 controls, 22 sections, 32 page, 44 hero.
- Weights: 500 body, 600 headings, 700 coupon/rate figures.
- Line heights: 1.25 headings, 1.45 body, 1.0 rate tables.

Colour system:
- Primary: `#314D2B` carry green.
- Accent: `#4F8BFF` curve blue.
- Secondary: `#D49A2A` coupon gold.
- Background: `#F7F8F3`; surface `#FFFFFF`; note `#EEF3EA`.
- Text: `#1F271E`; muted `#697466`; border `#D9E1D2`.
- Success `#15803D`; warning `#B7791F`; danger `#C2410C`; info `#2563EB`.

Logo:
- Yield curve line crossing a bond ticket.
- Wordmark should feel like a rates terminal, not a savings app.
- Icon works as a small token-list symbol for fixed/floating notes.

UI style:
- Rates dashboard with maturity ladder, tranche table, and risk facts.
- 4px controls, 6px panels, 8px issuance dialogs.
- Charts are sparse: curve, maturity bars, realized funding, basis spread.
- Notes use fixed-format cards so coupon labels never shift.

Tone:
- Clear, analytical, never yield-hype.
- Use: "Issue note", "Maturity", "Fixed coupon", "Floating residual".
- Avoid: "risk-free yield", "guaranteed income", "cash machine".
- Error sample: "Vault reserve is below issuance threshold."

## Implementation Plan

Product scope:
- HyperEVM app for funding-rate note issuance.
- EVM wallet connection.
- Solidity ERC-4626-style basis vault plus fixed/floating note contracts.
- Mock funding oracle and adapter path to HyperCore funding/position reads.

Suggested stack:
- Next.js app.
- Foundry contracts under `contracts/`.
- Viem/wagmi wallet integration.
- Integration tests for note issuance, coupon accrual, maturity redemption,
  reserve shortfall, and floating residual.

Core milestones:
1. Scaffold rates dashboard, issue-note flow, and note portfolio.
2. Implement basis vault, tranche/note contracts, and distribution logic.
3. Implement funding accrual mock and HyperCore adapter interface.
4. Add maturity/redemption flows and reserve checks.
5. Add Foundry tests and Playwright smoke test.
6. Deploy to HyperEVM testnet and record addresses in `STATUS.md`.

Testnet target:
- Hyperliquid testnet HyperEVM.
- Funding and deployment evidence captured in `STATUS.md`.
