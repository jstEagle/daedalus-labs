# Hyperliquid API And Historical Data

Research date: 2026-05-23

## Goal

Map Hyperliquid's API and data surfaces for Daedalus Labs, with two questions
in mind:

1. Is Hyperliquid a useful venue for deploying trading bots?
2. Can Hyperliquid historical data fuel Janus backtests in the same way Binance
   public archives do?

## Recommendation

Hyperliquid is worth a dedicated integration track, but not as a drop-in
replacement for the current Binance kline archive path.

Use Hyperliquid first for:

- perpetual strategy research
- live and paper bot execution
- order-book and fill-level simulation research
- funding-rate-aware backtests
- market microstructure experiments

Do not treat the official Hyperliquid API as a Binance-style bulk OHLCV source.
The regular API exposes recent candles and excellent live streams, while the
official historical archives are mostly L2 book snapshots, asset contexts, node
fills, trades, blocks, and L1 transactions. That is stronger for execution and
microstructure research than for quickly bootstrapping a five-year, 100-symbol,
one-minute OHLCV lake.

The most useful near-term Janus path is:

1. Add a read-only Hyperliquid market-data probe that fetches `meta`,
   `metaAndAssetCtxs`, `spotMeta`, `allMids`, `l2Book`, `recentTrades`,
   `candleSnapshot`, and `fundingHistory`.
2. Add a Hyperliquid candle importer for recent API candles, clearly marked as
   API-capped and not equivalent to Binance bulk archives.
3. Add a separate historical fills/L2 archive research path from S3 for
   event-driven and order-book simulation.
4. Keep live trading behind an explicit testnet/paper/live mode boundary, using
   API wallets and subaccounts rather than a master wallet key.

## Exchange Shape

Hyperliquid has two execution environments:

- HyperCore: the onchain order-book venue for perps and spot.
- HyperEVM: an EVM environment on the same L1.

For this repo, HyperCore is the relevant surface. The public API is centered on:

- `POST https://api.hyperliquid.xyz/info` for market data, metadata, and account
  state.
- `POST https://api.hyperliquid.xyz/exchange` for signed trading actions.
- `wss://api.hyperliquid.xyz/ws` for live market, account, and order streams.

The same API surface is available on testnet at:

- `https://api.hyperliquid-testnet.xyz`
- `wss://api.hyperliquid-testnet.xyz/ws`

## API Map

### Info API

The Info API is read-oriented and mostly public. Important calls for research:

| Area | Request type | Use |
| --- | --- | --- |
| Perp metadata | `meta` | Perp universe, size decimals, leverage, margin tables. |
| Perp contexts | `metaAndAssetCtxs` | Mark, mid, oracle, open interest, funding, day volume. |
| All perp metadata | `allPerpMetas` | Metadata across perp dexs, including builder-deployed markets. |
| Spot metadata | `spotMeta` | Spot token and pair universe. |
| Spot contexts | `spotMetaAndAssetCtxs` | Spot mark, mid, day volume, circulating supply where available. |
| Mid prices | `allMids` | Lightweight current mid map. |
| Order book | `l2Book` | Top 20 levels per side; optional aggregation. |
| Candles | `candleSnapshot` | Recent OHLCV candles, max 5000 candles per request. |
| Trades | `recentTrades` | Recent trade prints. |
| Funding | `fundingHistory` | Historical perp funding rates by coin. |
| User account | `clearinghouseState`, `spotClearinghouseState` | Positions, margin, balances. |
| User fills | `userFills`, `userFillsByTime` | Execution history for a user. |
| Orders | `openOrders`, `orderStatus`, `historicalOrders` | Order state and order history. |
| Rate limits | `userRateLimit` | Address-based action limit status. |

Important quirks:

- Many time-range responses paginate at 500 elements or distinct blocks; larger
  pulls should continue from the last returned timestamp.
- Spot and perp symbols use different conventions. Perps use names from
  `meta`. Spot commonly uses `PURR/USDC` for PURR and `@{index}` for other spot
  pairs from `spotMeta.universe`.
- Some UI symbols are remapped. The docs call out `BTC/USDC` on the app mapping
  to `UBTC/USDC` on HyperCore.

### Exchange API

The Exchange API sends signed actions to HyperCore. Important actions:

| Area | Action type | Use |
| --- | --- | --- |
| Orders | `order` | Place one or more orders. Supports limit TIFs `Alo`, `Ioc`, `Gtc`, trigger orders, reduce-only, client order IDs, and builder fee fields. |
| Cancels | `cancel`, `cancelByCloid` | Cancel by order ID or client order ID. |
| Kill switch | `scheduleCancel` | Dead man's switch for cancel-all at a future time. |
| Modify | `modify`, `batchModify` | Replace existing orders. |
| Risk | `updateLeverage`, `updateIsolatedMargin` | Perp leverage and isolated margin changes. |
| Transfers | `usdSend`, `spotSend`, `usdClassTransfer` | Core USDC, spot, and spot/perp balance transfers. |
| Withdrawals | `withdraw3` | Bridge withdrawal flow; not needed for bots at first. |
| TWAP | `twapOrder`, `twapCancel` | Native TWAP execution controls. |
| API wallets | `approveAgent` | Register agent/API wallets. |

Execution-specific details:

- Perp `asset` is the index in the `meta.universe` array.
- Spot `asset` is `10000 + index`, where `index` is from `spotMeta.universe`.
- Signed requests should use the official Python SDK signing logic unless there
  is a strong reason to implement signing directly.
- API wallets are also called agent wallets. They sign on behalf of the master
  account or subaccounts but are not the account address to query for balances
  or positions.
- Nonces are not Ethereum-style sequential nonces. Hyperliquid stores the 100
  highest nonces per signer and recommends per-process API wallets plus atomic
  millisecond nonce counters for automated strategies.

### WebSocket API

The WebSocket API is the right surface for live bots and live data collection.
Useful subscriptions:

| Subscription | Use |
| --- | --- |
| `allMids` | All mid prices, optionally by perp dex. |
| `candle` | Live candle updates for supported intervals. |
| `l2Book` | Book snapshots for a coin. |
| `bbo` | Best bid/offer changes. |
| `trades` | Live trade prints. |
| `activeAssetCtx` | Live perp or spot asset context. |
| `orderUpdates` | User order lifecycle events. |
| `userEvents` | Fills, funding, liquidations, non-user cancels. |
| `userFills` | User fills snapshot and stream. |
| `userFundings` | Funding payment snapshot and stream. |
| `openOrders` | User open-order stream. |
| `clearinghouseState` | Perp account state stream. |
| `spotState` | Spot balances stream. |
| `allDexsAssetCtxs` | Asset contexts across all perp dexs. |

Operational notes:

- Automated clients must handle server-side disconnects and reconnect.
- Snapshot messages are sent for time-series user streams and are tagged with
  `isSnapshot: true`.
- The docs list limits of 10 websocket connections, 30 new websocket
  connections per minute, 1000 subscriptions, 10 unique users across
  user-specific subscriptions, and 2000 messages sent to Hyperliquid per minute.

## Historical Data

### API Candles

`candleSnapshot` is convenient but capped. The official docs say only the most
recent 5000 candles are available. Supported intervals are:

```text
1m, 3m, 5m, 15m, 30m, 1h, 2h, 4h, 8h, 12h, 1d, 3d, 1w, 1M
```

This is useful for:

- smoke tests
- small recent backtests
- bootstrapping a bot's local state
- comparing live stream candles against API snapshots

It is not enough for the current Binance-style long-horizon Janus dataset.
At `1m`, 5000 candles is only about 3.5 days.

### Official S3 Archives

Hyperliquid has two official historical-data buckets called out in the docs:

```text
s3://hyperliquid-archive/
s3://hl-mainnet-node-data/
```

The `hyperliquid-archive` bucket is updated approximately monthly. The docs
state there is no guarantee of timely updates and data may be missing.

Available official archive surfaces:

| Bucket/path | Data | Fit for Janus |
| --- | --- | --- |
| `s3://hyperliquid-archive/market_data/[date]/[hour]/l2Book/[coin].lz4` | L2 book snapshots | Good for order-book replay and slippage models. Not OHLCV-ready without transformation. |
| `s3://hyperliquid-archive/asset_ctxs/[date].csv.lz4` | Asset contexts | Useful for mark, mid, funding, OI, and daily volume context. |
| `s3://hl-mainnet-node-data/node_fills_by_block` | Fills batched by block | Best raw source for trade/fill reconstruction. |
| `s3://hl-mainnet-node-data/node_fills` | Older fills format matching API format | Useful for older fill history. |
| `s3://hl-mainnet-node-data/node_trades` | Older trade data in a different format | Potentially useful, requires separate parser. |
| `s3://hl-mainnet-node-data/explorer_blocks` | Historical explorer blocks | Chain/block audit data. |
| `s3://hl-mainnet-node-data/replica_cmds` | L1 transactions | Low-level replay/audit data. |

Example official archive command:

```sh
aws s3 cp s3://hyperliquid-archive/market_data/20230916/9/l2Book/SOL.lz4 /tmp/SOL.lz4 --request-payer requester
unlz4 --rm /tmp/SOL.lz4
head /tmp/SOL
```

Costs and caveats:

- The requester pays S3 transfer costs.
- `lz4` is needed to decompress archive files.
- Official archives are not a guaranteed complete, timely OHLCV product.
- Candles and spot asset data are explicitly not provided through that S3
  archive according to the official historical-data page.

### Third-Party Indexed Data

Providers such as Dwellir and QuickNode now expose indexed Hyperliquid data.
These may be useful if the project wants paid or provider-backed convenience,
but they should be treated as separate vendor integrations rather than official
Hyperliquid source data.

Interesting third-party surfaces:

- Dwellir Hyperliquid Index: REST/JSON-RPC/WebSocket OHLCV with sparse `1s`,
  `1m`, and `5m` candles, plus range pagination.
- QuickNode Hyperliquid: HyperCore info endpoints, data streams, JSON-RPC
  historical block queries, and indexed datasets such as trades/fills.

These are promising for faster product iteration, but Janus should keep source
metadata explicit so backtests can distinguish official exchange archives from
vendor-derived candles.

## Fit For Janus

### Good Fits

- Perp backtests with funding rates.
- Strategy validation against recent candles.
- Event-driven replay from fills/trades.
- Slippage and queue-model research from L2 snapshots.
- Live market data capture for a local research lake.
- Testnet and paper trading bots before live deployment.

### Poor Fits

- A free, clean, Binance-style, multi-year OHLCV archive.
- Static spot top-100 coverage; Hyperliquid spot uses different symbol/index
  conventions and is not the same coverage profile as Binance spot.
- Immediate plug-in to the existing Binance kline CSV importer.

## Suggested Local Data Shape

Keep Hyperliquid separate from Binance in the data lake:

```text
data/raw/hyperliquid/l2_book/date=2023-09-16/hour=09/coin=SOL/*.lz4
data/raw/hyperliquid/node_fills_by_block/date=YYYY-MM-DD/hour=HH/*.lz4
data/raw/hyperliquid/asset_ctxs/date=YYYY-MM-DD/*.csv.lz4

data/lake/trades/source=hyperliquid/market=perp/symbol=SOL/year=2024/month=01/*.parquet
data/lake/l2_book/source=hyperliquid/market=perp/symbol=SOL/year=2024/month=01/day=01/*.parquet
data/lake/ohlcv/source=hyperliquid/market=perp/timeframe=1m/symbol=SOL/year=2024/month=01/*.parquet
data/lake/funding/source=hyperliquid/market=perp/symbol=SOL/year=2024/month=01/*.parquet
```

Suggested canonical additions beyond the current OHLCV-first model:

- trade/fill ID using `(block_time, coin, tid)` where available
- aggressor side
- buyer/seller or anonymized participant fields where available
- block time
- transaction hash
- order ID where available
- fee and fee token for user fills
- funding rate and funding payment events
- mark, oracle, mid, open interest, and day notional context
- L2 level arrays or normalized level rows with `side`, `px`, `sz`, and `n`

## Bot Deployment Notes

Hyperliquid is attractive for bot deployment because the API is simple and
execution-oriented:

- one read endpoint, one signed exchange endpoint, one websocket endpoint
- native testnet
- API/agent wallets
- subaccounts and vault support
- native dead man's switch via `scheduleCancel`
- batch order/cancel/modify operations
- post-only, IOC, GTC, trigger, reduce-only, client order IDs, and TWAP support
- live user streams for fills, order updates, and funding

Initial bot safety requirements for this repo:

- default to testnet
- never store private keys in git
- require explicit env vars for live mode
- use separate API wallets per bot process
- use subaccounts for isolation
- start every live session by setting `scheduleCancel`
- subscribe to `orderUpdates`, `userEvents`, and `userFills`
- reconcile via Info API after reconnects
- hard-code max notional, max position, max leverage, and max daily loss limits
- keep all signing code behind an SDK-backed adapter until there is a tested
  reason to implement signing in Rust

## Near-Term Implementation Plan

1. Create a `hyperliquid` data-source adapter boundary in Janus, but keep it
   read-only first.
2. Add a small CLI probe command or tool that fetches:
   - `meta`
   - `metaAndAssetCtxs`
   - `spotMeta`
   - `allMids`
   - `candleSnapshot` for BTC/ETH/SOL perps
   - `fundingHistory` for BTC/ETH/SOL perps
3. Normalize API candles into the existing candle event shape with
   `exchange=hyperliquid`, `market_type=perp`, and explicit quality flags for
   API-capped recent history.
4. Add a historical archive spike:
   - download one hour of `l2Book/SOL.lz4`
   - inspect schema
   - convert to a small ignored JSONL or Parquet sample
   - document row counts, timestamps, and ordering behavior
5. Add a fills-by-block spike to decide whether Janus should reconstruct
   candles from official fills or use a third-party OHLCV vendor for convenience.
6. Only after read-side validation, add a bot execution adapter using testnet
   and the official Python SDK signing path.

## Open Questions

- How complete is `node_fills_by_block` across the full desired research
  period?
- What is the earliest practical archive date for fills and L2 snapshots after
  accounting for format changes?
- Are official fills enough to reconstruct trustworthy OHLCV and trade-count
  candles for Janus, or should vendor candles be accepted as a separate source?
- Which markets should be the first Hyperliquid universe: BTC, ETH, SOL perps
  only, or the top perp markets by day notional volume?
- Should the first live bot use Hyperliquid testnet directly, or should Janus
  first gain a local paper-execution layer that consumes the same WebSocket
  stream?

## Sources

- Hyperliquid API overview:
  <https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api>
- Info endpoint:
  <https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/info-endpoint>
- Perpetuals info endpoint:
  <https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/info-endpoint/perpetuals>
- Spot info endpoint:
  <https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/info-endpoint/spot>
- Exchange endpoint:
  <https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/exchange-endpoint>
- WebSocket endpoint:
  <https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/websocket>
- WebSocket subscriptions:
  <https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/websocket/subscriptions>
- Nonces and API wallets:
  <https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/nonces-and-api-wallets>
- Signing:
  <https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/signing>
- Rate limits:
  <https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/rate-limits-and-user-limits>
- Historical data:
  <https://hyperliquid.gitbook.io/hyperliquid-docs/historical-data>
- Official Python SDK:
  <https://github.com/hyperliquid-dex/hyperliquid-python-sdk>
- Dwellir Hyperliquid Index OHLCV:
  <https://www.dwellir.com/docs/hyperliquid/hyperliquid-index/ohlcv-data>
- QuickNode Hyperliquid API overview:
  <https://www.quicknode.com/docs/hyperliquid/api-overview>
