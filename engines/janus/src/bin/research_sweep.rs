use janus::{
    BacktestEngine, MarketEvent, RunConfig, Symbol, built_in_registry, load_events,
    strategy::StrategyRegistry,
};
use serde::Serialize;
use serde_json::Value;
use std::{cmp::Ordering, path::PathBuf, time::Instant};

const INPUT: &str = "data/cache/binance-spot-1m-2026-05-01_21-15-symbols.jsonl";
const TRAIN_START: i64 = 1_777_248_000_000;
const TRAIN_END: i64 = 1_778_457_540_000;
const TEST_START: i64 = 1_778_457_600_000;
const TEST_END: i64 = 1_779_407_940_000;
const SYMBOLS: &[&str] = &[
    "BTCUSDT", "ETHUSDT", "SOLUSDT", "DOGEUSDT", "BNBUSDT", "XRPUSDT", "ADAUSDT", "TRXUSDT",
    "LINKUSDT", "AVAXUSDT", "XLMUSDT", "LTCUSDT", "BCHUSDT", "DOTUSDT", "UNIUSDT",
];

#[derive(Clone, Debug)]
struct Candidate {
    strategy: &'static str,
    config: Value,
}

#[derive(Clone, Debug, Serialize)]
struct ResultRow {
    strategy: String,
    config: Value,
    split: String,
    symbol: Option<String>,
    events: usize,
    fills: usize,
    ending_equity: f64,
    pnl: f64,
    return_pct: f64,
    max_drawdown_pct: f64,
    fees: f64,
    throughput_events_per_second: f64,
}

fn main() -> anyhow::Result<()> {
    let started = Instant::now();
    let events = load_events(&PathBuf::from(INPUT), &ingest_options())?;
    let train = filter_events(&events, TRAIN_START, TRAIN_END, None);
    let test = filter_events(&events, TEST_START, TEST_END, None);
    let all = filter_events(&events, TRAIN_START, TEST_END, None);
    let registry = built_in_registry();
    let candidates = candidates();

    eprintln!(
        "loaded={} train={} test={} candidates={}",
        events.len(),
        train.len(),
        test.len(),
        candidates.len()
    );

    let (mut outputs, best_candidate, best) =
        run_global_candidates(&registry, &candidates, &train, &test, &all)?;
    outputs.extend(run_best_by_symbol(&registry, &best_candidate, &events)?);
    let symbol_best = run_symbol_specific_searches(&registry, &candidates, &events)?;

    let output_path = PathBuf::from("artifacts/janus/research-sweep-may2026.json");
    std::fs::create_dir_all(output_path.parent().expect("parent"))?;
    std::fs::write(&output_path, serde_json::to_vec_pretty(&outputs)?)?;
    println!(
        "{}",
        serde_json::to_string_pretty(&serde_json::json!({
            "output": output_path,
            "duration_seconds": started.elapsed().as_secs_f64(),
            "best_train": best,
            "holdout": outputs.iter().find(|row| row.split == "holdout"),
            "all": outputs.iter().find(|row| row.split == "all"),
            "symbol_best": symbol_best,
            "top_train": outputs.iter().filter(|row| row.split == "train").take(10).collect::<Vec<_>>()
        }))?
    );

    Ok(())
}

fn ingest_options() -> janus::IngestOptions {
    janus::IngestOptions {
        format: janus::IngestFormat::Jsonl,
        source_format: janus::SourceFormat::BinanceKline,
        exchange: janus::Exchange::new("binance"),
        symbol: Symbol::new("BTCUSDT"),
        market_type: janus::MarketType::Spot,
        timeframe: janus::Timeframe::OneMinute,
        strict: false,
    }
}

fn run_global_candidates(
    registry: &StrategyRegistry,
    candidates: &[Candidate],
    train: &[&MarketEvent],
    test: &[&MarketEvent],
    all: &[&MarketEvent],
) -> anyhow::Result<(Vec<ResultRow>, Candidate, ResultRow)> {
    let mut train_rows = candidates
        .iter()
        .map(|candidate| run_candidate(registry, candidate, "train", None, train))
        .collect::<anyhow::Result<Vec<_>>>()?;
    train_rows.sort_by(|left, right| {
        right
            .ending_equity
            .partial_cmp(&left.ending_equity)
            .unwrap_or(Ordering::Equal)
    });

    let best = train_rows.first().expect("candidate rows").clone();
    let best_candidate = Candidate {
        strategy: Box::leak(best.strategy.clone().into_boxed_str()),
        config: best.config.clone(),
    };

    let mut outputs = Vec::new();
    outputs.extend(train_rows.iter().take(20).cloned());
    outputs.push(run_candidate(
        registry,
        &best_candidate,
        "holdout",
        None,
        test,
    )?);
    outputs.push(run_candidate(registry, &best_candidate, "all", None, all)?);

    Ok((outputs, best_candidate, best))
}

fn run_best_by_symbol(
    registry: &StrategyRegistry,
    best_candidate: &Candidate,
    events: &[MarketEvent],
) -> anyhow::Result<Vec<ResultRow>> {
    let mut outputs = Vec::new();
    for symbol in SYMBOLS {
        let symbol_events = filter_events(events, TEST_START, TEST_END, Some(symbol));
        outputs.push(run_candidate(
            registry,
            best_candidate,
            "holdout_symbol",
            Some(symbol),
            &symbol_events,
        )?);
    }
    Ok(outputs)
}

fn run_symbol_specific_searches(
    registry: &StrategyRegistry,
    candidates: &[Candidate],
    events: &[MarketEvent],
) -> anyhow::Result<Vec<serde_json::Value>> {
    let mut symbol_best = Vec::new();
    for symbol in SYMBOLS {
        let symbol_train = filter_events(events, TRAIN_START, TRAIN_END, Some(symbol));
        let holdout_events = filter_events(events, TEST_START, TEST_END, Some(symbol));
        let mut rows = candidates
            .iter()
            .map(|candidate| {
                run_candidate(
                    registry,
                    candidate,
                    "train_symbol",
                    Some(symbol),
                    &symbol_train,
                )
            })
            .collect::<anyhow::Result<Vec<_>>>()?;
        rows.sort_by(|left, right| {
            right
                .ending_equity
                .partial_cmp(&left.ending_equity)
                .unwrap_or(Ordering::Equal)
        });
        let best_symbol = rows.first().expect("symbol rows").clone();
        let best_symbol_candidate = Candidate {
            strategy: Box::leak(best_symbol.strategy.clone().into_boxed_str()),
            config: best_symbol.config.clone(),
        };
        let holdout_symbol = run_candidate(
            registry,
            &best_symbol_candidate,
            "holdout_symbol_best",
            Some(symbol),
            &holdout_events,
        )?;
        symbol_best.push(serde_json::json!({
            "symbol": symbol,
            "train": best_symbol,
            "holdout": holdout_symbol,
        }));
    }
    Ok(symbol_best)
}

fn filter_events<'a>(
    events: &'a [MarketEvent],
    start: i64,
    end: i64,
    symbol: Option<&str>,
) -> Vec<&'a MarketEvent> {
    events
        .iter()
        .filter(|event| {
            let timestamp = event.timestamp().0;
            timestamp >= start
                && timestamp <= end
                && symbol.is_none_or(|symbol| event.instrument().symbol.as_str() == symbol)
        })
        .collect()
}

fn run_candidate(
    registry: &StrategyRegistry,
    candidate: &Candidate,
    split: &str,
    symbol: Option<&str>,
    events: &[&MarketEvent],
) -> anyhow::Result<ResultRow> {
    let mut strategy = registry.create(candidate.strategy, candidate.config.clone())?;
    let report = BacktestEngine::new(RunConfig {
        telemetry_interval_events: 0,
        ..RunConfig::default()
    })
    .run(&mut *strategy, events.iter().copied())?;
    let pnl = report.ending_equity - report.starting_cash;
    Ok(ResultRow {
        strategy: candidate.strategy.to_owned(),
        config: candidate.config.clone(),
        split: split.to_owned(),
        symbol: symbol.map(str::to_owned),
        events: report.events_processed,
        fills: report.fills,
        ending_equity: report.ending_equity,
        pnl,
        return_pct: pnl / report.starting_cash * 100.0,
        max_drawdown_pct: report.max_drawdown * 100.0,
        fees: report.total_fees,
        throughput_events_per_second: report.throughput_events_per_second,
    })
}

fn candidates() -> Vec<Candidate> {
    let mut candidates = Vec::new();
    for quantity in [0.001, 0.003, 0.005, 0.01] {
        candidates.push(Candidate {
            strategy: "buy_and_hold",
            config: serde_json::json!({ "quantity": quantity }),
        });
    }
    for fast in [5, 15, 30, 60] {
        for slow in [60, 120, 240, 720, 1440] {
            if fast < slow {
                candidates.push(Candidate {
                    strategy: "moving_average_crossover",
                    config: serde_json::json!({ "fast": fast, "slow": slow, "quantity": 0.01 }),
                });
            }
        }
    }
    for lookback in [20, 60, 120, 240, 720, 1440] {
        for volume_multiplier in [1.5, 2.0, 3.0, 4.0] {
            candidates.push(Candidate {
                strategy: "volume_breakout",
                config: serde_json::json!({
                    "lookback": lookback,
                    "volume_multiplier": volume_multiplier,
                    "quantity": 0.01
                }),
            });
        }
    }
    for lookback in [30, 60, 120, 240, 720, 1440] {
        candidates.push(Candidate {
            strategy: "donchian_breakout",
            config: serde_json::json!({ "lookback": lookback, "quantity": 0.01 }),
        });
    }
    for lookback in [60, 120, 240, 720, 1440] {
        for entry_bps in [0.0, 5.0, 10.0, 25.0, 50.0] {
            for exit_bps in [0.0, 5.0, 10.0, 25.0, 50.0] {
                candidates.push(Candidate {
                    strategy: "sma_trend",
                    config: serde_json::json!({
                        "lookback": lookback,
                        "entry_bps": entry_bps,
                        "exit_bps": exit_bps,
                        "quantity": 0.01
                    }),
                });
            }
        }
    }
    for period in [7, 14, 28] {
        for oversold in [20.0, 25.0, 30.0, 35.0] {
            for exit_rsi in [45.0, 50.0, 55.0, 60.0, 70.0] {
                if oversold < exit_rsi {
                    candidates.push(Candidate {
                        strategy: "rsi_mean_reversion",
                        config: serde_json::json!({
                            "period": period,
                            "oversold": oversold,
                            "exit_rsi": exit_rsi,
                            "quantity": 0.01
                        }),
                    });
                }
            }
        }
    }
    candidates
}
