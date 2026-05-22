# Janus Parameter Sweeps

The first sweep command runs deterministic momentum-breakout variants in
parallel over a normalized JSONL input.

```sh
cargo run -p janus -- sweep \
  --input data/cache/btcusdt-1m.jsonl \
  --output-dir artifacts/janus/sweeps/momentum \
  --variants 64 \
  --threads 8
```

The command writes:

```text
sweep_results.json
```

Parallelism is safe here because each variant owns an independent strategy and
portfolio and borrows the immutable input events. Shared multi-symbol portfolio
runs remain single ordered event streams; independent per-symbol runs are the
parallel alternative for broad scans.
