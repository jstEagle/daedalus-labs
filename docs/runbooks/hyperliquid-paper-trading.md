# Hyperliquid Paper Trading

This runbook starts a read-only paper-trading loop for the trained neural
crypto model. It does not submit signed orders to Hyperliquid.

## What It Uses

- Model: `models/neural-crypto-expanded-working-model.json`
- Config: `ml/hyperliquid_paper_config.json`
- Public data: Hyperliquid `allMids` and `candleSnapshot`
- Local state: `artifacts/janus/hyperliquid-paper/state.json`
- Local ledger: `artifacts/janus/hyperliquid-paper/ledger.jsonl`

The signal is the selected trained candidate: BTC 120-day regime gate,
long-short ranking, `top_k=3`, and a 14-day rebalance clock. Score thresholds
are calibrated from the configured train-period cache before live scoring.

## Run Once

```sh
python3 ml/paper_trade_hyperliquid.py \
  --config ml/hyperliquid_paper_config.json \
  --once
```

Dry run without writing state or ledger files:

```sh
python3 ml/paper_trade_hyperliquid.py \
  --config ml/hyperliquid_paper_config.json \
  --once \
  --dry-run
```

Force a rebalance even if the 14-day signal clock has not elapsed:

```sh
python3 ml/paper_trade_hyperliquid.py \
  --config ml/hyperliquid_paper_config.json \
  --once \
  --force-rebalance
```

## Loop

```sh
python3 ml/paper_trade_hyperliquid.py \
  --config ml/hyperliquid_paper_config.json \
  --loop
```

`loop_interval_seconds` is non-secret configuration and belongs in
`ml/hyperliquid_paper_config.json`, not an environment variable.

## Notes

- Hyperliquid daily candles are recent API snapshots, not a durable historical
  research lake.
- The model was trained on Binance spot symbols and is mapped to Hyperliquid
  perp coin names in config.
- Symbols without a Hyperliquid mid or enough complete daily candles are
  skipped and recorded in each snapshot.
- Paper fills use current mids plus configured fee and slippage costs.
- No private keys, wallets, or API credentials are required.
