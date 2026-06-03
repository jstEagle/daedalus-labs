//! Janus is a deterministic event-driven crypto backtesting engine.
//!
//! The crate is Rust-first and OHLCV-first. It models exchange, symbol, market
//! type, data quality, execution assumptions, portfolio accounting, strategy
//! registration, telemetry, and artifact output as explicit contracts.

#![allow(
    clippy::cast_precision_loss,
    clippy::cast_possible_truncation,
    clippy::float_cmp,
    clippy::missing_errors_doc,
    clippy::missing_panics_doc,
    clippy::needless_pass_by_value,
    clippy::struct_excessive_bools,
    clippy::too_many_lines
)]

pub mod artifact;
pub mod cli;
pub mod engine;
pub mod execution;
pub mod executor;
pub mod ingest;
pub mod market;
pub mod portfolio;
pub mod report;
pub mod service;
pub mod strategy;
pub mod telemetry;

pub use artifact::{
    ArtifactConfig, ArtifactError, ArtifactSet, write_artifacts, write_artifacts_with_config,
};
pub use engine::{
    BacktestEngine, BacktestReport, EngineError, RunConfig, RunMode, RunReportMode, RunRequest,
    RunStatus, SubRunSummary,
};
pub use execution::{AmbiguousCandlePolicy, ExecutionConfig, Order, OrderId, OrderType};
pub use executor::{RunExecutionError, RunExecutor};
pub use ingest::{
    DataCatalog, IngestError, IngestFormat, IngestOptions, SourceFormat, inspect_data, load_events,
};
pub use market::{
    Candle, DataQuality, Exchange, FundingRate, Instrument, MarketEvent, MarketType, Price,
    Quantity, Side, Symbol, Timeframe, Timestamp,
};
pub use portfolio::{AccountConfig, AccountingKind, Fill, Portfolio, PositionSnapshot};
pub use report::render_report_html;
pub use strategy::{Decision, Strategy, StrategyDescriptor, StrategyRegistry, built_in_registry};
pub use telemetry::{ProgressRecord, TelemetryFrame};
