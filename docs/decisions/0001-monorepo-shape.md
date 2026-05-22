# 0001. Initial Monorepo Shape

## Context

The repo needs to support trading systems, HFT experiments, backtesting, and ML
research without becoming disorganized as new projects are added.

## Decision

Use a domain-oriented monorepo:

- Rust workspace at the root for performance-critical engines.
- `engines/janus` as the first Rust engine.
- Separate top-level folders for experiments, ML, data contracts, strategies,
  infrastructure, docs, and tools.

## Tradeoffs

This keeps boundaries obvious but adds a small amount of folder overhead before
all areas are populated.

## Follow-up Work

- Add benchmark harnesses for Janus once hot loops stabilize.
- Define data schema conventions under `data/`.
- Decide whether Python tooling should use `uv`, `pixi`, or another manager.

