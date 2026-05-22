# Janus Data Import

Janus keeps raw market data out of git. Put downloaded exchange archives under
`data/raw/` or another ignored local path, then normalize into `data/cache/`.

## Binance Kline CSV

```sh
cargo run -p janus -- import \
  --input data/raw/BTCUSDT-1m-sample.csv \
  --output data/cache/btcusdt-1m.jsonl \
  --format csv \
  --source-format binance-kline \
  --exchange binance \
  --symbol BTCUSDT \
  --market-type spot \
  --timeframe one-minute
```

The importer accepts Binance-style kline CSV rows with at least:

```text
open_time,open,high,low,close,volume
```

It also accepts Binance ZIP archives containing CSV files:

```sh
cargo run -p janus -- import \
  --input data/raw/BTCUSDT-1m-2026-01.zip \
  --output data/cache/btcusdt-1m-2026-01.jsonl \
  --format zip \
  --exchange binance \
  --symbol BTCUSDT
```

Use `--strict` when a run should fail on flagged quality issues instead of
continuing in forgiving mode.
