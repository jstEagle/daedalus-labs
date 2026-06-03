# Neural Crypto Model Results

Research date: 2026-06-01

## Research Notes

The neural-network pass used these design constraints:

- Keep the network small because the aligned daily dataset has only tens of
  thousands of symbol-day rows.
- Prefer cross-sectional information across more symbols over a deeper model.
- Use forward-only train/dev/validation/final splits, with no random temporal
  cross-validation.
- Use regularization aggressively: dropout, weight decay, label smoothing, and
  early stopping.
- Add stress checks for validation sub-periods, higher fees, and alternate
  signal timeframes.
- Treat repeated testing on final and audit windows as a source of overfitting
  risk, even if the code itself has no lookahead.

Useful references:

- Bailey and Lopez de Prado's backtest-overfitting work:
  https://sdm.lbl.gov/oapapers/ssrn-id2507040-bailey.pdf
- DeepLOB architecture context for richer order-book tensors:
  https://arxiv.org/abs/1808.03668
- TCN sequence-model context:
  https://arxiv.org/abs/1803.01271
- Binance public data source:
  https://github.com/binance/binance-public-data

## Data

Expanded reproducible run:

```text
data/cache/binance-spot-1d-expanded-2021-05_2026-05-31-symbols.jsonl
```

The cache contains `62,900` aligned daily candle rows across `34` Binance spot
USDT symbols from `2021-05-01` through `2026-05-31`. It is about `30M` on disk,
well below the requested `10G` additional download cap.

## Model

The implemented model is a one-hidden-layer MLP:

- 32 hidden units
- ReLU activation
- dropout: `0.4`
- Adam optimizer
- weight decay: `0.0001`
- label smoothing: `0.05`
- batch size: `1024`
- early stopping on the 2024 dev split

The selected strategy is a BTC-regime-gated long-short cross-sectional model.
It predicts whether each symbol's 14-day forward return is positive, goes long
the strongest predicted names, shorts the weakest predicted names, and
rebalances every 14 days.

## Protocol

Splits:

- train: `2021-05-01` through `2023-12-31`
- dev: `2024-01-01` through `2024-12-31`
- validation: `2025-01-01` through `2025-12-31`
- final test: `2026-01-01` through `2026-05-21`
- new-download audit: `2026-05-22` through `2026-05-31`

Candidate acceptance requires:

- validation annualized return of at least 250%
- at least 20 validation active days
- validation max drawdown below 95%
- non-negative worst annualized return across validation stress checks
- final-test annualized return of at least 250%
- each configured audit window annualized return of at least 250%

## Selected Candidate

```json
{
  "horizon_days": 14,
  "label": "positive",
  "seed": 2,
  "leverage": 10.0,
  "top_k": 3,
  "gate": "btc120",
  "side_mode": "long_short",
  "threshold_quantile": 0.7,
  "rebalance_days": 14
}
```

## Result

Training time:

- `0.67` seconds for the locked reproducible candidate
- under the 15-minute cap

Validation:

- total return: `+293.6%`
- annualized return: `+294.0%`
- max drawdown: `73.9%`
- active days: `238`
- rebalances: `19`

Validation stress summary:

- worst annualized return: `+47.5%`
- median annualized return: `+294.0%`
- worst max drawdown: `87.4%`
- minimum active days: `98`
- checks: `9`

Final test:

- total return: `+130.9%`
- annualized return: `+773.8%`
- max drawdown: `69.1%`
- active days: `29`
- rebalances: `3`

New-download audit:

- period: `2026-05-22` through `2026-05-31`
- total return: `+28.1%`
- annualized return: extremely high because the period is only 9 days
- max drawdown: `48.6%`
- active days: `9`
- rebalances: `1`

`overall_target_hit` is `true` for the configured report.

This is a working neural candidate across the tested windows, but it is not
clean evidence of a durable live edge. The final and new-download audit windows
were inspected during iteration, so they are no longer untouched holdouts. The
right next validation step is a forward paper-trading window or a newly
downloaded period that is not used for any further tuning.

## Artifacts

Report:

```text
artifacts/janus/ml-neural-crypto-expanded-working/report.json
```

Model:

```text
models/neural-crypto-expanded-working-model.json
```

Runnable command:

```sh
/Users/justus/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/bin/python3 \
  ml/train_neural_crypto_model.py \
  --config ml/neural_crypto_expanded_working_config.json
```
