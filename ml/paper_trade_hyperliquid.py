#!/usr/bin/env python3
"""Paper trade the trained crypto MLP on live Hyperliquid market data.

This runner is intentionally read-only against Hyperliquid. It calls public
`/info` endpoints, simulates fills at current mids with configured fees and
slippage, and persists a local paper ledger/state under artifacts/.
"""

from __future__ import annotations

import argparse
import json
import math
import statistics
import time
import urllib.error
import urllib.request
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

MS_PER_DAY = 24 * 60 * 60 * 1000


@dataclass(frozen=True)
class CandleSeries:
    symbol: str
    coin: str
    closes: list[float]
    timestamps: list[int]


@dataclass(frozen=True)
class ScoredSymbol:
    symbol: str
    coin: str
    score: float
    probability: float
    close: float
    mid: float


@dataclass(frozen=True)
class Thresholds:
    long_score: float
    short_score: float


class HyperliquidInfoClient:
    def __init__(self, api_url: str, timeout_seconds: float) -> None:
        self.api_url = api_url
        self.timeout_seconds = timeout_seconds

    def post(self, payload: dict[str, Any]) -> Any:
        body = json.dumps(payload, separators=(",", ":")).encode()
        request = urllib.request.Request(
            self.api_url,
            data=body,
            headers={"content-type": "application/json"},
            method="POST",
        )
        try:
            with urllib.request.urlopen(request, timeout=self.timeout_seconds) as response:
                return json.loads(response.read())
        except urllib.error.URLError as error:
            raise RuntimeError(f"Hyperliquid request failed for {payload.get('type')}: {error}") from error

    def all_mids(self) -> dict[str, float]:
        response = self.post({"type": "allMids"})
        if not isinstance(response, dict):
            raise RuntimeError("Hyperliquid allMids response was not an object")
        mids = {}
        for coin, value in response.items():
            try:
                mids[str(coin)] = float(value)
            except (TypeError, ValueError):
                continue
        return mids

    def candle_snapshot(self, *, coin: str, interval: str, start_ms: int, end_ms: int) -> list[dict[str, Any]]:
        response = self.post({
            "type": "candleSnapshot",
            "req": {
                "coin": coin,
                "interval": interval,
                "startTime": start_ms,
                "endTime": end_ms,
            },
        })
        if not isinstance(response, list):
            raise RuntimeError(f"Hyperliquid candleSnapshot response for {coin} was not a list")
        return response


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--config", default="ml/hyperliquid_paper_config.json")
    parser.add_argument("--once", action="store_true", help="Run one paper-trading cycle and exit.")
    parser.add_argument("--loop", action="store_true", help="Run continuously using loop_interval_seconds.")
    parser.add_argument("--dry-run", action="store_true", help="Do not write state, ledger, or snapshot files.")
    parser.add_argument("--force-rebalance", action="store_true", help="Ignore the saved rebalance clock.")
    return parser.parse_args()


def load_json(path: Path) -> Any:
    with path.open() as handle:
        return json.load(handle)


def write_json(path: Path, payload: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, indent=2, sort_keys=True) + "\n")


def append_jsonl(path: Path, payload: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("a") as handle:
        handle.write(json.dumps(payload, sort_keys=True) + "\n")


def utc_now_ms() -> int:
    return int(time.time() * 1000)


def parse_date_ms(value: str) -> int:
    return int(datetime.fromisoformat(f"{value}T00:00:00+00:00").timestamp() * 1000)


def iso_ms(value: int) -> str:
    return datetime.fromtimestamp(value / 1000, timezone.utc).isoformat()


def sigmoid(value: float) -> float:
    return 1.0 / (1.0 + math.exp(-max(-40.0, min(40.0, value))))


def quantile(values: list[float], q: float) -> float:
    if not values:
        raise ValueError("cannot compute quantile of empty values")
    ordered = sorted(values)
    if len(ordered) == 1:
        return ordered[0]
    position = (len(ordered) - 1) * q
    lower = int(math.floor(position))
    upper = int(math.ceil(position))
    if lower == upper:
        return ordered[lower]
    fraction = position - lower
    return ordered[lower] * (1.0 - fraction) + ordered[upper] * fraction


def model_symbols(model: dict[str, Any]) -> list[str]:
    return [name.removeprefix("symbol_") for name in model["feature_names"] if name.startswith("symbol_")]


def required_lookback(feature_names: list[str]) -> int:
    lookbacks = []
    for name in feature_names:
        if name.startswith(("return_", "distance_sma_", "btc_return_", "btc_distance_sma_")):
            lookbacks.append(int(name.rsplit("_", 1)[1].removesuffix("d")))
    return max(lookbacks)


def feature_row(
    *,
    feature_names: list[str],
    symbol: str,
    closes: list[float],
    btc_closes: list[float],
) -> list[float]:
    row = []
    for name in feature_names:
        if name.startswith("return_"):
            days = int(name.removeprefix("return_").removesuffix("d"))
            row.append(math.log(closes[-1] / closes[-1 - days]))
        elif name.startswith("distance_sma_"):
            days = int(name.removeprefix("distance_sma_").removesuffix("d"))
            row.append(closes[-1] / statistics.fmean(closes[-days:]) - 1.0)
        elif name.startswith("btc_return_"):
            days = int(name.removeprefix("btc_return_").removesuffix("d"))
            row.append(math.log(btc_closes[-1] / btc_closes[-1 - days]))
        elif name.startswith("btc_distance_sma_"):
            days = int(name.removeprefix("btc_distance_sma_").removesuffix("d"))
            row.append(btc_closes[-1] / statistics.fmean(btc_closes[-days:]) - 1.0)
        elif name.startswith("symbol_"):
            row.append(1.0 if name == f"symbol_{symbol}" else 0.0)
        else:
            raise ValueError(f"unsupported model feature: {name}")
    return row


def model_score(model: dict[str, Any], row: list[float]) -> tuple[float, float]:
    means = model["normalization"]["means"]
    stds = model["normalization"]["stds"]
    if not (len(row) == len(means) == len(stds)):
        raise ValueError("model feature, mean, and std lengths differ")
    normalized = [(value - mean) / std for value, mean, std in zip(row, means, stds)]
    weights = model["weights"]
    hidden = []
    if len(weights["w1"]) != len(normalized):
        raise ValueError("first-layer weight rows do not match feature width")
    for column, bias in zip(zip(*weights["w1"]), weights["b1"]):
        hidden.append(max(0.0, sum(value * weight for value, weight in zip(normalized, column)) + bias))
    if len(hidden) != len(weights["w2"]):
        raise ValueError("second-layer weights do not match hidden width")
    score = sum(value * weight for value, weight in zip(hidden, weights["w2"])) + float(weights["b2"])
    return score, sigmoid(score)


def load_state(config: dict[str, Any]) -> dict[str, Any]:
    path = Path(config["state_path"])
    if path.exists():
        return load_json(path)
    return {
        "cash_usd": float(config["starting_equity_usd"]),
        "positions": {},
        "last_rebalance_signal_timestamp": None,
        "created_at": iso_ms(utc_now_ms()),
    }


def parse_hyperliquid_candles(symbol: str, coin: str, rows: list[dict[str, Any]], now_ms: int) -> CandleSeries:
    parsed = []
    for row in rows:
        try:
            close_time = int(row["T"])
            open_time = int(row["t"])
            close = float(row["c"])
        except (KeyError, TypeError, ValueError):
            continue
        if close_time > now_ms:
            continue
        if close > 0.0:
            parsed.append((open_time, close))
    parsed.sort(key=lambda item: item[0])
    deduped = {timestamp: close for timestamp, close in parsed}
    timestamps = sorted(deduped)
    return CandleSeries(
        symbol=symbol,
        coin=coin,
        timestamps=timestamps,
        closes=[deduped[timestamp] for timestamp in timestamps],
    )


def fetch_live_series(
    *,
    client: HyperliquidInfoClient,
    config: dict[str, Any],
    symbols: list[str],
    now_ms: int,
) -> tuple[dict[str, CandleSeries], dict[str, float], list[str]]:
    symbol_map = config["symbol_map"]
    start_ms = now_ms - int(config["candle_lookback_days"]) * MS_PER_DAY
    mids = client.all_mids()
    series = {}
    skipped = []
    for symbol in symbols:
        coin = symbol_map.get(symbol, symbol.removesuffix("USDT"))
        if coin not in mids:
            skipped.append(f"{symbol}: no Hyperliquid mid for {coin}")
            continue
        rows = client.candle_snapshot(
            coin=coin,
            interval=str(config["candle_interval"]),
            start_ms=start_ms,
            end_ms=now_ms,
        )
        candle_series = parse_hyperliquid_candles(symbol, coin, rows, now_ms)
        series[symbol] = candle_series
    return series, mids, skipped


def score_live_symbols(
    *,
    model: dict[str, Any],
    series: dict[str, CandleSeries],
    mids: dict[str, float],
    paper_symbols: list[str],
) -> tuple[list[ScoredSymbol], list[str], int]:
    feature_names = model["feature_names"]
    min_lookback = required_lookback(feature_names)
    btc = series.get("BTCUSDT")
    if btc is None or len(btc.closes) <= min_lookback:
        raise RuntimeError(f"BTCUSDT needs more than {min_lookback} complete daily candles")
    scores = []
    skipped = []
    signal_timestamp = btc.timestamps[-1]
    for symbol in paper_symbols:
        candle_series = series.get(symbol)
        if candle_series is None:
            continue
        if len(candle_series.closes) <= min_lookback:
            skipped.append(f"{symbol}: only {len(candle_series.closes)} complete candles; need {min_lookback + 1}")
            continue
        row = feature_row(
            feature_names=feature_names,
            symbol=symbol,
            closes=candle_series.closes,
            btc_closes=btc.closes,
        )
        score, probability = model_score(model, row)
        scores.append(ScoredSymbol(
            symbol=symbol,
            coin=candle_series.coin,
            score=score,
            probability=probability,
            close=candle_series.closes[-1],
            mid=mids[candle_series.coin],
        ))
        signal_timestamp = min(signal_timestamp, candle_series.timestamps[-1])
    return scores, skipped, signal_timestamp


def load_training_closes(path: Path, wanted_symbols: set[str]) -> tuple[list[int], dict[str, list[float]]]:
    by_symbol: dict[str, dict[int, float]] = {symbol: {} for symbol in wanted_symbols}
    with path.open() as handle:
        for line in handle:
            event = json.loads(line)
            if event.get("type") != "candle":
                continue
            symbol = event["instrument"]["symbol"]
            if symbol in by_symbol:
                by_symbol[symbol][int(event["open_time"])] = float(event["close"])
    common_dates = sorted(set.intersection(*(set(values) for values in by_symbol.values())))
    closes = {symbol: [by_symbol[symbol][date] for date in common_dates] for symbol in wanted_symbols}
    return common_dates, closes


def calibrate_thresholds(model: dict[str, Any], config: dict[str, Any]) -> Thresholds:
    candidate = model["selected_candidate"]
    q = float(candidate["threshold_quantile"])
    symbols = model_symbols(model)
    dates, closes = load_training_closes(Path(config["calibration_data_path"]), set(symbols))
    btc_closes = closes["BTCUSDT"]
    start = parse_date_ms(config["calibration_start"])
    end = parse_date_ms(config["calibration_end"])
    min_lookback = required_lookback(model["feature_names"])
    scores = []
    for index in range(min_lookback, len(dates) - 1):
        if not (start <= dates[index] <= end):
            continue
        for symbol in symbols:
            row = feature_row(
                feature_names=model["feature_names"],
                symbol=symbol,
                closes=closes[symbol][: index + 1],
                btc_closes=btc_closes[: index + 1],
            )
            score, _probability = model_score(model, row)
            scores.append(score)
    return Thresholds(long_score=quantile(scores, q), short_score=quantile(scores, 1.0 - q))


def choose_targets(
    *,
    model: dict[str, Any],
    scores: list[ScoredSymbol],
    thresholds: Thresholds,
    btc_series: CandleSeries,
    max_gross_leverage: float,
) -> tuple[dict[str, float], dict[str, Any]]:
    candidate = model["selected_candidate"]
    gate = candidate["gate"]
    risk_on = True
    if gate == "btc120":
        risk_on = btc_series.closes[-1] > statistics.fmean(btc_series.closes[-120:])
    elif gate == "btc365":
        risk_on = btc_series.closes[-1] > statistics.fmean(btc_series.closes[-365:])
    elif gate != "none":
        raise ValueError(f"unsupported gate: {gate}")

    targets = {score.symbol: 0.0 for score in scores}
    leverage = min(float(candidate["leverage"]), max_gross_leverage)
    diagnostics: dict[str, Any] = {
        "risk_on": risk_on,
        "long_threshold": thresholds.long_score,
        "short_threshold": thresholds.short_score,
        "configured_leverage": float(candidate["leverage"]),
        "applied_leverage": leverage,
        "top_k": int(candidate["top_k"]),
        "side_mode": candidate.get("side_mode", "long_only"),
    }
    if not risk_on:
        return targets, diagnostics

    top_k = int(candidate["top_k"])
    ranked = sorted(scores, key=lambda item: item.score, reverse=True)
    if candidate.get("side_mode", "long_only") == "long_only":
        longs = [item for item in ranked[:top_k] if item.score >= thresholds.long_score]
        if longs:
            for item in longs:
                targets[item.symbol] = leverage / len(longs)
        diagnostics["longs"] = [item.symbol for item in longs]
    elif candidate.get("side_mode") == "long_short":
        longs = [item for item in ranked[:top_k] if item.score >= thresholds.long_score]
        shorts = [item for item in ranked[-top_k:] if item.score <= thresholds.short_score]
        if longs:
            for item in longs:
                targets[item.symbol] = leverage / 2.0 / len(longs)
        if shorts:
            for item in shorts:
                targets[item.symbol] = -leverage / 2.0 / len(shorts)
        diagnostics["longs"] = [item.symbol for item in longs]
        diagnostics["shorts"] = [item.symbol for item in shorts]
    else:
        raise ValueError(f"unsupported side_mode: {candidate.get('side_mode')}")
    return targets, diagnostics


def equity(state: dict[str, Any], mids_by_symbol: dict[str, float]) -> float:
    total = float(state["cash_usd"])
    for symbol, quantity in state.get("positions", {}).items():
        price = mids_by_symbol.get(symbol)
        if price is not None:
            total += float(quantity) * price
    return total


def should_rebalance(state: dict[str, Any], signal_timestamp: int, rebalance_days: int, force: bool) -> bool:
    if force:
        return True
    last = state.get("last_rebalance_signal_timestamp")
    if last is None:
        return True
    return signal_timestamp - int(last) >= rebalance_days * MS_PER_DAY


def apply_paper_fills(
    *,
    state: dict[str, Any],
    targets: dict[str, float],
    mids_by_symbol: dict[str, float],
    fee_bps: float,
    slippage_bps: float,
) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    new_state = json.loads(json.dumps(state))
    positions = {symbol: float(quantity) for symbol, quantity in new_state.get("positions", {}).items()}
    account_equity = equity(new_state, mids_by_symbol)
    fills = []
    cost_bps = (fee_bps + slippage_bps) / 10_000.0
    for symbol, target_weight in sorted(targets.items()):
        price = mids_by_symbol[symbol]
        current_quantity = positions.get(symbol, 0.0)
        current_notional = current_quantity * price
        target_notional = account_equity * target_weight
        delta_notional = target_notional - current_notional
        if abs(delta_notional) < 1e-8:
            continue
        delta_quantity = delta_notional / price
        trading_cost = abs(delta_notional) * cost_bps
        new_state["cash_usd"] = float(new_state["cash_usd"]) - delta_notional - trading_cost
        positions[symbol] = current_quantity + delta_quantity
        if abs(positions[symbol]) < 1e-12:
            positions.pop(symbol, None)
        fills.append({
            "symbol": symbol,
            "side": "buy" if delta_quantity > 0 else "sell",
            "mid": price,
            "quantity": delta_quantity,
            "notional_usd": delta_notional,
            "cost_usd": trading_cost,
        })
    new_state["positions"] = positions
    return new_state, fills


def run_once(config: dict[str, Any], *, dry_run: bool, force_rebalance: bool) -> dict[str, Any]:
    model = load_json(Path(config["model_path"]))
    thresholds = calibrate_thresholds(model, config)
    paper_symbols = [symbol for symbol in config["paper_symbols"] if symbol in set(model_symbols(model))]
    now_ms = utc_now_ms()
    client = HyperliquidInfoClient(str(config["api_url"]), float(config["request_timeout_seconds"]))
    series, mids, fetch_skipped = fetch_live_series(client=client, config=config, symbols=paper_symbols, now_ms=now_ms)
    scored, score_skipped, signal_timestamp = score_live_symbols(
        model=model,
        series=series,
        mids=mids,
        paper_symbols=paper_symbols,
    )
    if not scored:
        raise RuntimeError("no symbols could be scored from live Hyperliquid data")
    targets, decision = choose_targets(
        model=model,
        scores=scored,
        thresholds=thresholds,
        btc_series=series["BTCUSDT"],
        max_gross_leverage=float(config["max_gross_leverage"]),
    )
    mids_by_symbol = {item.symbol: item.mid for item in scored}
    state = load_state(config)
    account_equity_before = equity(state, mids_by_symbol)
    rebalance = should_rebalance(
        state,
        signal_timestamp,
        int(model["selected_candidate"]["rebalance_days"]),
        force_rebalance,
    )
    fills: list[dict[str, Any]] = []
    next_state = state
    if rebalance:
        next_state, fills = apply_paper_fills(
            state=state,
            targets=targets,
            mids_by_symbol=mids_by_symbol,
            fee_bps=float(config["fee_bps"]),
            slippage_bps=float(config["slippage_bps"]),
        )
        next_state["last_rebalance_signal_timestamp"] = signal_timestamp
    account_equity_after = equity(next_state, mids_by_symbol)
    snapshot = {
        "paper_run": {
            "created_at": iso_ms(now_ms),
            "signal_timestamp": signal_timestamp,
            "signal_time": iso_ms(signal_timestamp),
            "dry_run": dry_run,
            "rebalanced": rebalance,
        },
        "account": {
            "equity_before_usd": account_equity_before,
            "equity_after_usd": account_equity_after,
            "cash_usd": float(next_state["cash_usd"]),
            "positions": next_state.get("positions", {}),
        },
        "decision": decision,
        "targets": targets,
        "fills": fills,
        "scores": [
            {
                "symbol": item.symbol,
                "coin": item.coin,
                "score": item.score,
                "probability": item.probability,
                "close": item.close,
                "mid": item.mid,
            }
            for item in sorted(scored, key=lambda row: row.score, reverse=True)
        ],
        "skipped": fetch_skipped + score_skipped,
    }
    if not dry_run:
        write_json(Path(config["state_path"]), next_state)
        append_jsonl(Path(config["ledger_path"]), snapshot)
        write_json(Path(config["snapshot_dir"]) / f"{signal_timestamp}.json", snapshot)
    return snapshot


def main() -> None:
    args = parse_args()
    if args.once and args.loop:
        raise SystemExit("choose either --once or --loop")
    config = load_json(Path(args.config))
    if not args.loop:
        args.once = True
    while True:
        snapshot = run_once(config, dry_run=args.dry_run, force_rebalance=args.force_rebalance)
        print(json.dumps({
            "created_at": snapshot["paper_run"]["created_at"],
            "signal_time": snapshot["paper_run"]["signal_time"],
            "rebalanced": snapshot["paper_run"]["rebalanced"],
            "equity_after_usd": snapshot["account"]["equity_after_usd"],
            "longs": snapshot["decision"].get("longs", []),
            "shorts": snapshot["decision"].get("shorts", []),
            "fills": len(snapshot["fills"]),
            "skipped": len(snapshot["skipped"]),
        }, indent=2, sort_keys=True))
        if args.once:
            return
        time.sleep(float(config["loop_interval_seconds"]))


if __name__ == "__main__":
    main()
