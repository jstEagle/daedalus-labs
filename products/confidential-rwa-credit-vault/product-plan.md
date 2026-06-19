# Confidential RWA Credit Vault Product Plan

## Brand

Name: VeilCredit

Feel:
- Institutional, private, and accountable.
- More credit desk than crypto casino.
- Privacy is shown through controlled disclosure, not secrecy.
- Dashboards should make pool health inspectable at a glance.

Typography:
- Interface: IBM Plex Sans, `ui-sans-serif`, system fallback.
- Display: IBM Plex Serif for public trust pages only.
- Scale: 12 labels, 14 table/body, 16 forms, 22 section, 32 page, 44 hero.
- Weights: 450 body, 600 headings, 700 tranche labels.
- Line heights: 1.25 headings, 1.5 body, 1.15 dense financial data.

Colour system:
- Primary: `#17324D` trust navy.
- Accent: `#2DAA7D` reserve green.
- Secondary: `#C9A44C` note gold.
- Background: `#F5F3EF`; surface `#FFFFFF`; inset `#EBE7DE`.
- Text: `#17202A`; muted `#65717D`; border `#D8D1C4`.
- Success `#16875A`; warning `#A16207`; danger `#C2410C`; info `#2563EB`.

Logo:
- Serif wordmark with a small ledger-seal icon.
- Icon: rectangular document with a masked center line and check notch.
- Must work as a monochrome compliance stamp at small size.

UI style:
- Balanced density with audit-grade tables.
- 4px controls, 6px cards, 8px modals.
- Minimal shadows; use ruled sections and high-contrast data bands.
- Document hashes, maturity, delinquency, and tranche seniority are always
  visible where investment actions occur.

Tone:
- Formal, exact, and non-promissory.
- Use: "Eligible investor", "Pool report", "Confidential balance".
- Avoid: "risk-free", "private alpha", "guaranteed yield".
- Error sample: "This wallet is not approved for the selected tranche."

## Implementation Plan

Product scope:
- Solana web app for permissioned private-credit vaults.
- Wallet connection and investor eligibility flow.
- Token-2022-oriented contract prototype modeling tranche mint config,
  transfer-hook policy, escrow repayments, and waterfall accounting.
- Confidential-transfer support documented and guarded behind devnet capability
  checks where CLI/program support varies.

Suggested stack:
- Next.js app with Solana wallet adapter.
- Anchor programs under `contracts/`: registry, tranche policy, repayment
  waterfall.
- Config file for non-secret pool parameters, tranche names, fees, and devnet
  addresses.
- Integration tests using local validator; devnet deployment scripts.

Core milestones:
1. Scaffold investor, issuer, and auditor dashboards.
2. Implement allowlist credential registry and tranche eligibility checks.
3. Implement repayment waterfall simulation and onchain escrow accounting.
4. Add Token-2022 mint setup scripts for devnet.
5. Add investor flow tests, waterfall tests, and transfer-policy tests.
6. Deploy devnet programs and record addresses in `STATUS.md`.

Testnet target:
- Solana devnet.
- Payer funded with `solana airdrop`.
- Deployment evidence and Token-2022 caveats go in `STATUS.md`.
