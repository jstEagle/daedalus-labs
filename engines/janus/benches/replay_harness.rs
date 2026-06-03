use janus::{
    BacktestEngine, Candle, DataQuality, Exchange, Instrument, MarketEvent, MarketType, Price,
    Quantity, RunConfig, Symbol, Timeframe, Timestamp, built_in_registry,
};
use std::time::Instant;

fn main() {
    let instrument = Instrument::new(
        Exchange::new("binance"),
        Symbol::new("BTCUSDT"),
        MarketType::Spot,
    );
    let events = (0..100_000)
        .map(|index| {
            let close = 100.0 + f64::from(index % 100);
            MarketEvent::Candle(Candle {
                instrument: instrument.clone(),
                timeframe: Timeframe::OneMinute,
                open_time: Timestamp(i64::from(index)),
                close_time: Timestamp(i64::from(index) + 59_999),
                open: Price(close),
                high: Price(close + 1.0),
                low: Price(close - 1.0),
                close: Price(close),
                volume: Quantity(10.0),
                quote_volume: None,
                trades: Some(10),
                taker_buy_base_volume: None,
                taker_buy_quote_volume: None,
                quality: DataQuality::clean(),
            })
        })
        .collect::<Vec<_>>();

    let (best_elapsed_ms, best_events_per_second, best_fills) = bench_shared_replay(&events);

    println!(
        "shared events={} fills={} best_elapsed_ms={} best_throughput_eps={:.0}",
        events.len(),
        best_fills,
        best_elapsed_ms,
        best_events_per_second
    );

    let parallel_events = parallel_events();
    let (parallel_elapsed_ms, parallel_events_per_second, parallel_fills) =
        bench_independent_parallel(&parallel_events);
    println!(
        "independent_parallel events={} fills={} best_elapsed_ms={} best_throughput_eps={:.0}",
        parallel_events.len(),
        parallel_fills,
        parallel_elapsed_ms,
        parallel_events_per_second
    );
}

fn bench_shared_replay(events: &[MarketEvent]) -> (u128, f64, usize) {
    let mut best_events_per_second = 0.0;
    let mut best_elapsed_ms = u128::MAX;
    let mut best_fills = 0usize;

    for _ in 0..5 {
        let registry = built_in_registry();
        let mut strategy = registry
            .create(
                "moving_average_crossover",
                serde_json::json!({"fast": 3, "slow": 8, "quantity": 0.01}),
            )
            .expect("strategy");
        let started = Instant::now();
        let report = BacktestEngine::new(RunConfig {
            telemetry_interval_events: 10_000,
            ..RunConfig::default()
        })
        .run(&mut *strategy, events.iter())
        .expect("benchmark run");
        let elapsed = started.elapsed();
        best_elapsed_ms = best_elapsed_ms.min(elapsed.as_millis());
        best_events_per_second =
            f64::max(best_events_per_second, report.throughput_events_per_second);
        best_fills = report.fills;
    }

    (best_elapsed_ms, best_events_per_second, best_fills)
}

fn bench_independent_parallel(events: &[MarketEvent]) -> (u128, f64, usize) {
    let mut best_events_per_second = 0.0;
    let mut best_elapsed_ms = u128::MAX;
    let mut best_fills = 0usize;

    for _ in 0..5 {
        let started = Instant::now();
        let report = BacktestEngine::new(RunConfig {
            run_mode: janus::RunMode::IndependentPerSymbol,
            telemetry_interval_events: 25_000,
            ..RunConfig::default()
        })
        .run_independent_per_symbol(
            || {
                built_in_registry()
                    .create(
                        "moving_average_crossover",
                        serde_json::json!({"fast": 3, "slow": 8, "quantity": 0.01}),
                    )
                    .expect("strategy")
            },
            events,
        )
        .expect("parallel benchmark run");
        let elapsed = started.elapsed();
        best_elapsed_ms = best_elapsed_ms.min(elapsed.as_millis());
        best_events_per_second =
            f64::max(best_events_per_second, report.throughput_events_per_second);
        best_fills = report.fills;
    }

    (best_elapsed_ms, best_events_per_second, best_fills)
}

fn parallel_events() -> Vec<MarketEvent> {
    let symbols = [
        "BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT", "XRPUSDT", "ADAUSDT", "DOGEUSDT", "AVAXUSDT",
    ];
    let mut events = Vec::with_capacity(symbols.len() * 100_000);
    for index in 0..100_000 {
        for symbol in symbols {
            let instrument = Instrument::new(
                Exchange::new("binance"),
                Symbol::new(symbol),
                MarketType::Spot,
            );
            let close = 100.0 + f64::from(index % 100);
            events.push(MarketEvent::Candle(Candle {
                instrument,
                timeframe: Timeframe::OneMinute,
                open_time: Timestamp(i64::from(index)),
                close_time: Timestamp(i64::from(index) + 59_999),
                open: Price(close),
                high: Price(close + 1.0),
                low: Price(close - 1.0),
                close: Price(close),
                volume: Quantity(10.0),
                quote_volume: None,
                trades: Some(10),
                taker_buy_base_volume: None,
                taker_buy_quote_volume: None,
                quality: DataQuality::clean(),
            }));
        }
    }
    events
}
