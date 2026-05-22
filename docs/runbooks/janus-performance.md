# Janus Performance

Use the replay harness for a quick engine hot-path check:

```sh
cargo bench -p janus --bench replay_harness
```

Run the full benchmark set:

```sh
tools/janus-bench.sh
```

The harness reports best-of-five warmed runs so setup noise does not dominate
the result. It reports both shared single-stream replay and independent
per-symbol parallel replay. Both paths borrow event slices and should not clone
the input data inside the timed section.

For local CPU-specific builds, run with native CPU features:

```sh
RUSTFLAGS="-C target-cpu=native" cargo bench -p janus --bench replay_harness
```

Rayon defaults to the host's available parallelism. To force a worker count:

```sh
RAYON_NUM_THREADS=8 cargo bench -p janus --bench replay_harness
```

For deeper profiling, install flamegraph and profile the benchmark binary:

```sh
cargo install flamegraph
cargo flamegraph --bench replay_harness -p janus
```

For production-like binaries, use the workspace release profile. It enables
thin LTO and one codegen unit to favor runtime speed over compile speed:

```sh
cargo build --release -p janus
```

Profile-guided optimization is a later milestone for the CLI/service binary:

```sh
RUSTFLAGS="-Cprofile-generate=/tmp/janus-pgo" cargo build --release -p janus
./target/release/janus run --input data/cache/btcusdt-1m.jsonl --output-dir artifacts/pgo-train
llvm-profdata merge -o /tmp/janus-pgo/merged.profdata /tmp/janus-pgo
RUSTFLAGS="-Cprofile-use=/tmp/janus-pgo/merged.profdata" cargo build --release -p janus
```

Keep benchmark data synthetic or generated from tiny fixtures unless a local
private dataset is explicitly required. Do not commit raw market data.
