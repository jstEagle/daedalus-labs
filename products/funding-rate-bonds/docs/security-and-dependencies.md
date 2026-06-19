# Security And Dependency Status

## Dependency Status

Run from `products/funding-rate-bonds`:

```sh
npm audit --omit=dev
```

Record the exact result in `STATUS.md` after every dependency change. Critical
or high findings must be fixed or explicitly waived before public launch.

## Smart Contract Risks

- `CurveCarryNoteIssuer` is unaudited and must not be used with real collateral.
- Fixed redemptions require the funding pool to cover coupon plus reserve floor.
- Floating residual redemption is subordinated to all fixed-note redemption.
- The deployer currently owns series activation and adapter replacement paths.
  Move ownership to a multisig before mainnet or real-collateral testing.
- Timestamp-based maturity checks are acceptable for testnet MVP coverage but
  should be reviewed before audited mainnet contracts.

## Oracle And Adapter Risks

- Mock funding snapshots are not production data.
- The production-facing adapter uses an authorized reporter until the final
  HyperCore funding/basis read path is implemented.
- Stale or malicious snapshots can misstate reserve and residual expectations.
- Direct HyperEVM precompile reads must validate market IDs because invalid
  inputs can consume gas in the precompile frame.

## Wallet And UX Risks

- Users must approve mock USDC before issuing notes.
- Wrong-chain and undeployed states are intentionally disabled.
- Browser wallet-flow automation is still blocked until a test wallet is
  available in the smoke-test environment.

## Regulatory Risk

Funding-rate notes can resemble fixed-income or derivative exposure. Do not
market CurveCarry as risk-free yield, guaranteed income, or a deposit product.
