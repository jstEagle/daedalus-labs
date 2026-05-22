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

Add debug CSV outputs when investigating accounting or execution behavior:

```sh
cargo run -p janus -- run \
  --input data/cache/btcusdt-1m.jsonl \
  --output-dir artifacts/janus/debug \
  --strategy moving_average_crossover \
  --strategy-config '{"fast": 3, "slow": 8, "quantity": 0.1}' \
  --debug-outputs
```

Summarize an existing run:

```sh
cargo run -p janus -- summarize --run-dir artifacts/janus/btcusdt-buy-hold
```
