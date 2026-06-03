use assert_cmd::Command;
use predicates::prelude::*;
use std::{fs, path::Path};

fn write_fixture(path: &Path) {
    fs::write(
        path,
        "1,100,101,99,100,10,59999,1000,10\n60000,100,112,99,110,12,119999,1200,12\n",
    )
    .expect("fixture");
}

#[test]
fn cli_import_inspect_run_and_summarize() {
    let temp = tempfile::tempdir().expect("tempdir");
    let csv = temp.path().join("binance.csv");
    let jsonl = temp.path().join("btc.jsonl");
    let run_dir = temp.path().join("run");
    write_fixture(&csv);

    Command::cargo_bin("janus")
        .expect("janus bin")
        .args([
            "import",
            "--input",
            csv.to_str().expect("path"),
            "--output",
            jsonl.to_str().expect("path"),
            "--format",
            "csv",
            "--source-format",
            "binance-kline",
            "--exchange",
            "binance",
            "--symbol",
            "BTCUSDT",
        ])
        .assert()
        .success()
        .stdout(predicate::str::contains("\"events\": 2"));

    Command::cargo_bin("janus")
        .expect("janus bin")
        .args([
            "inspect",
            "--input",
            jsonl.to_str().expect("path"),
            "--format",
            "jsonl",
        ])
        .assert()
        .success()
        .stdout(predicate::str::contains("\"quality_issues\": 0"));

    Command::cargo_bin("janus")
        .expect("janus bin")
        .args([
            "run",
            "--input",
            jsonl.to_str().expect("path"),
            "--output-dir",
            run_dir.to_str().expect("path"),
            "--strategy",
            "buy_and_hold",
            "--strategy-config",
            "{\"quantity\":1.0}",
            "--debug-outputs",
        ])
        .assert()
        .success();

    assert!(run_dir.join("run_summary.json").exists());
    assert!(run_dir.join("metrics.json").exists());
    assert!(run_dir.join("fills.csv").exists());
    assert!(
        fs::read_to_string(run_dir.join("visual_report.html"))
            .expect("visual report")
            .contains("Janus Visual Report")
    );

    Command::cargo_bin("janus")
        .expect("janus bin")
        .args(["summarize", "--run-dir", run_dir.to_str().expect("path")])
        .assert()
        .success()
        .stdout(predicate::str::contains("\"fills\": 1"));
}

#[test]
fn cli_parallel_run_and_sweep() {
    let temp = tempfile::tempdir().expect("tempdir");
    let btc_csv = temp.path().join("btc.csv");
    let eth_csv = temp.path().join("eth.csv");
    let btc_jsonl = temp.path().join("btc.jsonl");
    let eth_jsonl = temp.path().join("eth.jsonl");
    let multi_jsonl = temp.path().join("multi.jsonl");
    let run_dir = temp.path().join("parallel-run");
    let sweep_dir = temp.path().join("sweep");
    write_fixture(&btc_csv);
    fs::write(
        &eth_csv,
        "1,50,51,49,50,10,59999,1000,10\n60000,50,62,49,60,12,119999,1200,12\n",
    )
    .expect("fixture");

    for (csv, jsonl, symbol) in [
        (&btc_csv, &btc_jsonl, "BTCUSDT"),
        (&eth_csv, &eth_jsonl, "ETHUSDT"),
    ] {
        Command::cargo_bin("janus")
            .expect("janus bin")
            .args([
                "import",
                "--input",
                csv.to_str().expect("path"),
                "--output",
                jsonl.to_str().expect("path"),
                "--format",
                "csv",
                "--exchange",
                "binance",
                "--symbol",
                symbol,
            ])
            .assert()
            .success();
    }

    let combined = format!(
        "{}{}",
        fs::read_to_string(&btc_jsonl).expect("btc"),
        fs::read_to_string(&eth_jsonl).expect("eth")
    );
    fs::write(&multi_jsonl, combined).expect("multi");

    Command::cargo_bin("janus")
        .expect("janus bin")
        .args([
            "run",
            "--input",
            multi_jsonl.to_str().expect("path"),
            "--output-dir",
            run_dir.to_str().expect("path"),
            "--strategy",
            "buy_and_hold",
            "--strategy-config",
            "{\"quantity\":1.0}",
            "--run-mode",
            "independent-per-symbol",
            "--threads",
            "2",
        ])
        .assert()
        .success();
    assert!(
        fs::read_to_string(run_dir.join("run_summary.json"))
            .expect("summary")
            .contains("independent_per_symbol_aggregated")
    );

    Command::cargo_bin("janus")
        .expect("janus bin")
        .args([
            "sweep",
            "--input",
            multi_jsonl.to_str().expect("path"),
            "--output-dir",
            sweep_dir.to_str().expect("path"),
            "--variants",
            "2",
            "--threads",
            "2",
        ])
        .assert()
        .success();
    assert!(sweep_dir.join("sweep_results.json").exists());
}
