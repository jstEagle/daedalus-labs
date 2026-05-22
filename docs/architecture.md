# Architecture

Daedalus Labs is a monorepo for trading research and systems. The intended
architecture separates reusable engines from experiments and operational code.

## Core Boundaries

- `engines/`: deterministic, tested, performance-sensitive libraries.
- `strategies/`: reusable strategy components and strategy packages.
- `experiments/`: disposable or exploratory runs with enough metadata to
  reproduce results.
- `ml/`: feature pipelines, training loops, model evaluation, and model serving
  adapters.
- `data/`: schemas, manifests, fixtures, and data contracts.
- `infra/`: deployment and orchestration.

## Janus Backtesting Model

Janus starts as an event-driven simulation engine:

1. Market data is replayed as ordered events.
2. A strategy observes each event and returns a decision.
3. An execution model converts decisions into fills.
4. A portfolio model accounts for cash, position, and equity.
5. Metrics and reports summarize the run.

The first implementation uses immediate market fills so the engine has a
working correctness baseline. Future work should make the execution model
pluggable before adding more strategy-side features.

