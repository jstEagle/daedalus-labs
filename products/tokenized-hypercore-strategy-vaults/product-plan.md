# Tokenized HyperCore Strategy Vaults Product Plan

## Brand

Name: StrataCore

Feel:
- Institutional vault infrastructure.
- Layered, transparent, and control-oriented.
- A product for allocators who care about constraints before returns.
- The interface should make permissions and exposure impossible to miss.

Typography:
- Interface: Inter, `ui-sans-serif`, system fallback.
- Display: Newsreader for public long-form pages only.
- Scale: 12 meta, 14 body/table, 16 controls, 22 section, 30 page, 40 hero.
- Weights: 500 body, 600 headings, 700 NAV and drawdown.
- Line heights: 1.25 headings, 1.45 body, 1.0 tabular values.

Colour system:
- Primary: `#243B6B` allocator blue.
- Accent: `#16A085` constraint green.
- Secondary: `#8E5CF7` strategy violet.
- Background: `#F6F7FA`; surface `#FFFFFF`; inset `#EEF1F6`.
- Text: `#172033`; muted `#667085`; border `#D7DDE8`.
- Success `#0F8A5F`; warning `#B7791F`; danger `#D92D20`; info `#2563EB`.

Logo:
- Layered vault/share glyph with three horizontal strata.
- Wordmark should be calm, not aggressive.
- Icon works in token lists as a stacked-square mark.

UI style:
- Allocator dashboard: tables, constraints, vault facts, and manager actions.
- 4px inputs, 6px panels, 8px modals.
- Hard constraints are shown as persistent guardrail chips.
- Use low elevation; serious financial app with clear separation.

Tone:
- Plain, fiduciary, and specific.
- Use: "Deposit", "Withdraw", "Constraint breached", "Manager action".
- Avoid: "autopilot alpha", "set and forget", "safe strategy".
- Error sample: "Order exceeds vault leverage limit."

## Implementation Plan

Product scope:
- HyperEVM vault marketplace prototype.
- EVM wallet connection.
- Solidity ERC-4626-like strategy vault contracts with manager constraints,
  deposits, withdrawals, fees, and guardrails.
- HyperCore precompile/CoreWriter adapters for future live trading integration.

Suggested stack:
- Next.js app.
- Foundry contracts under `contracts/`.
- Viem/wagmi wallet connection.
- Anvil tests plus HyperEVM testnet deployment scripts.

Core milestones:
1. Scaffold vault dashboard, deposit flow, manager console, and wallet connect.
2. Implement ERC-4626-style vault, fee module, and constraint module.
3. Implement manager action queue and emergency pause/close controls.
4. Add HyperCore state-reader adapter interfaces.
5. Add unit/integration tests for accounting, constraints, fees, and pause.
6. Deploy to HyperEVM testnet and record addresses in `STATUS.md`.

Testnet target:
- Hyperliquid testnet HyperEVM.
- Funding/deployment instructions documented from official docs in `STATUS.md`.
