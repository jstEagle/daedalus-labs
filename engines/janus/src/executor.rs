use crate::{
    engine::{BacktestEngine, BacktestReport, EngineError, RunMode, RunRequest},
    market::MarketEvent,
    strategy::{StrategyRegistry, built_in_registry},
};
use thiserror::Error;

#[derive(Debug, Error)]
pub enum RunExecutionError {
    #[error("{0}")]
    Strategy(String),
    #[error(transparent)]
    Engine(#[from] EngineError),
}

pub struct RunExecutor {
    registry: StrategyRegistry,
}

impl Default for RunExecutor {
    fn default() -> Self {
        Self::new(built_in_registry())
    }
}

impl RunExecutor {
    #[must_use]
    pub fn new(registry: StrategyRegistry) -> Self {
        Self { registry }
    }

    pub fn execute(
        &self,
        request: &RunRequest,
        events: &[MarketEvent],
    ) -> Result<BacktestReport, RunExecutionError> {
        self.registry
            .create(&request.strategy, request.strategy_config.clone())
            .map_err(|error| RunExecutionError::Strategy(error.to_string()))?;

        let engine = BacktestEngine::new(request.config.clone());
        match request.config.run_mode {
            RunMode::SharedPortfolio => {
                let mut strategy = self
                    .registry
                    .create(&request.strategy, request.strategy_config.clone())
                    .map_err(|error| RunExecutionError::Strategy(error.to_string()))?;
                Ok(engine.run(&mut *strategy, events.iter())?)
            }
            RunMode::IndependentPerSymbol => engine
                .run_independent_per_symbol(
                    || {
                        self.registry
                            .create(&request.strategy, request.strategy_config.clone())
                            .expect("strategy config was validated before parallel run")
                    },
                    events,
                )
                .map_err(Into::into),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::RunExecutor;
    use crate::{
        RunConfig, RunMode, RunRequest,
        market::{
            Candle, DataQuality, Exchange, Instrument, MarketEvent, MarketType, Price, Quantity,
            Symbol, Timeframe, Timestamp,
        },
    };

    fn candle(symbol: &str, timestamp: i64, close: f64) -> MarketEvent {
        MarketEvent::Candle(Candle {
            instrument: Instrument::new(
                Exchange::new("binance"),
                Symbol::new(symbol),
                MarketType::Spot,
            ),
            timeframe: Timeframe::OneMinute,
            open_time: Timestamp(timestamp),
            close_time: Timestamp(timestamp + 59_999),
            open: Price(close),
            high: Price(close),
            low: Price(close),
            close: Price(close),
            volume: Quantity(1.0),
            quote_volume: None,
            trades: Some(1),
            taker_buy_base_volume: None,
            taker_buy_quote_volume: None,
            quality: DataQuality::clean(),
        })
    }

    #[test]
    fn executes_independent_request_with_explicit_metadata() {
        let request = RunRequest {
            strategy: "buy_and_hold".to_owned(),
            strategy_config: serde_json::json!({"quantity": 1.0}),
            config: RunConfig {
                run_mode: RunMode::IndependentPerSymbol,
                ..RunConfig::default()
            },
        };
        let report = RunExecutor::default()
            .execute(
                &request,
                &[candle("BTCUSDT", 1, 100.0), candle("ETHUSDT", 1, 50.0)],
            )
            .expect("run");

        assert_eq!(report.symbols, 2);
        assert_eq!(report.sub_runs.len(), 2);
        assert_eq!(report.starting_cash, 20_000.0);
    }
}
