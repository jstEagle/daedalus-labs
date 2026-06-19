# Production HyperCore Funding Adapter Path

CurveCarry currently deploys with `MockHyperCoreFundingAdapter` on testnet so the
issuer/vault flow can be exercised before a funded deployer and final
HyperCore-reader ABI are available.

The production path is:

1. Use HyperEVM read precompiles for live HyperCore state where the data is
   available directly onchain.
2. Use CoreWriter only for authorized HyperCore actions such as position or
   treasury rebalancing, not for the user approval/issuance transaction.
3. Publish funding, basis, and position snapshots through
   `HyperCoreFundingAdapter` with an authorized reporter until a direct
   funding-rate precompile ABI is finalized.
4. Keep `BasisVault` pointed at the adapter interface so the vault can move from
   mock snapshots to production snapshots without changing vault accounting.

The adapter rejects unauthorized reporters and stale snapshots. `maxStaleness`
must be set to a launch-policy value before public testnet use.

Hyperliquid's developer docs state that HyperEVM read precompiles expose
HyperCore state from addresses beginning at
`0x0000000000000000000000000000000000000800`, and that the CoreWriter system
contract is at `0x3333333333333333333333333333333333333333`. The current docs
also warn invalid precompile inputs can consume all gas in the precompile call
frame, so direct precompile reads must be wrapped with explicit market
validation before replacing the reporter path.

## Launch Blockers For Full Production Adapter

- Confirm the exact HyperCore funding-rate, basis, and position read ABI for the
  target ETH-PERP market.
- Decide whether the reporter is a keeper, multisig-operated service, or
  direct precompile reader contract.
- Add tests for invalid market IDs, stale reads, negative funding, and adapter
  replacement through `BasisVault.setFundingAdapter`.
- Record the final adapter address in `config/deployments.testnet.json`.
