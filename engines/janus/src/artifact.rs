use crate::engine::BacktestReport;
use serde::{Deserialize, Serialize};
use std::{
    fs::{self, File},
    io::Write,
    path::{Path, PathBuf},
};
use thiserror::Error;

#[derive(Clone, Debug, Eq, PartialEq, Serialize, Deserialize)]
pub struct ArtifactSet {
    pub output_dir: PathBuf,
    pub run_summary: PathBuf,
    pub metrics: PathBuf,
    pub progress: PathBuf,
    pub equity_curve: PathBuf,
    pub visual_report: PathBuf,
    pub fills: Option<PathBuf>,
    pub positions: Option<PathBuf>,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize, Deserialize)]
pub struct ArtifactConfig {
    pub run_summary: bool,
    pub metrics: bool,
    pub progress: bool,
    pub equity_curve: bool,
    pub visual_report: bool,
    pub fills: bool,
    pub positions: bool,
}

impl ArtifactConfig {
    #[must_use]
    pub fn standard() -> Self {
        Self {
            run_summary: true,
            metrics: true,
            progress: true,
            equity_curve: true,
            visual_report: true,
            fills: false,
            positions: false,
        }
    }

    #[must_use]
    pub fn debug() -> Self {
        Self {
            fills: true,
            positions: true,
            ..Self::standard()
        }
    }
}

#[derive(Debug, Error)]
pub enum ArtifactError {
    #[error("io error: {0}")]
    Io(String),
    #[error("serialization error: {0}")]
    Serde(String),
    #[error("csv error: {0}")]
    Csv(String),
}

impl From<std::io::Error> for ArtifactError {
    fn from(error: std::io::Error) -> Self {
        Self::Io(error.to_string())
    }
}

pub fn write_artifacts(
    report: &BacktestReport,
    output_dir: &Path,
    debug_outputs: bool,
) -> Result<ArtifactSet, ArtifactError> {
    let config = if debug_outputs {
        ArtifactConfig::debug()
    } else {
        ArtifactConfig::standard()
    };
    write_artifacts_with_config(report, output_dir, config)
}

pub fn write_artifacts_with_config(
    report: &BacktestReport,
    output_dir: &Path,
    config: ArtifactConfig,
) -> Result<ArtifactSet, ArtifactError> {
    fs::create_dir_all(output_dir)?;
    let run_summary = output_dir.join("run_summary.json");
    let metrics = output_dir.join("metrics.json");
    let progress = output_dir.join("progress.jsonl");
    let equity_curve = output_dir.join("equity_curve.csv");
    let visual_report = output_dir.join("visual_report.html");

    if config.run_summary {
        write_json(&run_summary, report)?;
    }
    if config.metrics {
        write_json(
            &metrics,
            &serde_json::json!({
                "report_mode": report.report_mode,
                "symbols": report.symbols,
                "starting_cash": report.starting_cash,
                "ending_equity": report.ending_equity,
                "max_drawdown": report.max_drawdown,
                "events_processed": report.events_processed,
                "fills": report.fills,
                "realized_pnl": report.realized_pnl,
                "unrealized_pnl": report.unrealized_pnl,
                "total_fees": report.total_fees,
                "throughput_events_per_second": report.throughput_events_per_second,
            }),
        )?;
    }
    if config.progress {
        write_progress(report, &progress)?;
    }
    if config.equity_curve {
        write_equity_curve(report, &equity_curve)?;
    }
    if config.visual_report {
        write_visual_report(report, &visual_report)?;
    }

    let fills = if config.fills {
        let path = output_dir.join("fills.csv");
        write_fills(report, &path)?;
        Some(path)
    } else {
        None
    };
    let positions = if config.positions {
        let path = output_dir.join("positions.csv");
        write_positions(report, &path)?;
        Some(path)
    } else {
        None
    };

    Ok(ArtifactSet {
        output_dir: output_dir.to_path_buf(),
        run_summary,
        metrics,
        progress,
        equity_curve,
        visual_report,
        fills,
        positions,
    })
}

fn write_json(path: &Path, value: &impl Serialize) -> Result<(), ArtifactError> {
    let file = File::create(path)?;
    serde_json::to_writer_pretty(file, value)
        .map_err(|error| ArtifactError::Serde(error.to_string()))
}

fn write_visual_report(report: &BacktestReport, path: &Path) -> Result<(), ArtifactError> {
    let html = crate::report::render_report_html(report)
        .map_err(|error| ArtifactError::Serde(error.to_string()))?;
    fs::write(path, html).map_err(ArtifactError::from)
}

fn write_progress(report: &BacktestReport, path: &Path) -> Result<(), ArtifactError> {
    let mut file = File::create(path)?;
    for record in &report.progress {
        serde_json::to_writer(&mut file, record)
            .map_err(|error| ArtifactError::Serde(error.to_string()))?;
        file.write_all(b"\n")?;
    }
    Ok(())
}

fn write_equity_curve(report: &BacktestReport, path: &Path) -> Result<(), ArtifactError> {
    let mut writer =
        csv::Writer::from_path(path).map_err(|error| ArtifactError::Csv(error.to_string()))?;
    writer
        .write_record([
            "events_processed",
            "timestamp",
            "equity",
            "cash",
            "drawdown",
        ])
        .map_err(|error| ArtifactError::Csv(error.to_string()))?;
    for record in &report.progress {
        writer
            .write_record([
                record.events_processed.to_string(),
                record
                    .timestamp
                    .map_or(String::new(), |timestamp| timestamp.0.to_string()),
                record.equity.to_string(),
                record.cash.to_string(),
                record.drawdown.to_string(),
            ])
            .map_err(|error| ArtifactError::Csv(error.to_string()))?;
    }
    writer
        .flush()
        .map_err(|error| ArtifactError::Io(error.to_string()))
}

fn write_fills(report: &BacktestReport, path: &Path) -> Result<(), ArtifactError> {
    let mut writer =
        csv::Writer::from_path(path).map_err(|error| ArtifactError::Csv(error.to_string()))?;
    writer
        .write_record([
            "order_id",
            "timestamp",
            "exchange",
            "symbol",
            "side",
            "price",
            "quantity",
            "fee",
        ])
        .map_err(|error| ArtifactError::Csv(error.to_string()))?;
    for fill in report.portfolio.fills() {
        writer
            .write_record([
                fill.order_id.0.to_string(),
                fill.timestamp.0.to_string(),
                fill.instrument.exchange.to_string(),
                fill.instrument.symbol.to_string(),
                format!("{:?}", fill.side),
                fill.price.0.to_string(),
                fill.quantity.0.to_string(),
                fill.fee.to_string(),
            ])
            .map_err(|error| ArtifactError::Csv(error.to_string()))?;
    }
    writer
        .flush()
        .map_err(|error| ArtifactError::Io(error.to_string()))
}

fn write_positions(report: &BacktestReport, path: &Path) -> Result<(), ArtifactError> {
    let mut writer =
        csv::Writer::from_path(path).map_err(|error| ArtifactError::Csv(error.to_string()))?;
    writer
        .write_record([
            "symbol",
            "quantity",
            "average_entry",
            "mark_price",
            "realized_pnl",
            "unrealized_pnl",
        ])
        .map_err(|error| ArtifactError::Csv(error.to_string()))?;
    for position in &report.positions {
        writer
            .write_record([
                position.symbol.to_string(),
                position.quantity.to_string(),
                position.average_entry.to_string(),
                position.mark_price.to_string(),
                position.realized_pnl.to_string(),
                position.unrealized_pnl.to_string(),
            ])
            .map_err(|error| ArtifactError::Csv(error.to_string()))?;
    }
    writer
        .flush()
        .map_err(|error| ArtifactError::Io(error.to_string()))
}

#[cfg(test)]
mod tests {
    use super::write_artifacts;
    use crate::{RunConfig, engine::BacktestEngine, strategy::built_in_registry};

    #[test]
    fn writes_artifacts_for_empty_run() {
        let temp = tempfile::tempdir().expect("tempdir");
        let registry = built_in_registry();
        let mut strategy = registry
            .create("buy_and_hold", serde_json::Value::Null)
            .expect("strategy");
        let report = BacktestEngine::new(RunConfig::default())
            .run(&mut *strategy, Vec::<crate::market::MarketEvent>::new())
            .expect("run");
        let artifacts = write_artifacts(&report, temp.path(), true).expect("artifacts");
        assert!(artifacts.run_summary.exists());
        assert!(artifacts.metrics.exists());
        assert!(artifacts.progress.exists());
        assert!(artifacts.equity_curve.exists());
        assert!(artifacts.visual_report.exists());
        assert!(artifacts.fills.expect("fills").exists());
    }
}
