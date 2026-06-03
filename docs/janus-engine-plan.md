# Janus Engine Plan

This is the current planning scratchpad for Janus, the Rust backtesting engine
inside Daedalus Labs. It captures product and architecture decisions before the
implementation grows beyond the small baseline engine.

## Goal

Build a serious, crypto-focused backtesting and simulation engine that is fast,
deterministic, modular, and useful for strategy research, bot validation, and
ML model evaluation.

Janus should be able to ingest uneven historical crypto market data, run many
strategies or parameter variants efficiently on a local multi-core machine, and
produce both live telemetry and durable result artifacts.

## Core Principles

- Rust first for the engine and hot paths.
- Deterministic replay and repeatable results.
- OHLCV-first, with room for trades and order book data later.
- Multi-exchange and multi-symbol support from the start.
- Forgiving data quality by default, with strict validation available.
- Simple deterministic fills first, with pluggable execution models later.
- Single-machine performance first; distributed execution can come later.
- Reports should be capability-based so strategies can define custom outputs.
- Public interfaces should stay explicit and hard to misuse.

## Execution Modes

Janus should support two execution styles over a shared domain model:

- Event-driven replay: market data events advance the simulation clock and
  strategies react to events.
- Batch/vectorized execution: strategies evaluate preloaded series/windows for
  fast sweeps, feature generation, and model evaluation.

The first implementation should preserve deterministic time ordering inside a
single portfolio run. Parallelism should be applied where ordering boundaries
are clean: parameter sweeps, independent per-symbol runs, strategy comparisons,
data normalization, and ML evaluation jobs.

Implemented parallelism:

- shared portfolio runs stay single-threaded by design so cross-symbol cash,
  exposure, fills, and telemetry remain deterministically ordered
- independent per-symbol runs group events by instrument, run one strategy and
  portfolio per instrument on Rayon workers, and aggregate reports after all
  workers finish
- parameter sweeps run variants through Rayon and share immutable input events
  by reference instead of cloning the dataset per variant
- CLI commands accept `--threads` where a local Rayon thread pool is useful

## Market Scope

V1 should explicitly model:

- spot markets
- perpetual futures
- funding rates

Accounting should be designed so spot, perps, margin, fees, realized PnL,
unrealized PnL, and funding payments can be represented without rewriting the
engine later.

## Data Ingest

Janus needs a data ingest layer, not a single hard-coded data format.

Input paths:

- direct CSV imports
- direct JSON or JSONL imports
- direct ZIP/archive imports when source data is distributed that way
- normalized Parquet for serious backtests
- later: local database and S3-compatible/object-store adapters

The ingest layer should preserve raw downloads separately from normalized data
where practical. Normalized datasets should use a canonical schema and a
manifest/index so the engine can discover available data without scanning every
file.

Data loading policies:

- load fully into RAM when feasible
- stream large datasets in chunks when needed
- prefetch/cache windows during long runs
- share immutable loaded data across parallel jobs where possible

## Exchange Data Notes

The data model should assume exchange-specific quirks rather than pretending all
venues publish the same shape of history.

- Binance is a good first source. Public historical data is available through
  `data.binance.vision` as daily and monthly ZIP files for klines, trades, and
  aggregate trades, with checksum files.
- Coinbase candle history has fixed granularities and may be incomplete for
  intervals with no ticks.
- Kraken REST OHLC is limited for older history, while downloadable OHLCVT CSV
  archives exist for common intervals.
- OKX historical candles are available through public market data endpoints,
  but the docs describe exchange-specific cache and candle behavior.
- BitMEX exposes historical data through public archives and bucketed trade
  endpoints.
- Hyperliquid has a strong live trading API, native testnet, funding-aware perp
  data, and official S3 archives for L2 books, asset contexts, fills, trades,
  blocks, and L1 transactions. Its API candles are capped to recent history, so
  it should be treated as a separate perp/microstructure integration rather
  than as a Binance-style bulk OHLCV source.

These sources imply Janus needs source adapters plus a canonical internal data
model with explicit data quality flags.

## Canonical Market Data Model

Initial domain concepts:

- exchange or venue
- instrument
- symbol or pair
- market type
- timeframe
- timestamp
- candle
- trade
- funding rate
- data quality flags

Quality flags should be available for conditions such as:

- missing data
- duplicate records
- partial candles
- synthetic or gap-filled records
- exchange-confirmed records
- timestamp or alignment issues

Default behavior should be forgiving: mark the data quality issue and continue.
Strict mode should fail fast for runs that require clean inputs.

## Strategy Model

The first high-performance strategy path should be compiled-in Rust strategies
registered with Janus.

Built-in examples:

- buy-and-hold benchmark
- simple moving average crossover
- momentum or breakout
- mean reversion
- custom strategy template

Strategies should declare:

- required data inputs
- supported market types
- configuration parameters
- reporting channels
- whether they support event-driven mode, batch mode, or both

## Portfolio And Run Styles

Janus should support both:

- shared multi-symbol portfolio runs
- independent per-symbol runs that can be aggregated afterward

Shared portfolio runs are more realistic and should preserve ordering across
all relevant market events. Independent runs are easier to parallelize and are
useful for broad scans, ranking, and ML research.

## Orders And Execution

The first execution model should be simple and deterministic:

- candle-based fills
- explicit fees
- simple slippage assumptions
- configurable spread assumptions
- configurable order delay
- deterministic handling of ambiguous candle paths

The engine should be designed for later pluggable execution models that can
handle:

- market orders
- limit orders
- stop orders
- cancel/replace
- partial fills
- exchange-specific rules
- latency assumptions
- queue and liquidity models

## User-Facing Interfaces

Janus should expose two primary surfaces:

- CLI for reproducible research and batch jobs.
- Local HTTP/WebSocket service for bots and dashboards.

The CLI should support commands such as:

- run one backtest from a config file
- run a parameter sweep
- normalize/import data
- inspect available data
- summarize or export a previous run

The local service should support:

- start, cancel, and list runs
- stream live run telemetry over WebSocket
- retrieve run status
- retrieve generated artifacts
- accept strategy/run configurations supported by the compiled registry

The local service is still an API contract, but it is a local integration
surface rather than the main hot-path strategy interface.

## Telemetry And Reporting

Every run should emit engine-level telemetry by default:

- run status
- progress
- current simulation timestamp
- current equity
- cash
- gross and net exposure
- drawdown
- realized and unrealized PnL
- throughput stats

Live telemetry should be periodic rather than every simulation step by default.
Strategies can opt into custom live channels for richer dashboard views.

Final artifacts should be configurable. The engine should provide common files
without forcing every run to dump every order, fill, and position.

Common artifacts:

- `run_summary.json`
- `metrics.json`
- `progress.jsonl`
- `equity_curve.csv`
- custom strategy outputs under a run-specific directory

Optional debug artifacts:

- `orders.csv`
- `fills.csv`
- `positions.csv`
- custom JSON, JSONL, CSV, or Parquet tables

The strategy or run type should decide which custom report channels are emitted.

## Performance Direction

Janus should optimize for the maximum practical local throughput on a powerful
multi-core machine.

Useful benchmark targets to refine:

- process very large candle datasets, such as 100 million candles per minute if
  feasible on the target machine
- backtest roughly 100 symbols over 10 years of 1-minute candles in minutes,
  not hours, where data and strategy complexity permit
- run large parameter sweeps, such as 10,000 variants overnight or faster

These are directional goals, not promises. As the engine matures, each hot loop
should get a benchmark or measurement plan.

Current V1 benchmark harness:

- Command: `cargo bench -p janus --bench replay_harness`
- Workload: 100,000 synthetic one-minute candles, moving-average crossover,
  1,999 fills, telemetry every 10,000 events
- Current best-of-five result on this machine: about 22.5 million events per
  second

Implemented hot-path optimizations:

- borrowed replay over `&MarketEvent` iterators avoids moving or cloning
  market events during timed runs
- strategy state uses compact per-instrument vectors for hot event state so it
  does not clone instrument keys on every candle
- zero-delay same-instrument market orders fill directly without entering the
  pending-order queue
- candle mark updates avoid cloning instrument keys after the first mark for an
  instrument
- single-order strategy decisions avoid allocating a `Vec` for common market
  orders
- pending market orders are processed in-place instead of rebuilding a queue
  every candle
- moving-average crossover keeps rolling fast/slow sums instead of summing the
  window on every event
- portfolio mark-to-market, unrealized PnL, gross exposure, and net exposure
  are cached and updated incrementally
- progress storage is pre-sized from iterator size hints for large in-memory
  runs
- release and bench profiles use thin LTO and one codegen unit

## V1 Spine

The first useful version should prove:

1. Load and normalize OHLCV crypto data from at least one real source.
2. Represent multi-exchange, multi-symbol data with quality flags.
3. Run compiled-in Rust strategies in event-driven mode.
4. Support shared portfolio and independent per-symbol run styles.
5. Model spot, perpetuals, and funding rates at the accounting-contract level.
6. Produce core telemetry over WebSocket.
7. Write summary JSON and spreadsheet-friendly CSV artifacts.
8. Include deterministic tests and an initial benchmark harness.

## Implemented V1 Decisions

- The first runnable engine uses event-driven OHLCV replay as the source of
  truth. Batch/vectorized mode is represented in strategy descriptors and kept
  as an extension point for sweeps and future series execution.
- Binance kline CSV/ZIP import is the first exchange adapter shape. Normalized
  cache output is JSONL for now; Parquet remains the intended serious-run
  layout once the schema is stable enough to justify adding Arrow/Parquet
  dependencies.
- The canonical event model includes exchange, symbol, market type, timeframe,
  OHLCV candles, funding-rate events, and explicit data quality flags.
- Forgiving mode sorts and marks data issues where possible. Strict mode fails
  when quality flags are present.
- The initial execution model fills market orders against candle close with
  configured taker fees, slippage, spread, order delay, and deterministic
  close-only ambiguous candle handling.
- The compiled-in strategy registry currently includes buy-and-hold, moving
  average crossover, momentum breakout, mean reversion, and a custom template
  strategy.
- Reports emit `run_summary.json`, `metrics.json`, `progress.jsonl`, and
  `equity_curve.csv` by default. Debug CSVs for fills and positions are opt-in.
- The local service uses axum and Tokio. It exposes health, strategy listing,
  run creation/listing/status, and WebSocket telemetry.
- CLI and service runs share `RunExecutor`, so strategy validation and
  run-mode dispatch stay consistent across interfaces.
- Artifact output is configured through `ArtifactConfig`; standard outputs and
  debug fills/positions are capabilities rather than hard-coded behavior.
- Strategy code is split into a trait/registry module and built-in strategy
  implementations.
- Benchmarks include both a fast replay harness and Criterion regression
  benchmark.

## Coverage Notes

The practical V1 coverage target is deterministic coverage of accounting,
ingest, strategy registry behavior, event ordering, strict data rejection,
artifact writing, and local service run submission. The current uncovered areas
that are acceptable for V1 are live WebSocket client behavior, CLI dispatch
branches already covered by smoke tests, ZIP/JSON ingest paths, service process
lifecycle, benchmark harness internals, and strategy variants beyond the
registry and basic signal tests.

`cargo llvm-cov --workspace --summary-only` currently reports 85.06% line
coverage overall. Core hot-path files are higher: `execution.rs` 100.00%,
`portfolio.rs` 98.47%, `executor.rs` 97.14%, and `telemetry.rs` 95.83%.
Remaining lower-coverage areas are primarily the local service WebSocket
lifecycle, archive/JSON ingest variants, and less-used strategy branches.

## Open Questions

- Which Binance market segment should be implemented first: spot, USD-M perps,
  COIN-M perps, or all three in sequence?
- What local Parquet layout should be the default partitioning scheme after the
  JSONL normalized cache proves stable?
- Should persisted run configs be TOML, YAML, JSON, or all via a typed config
  schema?
- What exact first benchmark dataset should be checked into fixtures or
  generated synthetically?
- How much of the ML interface belongs in Janus versus the `ml/` workspace?
