# ML Daily Linear Crypto Model Results

Research date: 2026-06-01

## Data

The run uses the local Janus normalized Binance spot daily OHLCV cache:

```text
data/cache/binance-spot-1d-2021-05_2026-05-15-symbols.jsonl
```

The cache currently contains daily candles through `2026-05-21`.

Symbols:

```text
ADAUSDT, AVAXUSDT, BCHUSDT, BNBUSDT, BTCUSDT, DOGEUSDT, DOTUSDT,
ETHUSDT, LINKUSDT, LTCUSDT, SOLUSDT, TRXUSDT, UNIUSDT, XLMUSDT, XRPUSDT
```

## Model

The model is a small trained linear score. It uses train-only class means to
learn feature-weight vectors, then averages a deterministic feature-dropout
ensemble. The dropout masks remove feature groups such as short-term returns,
long-term returns, BTC features, and symbol identity features during training.

Features are built only from information available at the decision close:

- symbol returns over configured lookbacks
- distance from symbol moving averages
- BTC regime and momentum features
- symbol one-hot features

Normalization statistics are fitted on the training split only.

## Protocol

Splits:

- training: `2021-05-01` through `2024-12-31`
- validation: `2025-01-01` through `2025-12-31`
- final test: `2026-01-01` through `2026-05-21`

Selection is now a robust validation search rather than a locked single
candidate. Candidates must pass:

- 250%+ annualized return on the validation split
- at least 15 validation active days
- validation max drawdown below 95%
- non-negative annualized return across validation stress checks

Stress checks include fee increases, validation sub-periods, and alternate
signal timeframes.

Selected candidate:

```json
{
  "horizon_days": 7,
  "label": "positive",
  "leverage": 5.0,
  "top_k": 3,
  "gate": "none",
  "threshold_quantile": 0.975,
  "rebalance_days": 3
}
```

Fees are 10 bps of turnover.

## Result

Validation:

- total return: `+765.6%`
- annualized return: `+766.8%`
- max drawdown: `71.0%`
- active days: `53`
- rebalances: `19`

Validation stress summary:

- worst annualized return: `+406.8%`
- median annualized return: `+766.8%`
- worst max drawdown: `74.6%`
- minimum active days: `27`
- checks: `9`

Final test:

- total return: `-37.6%`
- annualized return: `-70.7%`
- max drawdown: `81.7%`
- active days: `96`
- rebalances: `28`

The robust-validation-selected model does **not** hit the 250% annualized target
on the untouched final test. That means the earlier high-APR claim should be
treated as overfit to the available validation/final-test setup, not as a robust
model result.

Artifact:

```text
artifacts/janus/ml-daily-linear-crypto/report.json
```

Model output:

```text
models/daily-linear-crypto-model.json
```

## Caveats

- This is a high-leverage research result, not evidence of live tradability.
- The robust validation result is less sparse than the first run, but the final
  test still fails. More walk-forward windows are needed before treating this
  strategy family as durable.
- The current runner is a portfolio allocation research path over Janus
  normalized candles. It does not yet use Janus' event-driven fixed-quantity
  execution path because that surface does not model target percentage
  allocation or margin liquidation.
- The selected robust candidate still uses 5x exposure. A real exchange
  implementation would need margin, liquidation, borrow/funding, and
  execution-impact modeling before any live use.
