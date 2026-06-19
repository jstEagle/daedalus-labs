# Restaked Risk Oracle NCN Product Plan

## Brand

Name: SentryNet

Feel:
- Security operations center for DeFi.
- Alerting, consensus, and evidence are the visual language.
- Serious and technical, with readable risk hierarchy.
- Risk scores must look actionable, not ornamental.

Typography:
- Interface: Inter, `ui-sans-serif`, system fallback.
- Display: Spline Sans Mono for feed names and risk IDs.
- Scale: 11 table microcopy, 13 labels, 15 body, 19 section, 28 page, 36 hero.
- Weights: 500 body, 600 headings, 700 risk scores.
- Line heights: 1.2 headings, 1.4 body, 1.0 metrics.

Colour system:
- Primary: `#0E3B43` sentinel green-black.
- Accent: `#35D0BA` signal cyan.
- Secondary: `#F59E0B` alert amber.
- Background: `#F4F7F7`; surface `#FFFFFF`; console `#0B1719`.
- Text: `#102023`; muted `#607177`; border `#CBD9D9`.
- Success `#0E9F6E`; warning `#D97706`; danger `#DC2626`; info `#0284C7`.

Logo:
- Shield/radar hybrid symbol with three signal ticks.
- Wordmark uses compact sans; icon works in alert badges at 16px.

UI style:
- Dense risk-console layout.
- 4px controls, 6px panels, 8px command modals.
- Use status strips, sparklines, and severity badges.
- Dark console panels only for live feed logs, not full-page decoration.

Tone:
- Precise, calm, incident-ready.
- Use: "Report stale", "Consensus reached", "Risk threshold breached".
- Avoid: "safe", "secure forever", "AI risk shield".
- Error sample: "Feed quorum not met. Policy action is paused."

## Implementation Plan

Product scope:
- Solana web app and prototype risk-feed program for DeFi health reports.
- Wallet connection and operator/admin views.
- NCN integration plan, with prototype consensus registry if full Jito NCN setup
  is not immediately available on devnet.
- Integration tests for report submission, quorum, stale feed, and consumer
  policy reads.

Suggested stack:
- Next.js app.
- Anchor programs under `contracts/`: risk feed registry, report quorum, policy
  consumer mock.
- Worker scripts for oracle/operator simulation.
- Config file for feed definitions, quorum, stale threshold, and devnet IDs.

Core milestones:
1. Build risk terminal UI and feed detail pages.
2. Implement report registry and quorum logic.
3. Implement mock protocol consumer that reads risk state.
4. Add operator simulator and tests for consensus/staleness.
5. Document Jito NCN production migration.
6. Deploy devnet programs and record addresses in `STATUS.md`.

Testnet target:
- Solana devnet.
- Use `solana airdrop`.
- If Jito NCN devnet integration blocks, ship a devnet consensus prototype and
  document exact migration steps.
