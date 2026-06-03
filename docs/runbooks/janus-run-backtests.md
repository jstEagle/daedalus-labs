# Janus Backtest Runs

Run a compiled strategy against normalized JSONL data:

```sh
cargo run -p janus -- run \
  --input data/cache/btcusdt-1m.jsonl \
  --output-dir artifacts/janus/btcusdt-buy-hold \
  --strategy buy_and_hold \
  --strategy-config '{"quantity": 1.0}'
```

Shared portfolio mode preserves one deterministic cross-symbol event stream.
Use it when symbols share cash, exposure, or strategy state:

```sh
cargo run -p janus -- run \
  --input data/cache/multi-symbol.jsonl \
  --output-dir artifacts/janus/shared-ma \
  --strategy moving_average_crossover \
  --strategy-config '{"fast": 3, "slow": 8, "quantity": 0.1}' \
  --run-mode shared-portfolio
```

Independent per-symbol mode groups events by instrument and runs each symbol on
the Rayon worker pool with its own strategy and portfolio:

```sh
cargo run -p janus -- run \
  --input data/cache/multi-symbol.jsonl \
  --output-dir artifacts/janus/independent-ma \
  --strategy moving_average_crossover \
  --strategy-config '{"fast": 3, "slow": 8, "quantity": 0.1}' \
  --run-mode independent-per-symbol \
  --threads 8
```

Core artifacts:

- `run_summary.json`
- `metrics.json`
- `progress.jsonl`
- `equity_curve.csv`
- `visual_report.html`

Open `visual_report.html` in a browser to inspect the run interactively. The
report includes equity, drawdown, cash, and exposure chart modes, hover
inspection, drag-to-zoom, summary metrics, open positions, and independent
symbol run breakdowns.

Add debug CSV outputs when investigating accounting or execution behavior:

```sh
cargo run -p janus -- run \
  --input data/cache/btcusdt-1m.jsonl \
  --output-dir artifacts/janus/debug \
  --strategy moving_average_crossover \
  --strategy-config '{"fast": 3, "slow": 8, "quantity": 0.1}' \
  --debug-outputs
```

The CLI records progress every 10,000 events by default. Use
`--telemetry-interval-events` to increase detail or reduce artifact size:

```sh
cargo run -p janus -- run \
  --input data/cache/multi-symbol.jsonl \
  --output-dir artifacts/janus/sparse-progress \
  --strategy volume_breakout \
  --strategy-config '{"lookback": 20, "volume_multiplier": 2.0, "quantity": 0.01}' \
  --telemetry-interval-events 50000
```

Summarize an existing run:

```sh
cargo run -p janus -- summarize --run-dir artifacts/janus/btcusdt-buy-hold
```

The local service renders the same visual report for API-triggered runs:

```sh
cargo run -p janus -- serve --bind 127.0.0.1:7878
```

After posting a run to `POST /runs`, open:

```text
http://127.0.0.1:7878/runs/{run_id}/report
```
