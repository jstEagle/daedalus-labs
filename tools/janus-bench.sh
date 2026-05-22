#!/usr/bin/env sh
set -eu

cargo bench -p janus --bench replay_harness
cargo bench -p janus --bench criterion_replay
