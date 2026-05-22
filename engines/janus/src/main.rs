#![allow(clippy::missing_errors_doc)]

use clap::Parser;

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    janus::cli::run_cli(janus::cli::Cli::parse()).await
}
