# Confidential RWA Credit Vault

Research date: 2026-06-19

## One-line idea

A Solana private-credit marketplace where invoices, receivables, and short-term
loans are tokenized with confidential balances, transfer hooks, permissioned
holders, and auditor access.

## Launch chain

Solana.

## Motivation

Real-world private credit wants programmable settlement, but public ledgers make
position sizes, lender concentration, borrower flows, and repayment timing too
visible. Solana Token Extensions make it possible to design tokens with
confidential transfers, transfer fees, transfer hooks, default account states,
metadata, permanent delegates, and pausable controls.

That creates room for a product between TradFi private credit and fully public
DeFi: private enough for institutions, still programmable enough for onchain
liquidity and settlement.

## Why it could be revolutionary

Most RWA lending either compromises on privacy or hides too much offchain. This
product would expose the economic state that markets need while keeping
individual flows confidential:

- pool-level assets, liabilities, defaults, and yield are public;
- individual lender balances and transfer amounts can be confidential;
- issuer, auditor, and compliance agents have explicit read/control roles;
- secondary transfers can run through token hooks rather than legal paperwork.

## Product surface

- Borrower portal for uploading invoices, receivables, shipment records, or
  revenue-share agreements.
- Underwriter dashboard that prices each asset and packages it into a vault.
- Senior/junior tranche tokens with confidential balances.
- Transfer-hook compliance that checks holder eligibility, jurisdiction, lockup,
  and concentration caps before movement.
- Auditor view with decryptable reporting keys and pool-level proof reports.
- Automated repayment waterfall from borrower stablecoin payments.

## Implementation sketch

1. Create Token-2022 tranche mints with confidential transfer support and
   metadata describing pool terms.
2. Use transfer hooks to require an allowlisted investor credential account
   before tranche tokens can move.
3. Use default frozen account state for new token accounts until KYC or issuer
   approval is complete.
4. Keep loan documents offchain in a document vault; store hashes, maturity,
   debtor class, jurisdiction, principal, discount, and status onchain.
5. Route repayments into an escrow program that allocates principal, interest,
   fees, junior losses, and senior distributions.
6. Publish pool-level attestations and auditor-signed health reports.

## Core technical components

- Token Extensions: confidential transfer, metadata pointer, transfer hook,
  default account state, permanent delegate, pausable mint, transfer fees.
- Solana escrow and waterfall program.
- Offchain document custody with onchain hashes and audit attestations.
- Investor credential registry.
- Risk engine for concentration, maturity ladders, expected loss, and covenant
  status.

## Monetization

- Origination fees from borrowers.
- Management/performance fees from vaults.
- Secondary-market transfer fees.
- Premium issuer analytics and auditor tooling.

## Major risks

- Regulatory perimeter is serious: securities, lending, KYC/AML, and privacy
  obligations must be designed first, not patched later.
- Confidential transfer UX and wallet/tooling support may lag standard SPL
  tokens.
- The offchain document and enforcement layer is the actual credit risk.

## MVP

Start with a closed beta for one asset type such as short-duration trade
receivables. Use permissioned investors, one senior tranche, one reserve/junior
capital bucket, and monthly pool reporting. Make the public artifact a
transparent pool dashboard, not a consumer lending app.

## Research notes

- Token Extensions add optional mint/account functionality to Token-2022 mints.
- Confidential transfers hide transfer amounts and balances while addresses
  remain public.
- Transfer hooks let token transfers call a custom program, which can enforce
  eligibility, fees, or other movement rules.

## Sources

- https://solana.com/docs/tokens/extensions
- https://solana.com/docs/tokens/extensions/confidential-transfer
- https://solana.com/solutions/token-extensions
