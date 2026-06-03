# ML

Use this directory for feature engineering, model training, evaluation, and
serving adapters.

Keep model artifacts out of Git unless they are tiny fixtures for tests.

Current runnable research entrypoint:

```sh
python3 ml/train_daily_linear_crypto_model.py \
  --config ml/daily_linear_crypto_model_config.json
```

The script trains a small train-only linear model over the Janus normalized
daily Binance candle cache, uses deterministic feature-dropout ensembles, runs
validation stress checks, and writes ignored outputs under `artifacts/` and
`models/`.

Neural-network research entrypoint:

```sh
/Users/justus/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/bin/python3 \
  ml/train_neural_crypto_model.py \
  --config ml/neural_crypto_model_config.json
```

This trains a small NumPy MLP with dropout, weight decay, label smoothing, Adam,
and early stopping. It requires the bundled Codex Python runtime because system
Python does not currently have NumPy installed.

Expanded-data neural candidate:

```sh
/Users/justus/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/bin/python3 \
  ml/train_neural_crypto_model.py \
  --config ml/neural_crypto_expanded_working_config.json
```

This locked config trains a small one-hidden-layer MLP on the expanded daily
Binance cache and evaluates a BTC-gated long-short strategy. The current report
hits the configured 250% APR target across validation, final test, and the
short new-download audit window, but the audit window was inspected during
iteration and should not be treated as untouched evidence.
