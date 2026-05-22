# Janus Local Service

Start the local axum/Tokio service:

```sh
cargo run -p janus -- serve --bind 127.0.0.1:7878
```

Useful endpoints:

```sh
curl http://127.0.0.1:7878/health
curl http://127.0.0.1:7878/strategies
curl http://127.0.0.1:7878/runs
```

Submit a run by posting a JSON body with a typed run request and normalized
events:

```sh
curl -X POST http://127.0.0.1:7878/runs \
  -H 'content-type: application/json' \
  --data @fixtures/service-run.json
```

Telemetry is available over:

```text
ws://127.0.0.1:7878/ws
```

The service is a local integration surface for dashboards and bots. The
simulation hot path stays inside the Rust engine APIs.
