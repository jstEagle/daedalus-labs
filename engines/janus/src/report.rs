use crate::engine::BacktestReport;

pub fn render_report_html(report: &BacktestReport) -> Result<String, serde_json::Error> {
    let data = escaped_json(report)?;
    let mut html = String::with_capacity(REPORT_PREFIX.len() + data.len() + REPORT_SUFFIX.len());
    html.push_str(REPORT_PREFIX);
    html.push_str(&data);
    html.push_str(REPORT_SUFFIX);
    Ok(html)
}

fn escaped_json(report: &BacktestReport) -> Result<String, serde_json::Error> {
    serde_json::to_string(report).map(|json| {
        json.replace('<', "\\u003c")
            .replace('>', "\\u003e")
            .replace('&', "\\u0026")
    })
}

const REPORT_PREFIX: &str = r#"<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Janus Visual Report</title>
<style>
:root {
  color-scheme: dark;
  --bg: #0f1115;
  --panel: #171a20;
  --panel-2: #20242d;
  --text: #f4f1e8;
  --muted: #a8afbd;
  --grid: rgba(244, 241, 232, 0.12);
  --accent: #3fd0b3;
  --accent-2: #f5c15c;
  --danger: #ef6461;
  --line: #6ee7d8;
}
* { box-sizing: border-box; }
body {
  margin: 0;
  min-height: 100vh;
  background: var(--bg);
  color: var(--text);
  font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
}
main { width: min(1440px, 100%); margin: 0 auto; padding: 24px; }
header {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 16px;
  align-items: end;
  padding-bottom: 18px;
  border-bottom: 1px solid var(--grid);
}
h1 { margin: 0; font-size: clamp(28px, 5vw, 54px); line-height: 0.95; letter-spacing: 0; }
.run-meta { color: var(--muted); margin-top: 10px; font-size: 14px; }
.status {
  justify-self: end;
  padding: 8px 11px;
  border: 1px solid rgba(63, 208, 179, 0.5);
  color: var(--accent);
  background: rgba(63, 208, 179, 0.08);
  border-radius: 6px;
  font-size: 13px;
  text-transform: uppercase;
  letter-spacing: 0;
}
.metrics {
  display: grid;
  grid-template-columns: repeat(6, minmax(128px, 1fr));
  gap: 10px;
  margin: 18px 0;
}
.metric {
  min-height: 88px;
  padding: 12px;
  border: 1px solid var(--grid);
  background: var(--panel);
  border-radius: 8px;
}
.metric span { display: block; color: var(--muted); font-size: 12px; }
.metric strong { display: block; margin-top: 8px; font-size: 22px; line-height: 1.05; overflow-wrap: anywhere; }
.viewer {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 320px;
  gap: 14px;
  align-items: stretch;
}
.chart-panel, aside {
  border: 1px solid var(--grid);
  background: var(--panel);
  border-radius: 8px;
}
.chart-panel { min-width: 0; padding: 14px; }
.toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
}
.mode-group { display: inline-flex; gap: 4px; padding: 3px; background: var(--panel-2); border-radius: 7px; }
button {
  border: 0;
  border-radius: 5px;
  padding: 8px 10px;
  color: var(--muted);
  background: transparent;
  cursor: pointer;
  font: inherit;
  font-size: 13px;
}
button.active { color: #071411; background: var(--accent); }
button.reset { border: 1px solid var(--grid); color: var(--text); }
.canvas-wrap { position: relative; height: 500px; min-height: 360px; }
canvas { width: 100%; height: 100%; display: block; border-radius: 6px; background: #10141a; }
.tooltip {
  position: absolute;
  pointer-events: none;
  min-width: 180px;
  padding: 9px 10px;
  border: 1px solid var(--grid);
  border-radius: 6px;
  background: rgba(23, 26, 32, 0.96);
  color: var(--text);
  font-size: 12px;
  transform: translate(-50%, calc(-100% - 12px));
  display: none;
}
.range {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 10px;
  align-items: center;
  margin-top: 12px;
}
input[type="range"] { width: 100%; accent-color: var(--accent); }
aside { padding: 14px; overflow: hidden; }
h2 { margin: 0 0 10px; font-size: 15px; }
.details { display: grid; gap: 8px; }
.detail-row, .position-row, .subrun-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 10px;
  align-items: baseline;
  padding: 8px 0;
  border-bottom: 1px solid var(--grid);
  font-size: 13px;
}
.detail-row span, .position-row span, .subrun-row span { color: var(--muted); min-width: 0; overflow-wrap: anywhere; }
.detail-row strong, .position-row strong, .subrun-row strong { text-align: right; overflow-wrap: anywhere; }
.section { margin-top: 18px; }
.empty { color: var(--muted); font-size: 13px; }
.positive { color: var(--accent); }
.negative { color: var(--danger); }
@media (max-width: 1080px) {
  .metrics { grid-template-columns: repeat(3, minmax(128px, 1fr)); }
  .viewer { grid-template-columns: 1fr; }
  aside { order: -1; }
}
@media (max-width: 680px) {
  main { padding: 14px; }
  header { grid-template-columns: 1fr; }
  .status { justify-self: start; }
  .metrics { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .metric strong { font-size: 18px; }
  .canvas-wrap { height: 380px; }
}
</style>
</head>
<body>
<main>
  <header>
    <div>
      <h1>Janus Visual Report</h1>
      <div class="run-meta" id="runMeta"></div>
    </div>
    <div class="status" id="status"></div>
  </header>
  <section class="metrics" id="metrics"></section>
  <section class="viewer">
    <div class="chart-panel">
      <div class="toolbar">
        <div class="mode-group" aria-label="Chart series">
          <button type="button" data-mode="equity" class="active">Equity</button>
          <button type="button" data-mode="drawdown">Drawdown</button>
          <button type="button" data-mode="cash">Cash</button>
          <button type="button" data-mode="exposure">Exposure</button>
        </div>
        <button type="button" class="reset" id="resetZoom">Reset Zoom</button>
      </div>
      <div class="canvas-wrap">
        <canvas id="chart"></canvas>
        <div class="tooltip" id="tooltip"></div>
      </div>
      <div class="range">
        <input id="window" type="range" min="0" max="100" value="0" aria-label="Visible window start">
        <span id="windowLabel"></span>
      </div>
    </div>
    <aside>
      <h2>Run Details</h2>
      <div class="details" id="details"></div>
      <div class="section">
        <h2>Positions</h2>
        <div id="positions"></div>
      </div>
      <div class="section">
        <h2>Independent Symbol Runs</h2>
        <div id="subRuns"></div>
      </div>
    </aside>
  </section>
</main>
<script id="report-data" type="application/json">"#;

const REPORT_SUFFIX: &str = r##"</script>
<script>
const report = JSON.parse(document.getElementById("report-data").textContent);
const progress = Array.isArray(report.progress) ? report.progress : [];
const chart = document.getElementById("chart");
const ctx = chart.getContext("2d");
const tooltip = document.getElementById("tooltip");
const range = document.getElementById("window");
const windowLabel = document.getElementById("windowLabel");
let mode = "equity";
let hoverIndex = null;
let dragStart = null;
let view = { start: 0, end: Math.max(progress.length - 1, 0) };

const fmtMoney = value => Number(value || 0).toLocaleString(undefined, { style: "currency", currency: "USD", maximumFractionDigits: 2 });
const fmtNum = value => Number(value || 0).toLocaleString(undefined, { maximumFractionDigits: 2 });
const fmtPct = value => `${(Number(value || 0) * 100).toFixed(2)}%`;
const fmtTime = value => value == null ? "n/a" : new Date(Number(value)).toISOString().replace("T", " ").replace(".000Z", " UTC");
const totalReturn = report.starting_cash ? (report.ending_equity - report.starting_cash) / report.starting_cash : 0;

document.getElementById("runMeta").textContent = `${report.run_id} | ${report.report_mode} | ${report.events_processed.toLocaleString()} events`;
document.getElementById("status").textContent = report.status || "unknown";

const metricData = [
  ["Total return", fmtPct(totalReturn), totalReturn >= 0 ? "positive" : "negative"],
  ["Ending equity", fmtMoney(report.ending_equity), ""],
  ["Max drawdown", fmtPct(report.max_drawdown), "negative"],
  ["Fills", Number(report.fills || 0).toLocaleString(), ""],
  ["Fees", fmtMoney(report.total_fees), ""],
  ["Throughput", `${fmtNum(report.throughput_events_per_second)} ev/s`, ""],
];
document.getElementById("metrics").innerHTML = metricData.map(([label, value, tone]) => `<div class="metric"><span>${label}</span><strong class="${tone}">${value}</strong></div>`).join("");

const detailRows = [
  ["Starting cash", fmtMoney(report.starting_cash)],
  ["Realized PnL", fmtMoney(report.realized_pnl)],
  ["Unrealized PnL", fmtMoney(report.unrealized_pnl)],
  ["Symbols", Number(report.symbols || 0).toLocaleString()],
  ["Samples", progress.length.toLocaleString()],
  ["Last timestamp", fmtTime(progress.at(-1)?.timestamp)],
];
document.getElementById("details").innerHTML = detailRows.map(([label, value]) => `<div class="detail-row"><span>${label}</span><strong>${value}</strong></div>`).join("");

const positions = Array.isArray(report.positions) ? report.positions : [];
document.getElementById("positions").innerHTML = positions.length
  ? positions.map(position => `<div class="position-row"><span>${position.symbol}<br>${fmtNum(position.quantity)} @ ${fmtNum(position.average_entry)}</span><strong>${fmtMoney(position.unrealized_pnl)}</strong></div>`).join("")
  : `<div class="empty">No open positions.</div>`;

const subRuns = Array.isArray(report.sub_runs) ? report.sub_runs : [];
document.getElementById("subRuns").innerHTML = subRuns.length
  ? subRuns.map(run => {
      const ret = run.starting_cash ? (run.ending_equity - run.starting_cash) / run.starting_cash : 0;
      return `<div class="subrun-row"><span>${run.symbol}<br>${run.events_processed.toLocaleString()} events</span><strong class="${ret >= 0 ? "positive" : "negative"}">${fmtPct(ret)}</strong></div>`;
    }).join("")
  : `<div class="empty">Shared portfolio run.</div>`;

function seriesValue(point) {
  if (mode === "drawdown") return Number(point.drawdown || 0) * 100;
  if (mode === "cash") return Number(point.cash || 0);
  if (mode === "exposure") return Number(point.gross_exposure || 0);
  return Number(point.equity || 0);
}

function resizeCanvas() {
  const rect = chart.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  chart.width = Math.max(1, Math.round(rect.width * dpr));
  chart.height = Math.max(1, Math.round(rect.height * dpr));
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  draw();
}

function visiblePoints() {
  if (!progress.length) return [];
  const start = Math.min(view.start, view.end);
  const end = Math.max(view.start, view.end);
  return progress.slice(start, end + 1);
}

function draw() {
  const rect = chart.getBoundingClientRect();
  ctx.clearRect(0, 0, rect.width, rect.height);
  ctx.fillStyle = "#10141a";
  ctx.fillRect(0, 0, rect.width, rect.height);
  const points = visiblePoints();
  const pad = { left: 58, right: 18, top: 24, bottom: 38 };
  const width = rect.width - pad.left - pad.right;
  const height = rect.height - pad.top - pad.bottom;

  ctx.strokeStyle = "rgba(244, 241, 232, 0.12)";
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i += 1) {
    const y = pad.top + (height / 4) * i;
    ctx.beginPath();
    ctx.moveTo(pad.left, y);
    ctx.lineTo(rect.width - pad.right, y);
    ctx.stroke();
  }

  if (!points.length) {
    ctx.fillStyle = "#a8afbd";
    ctx.font = "14px sans-serif";
    ctx.fillText("No progress samples recorded.", pad.left, pad.top + 28);
    windowLabel.textContent = "0 samples";
    return;
  }

  const values = points.map(seriesValue);
  let min = Math.min(...values);
  let max = Math.max(...values);
  if (min === max) {
    min -= 1;
    max += 1;
  }
  const yFor = value => pad.top + height - ((value - min) / (max - min)) * height;
  const xFor = index => pad.left + (points.length === 1 ? 0 : (index / (points.length - 1)) * width);

  ctx.strokeStyle = mode === "drawdown" ? "#ef6461" : mode === "cash" ? "#f5c15c" : "#6ee7d8";
  ctx.lineWidth = 2;
  ctx.beginPath();
  values.forEach((value, index) => {
    const x = xFor(index);
    const y = yFor(value);
    if (index === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();

  ctx.fillStyle = "#a8afbd";
  ctx.font = "12px sans-serif";
  ctx.textAlign = "right";
  ctx.fillText(labelValue(max), pad.left - 8, pad.top + 4);
  ctx.fillText(labelValue(min), pad.left - 8, pad.top + height);
  ctx.textAlign = "left";
  const first = points[0];
  const last = points.at(-1);
  ctx.fillText(`${first.events_processed} events`, pad.left, rect.height - 12);
  ctx.textAlign = "right";
  ctx.fillText(`${last.events_processed} events`, rect.width - pad.right, rect.height - 12);

  if (hoverIndex !== null && hoverIndex >= view.start && hoverIndex <= view.end) {
    const localIndex = hoverIndex - view.start;
    const point = points[localIndex];
    const x = xFor(localIndex);
    const y = yFor(seriesValue(point));
    ctx.strokeStyle = "rgba(244, 241, 232, 0.4)";
    ctx.beginPath();
    ctx.moveTo(x, pad.top);
    ctx.lineTo(x, pad.top + height);
    ctx.stroke();
    ctx.fillStyle = "#f4f1e8";
    ctx.beginPath();
    ctx.arc(x, y, 4, 0, Math.PI * 2);
    ctx.fill();
    tooltip.style.display = "block";
    tooltip.style.left = `${x}px`;
    tooltip.style.top = `${y}px`;
    tooltip.innerHTML = `<strong>${labelValue(seriesValue(point))}</strong><br>${point.events_processed.toLocaleString()} events<br>${fmtTime(point.timestamp)}<br>Drawdown ${fmtPct(point.drawdown)}`;
  } else {
    tooltip.style.display = "none";
  }

  range.max = Math.max(0, progress.length - (view.end - view.start + 1));
  range.value = view.start;
  windowLabel.textContent = `${view.start + 1}-${view.end + 1} / ${progress.length}`;
}

function labelValue(value) {
  return mode === "drawdown" ? `${value.toFixed(2)}%` : fmtMoney(value);
}

function indexFromPointer(event) {
  const rect = chart.getBoundingClientRect();
  const x = Math.min(Math.max(event.clientX - rect.left, 58), rect.width - 18);
  const span = Math.max(1, view.end - view.start);
  const ratio = (x - 58) / Math.max(1, rect.width - 76);
  return Math.round(view.start + ratio * span);
}

document.querySelectorAll("[data-mode]").forEach(button => {
  button.addEventListener("click", () => {
    mode = button.dataset.mode;
    document.querySelectorAll("[data-mode]").forEach(item => item.classList.toggle("active", item === button));
    draw();
  });
});

document.getElementById("resetZoom").addEventListener("click", () => {
  view = { start: 0, end: Math.max(progress.length - 1, 0) };
  draw();
});

range.addEventListener("input", () => {
  const windowSize = view.end - view.start;
  const start = Number(range.value);
  view = { start, end: Math.min(progress.length - 1, start + windowSize) };
  draw();
});

chart.addEventListener("pointermove", event => {
  hoverIndex = Math.min(progress.length - 1, Math.max(0, indexFromPointer(event)));
  draw();
});
chart.addEventListener("pointerleave", () => {
  hoverIndex = null;
  dragStart = null;
  draw();
});
chart.addEventListener("pointerdown", event => {
  dragStart = indexFromPointer(event);
  chart.setPointerCapture(event.pointerId);
});
chart.addEventListener("pointerup", event => {
  if (dragStart === null) return;
  const dragEnd = indexFromPointer(event);
  if (Math.abs(dragEnd - dragStart) > 2) {
    view = { start: Math.min(dragStart, dragEnd), end: Math.max(dragStart, dragEnd) };
  }
  dragStart = null;
  draw();
});

window.addEventListener("resize", resizeCanvas);
resizeCanvas();
</script>
</body>
</html>
"##;

#[cfg(test)]
mod tests {
    use super::render_report_html;
    use crate::{RunConfig, engine::BacktestEngine, strategy::built_in_registry};

    #[test]
    fn report_embeds_backtest_data() {
        let registry = built_in_registry();
        let mut strategy = registry
            .create("buy_and_hold", serde_json::Value::Null)
            .expect("strategy");
        let report = BacktestEngine::new(RunConfig::default())
            .run(&mut *strategy, Vec::<crate::market::MarketEvent>::new())
            .expect("run");
        let html = render_report_html(&report).expect("html");

        assert!(html.contains("Janus Visual Report"));
        assert!(html.contains(&report.run_id.to_string()));
        assert!(html.contains("canvas"));
    }
}
