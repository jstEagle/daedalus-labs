# AGENTS.md

This file is the operating guide for agents and humans working in this repo.

## Mission

Build a serious trading research and systems monorepo without letting it become
a pile of notebooks, one-off scripts, and unclear assumptions.

The repo should support:

- high-performance backtesting and simulation
- HFT and market microstructure experiments
- ML research and model evaluation
- strategy prototyping
- production-adjacent trading infrastructure
- clear documentation for future decisions

## Default Workflow

1. Read the relevant package docs and source before changing behavior.
2. Keep changes scoped to one subsystem unless the task explicitly spans more.
3. Add or update tests for behavior changes.
4. Run the narrowest useful verification command, then broader workspace checks
   when the change affects shared contracts.
5. Document new assumptions in `docs/` when they influence future design.

## Repository Rules

- Never commit secrets, broker credentials, exchange API keys, private datasets,
  model weights, or raw market data.
- Do not mix disposable experiments into reusable libraries.
- Prefer deterministic tests and fixtures over live external calls.
- Treat accounting, fills, timestamps, and ordering as correctness-critical.
- For performance work, include a benchmark or a clear measurement plan.
- Keep public interfaces boring, explicit, and hard to misuse.

## Rust Conventions

- Rust crates live under `engines/` when they are execution-critical engines.
- Run `cargo fmt --all` before finishing Rust changes.
- Run `cargo test --workspace` for workspace-level Rust changes.
- Avoid heap allocation in hot loops unless measurement justifies it.
- Prefer strong domain types for timestamps, prices, quantities, symbols, and
  order identifiers as the engine matures.

## Janus Direction

Janus is the Rust backtesting engine. Its design should optimize for:

- deterministic replay
- event-driven simulation
- predictable memory use
- explicit strategy inputs and outputs
- pluggable execution and cost models
- benchmarkable performance

Near-term Janus work should focus on correctness and clean engine boundaries
before adding broad market coverage or ML integrations.

## Suggested Documentation

Use `docs/decisions/` for durable architecture decisions. Include:

- context
- decision
- tradeoffs
- follow-up work

Use `docs/runbooks/` for repeatable operational workflows.

