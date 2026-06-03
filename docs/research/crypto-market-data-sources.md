# Crypto Market Data Sources

Research date: 2026-05-22

## Goal

Build a free historical crypto dataset for Janus covering BTC, ETH, SOL, and
roughly the top 100 liquid coins over the last five years.

Janus is currently OHLCV-first and already imports Binance-style kline CSV and
ZIP files. The first useful dataset should therefore prioritize one-minute or
higher OHLCV candles before deeper trade or order-book data.

## Recommendation

Use Binance public archives as the primary source for the first large local
dataset.

Binance publishes public market data at `data.binance.vision` in daily and
monthly ZIP files. Its public-data repository states that all symbols are
supported, daily files are available the next day, monthly files are available
on the first Monday of the month, kline archives are derived from the exchange
kline endpoints, and checksum files are published beside each ZIP.

For Janus, start with:

- market: spot
- quote currency: USDT
- interval: `1m` for serious strategy work, optionally `1h` for fast early
  iteration
- range: rolling five years
- layout: keep raw ZIPs under `data/raw/binance/spot/monthly/klines/...`, then
  normalize into ignored cache files under `data/cache/`

This gives a clean path for BTCUSDT, ETHUSDT, SOLUSDT, and most large Binance
listed assets. It will not provide a perfect historical "top 100 by market cap"
universe because exchange listings, delistings, symbol migrations, and market
cap rankings change through time.

## Source Options

### Binance Public Data

Best fit for the first Janus dataset.

- Free bulk ZIP downloads, no API key required for archive files.
- Spot and futures archives are available.
- Supports klines, trades, and aggregate trades.
- Monthly ZIPs are easier for five-year backfills than REST pagination.
- Checksum files support reproducible ingestion.
- Native schema already matches the Janus Binance kline importer.

Important caveat: Binance spot archive timestamps changed to microseconds for
spot data from 2025-01-01 onward. Janus should explicitly normalize timestamp
units during import before mixing pre-2025 and post-2025 files.

Useful source pages:

- <https://github.com/binance/binance-public-data>
- <https://data.binance.vision/>

### CryptoDataDownload

Useful fallback for broad free CSV coverage and non-Binance exchange comparison.

CryptoDataDownload advertises free instant CSV downloads with daily, hourly,
and minute intervals, coverage across 20+ exchanges, and 1000+ cryptocurrencies.
This is attractive for filling some Binance coverage gaps or cross-checking
OHLCV, but it is less ideal as the canonical Janus source because free files are
website-oriented and may require more source-specific scraping and validation.

Useful source page:

- <https://www.cryptodatadownload.com/>

### Kraken Historical Time And Sales

Useful for trade-level validation and reconstructing candles for Kraken pairs.

Kraken publishes downloadable CSV ZIP files with all trading history for its
currency pairs and provides quarterly incremental updates. This is stronger for
tick/trade research than for quickly assembling a Binance-style top-100 USDT
spot candle universe. Kraken REST OHLC is not the right bulk backfill route.

Useful source page:

- <https://support.kraken.com/articles/360047543791-downloadable-historical-market-data-time-and-sales->

### Coinbase Exchange Candles

Useful for limited venue comparison, not as a primary bulk source.

Coinbase Exchange exposes product candles with one-minute through one-day
granularities, but a single request returns at most 300 candles and Coinbase
notes that historical rate data can be incomplete when there are no ticks. This
is acceptable for small validation pulls, but inefficient for 100 symbols over
five years.

Useful source page:

- <https://docs.cdp.coinbase.com/api-reference/exchange-api/rest-api/products/get-product-candles>

### OKX Candles

Useful secondary exchange source.

OKX exposes historical candlesticks for recent years with one-minute and higher
bars, a 300-result request limit, and public IP-based rate limits. It is a good
secondary venue, but Binance archives are simpler for the initial free bulk
backfill because OKX requires paginated API collection.

Useful source page:

- <https://www.okx.com/docs-v5/en/#order-book-trading-market-data-get-candlesticks-history>

### Bybit Market Data

Useful for derivatives and mark/index candles.

Bybit's V5 API exposes historical kline-style endpoints with page limits. It is
worth considering after spot Janus ingestion is stable, especially for
perpetuals, funding, mark price, and index price work. It is not the cleanest
first source for a spot top-100 OHLCV universe.

Useful source page:

- <https://bybit-exchange.github.io/docs/v5/market/mark-kline>

### Hyperliquid API And Archives

Useful for perpetual trading bots, live market data, funding-aware research, and
order-book simulation. It is not a drop-in replacement for Binance public kline
archives.

Hyperliquid's regular API has a simple and strong trading surface: one Info
endpoint for read-side market/account state, one signed Exchange endpoint for
orders and account actions, and a WebSocket endpoint for live market and user
streams. It also has native testnet support, API/agent wallets, subaccounts,
batch order actions, client order IDs, dead man's switch cancellation, and
funding/user-fill streams. That makes it a good venue to evaluate bot
infrastructure once Janus has a clearer live/paper boundary.

For historical data, the public API exposes `candleSnapshot`, but only the most
recent 5000 candles are available. At one-minute granularity, that is roughly
3.5 days. Hyperliquid's official historical S3 archives are more interesting
for microstructure work: L2 book snapshots, asset contexts, node fills, trades,
blocks, and L1 transactions. Those sources can support event-driven simulation,
slippage models, and fill/trade reconstruction, but they require a different
adapter from the current Binance OHLCV archive importer.

Useful source pages:

- [Hyperliquid API And Historical Data](hyperliquid-api-and-data.md)
- <https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api>
- <https://hyperliquid.gitbook.io/hyperliquid-docs/historical-data>

### CoinGecko, CoinPaprika, CoinMarketCap

Good for metadata, market-cap universe construction, and daily price sanity
checks. Not good enough as the free primary OHLCV backtest source.

- CoinGecko free/demo historical chart access is limited by plan and
  granularity; free historical range is not enough for five years of top-100
  backtesting.
- CoinPaprika's free historical OHLC endpoint is available but free OHLCV
  history is too limited for this use case.
- CoinMarketCap's free plan does not include historical data.

These APIs are still useful for building a dated universe manifest, such as
"top 100 by market cap on the first day of each month", then mapping those
assets to Binance/USDT symbols.

Useful source pages:

- <https://www.coingecko.com/learn/coingecko-api-troubleshooting-guide-and-solutions>
- <https://docs.coinpaprika.com/api-reference/coins/get-historical-ohlc>
- <https://coinmarketcap.com/api/pricing/>

## Dataset Shape

One-minute candles for 100 symbols over five years are approximately:

```text
5 years * 365.25 days * 24 hours * 60 minutes * 100 symbols
= about 263 million candles
```

That is feasible locally, but too large for ad hoc JSONL as the long-term
working format. The ingest path can produce JSONL for early tests, but the
research store should move toward partitioned Parquet:

```text
data/lake/ohlcv/source=binance/market=spot/timeframe=1m/symbol=BTCUSDT/year=2024/month=01/*.parquet
```

Suggested canonical columns:

- `source`
- `exchange`
- `market_type`
- `symbol`
- `base_asset`
- `quote_asset`
- `timeframe`
- `open_time`
- `close_time`
- `open`
- `high`
- `low`
- `close`
- `volume_base`
- `volume_quote`
- `trade_count`
- `taker_buy_base`
- `taker_buy_quote`
- `quality_flags`
- `raw_path`
- `raw_checksum`

## Universe Construction

Avoid saying "top 100 coins over five years" as if it were a static list.
Possible interpretations:

- current top 100: simple, but survivorship-biased
- top 100 as of a fixed historical date: reproducible, but ignores later
  winners
- monthly top 100: most realistic for research, but requires dated market-cap
  metadata and symbol mapping
- exchange-listed top 100 by volume: most tradable, but exchange-specific

For Janus, the best first pass is:

1. Build a current liquid USDT spot universe from Binance symbols.
2. Force include BTCUSDT, ETHUSDT, and SOLUSDT.
3. Filter to pairs with at least five years of archive coverage where possible.
4. Create a separate monthly top-100 market-cap manifest later using
   CoinGecko/CoinPaprika metadata, then map those assets onto exchange symbols.

## Data Quality Checks

The ingestion job should record, at minimum:

- missing monthly files
- missing candles within a file
- duplicate open times
- non-monotonic timestamps
- zero or negative OHLC prices
- high/low consistency violations
- quote volume missing or malformed
- timestamp unit: milliseconds vs microseconds
- symbol migrations and redenominations
- delisting dates and partial histories

For Binance archives, download and verify `.CHECKSUM` files before import.

## Near-Term Implementation Plan

1. Add a Binance archive downloader that can fetch monthly ZIPs for a manifest
   of symbols, interval, and date range.
2. Store raw ZIPs outside git under `data/raw/`.
3. Verify checksums.
4. Normalize into partitioned Parquet for research and optionally JSONL for
   current Janus runs.
5. Generate an ingestion manifest with source URLs, checksums, row counts,
   min/max timestamps, and quality-issue counts.
6. Keep Coinbase, OKX, Kraken, and CryptoDataDownload adapters separate so
   exchange differences do not leak into the canonical schema.
7. Treat Hyperliquid as a separate perp/live-trading and microstructure source:
   API candles for recent smoke tests, S3 fills/L2 archives for event-driven
   research, and WebSocket streams for bot telemetry.
