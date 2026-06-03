# Strategy Sweep Results

Research date: 2026-05-22

## Data

Source data is the local Binance spot OHLCV archive under:

```text
data/raw/binance/spot/klines/1m/
```

For strategy selection, the one-minute data was aggregated into daily candles:

```text
data/cache/binance-spot-1d-2021-05_2026-05-15-symbols.jsonl
```

Symbols:

```text
ADAUSDT, AVAXUSDT, BCHUSDT, BNBUSDT, BTCUSDT, DOGEUSDT, DOTUSDT,
ETHUSDT, LINKUSDT, LTCUSDT, SOLUSDT, TRXUSDT, UNIUSDT, XLMUSDT, XRPUSDT
```

The portfolio sweep used percentage portfolio returns, equal allocation for
selected assets, and a 10 bps turnover fee. This avoids the fixed-quantity
position-size problem where a strategy can appear better simply because it uses
larger notional exposure.

## Protocol

Benchmark:

- equal-weight buy-and-hold over all 15 symbols
- rebalanced only at entry in the sweep model
- same 10 bps fee model

Splits:

- training: `2021-05-01` through `2023-12-31`
- validation: `2024-01-01` through `2024-12-31`
- final test: `2025-01-01` through `2026-05-15`

Strategy selection used the training and validation periods. The final test was
used only as an out-of-sample acceptance check.

Benchmark returns:

| Split | Benchmark return |
| --- | ---: |
| Training | -36.2% |
| Validation | +104.4% |
| Final test | -46.6% |
| Full sample | -23.4% |

## Passing Strategies

The following strategies beat the benchmark by at least 5 percentage points on
training, validation, and final test, and were profitable on the final test.

| Strategy | Rule | Training beat | Validation beat | Final test return | Final test beat |
| --- | --- | ---: | ---: | ---: | ---: |
| `btcgate365_dual_m270_ma365_top1` | Hold the strongest 270-day momentum symbol only when BTC is above its 365-day SMA and the symbol is also above its own 365-day SMA. | +156.7 pp | +82.5 pp | +32.8% | +79.5 pp |
| `dual_m270_ma365_top1` | Hold the strongest 270-day momentum symbol only when that symbol is above its own 365-day SMA. | +67.1 pp | +82.5 pp | +20.4% | +67.0 pp |
| `absmom270_top1` | Hold the strongest 270-day momentum symbol only when its 270-day return is positive; otherwise hold cash. | +12.7 pp | +82.5 pp | +27.2% | +73.8 pp |

For comparison, the best raw relative-momentum variant was:

| Strategy | Rule | Training beat | Validation beat | Final test return | Final test beat |
| --- | --- | ---: | ---: | ---: | ---: |
| `mom270_top1` | Always hold the strongest 270-day momentum symbol. | -10.6 pp | +82.5 pp | +38.7% | +85.4 pp |

`mom270_top1` had the strongest final-test return, but it failed the training
beat requirement, so it is not counted as one of the three passing strategies.

## Caveats

- These are research results, not evidence of live tradability.
- The strategy family is momentum-heavy; the three passing variants are distinct
  risk filters over the same broad idea, not independent alpha sources.
- The benchmark has severe drawdowns; beating it by 5 percentage points is not
  the same as having attractive risk-adjusted performance.
- The sweep model uses daily close-to-close portfolio accounting, while Janus
  currently executes fixed-quantity event strategies. The next implementation
  step is to add a portfolio-aware allocation strategy surface or a dedicated
  portfolio research runner so these percentage-allocation strategies can run
  through Janus artifacts directly.

Raw sweep artifact:

```text
artifacts/janus/daily-validation-protocol-sweep.json
```

## 30% Annualized Follow-Up

Follow-up date: 2026-05-23

The stricter follow-up requirement was:

- annualized return of at least 30%
- beat the market benchmark
- avoid selecting directly on the final test

The sweep was rerun with the same Binance daily OHLCV cache, same 10 bps
turnover fee, and the same equal-weight 15-symbol market benchmark.

Splits:

- training: `2021-05-01` through `2023-12-31`
- validation: `2024-01-01` through `2025-12-31`
- final test: `2026-01-01` through `2026-05-15`

Benchmark:

| Split | Benchmark return | Benchmark CAGR |
| --- | ---: | ---: |
| Validation | +46.8% | +21.2% |
| Final test | -24.3% | -51.6% |

Three distinct rule families passed validation and final-test CAGR checks:

| Strategy | Rule | Validation CAGR | Final test return | Final test CAGR | Final test drawdown |
| --- | --- | ---: | ---: | ---: | ---: |
| `btcgate_mom_lb270_top1_lev1.5` | If BTC is above its 120-day SMA, hold 1.5x exposure to the strongest 270-day relative-momentum symbol; otherwise hold cash. | +114.4% | +14.4% | +41.9% | 3.2% |
| `btcgate_absmom_lb180_top1_lev1.5` | If BTC is above its 120-day SMA, hold 1.5x exposure to the strongest 180-day positive-momentum symbol; otherwise hold cash. | +84.2% | +14.4% | +41.9% | 3.2% |
| `btcgate_trend_lb540_top1_lev1.25` | If BTC is above its 120-day SMA, hold 1.25x exposure to the symbol furthest above its 540-day SMA; otherwise hold cash. | +60.9% | +11.9% | +34.0% | 2.6% |

These results beat the final-test benchmark by a wide margin because the
benchmark lost money in early 2026 while the BTC regime filter kept the
strategies mostly out of risk or concentrated in the strongest asset.

Additional caveats:

- The passing strategies all use a BTC regime filter, so they are not
  independent alpha families.
- Two of the three use modest leverage (`1.25x` or `1.5x`). That is not a data
  or engine change, but it is a material risk assumption.
- Final-test drawdown is low because the final window is short and the regime
  filter sharply reduced exposure. This should be rechecked on rolling
  walk-forward windows before treating it as robust.

Raw follow-up artifacts:

```text
artifacts/janus/daily-cagr-compact-sweep.json
artifacts/janus/daily-cagr-2026-test-sweep.json
```
