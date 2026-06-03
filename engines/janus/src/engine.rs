use crate::{
    execution::{ExecutionConfig, Order},
    market::{Candle, MarketEvent},
    portfolio::{AccountConfig, Portfolio, PositionSnapshot},
    strategy::{Decision, Strategy, StrategyContext},
    telemetry::{ProgressRecord, TelemetryFrame},
};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::{borrow::Borrow, collections::BTreeMap, collections::VecDeque, time::Instant};
use thiserror::Error;
use uuid::Uuid;

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum RunMode {
    SharedPortfolio,
    IndependentPerSymbol,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum RunStatus {
    Pending,
    Running,
    Completed,
    Failed,
    Cancelled,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum RunReportMode {
    SharedPortfolio,
    IndependentPerSymbolAggregated,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct RunConfig {
    pub run_mode: RunMode,
    pub strict_data: bool,
    pub account: AccountConfig,
    pub execution: ExecutionConfig,
    pub telemetry_interval_events: usize,
}

impl Default for RunConfig {
    fn default() -> Self {
        Self {
            run_mode: RunMode::SharedPortfolio,
            strict_data: false,
            account: AccountConfig::default(),
            execution: ExecutionConfig::default(),
            telemetry_interval_events: 1,
        }
    }
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct RunRequest {
    pub strategy: String,
    #[serde(default)]
    pub strategy_config: Value,
    #[serde(default)]
    pub config: RunConfig,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct BacktestReport {
    pub run_id: Uuid,
    pub report_mode: RunReportMode,
    pub status: RunStatus,
    pub symbols: usize,
    pub starting_cash: f64,
    pub ending_equity: f64,
    pub max_drawdown: f64,
    pub events_processed: usize,
    pub fills: usize,
    pub realized_pnl: f64,
    pub unrealized_pnl: f64,
    pub total_fees: f64,
    pub throughput_events_per_second: f64,
    pub positions: Vec<PositionSnapshot>,
    #[serde(skip_serializing, skip_deserializing, default)]
    pub portfolio: Portfolio,
    pub progress: Vec<ProgressRecord>,
    pub custom: Vec<(String, Value)>,
    pub sub_runs: Vec<SubRunSummary>,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct SubRunSummary {
    pub symbol: String,
    pub starting_cash: f64,
    pub ending_equity: f64,
    pub events_processed: usize,
    pub fills: usize,
    pub realized_pnl: f64,
    pub unrealized_pnl: f64,
    pub total_fees: f64,
    pub max_drawdown: f64,
}

#[derive(Clone, Debug, Error, Eq, PartialEq)]
pub enum EngineError {
    #[error("events out of order: previous {previous}, current {current}")]
    EventsOutOfOrder { previous: i64, current: i64 },
    #[error("strict data validation rejected event at {timestamp}")]
    StrictDataQuality { timestamp: i64 },
}

pub struct BacktestEngine {
    config: RunConfig,
}

impl BacktestEngine {
    #[must_use]
    pub fn new(config: RunConfig) -> Self {
        Self { config }
    }

    pub fn run<S, I, E>(&self, strategy: &mut S, events: I) -> Result<BacktestReport, EngineError>
    where
        S: Strategy + ?Sized,
        I: IntoIterator<Item = E>,
        E: Borrow<MarketEvent>,
    {
        let events = events.into_iter();
        let expected_events = events.size_hint().1;
        let expected_progress_records = expected_events
            .filter(|_| self.config.telemetry_interval_events > 0)
            .map_or(1, |events| {
                events / self.config.telemetry_interval_events + usize::from(events > 0) + 1
            });
        let run_id = Uuid::new_v4();
        let started = Instant::now();
        let mut portfolio = Portfolio::new(self.config.account);
        let mut previous_timestamp = None;
        let mut pending_orders: VecDeque<(usize, Order)> = VecDeque::with_capacity(16);
        let mut events_processed = 0usize;
        let mut next_order_id = 1u64;
        let mut progress = Vec::with_capacity(expected_progress_records);
        let mut custom = Vec::with_capacity(4);
        let mut peak_equity = self.config.account.initial_cash;
        let mut max_drawdown = 0.0;

        for event in events {
            let event = event.borrow();
            let timestamp = event.timestamp().0;
            if let Some(previous) = previous_timestamp
                && timestamp < previous
            {
                return Err(EngineError::EventsOutOfOrder {
                    previous,
                    current: timestamp,
                });
            }
            previous_timestamp = Some(timestamp);

            if self.config.strict_data && event.quality().has_issue() {
                return Err(EngineError::StrictDataQuality { timestamp });
            }

            portfolio.observe(event);
            let current_candle = match event {
                MarketEvent::Candle(candle) => {
                    execute_due_orders(
                        &mut pending_orders,
                        &mut portfolio,
                        candle,
                        self.config.execution,
                    );
                    Some(candle)
                }
                MarketEvent::FundingRate(_) => None,
            };
            let context = StrategyContext { next_order_id };
            next_order_id += handle_decision(
                strategy.on_event(event, &context),
                &mut pending_orders,
                &mut custom,
                self.config.execution.order_delay_events,
                current_candle,
                &mut portfolio,
                self.config.execution,
            );

            events_processed += 1;
            let equity = portfolio.mark_to_market();
            peak_equity = peak_equity.max(equity);
            if peak_equity > 0.0 {
                max_drawdown = f64::max(max_drawdown, (peak_equity - equity) / peak_equity);
            }

            if self.config.telemetry_interval_events > 0
                && events_processed.is_multiple_of(self.config.telemetry_interval_events)
            {
                progress.push(ProgressRecord::from_portfolio(
                    run_id,
                    RunStatus::Running,
                    events_processed,
                    Some(event.timestamp()),
                    &portfolio,
                    max_drawdown,
                    started.elapsed().as_secs_f64(),
                ));
            }
        }

        let elapsed = started.elapsed().as_secs_f64();
        let ending_equity = portfolio.mark_to_market();
        progress.push(ProgressRecord::from_portfolio(
            run_id,
            RunStatus::Completed,
            events_processed,
            previous_timestamp.map(crate::market::Timestamp),
            &portfolio,
            max_drawdown,
            elapsed,
        ));

        Ok(BacktestReport {
            run_id,
            report_mode: RunReportMode::SharedPortfolio,
            status: RunStatus::Completed,
            symbols: portfolio.position_snapshots().len().max(1),
            starting_cash: self.config.account.initial_cash,
            ending_equity,
            max_drawdown,
            events_processed,
            fills: portfolio.fills().len(),
            realized_pnl: portfolio.realized_pnl(),
            unrealized_pnl: portfolio.unrealized_pnl(),
            total_fees: portfolio.total_fees(),
            throughput_events_per_second: if elapsed > 0.0 {
                events_processed as f64 / elapsed
            } else {
                events_processed as f64
            },
            positions: portfolio.position_snapshots(),
            portfolio,
            progress,
            custom,
            sub_runs: Vec::new(),
        })
    }

    pub fn run_independent_per_symbol<F>(
        &self,
        make_strategy: F,
        events: &[MarketEvent],
    ) -> Result<BacktestReport, EngineError>
    where
        F: Fn() -> Box<dyn Strategy> + Sync,
    {
        use rayon::prelude::*;

        let started = Instant::now();
        let mut grouped = BTreeMap::new();
        for event in events {
            grouped
                .entry(event.instrument().clone())
                .or_insert_with(Vec::new)
                .push(event);
        }

        let mut reports = grouped
            .into_par_iter()
            .map(|(_instrument, events)| {
                let mut strategy = make_strategy();
                Self::new(self.config.clone()).run(&mut *strategy, events)
            })
            .collect::<Result<Vec<_>, _>>()?;

        reports.sort_by_key(report_symbol);

        let elapsed = started.elapsed().as_secs_f64();
        let run_id = Uuid::new_v4();
        let symbols = reports.len();
        let starting_cash = self.config.account.initial_cash * symbols as f64;
        let ending_equity = reports.iter().map(|report| report.ending_equity).sum();
        let events_processed = reports.iter().map(|report| report.events_processed).sum();
        let fills = reports.iter().map(|report| report.fills).sum();
        let realized_pnl = reports.iter().map(|report| report.realized_pnl).sum();
        let unrealized_pnl = reports.iter().map(|report| report.unrealized_pnl).sum();
        let total_fees = reports.iter().map(|report| report.total_fees).sum();
        let max_drawdown = reports
            .iter()
            .map(|report| report.max_drawdown)
            .fold(0.0, f64::max);
        let positions = reports
            .iter()
            .flat_map(|report| report.positions.clone())
            .collect();
        let progress = reports
            .iter()
            .filter_map(|report| report.progress.last().cloned())
            .collect();
        let sub_runs = reports
            .iter()
            .map(|report| SubRunSummary {
                symbol: report_symbol(report),
                starting_cash: report.starting_cash,
                ending_equity: report.ending_equity,
                events_processed: report.events_processed,
                fills: report.fills,
                realized_pnl: report.realized_pnl,
                unrealized_pnl: report.unrealized_pnl,
                total_fees: report.total_fees,
                max_drawdown: report.max_drawdown,
            })
            .collect();
        let custom = reports
            .into_iter()
            .flat_map(|report| report.custom)
            .collect();

        Ok(BacktestReport {
            run_id,
            report_mode: RunReportMode::IndependentPerSymbolAggregated,
            status: RunStatus::Completed,
            symbols,
            starting_cash,
            ending_equity,
            max_drawdown,
            events_processed,
            fills,
            realized_pnl,
            unrealized_pnl,
            total_fees,
            throughput_events_per_second: if elapsed > 0.0 {
                events_processed as f64 / elapsed
            } else {
                events_processed as f64
            },
            positions,
            portfolio: Portfolio::new(self.config.account),
            progress,
            custom,
            sub_runs,
        })
    }
}

fn report_symbol(report: &BacktestReport) -> String {
    report.positions.first().map_or_else(
        || "<flat>".to_owned(),
        |position| position.symbol.to_string(),
    )
}

fn execute_due_orders(
    pending_orders: &mut VecDeque<(usize, Order)>,
    portfolio: &mut Portfolio,
    candle: &crate::market::Candle,
    execution: ExecutionConfig,
) {
    let mut checked = 0usize;
    let orders_to_check = pending_orders.len();
    while checked < orders_to_check {
        let Some((remaining_delay, order)) = pending_orders.pop_front() else {
            break;
        };
        checked += 1;
        if order.instrument != candle.instrument {
            pending_orders.push_back((remaining_delay, order));
        } else if remaining_delay > 0 {
            pending_orders.push_back((remaining_delay - 1, order));
        } else {
            fill_order(portfolio, candle, order, execution);
        }
    }
}

fn handle_decision(
    decision: Decision,
    pending_orders: &mut VecDeque<(usize, Order)>,
    custom: &mut Vec<(String, Value)>,
    order_delay_events: usize,
    current_candle: Option<&Candle>,
    portfolio: &mut Portfolio,
    execution: ExecutionConfig,
) -> u64 {
    match decision {
        Decision::Hold => 0,
        Decision::Order(order) => {
            queue_or_fill(
                order,
                pending_orders,
                order_delay_events,
                current_candle,
                portfolio,
                execution,
            );
            1
        }
        Decision::Orders(orders) => {
            let order_count = orders.len();
            for order in orders {
                queue_or_fill(
                    order,
                    pending_orders,
                    order_delay_events,
                    current_candle,
                    portfolio,
                    execution,
                );
            }
            u64::try_from(order_count).unwrap_or(0)
        }
        Decision::Custom {
            channel,
            payload,
            orders,
        } => {
            custom.push((channel, payload));
            let order_count = orders.len();
            for order in orders {
                queue_or_fill(
                    order,
                    pending_orders,
                    order_delay_events,
                    current_candle,
                    portfolio,
                    execution,
                );
            }
            u64::try_from(order_count).unwrap_or(0)
        }
    }
}

fn queue_or_fill(
    order: Order,
    pending_orders: &mut VecDeque<(usize, Order)>,
    order_delay_events: usize,
    current_candle: Option<&Candle>,
    portfolio: &mut Portfolio,
    execution: ExecutionConfig,
) {
    if order_delay_events == 0
        && let Some(candle) = current_candle
        && order.instrument == candle.instrument
    {
        fill_order(portfolio, candle, order, execution);
        return;
    }

    pending_orders.push_back((order_delay_events, order));
}

fn fill_order(
    portfolio: &mut Portfolio,
    candle: &Candle,
    order: Order,
    execution: ExecutionConfig,
) {
    let price = execution.fill_price(candle.reference_price(), order.side);
    let fee = execution.fee(price, order.quantity);
    portfolio.apply_fill(order, candle.open_time, price, fee);
}

impl From<&BacktestReport> for TelemetryFrame {
    fn from(report: &BacktestReport) -> Self {
        Self {
            run_id: report.run_id,
            status: report.status,
            progress: report.progress.last().cloned(),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::{BacktestEngine, EngineError, RunConfig};
    use crate::{
        market::{
            Candle, DataQuality, Exchange, Instrument, MarketEvent, MarketType, Price, Quantity,
            Symbol, Timeframe, Timestamp,
        },
        strategy::built_in_registry,
    };

    fn candle(ts: i64, close: f64) -> MarketEvent {
        MarketEvent::Candle(Candle {
            instrument: Instrument::new(
                Exchange::new("binance"),
                Symbol::new("BTCUSDT"),
                MarketType::Spot,
            ),
            timeframe: Timeframe::OneMinute,
            open_time: Timestamp(ts),
            close_time: Timestamp(ts + 59_999),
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

    fn symbol_candle(ts: i64, symbol: &str, close: f64) -> MarketEvent {
        MarketEvent::Candle(Candle {
            instrument: Instrument::new(
                Exchange::new("binance"),
                Symbol::new(symbol),
                MarketType::Spot,
            ),
            timeframe: Timeframe::OneMinute,
            open_time: Timestamp(ts),
            close_time: Timestamp(ts + 59_999),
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
    fn runs_shared_portfolio_backtest() {
        let registry = built_in_registry();
        let mut strategy = registry
            .create("buy_and_hold", serde_json::json!({"quantity": 1.0}))
            .expect("strategy");
        let engine = BacktestEngine::new(RunConfig::default());
        let report = engine
            .run(&mut *strategy, vec![candle(1, 100.0), candle(2, 110.0)])
            .expect("run");

        assert_eq!(report.events_processed, 2);
        assert_eq!(report.fills, 1);
        assert_eq!(report.ending_equity, 10_009.9);
        assert!(!report.progress.is_empty());
    }

    #[test]
    fn rejects_out_of_order_events() {
        let registry = built_in_registry();
        let mut strategy = registry
            .create("buy_and_hold", serde_json::Value::Null)
            .expect("strategy");
        let engine = BacktestEngine::new(RunConfig::default());
        let error = engine
            .run(&mut *strategy, vec![candle(2, 100.0), candle(1, 100.0)])
            .expect_err("ordering checked");
        assert_eq!(
            error,
            EngineError::EventsOutOfOrder {
                previous: 2,
                current: 1
            }
        );
    }

    #[test]
    fn strict_mode_rejects_quality_issues() {
        let mut bad = candle(1, 100.0);
        let MarketEvent::Candle(candle) = &mut bad else {
            unreachable!();
        };
        candle.quality.missing = true;
        let registry = built_in_registry();
        let mut strategy = registry
            .create("buy_and_hold", serde_json::Value::Null)
            .expect("strategy");
        let engine = BacktestEngine::new(RunConfig {
            strict_data: true,
            ..RunConfig::default()
        });
        assert_eq!(
            engine.run(&mut *strategy, vec![bad]).expect_err("strict"),
            EngineError::StrictDataQuality { timestamp: 1 }
        );
    }

    #[test]
    fn runs_independent_symbols_in_parallel_and_aggregates() {
        let events = vec![
            symbol_candle(1, "BTCUSDT", 100.0),
            symbol_candle(1, "ETHUSDT", 50.0),
            symbol_candle(2, "BTCUSDT", 110.0),
            symbol_candle(2, "ETHUSDT", 60.0),
        ];
        let engine = BacktestEngine::new(RunConfig::default());
        let report = engine
            .run_independent_per_symbol(
                || {
                    built_in_registry()
                        .create("buy_and_hold", serde_json::json!({"quantity": 1.0}))
                        .expect("strategy")
                },
                &events,
            )
            .expect("parallel independent run");

        assert_eq!(report.starting_cash, 20_000.0);
        assert_eq!(report.events_processed, 4);
        assert_eq!(report.fills, 2);
        assert_eq!(report.positions.len(), 2);
        assert_eq!(report.ending_equity, 20_019.85);
    }
}
