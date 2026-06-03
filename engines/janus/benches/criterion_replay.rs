use criterion::{Criterion, criterion_group, criterion_main};
use janus::{
    BacktestEngine, Candle, DataQuality, Exchange, Instrument, MarketEvent, MarketType, Price,
    Quantity, RunConfig, Symbol, Timeframe, Timestamp, built_in_registry,
};

fn events(count: i32) -> Vec<MarketEvent> {
    let instrument = Instrument::new(
        Exchange::new("binance"),
        Symbol::new("BTCUSDT"),
        MarketType::Spot,
    );
    (0..count)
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
        .collect()
}

fn shared_replay(c: &mut Criterion) {
    let events = events(10_000);
    c.bench_function("shared_ma_replay_10k", |b| {
        b.iter(|| {
            let registry = built_in_registry();
            let mut strategy = registry
                .create(
                    "moving_average_crossover",
                    serde_json::json!({"fast": 3, "slow": 8, "quantity": 0.01}),
                )
                .expect("strategy");
            BacktestEngine::new(RunConfig {
                telemetry_interval_events: 10_000,
                ..RunConfig::default()
            })
            .run(&mut *strategy, events.iter())
            .expect("run")
        });
    });
}

criterion_group!(benches, shared_replay);
criterion_main!(benches);
