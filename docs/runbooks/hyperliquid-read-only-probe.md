# Hyperliquid Read-Only Probe

This runbook exercises Hyperliquid's public read APIs without credentials,
private keys, or live trading actions.

Use it before adding a Janus adapter so the first implementation is based on
captured response shapes rather than assumptions.

## Endpoints

Mainnet:

```text
https://api.hyperliquid.xyz/info
wss://api.hyperliquid.xyz/ws
```

Testnet:

```text
https://api.hyperliquid-testnet.xyz/info
wss://api.hyperliquid-testnet.xyz/ws
```

## Public Market Snapshot

Fetch perp metadata:

```sh
curl -sS https://api.hyperliquid.xyz/info \
  -H 'content-type: application/json' \
  -d '{"type":"meta"}' \
  | jq '.universe[0:5]'
```

Fetch perp metadata with current asset contexts:

```sh
curl -sS https://api.hyperliquid.xyz/info \
  -H 'content-type: application/json' \
  -d '{"type":"metaAndAssetCtxs"}' \
  | jq '.[0].universe[0:5], .[1][0:5]'
```

Fetch current mids:

```sh
curl -sS https://api.hyperliquid.xyz/info \
  -H 'content-type: application/json' \
  -d '{"type":"allMids"}' \
  | jq 'to_entries[0:10]'
```

Fetch a top-of-book snapshot:

```sh
curl -sS https://api.hyperliquid.xyz/info \
  -H 'content-type: application/json' \
  -d '{"type":"l2Book","coin":"SOL"}' \
  | jq '{coin:"SOL", time:.time, bids:.levels[0][0:3], asks:.levels[1][0:3]}'
```

Fetch recent trades:

```sh
curl -sS https://api.hyperliquid.xyz/info \
  -H 'content-type: application/json' \
  -d '{"type":"recentTrades","coin":"SOL"}' \
  | jq '.[0:5]'
```

## Recent Candle Snapshot

`candleSnapshot` is capped to recent history. Use it for smoke tests and recent
fixtures, not long-horizon backfills.

```sh
NOW_MS=$(date +%s000)
START_MS=$((NOW_MS - 24 * 60 * 60 * 1000))

curl -sS https://api.hyperliquid.xyz/info \
  -H 'content-type: application/json' \
  -d "{\"type\":\"candleSnapshot\",\"req\":{\"coin\":\"SOL\",\"interval\":\"1m\",\"startTime\":$START_MS,\"endTime\":$NOW_MS}}" \
  | jq '.[0:3], length'
```

## Funding History

Fetch recent funding records for a perp:

```sh
NOW_MS=$(date +%s000)
START_MS=$((NOW_MS - 7 * 24 * 60 * 60 * 1000))

curl -sS https://api.hyperliquid.xyz/info \
  -H 'content-type: application/json' \
  -d "{\"type\":\"fundingHistory\",\"coin\":\"SOL\",\"startTime\":$START_MS,\"endTime\":$NOW_MS}" \
  | jq '.[0:5], length'
```

## Spot Metadata

Spot symbols and asset IDs do not map the same way as perps. Fetch metadata
before trying to place or simulate any spot order:

```sh
curl -sS https://api.hyperliquid.xyz/info \
  -H 'content-type: application/json' \
  -d '{"type":"spotMeta"}' \
  | jq '{tokens:.tokens[0:5], universe:.universe[0:5]}'
```

## Save Local Fixtures

Keep captured fixtures out of git unless they are tiny, reviewed, and useful as
deterministic tests. Raw captures should go under ignored data paths:

```sh
mkdir -p data/raw/hyperliquid/probes

curl -sS https://api.hyperliquid.xyz/info \
  -H 'content-type: application/json' \
  -d '{"type":"metaAndAssetCtxs"}' \
  > data/raw/hyperliquid/probes/meta-and-asset-ctxs.json
```

Before turning a fixture into a committed test file:

- trim it to the smallest useful shape
- remove account addresses if any user data was involved
- record the request type, coin, interval, and capture timestamp
- avoid committing private fills, account state, or strategy-sensitive data

## Adapter Notes

The first Janus adapter should stay read-only:

- map `candleSnapshot` rows into `MarketEvent::Candle`
- set `exchange=hyperliquid`
- set `market_type=perpetual` for perp coins
- preserve Hyperliquid's `T`, `t`, `v`, and `n` fields in an ingest-side raw
  metadata structure or future canonical schema
- mark API-capped candle pulls with a data-quality flag once quality flags are
  expanded beyond the current baseline

Do not add signed `/exchange` actions until testnet, API wallet, nonce, and
dead man's switch behavior have dedicated tests.
