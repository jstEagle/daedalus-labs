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

## Local Binance Spot Backfill

The first local Binance spot backfill uses one-minute kline archives for:

```text
ADAUSDT, AVAXUSDT, BCHUSDT, BNBUSDT, BTCUSDT, DOGEUSDT, DOTUSDT,
ETHUSDT, LINKUSDT, LTCUSDT, SOLUSDT, TRXUSDT, UNIUSDT, XLMUSDT, XRPUSDT
```

Raw ZIP archives and checksums are stored outside git under:

```text
data/raw/binance/spot/klines/1m/
```

Coverage:

- monthly archives: `2021-05` through `2026-04`
- daily archives: `2026-05-01` through `2026-05-21`
- compressed raw size: about 1.43 GiB
- uncompressed CSV size: about 5.21 GiB
- rows: 39,888,149 one-minute candles

The local catalog is generated at:

```text
data/raw/binance/spot/klines/1m/catalog.json
```

Binance spot kline archives use millisecond timestamps before 2025 and
microsecond timestamps from 2025 onward. Janus normalizes Binance kline
timestamps to milliseconds during import.
