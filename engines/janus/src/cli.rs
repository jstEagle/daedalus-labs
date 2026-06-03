use crate::{
    artifact::write_artifacts,
    engine::{BacktestEngine, RunConfig, RunMode, RunRequest},
    executor::RunExecutor,
    ingest::{
        IngestFormat, IngestOptions, SourceFormat, inspect_data, load_events,
        write_normalized_jsonl,
    },
    market::{Exchange, MarketType, Symbol, Timeframe},
    service,
    strategy::built_in_registry,
};
use anyhow::Context;
use clap::{Parser, Subcommand, ValueEnum};
use rand::{Rng, SeedableRng, rngs::StdRng};
use rayon::prelude::*;
use serde_json::Value;
use std::path::PathBuf;

#[derive(Parser, Debug)]
#[command(name = "janus", about = "Rust crypto backtesting engine")]
pub struct Cli {
    #[command(subcommand)]
    pub command: Command,
}

#[derive(Subcommand, Debug)]
pub enum Command {
    Import(ImportCommand),
    Inspect(InspectCommand),
    Run(RunCommand),
    Sweep(SweepCommand),
    Summarize(SummarizeCommand),
    Serve(ServeCommand),
    Strategies,
}

#[derive(Clone, Debug, clap::Args)]
pub struct ImportCommand {
    #[arg(long)]
    pub input: PathBuf,
    #[arg(long)]
    pub output: PathBuf,
    #[arg(long, value_enum, default_value_t = CliFormat::Csv)]
    pub format: CliFormat,
    #[arg(long, value_enum, default_value_t = CliSourceFormat::BinanceKline)]
    pub source_format: CliSourceFormat,
    #[arg(long, default_value = "binance")]
    pub exchange: String,
    #[arg(long)]
    pub symbol: String,
    #[arg(long, value_enum, default_value_t = CliMarketType::Spot)]
    pub market_type: CliMarketType,
    #[arg(long, value_enum, default_value_t = CliTimeframe::OneMinute)]
    pub timeframe: CliTimeframe,
    #[arg(long)]
    pub strict: bool,
}

#[derive(Clone, Debug, clap::Args)]
pub struct InspectCommand {
    #[arg(long)]
    pub input: PathBuf,
    #[arg(long, value_enum, default_value_t = CliFormat::Jsonl)]
    pub format: CliFormat,
    #[arg(long, value_enum, default_value_t = CliSourceFormat::BinanceKline)]
    pub source_format: CliSourceFormat,
    #[arg(long, default_value = "binance")]
    pub exchange: String,
    #[arg(long, default_value = "BTCUSDT")]
    pub symbol: String,
}

#[derive(Clone, Debug, clap::Args)]
pub struct RunCommand {
    #[arg(long)]
    pub input: PathBuf,
    #[arg(long)]
    pub output_dir: PathBuf,
    #[arg(long, default_value = "buy_and_hold")]
    pub strategy: String,
    #[arg(long, default_value = "null")]
    pub strategy_config: String,
    #[arg(long, value_enum, default_value_t = CliFormat::Jsonl)]
    pub format: CliFormat,
    #[arg(long, value_enum, default_value_t = CliSourceFormat::BinanceKline)]
    pub source_format: CliSourceFormat,
    #[arg(long, default_value = "binance")]
    pub exchange: String,
    #[arg(long, default_value = "BTCUSDT")]
    pub symbol: String,
    #[arg(long)]
    pub debug_outputs: bool,
    #[arg(long, value_enum, default_value_t = CliRunMode::SharedPortfolio)]
    pub run_mode: CliRunMode,
    #[arg(long)]
    pub threads: Option<usize>,
    #[arg(long, default_value_t = 10_000)]
    pub telemetry_interval_events: usize,
}

#[derive(Clone, Debug, clap::Args)]
pub struct SweepCommand {
    #[arg(long)]
    pub input: PathBuf,
    #[arg(long)]
    pub output_dir: PathBuf,
    #[arg(long, default_value_t = 8)]
    pub variants: usize,
    #[arg(long)]
    pub threads: Option<usize>,
}

#[derive(Clone, Debug, clap::Args)]
pub struct SummarizeCommand {
    #[arg(long)]
    pub run_dir: PathBuf,
}

#[derive(Clone, Debug, clap::Args)]
pub struct ServeCommand {
    #[arg(long, default_value = "127.0.0.1:7878")]
    pub bind: String,
}

#[derive(Clone, Copy, Debug, ValueEnum)]
pub enum CliFormat {
    Csv,
    Json,
    Jsonl,
    Zip,
}

#[derive(Clone, Copy, Debug, ValueEnum)]
pub enum CliSourceFormat {
    BinanceKline,
}

#[derive(Clone, Copy, Debug, ValueEnum)]
pub enum CliMarketType {
    Spot,
    Perpetual,
}

#[derive(Clone, Copy, Debug, ValueEnum)]
pub enum CliTimeframe {
    OneMinute,
    FiveMinutes,
    FifteenMinutes,
    OneHour,
    OneDay,
}

#[derive(Clone, Copy, Debug, ValueEnum)]
pub enum CliRunMode {
    SharedPortfolio,
    IndependentPerSymbol,
}

pub async fn run_cli(cli: Cli) -> anyhow::Result<()> {
    match cli.command {
        Command::Import(command) => import(command),
        Command::Inspect(command) => inspect(command),
        Command::Run(command) => run_backtest(command),
        Command::Sweep(command) => sweep(command),
        Command::Summarize(command) => summarize(command),
        Command::Serve(command) => service::serve(&command.bind).await,
        Command::Strategies => {
            for descriptor in built_in_registry().descriptors() {
                println!("{}\t{}", descriptor.name, descriptor.description);
            }
            Ok(())
        }
    }
}

fn import(command: ImportCommand) -> anyhow::Result<()> {
    let options = options(
        command.format,
        command.source_format,
        &command.exchange,
        &command.symbol,
        command.market_type,
        command.timeframe,
        command.strict,
    );
    let events = load_events(&command.input, &options)?;
    write_normalized_jsonl(&events, &command.output)?;
    println!("{}", serde_json::to_string_pretty(&inspect_data(&events))?);
    Ok(())
}

fn inspect(command: InspectCommand) -> anyhow::Result<()> {
    let options = options(
        command.format,
        command.source_format,
        &command.exchange,
        &command.symbol,
        CliMarketType::Spot,
        CliTimeframe::OneMinute,
        false,
    );
    let events = load_events(&command.input, &options)?;
    println!("{}", serde_json::to_string_pretty(&inspect_data(&events))?);
    Ok(())
}

fn run_backtest(command: RunCommand) -> anyhow::Result<()> {
    let options = options(
        command.format,
        command.source_format,
        &command.exchange,
        &command.symbol,
        CliMarketType::Spot,
        CliTimeframe::OneMinute,
        false,
    );
    let events = load_events(&command.input, &options)?;
    let strategy_config: Value =
        serde_json::from_str(&command.strategy_config).context("invalid strategy config JSON")?;
    built_in_registry().create(&command.strategy, strategy_config.clone())?;
    let run_mode = match command.run_mode {
        CliRunMode::SharedPortfolio => RunMode::SharedPortfolio,
        CliRunMode::IndependentPerSymbol => RunMode::IndependentPerSymbol,
    };
    let run_config = RunConfig {
        run_mode,
        telemetry_interval_events: command.telemetry_interval_events,
        ..RunConfig::default()
    };
    let request = RunRequest {
        strategy: command.strategy.clone(),
        strategy_config,
        config: run_config,
    };
    let report = run_with_optional_pool(command.threads, || {
        RunExecutor::default()
            .execute(&request, &events)
            .map_err(anyhow::Error::from)
    })??;
    let artifacts = write_artifacts(&report, &command.output_dir, command.debug_outputs)?;
    println!("{}", serde_json::to_string_pretty(&artifacts)?);
    Ok(())
}

fn sweep(command: SweepCommand) -> anyhow::Result<()> {
    let options = options(
        CliFormat::Jsonl,
        CliSourceFormat::BinanceKline,
        "binance",
        "BTCUSDT",
        CliMarketType::Spot,
        CliTimeframe::OneMinute,
        false,
    );
    let events = load_events(&command.input, &options)?;
    std::fs::create_dir_all(&command.output_dir)?;
    let results: anyhow::Result<Vec<_>> = run_with_optional_pool(command.threads, || {
        (0..command.variants)
            .into_par_iter()
            .map(|index| {
                let mut rng = StdRng::seed_from_u64(index as u64);
                let threshold = rng.random_range(25.0..250.0);
                let config = serde_json::json!({
                    "lookback": 3 + index % 8,
                    "threshold_bps": threshold,
                    "quantity": 1.0
                });
                let registry = built_in_registry();
                let mut strategy = registry.create("momentum_breakout", config)?;
                let report =
                    BacktestEngine::new(RunConfig::default()).run(&mut *strategy, events.iter())?;
                Ok(serde_json::json!({
                    "variant": index,
                    "ending_equity": report.ending_equity,
                    "fills": report.fills,
                    "max_drawdown": report.max_drawdown
                }))
            })
            .collect()
    })?;
    let path = command.output_dir.join("sweep_results.json");
    std::fs::write(path, serde_json::to_vec_pretty(&results?)?)?;
    Ok(())
}

fn run_with_optional_pool<R>(
    threads: Option<usize>,
    work: impl FnOnce() -> R + Send,
) -> anyhow::Result<R>
where
    R: Send,
{
    if let Some(threads) = threads {
        let pool = rayon::ThreadPoolBuilder::new()
            .num_threads(threads)
            .build()?;
        Ok(pool.install(work))
    } else {
        Ok(work())
    }
}

fn summarize(command: SummarizeCommand) -> anyhow::Result<()> {
    let path = command.run_dir.join("metrics.json");
    let metrics: Value = serde_json::from_reader(std::fs::File::open(path)?)?;
    println!("{}", serde_json::to_string_pretty(&metrics)?);
    Ok(())
}

fn options(
    format: CliFormat,
    source_format: CliSourceFormat,
    exchange: &str,
    symbol: &str,
    market_type: CliMarketType,
    timeframe: CliTimeframe,
    strict: bool,
) -> IngestOptions {
    IngestOptions {
        format: match format {
            CliFormat::Csv => IngestFormat::Csv,
            CliFormat::Json => IngestFormat::Json,
            CliFormat::Jsonl => IngestFormat::Jsonl,
            CliFormat::Zip => IngestFormat::Zip,
        },
        source_format: match source_format {
            CliSourceFormat::BinanceKline => SourceFormat::BinanceKline,
        },
        exchange: Exchange::new(exchange),
        symbol: Symbol::new(symbol),
        market_type: match market_type {
            CliMarketType::Spot => MarketType::Spot,
            CliMarketType::Perpetual => MarketType::Perpetual,
        },
        timeframe: match timeframe {
            CliTimeframe::OneMinute => Timeframe::OneMinute,
            CliTimeframe::FiveMinutes => Timeframe::FiveMinutes,
            CliTimeframe::FifteenMinutes => Timeframe::FifteenMinutes,
            CliTimeframe::OneHour => Timeframe::OneHour,
            CliTimeframe::OneDay => Timeframe::OneDay,
        },
        strict,
    }
}

#[must_use]
pub fn request_from_parts(
    strategy: String,
    strategy_config: Value,
    config: RunConfig,
) -> RunRequest {
    RunRequest {
        strategy,
        strategy_config,
        config,
    }
}
