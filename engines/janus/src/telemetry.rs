use crate::{engine::RunStatus, market::Timestamp, portfolio::Portfolio};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct ProgressRecord {
    pub run_id: Uuid,
    pub status: RunStatus,
    pub events_processed: usize,
    pub timestamp: Option<Timestamp>,
    pub equity: f64,
    pub cash: f64,
    pub gross_exposure: f64,
    pub net_exposure: f64,
    pub drawdown: f64,
    pub realized_pnl: f64,
    pub unrealized_pnl: f64,
    pub throughput_events_per_second: f64,
}

impl ProgressRecord {
    #[must_use]
    pub fn from_portfolio(
        run_id: Uuid,
        status: RunStatus,
        events_processed: usize,
        timestamp: Option<Timestamp>,
        portfolio: &Portfolio,
        drawdown: f64,
        elapsed_seconds: f64,
    ) -> Self {
        Self {
            run_id,
            status,
            events_processed,
            timestamp,
            equity: portfolio.mark_to_market(),
            cash: portfolio.cash(),
            gross_exposure: portfolio.gross_exposure(),
            net_exposure: portfolio.net_exposure(),
            drawdown,
            realized_pnl: portfolio.realized_pnl(),
            unrealized_pnl: portfolio.unrealized_pnl(),
            throughput_events_per_second: if elapsed_seconds > 0.0 {
                events_processed as f64 / elapsed_seconds
            } else {
                events_processed as f64
            },
        }
    }
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct TelemetryFrame {
    pub run_id: Uuid,
    pub status: RunStatus,
    pub progress: Option<ProgressRecord>,
}
