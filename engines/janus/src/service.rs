use crate::{
    engine::{BacktestReport, RunRequest},
    executor::RunExecutor,
    market::MarketEvent,
    strategy::built_in_registry,
    telemetry::TelemetryFrame,
};
use anyhow::Context;
use axum::{
    Json, Router,
    extract::{
        Path, State,
        ws::{Message, WebSocket, WebSocketUpgrade},
    },
    response::IntoResponse,
    routing::get,
};
use futures_util::{SinkExt, StreamExt as FuturesStreamExt};
use serde::{Deserialize, Serialize};
use std::{collections::BTreeMap, net::SocketAddr, sync::Arc};
use tokio::sync::{RwLock, broadcast};
use tokio_stream::{StreamExt as TokioStreamExt, wrappers::BroadcastStream};
use uuid::Uuid;

#[derive(Clone)]
struct AppState {
    runs: Arc<RwLock<BTreeMap<Uuid, BacktestReport>>>,
    telemetry: broadcast::Sender<TelemetryFrame>,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct ServiceRunRequest {
    pub request: RunRequest,
    pub events: Vec<MarketEvent>,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
struct ErrorBody {
    error: String,
}

pub async fn serve(bind: &str) -> anyhow::Result<()> {
    let state = AppState {
        runs: Arc::new(RwLock::new(BTreeMap::new())),
        telemetry: broadcast::channel(128).0,
    };
    let app = router(state);
    let addr: SocketAddr = bind.parse().context("invalid bind address")?;
    let listener = tokio::net::TcpListener::bind(addr).await?;
    println!("janus service listening on http://{addr}");
    axum::serve(listener, app).await?;
    Ok(())
}

fn router(state: AppState) -> Router {
    Router::new()
        .route(
            "/health",
            get(|| async { Json(serde_json::json!({"status": "ok"})) }),
        )
        .route("/strategies", get(strategies))
        .route("/runs", get(list_runs).post(start_run))
        .route("/runs/{run_id}", get(get_run))
        .route("/ws", get(ws))
        .with_state(state)
}

async fn strategies() -> Json<Vec<crate::strategy::StrategyDescriptor>> {
    Json(
        built_in_registry()
            .descriptors()
            .into_iter()
            .cloned()
            .collect(),
    )
}

async fn list_runs(State(state): State<AppState>) -> impl IntoResponse {
    let runs = state.runs.read().await;
    Json(runs.keys().copied().collect::<Vec<_>>())
}

async fn get_run(State(state): State<AppState>, Path(run_id): Path<Uuid>) -> impl IntoResponse {
    let runs = state.runs.read().await;
    match runs.get(&run_id) {
        Some(report) => Ok(Json(report.clone())),
        None => Err((
            axum::http::StatusCode::NOT_FOUND,
            Json(ErrorBody {
                error: format!("run not found: {run_id}"),
            }),
        )),
    }
}

async fn start_run(
    State(state): State<AppState>,
    Json(request): Json<ServiceRunRequest>,
) -> impl IntoResponse {
    let report = match RunExecutor::default().execute(&request.request, &request.events) {
        Ok(report) => report,
        Err(error) => {
            return Err((
                axum::http::StatusCode::BAD_REQUEST,
                Json(ErrorBody {
                    error: error.to_string(),
                }),
            ));
        }
    };
    let _ = state.telemetry.send(TelemetryFrame::from(&report));
    state
        .runs
        .write()
        .await
        .insert(report.run_id, report.clone());
    Ok(Json(report))
}

async fn ws(State(state): State<AppState>, ws: WebSocketUpgrade) -> impl IntoResponse {
    ws.on_upgrade(move |socket| stream_telemetry(socket, state.telemetry.subscribe()))
}

async fn stream_telemetry(socket: WebSocket, receiver: broadcast::Receiver<TelemetryFrame>) {
    let (mut sender, _) = socket.split();
    let mut stream = BroadcastStream::new(receiver);
    while let Some(Ok(frame)) = TokioStreamExt::next(&mut stream).await {
        match serde_json::to_string(&frame) {
            Ok(payload) => {
                if sender.send(Message::Text(payload.into())).await.is_err() {
                    break;
                }
            }
            Err(_) => break,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::{AppState, ServiceRunRequest, router};
    use crate::{
        RunConfig,
        engine::RunRequest,
        market::{
            Candle, DataQuality, Exchange, Instrument, MarketEvent, MarketType, Price, Quantity,
            Symbol, Timeframe, Timestamp,
        },
    };
    use axum::{
        body::{Body, to_bytes},
        http::{Request, StatusCode},
    };
    use std::{collections::BTreeMap, sync::Arc};
    use tokio::sync::{RwLock, broadcast};
    use tower::ServiceExt;

    fn event() -> MarketEvent {
        MarketEvent::Candle(Candle {
            instrument: Instrument::new(
                Exchange::new("binance"),
                Symbol::new("BTCUSDT"),
                MarketType::Spot,
            ),
            timeframe: Timeframe::OneMinute,
            open_time: Timestamp(1),
            close_time: Timestamp(2),
            open: Price(100.0),
            high: Price(100.0),
            low: Price(100.0),
            close: Price(100.0),
            volume: Quantity(1.0),
            trades: Some(1),
            quality: DataQuality::clean(),
        })
    }

    #[tokio::test]
    async fn service_starts_run() {
        let state = AppState {
            runs: Arc::new(RwLock::new(BTreeMap::new())),
            telemetry: broadcast::channel(8).0,
        };
        let app = router(state);
        let payload = ServiceRunRequest {
            request: RunRequest {
                strategy: "buy_and_hold".to_owned(),
                strategy_config: serde_json::json!({"quantity": 1.0}),
                config: RunConfig::default(),
            },
            events: vec![event()],
        };
        let response = app
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/runs")
                    .header("content-type", "application/json")
                    .body(Body::from(serde_json::to_vec(&payload).expect("payload")))
                    .expect("request"),
            )
            .await
            .expect("response");
        assert_eq!(response.status(), StatusCode::OK);
        let body = to_bytes(response.into_body(), usize::MAX)
            .await
            .expect("body");
        assert!(
            std::str::from_utf8(&body)
                .expect("utf8")
                .contains("ending_equity")
        );
    }
}
