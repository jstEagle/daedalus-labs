#!/usr/bin/env python3
"""Train and evaluate a small no-lookahead crypto allocation model.

The model is intentionally simple: train-only class means define linear scoring
vectors, deterministic feature dropouts create an ensemble, and validation
stress checks select the trading candidate before final-test evaluation. It
reads Janus normalized candle JSONL and writes ignored artifacts.
"""

from __future__ import annotations

import argparse
import json
import math
from collections import defaultdict
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


MS_PER_DAY = 86_400_000
TRADING_DAYS_PER_YEAR = 365.25


@dataclass(frozen=True)
class Row:
    timestamp: int
    index: int
    symbol: str
    features: list[float]


def parse_date(value: str) -> int:
    return int(datetime.fromisoformat(f"{value}T00:00:00+00:00").timestamp() * 1000)


def date_label(timestamp: int) -> str:
    return datetime.fromtimestamp(timestamp / 1000, timezone.utc).date().isoformat()


def load_candles(path: Path) -> tuple[list[str], list[int], dict[str, list[float]], dict[str, list[float]]]:
    by_symbol: dict[str, list[tuple[int, float, float]]] = defaultdict(list)
    with path.open() as handle:
        for line in handle:
            event = json.loads(line)
            if event.get("type") != "candle":
                continue
            symbol = event["instrument"]["symbol"]
            close = float(event["close"])
            quote_volume = event.get("quote_volume")
            volume = float(quote_volume) if quote_volume is not None else float(event["volume"]) * close
            by_symbol[symbol].append((int(event["open_time"]), close, volume))

    if not by_symbol:
        raise ValueError(f"no candles found in {path}")

    for rows in by_symbol.values():
        rows.sort(key=lambda item: item[0])

    symbols = sorted(by_symbol)
    dates = [row[0] for row in by_symbol[symbols[0]]]
    for symbol in symbols[1:]:
        symbol_dates = [row[0] for row in by_symbol[symbol]]
        if symbol_dates != dates:
            raise ValueError(f"{symbol} is not aligned to the first symbol's dates")

    closes = {symbol: [row[1] for row in by_symbol[symbol]] for symbol in symbols}
    volumes = {symbol: [row[2] for row in by_symbol[symbol]] for symbol in symbols}
    return symbols, dates, closes, volumes


def build_rows(
    symbols: list[str],
    dates: list[int],
    closes: dict[str, list[float]],
    volumes: dict[str, list[float]],
    config: dict[str, Any],
) -> tuple[list[Row], list[str]]:
    lookbacks = list(config["feature_lookbacks_days"])
    moving_averages = list(config["moving_average_days"])
    btc_lookbacks = list(config["btc_feature_lookbacks_days"])
    btc_moving_averages = list(config["btc_moving_average_days"])
    max_lookback = max(lookbacks + moving_averages + btc_lookbacks + btc_moving_averages)

    btc_closes = closes["BTCUSDT"]
    feature_names = (
        [f"return_{days}d" for days in lookbacks]
        + [f"distance_sma_{days}d" for days in moving_averages]
        + [f"btc_return_{days}d" for days in btc_lookbacks]
        + [f"btc_distance_sma_{days}d" for days in btc_moving_averages]
        + [f"symbol_{symbol}" for symbol in symbols]
    )

    rows: list[Row] = []
    for index, timestamp in enumerate(dates):
        if index < max_lookback:
            continue
        for symbol in symbols:
            symbol_closes = closes[symbol]
            features: list[float] = []
            for days in lookbacks:
                features.append(math.log(symbol_closes[index] / symbol_closes[index - days]))
            for days in moving_averages:
                average = sum(symbol_closes[index - days + 1 : index + 1]) / days
                features.append(symbol_closes[index] / average - 1.0)
            for days in btc_lookbacks:
                features.append(math.log(btc_closes[index] / btc_closes[index - days]))
            for days in btc_moving_averages:
                average = sum(btc_closes[index - days + 1 : index + 1]) / days
                features.append(btc_closes[index] / average - 1.0)
            features.extend(1.0 if candidate == symbol else 0.0 for candidate in symbols)
            rows.append(Row(timestamp, index, symbol, features))
    return rows, feature_names


def normalize_train_only(rows: list[Row], train_end: int) -> tuple[list[Row], list[float], list[float]]:
    train_rows = [row for row in rows if row.timestamp <= train_end]
    if not train_rows:
        raise ValueError("no training rows after feature warmup")

    feature_count = len(train_rows[0].features)
    means: list[float] = []
    stds: list[float] = []
    for feature_index in range(feature_count):
        values = [row.features[feature_index] for row in train_rows]
        mean = sum(values) / len(values)
        variance = sum((value - mean) ** 2 for value in values) / len(values)
        means.append(mean)
        stds.append(math.sqrt(variance) or 1.0)

    normalized = [
        Row(
            row.timestamp,
            row.index,
            row.symbol,
            [(value - means[index]) / stds[index] for index, value in enumerate(row.features)],
        )
        for row in rows
    ]
    return normalized, means, stds


def label_for_day(
    label: str,
    row: Row,
    day_rows: list[tuple[Row, float]],
) -> bool:
    forward_return = dict((candidate.symbol, value) for candidate, value in day_rows)[row.symbol]
    if label == "positive":
        return forward_return > 0.0
    if label == "median":
        median = sorted(value for _, value in day_rows)[len(day_rows) // 2]
        return forward_return > median
    if label == "top1":
        top = sorted(day_rows, key=lambda item: item[1], reverse=True)[:1]
        return row.symbol in {candidate.symbol for candidate, _ in top}
    if label == "top3":
        top = sorted(day_rows, key=lambda item: item[1], reverse=True)[:3]
        return row.symbol in {candidate.symbol for candidate, _ in top}
    raise ValueError(f"unsupported label: {label}")


def dropout_mask(feature_names: list[str], dropped_groups: list[str]) -> list[bool]:
    dropped = set(dropped_groups)
    mask = [True] * len(feature_names)
    for index, name in enumerate(feature_names):
        if "short_term_returns" in dropped and (
            name.startswith("return_1d")
            or name.startswith("return_3d")
            or name.startswith("return_7d")
            or name.startswith("return_14d")
        ):
            mask[index] = False
        if "long_term_returns" in dropped and (
            name.startswith("return_90d")
            or name.startswith("return_120d")
            or name.startswith("return_180d")
            or name.startswith("return_270d")
            or name.startswith("return_365d")
            or name.startswith("return_540d")
            or name.startswith("distance_sma_")
        ):
            mask[index] = False
        if "btc_features" in dropped and name.startswith("btc_"):
            mask[index] = False
        if "symbol_features" in dropped and name.startswith("symbol_"):
            mask[index] = False
    return mask


def train_model(
    rows_by_day: dict[int, list[Row]],
    closes: dict[str, list[float]],
    train_end: int,
    horizon_days: int,
    label: str,
    feature_count: int,
    active_features: list[bool] | None = None,
) -> list[float]:
    if active_features is None:
        active_features = [True] * feature_count

    positive = [0.0] * feature_count
    negative = [0.0] * feature_count
    positive_count = 0
    negative_count = 0

    for timestamp, day_rows in rows_by_day.items():
        if timestamp > train_end:
            continue
        day_with_returns: list[tuple[Row, float]] = []
        for row in day_rows:
            if row.index + horizon_days >= len(closes[row.symbol]):
                continue
            forward_return = math.log(closes[row.symbol][row.index + horizon_days] / closes[row.symbol][row.index])
            day_with_returns.append((row, forward_return))
        if not day_with_returns:
            continue
        for row, _ in day_with_returns:
            is_positive = label_for_day(label, row, day_with_returns)
            target = positive if is_positive else negative
            for index, value in enumerate(row.features):
                if not active_features[index]:
                    continue
                target[index] += value
            if is_positive:
                positive_count += 1
            else:
                negative_count += 1

    if positive_count == 0 or negative_count == 0:
        raise ValueError(f"degenerate training labels for horizon={horizon_days}, label={label}")

    weights = [
        positive[index] / positive_count - negative[index] / negative_count
        if active_features[index]
        else 0.0
        for index in range(feature_count)
    ]
    length = math.sqrt(sum(weight * weight for weight in weights)) or 1.0
    return [weight / length for weight in weights]


def train_dropout_ensemble(
    rows_by_day: dict[int, list[Row]],
    closes: dict[str, list[float]],
    train_end: int,
    horizon_days: int,
    label: str,
    feature_names: list[str],
    dropout_groups: list[list[str]],
) -> list[float]:
    feature_count = len(feature_names)
    ensemble: list[list[float]] = []
    for groups in dropout_groups:
        ensemble.append(
            train_model(
                rows_by_day,
                closes,
                train_end,
                horizon_days,
                label,
                feature_count,
                dropout_mask(feature_names, groups),
            )
        )

    weights = [
        sum(model[index] for model in ensemble) / len(ensemble)
        for index in range(feature_count)
    ]
    length = math.sqrt(sum(weight * weight for weight in weights)) or 1.0
    return [weight / length for weight in weights]


def score_rows(rows: list[Row], weights: list[float]) -> dict[tuple[int, str], float]:
    return {
        (row.timestamp, row.symbol): sum(weight * value for weight, value in zip(weights, row.features))
        for row in rows
    }


def simulate(
    *,
    symbols: list[str],
    dates: list[int],
    closes: dict[str, list[float]],
    scores: dict[tuple[int, str], float],
    start: int,
    end: int,
    leverage: float,
    top_k: int,
    threshold: float,
    gate: str,
    rebalance_days: int,
    fee_bps: float,
    signal_timeframe_days: int = 1,
) -> dict[str, float | int]:
    btc_closes = closes["BTCUSDT"]
    equity = 1.0
    peak = 1.0
    max_drawdown = 0.0
    previous_target: dict[str, float] = {}
    target: dict[str, float] = {}
    hold_countdown = 0
    days = 0
    active_days = 0
    rebalance_count = 0
    fee_rate = fee_bps / 10_000.0

    signal_clock = 0
    for index, timestamp in enumerate(dates[:-1]):
        if timestamp < start or timestamp > end:
            continue
        if (timestamp, symbols[0]) not in scores:
            continue

        if hold_countdown <= 0 and signal_clock % signal_timeframe_days == 0:
            risk_on = True
            if gate == "btc120":
                risk_on = btc_closes[index] > sum(btc_closes[index - 119 : index + 1]) / 120
            elif gate == "btc365":
                risk_on = btc_closes[index] > sum(btc_closes[index - 364 : index + 1]) / 365
            elif gate != "none":
                raise ValueError(f"unsupported gate: {gate}")

            selected: list[str] = []
            if risk_on:
                ranked = sorted(((scores[(timestamp, symbol)], symbol) for symbol in symbols), reverse=True)
                selected = [symbol for score, symbol in ranked[:top_k] if score >= threshold]

            target = {symbol: leverage / len(selected) for symbol in selected} if selected else {}
            hold_countdown = rebalance_days

        turnover = sum(
            abs(target.get(symbol, 0.0) - previous_target.get(symbol, 0.0))
            for symbol in set(target) | set(previous_target)
        )
        period_return = (
            sum(weight * (closes[symbol][index + 1] / closes[symbol][index] - 1.0) for symbol, weight in target.items())
            - fee_rate * turnover
        )
        equity *= 1.0 + period_return
        if equity <= 0.0:
            return {
                "total_return": -1.0,
                "annualized_return": -1.0,
                "max_drawdown": 1.0,
                "days": days,
                "active_days": active_days,
                "rebalances": rebalance_count,
            }

        peak = max(peak, equity)
        max_drawdown = max(max_drawdown, (peak - equity) / peak)
        days += 1
        signal_clock += 1
        active_days += int(bool(target))
        rebalance_count += int(turnover > 1e-12)
        previous_target = dict(target)
        hold_countdown -= 1

    years = days / TRADING_DAYS_PER_YEAR
    annualized = equity ** (1.0 / years) - 1.0 if years > 0.0 else 0.0
    return {
        "total_return": equity - 1.0,
        "annualized_return": annualized,
        "max_drawdown": max_drawdown,
        "days": days,
        "active_days": active_days,
        "rebalances": rebalance_count,
    }


def quantile(values: list[float], q: float) -> float:
    ordered = sorted(values)
    return ordered[min(len(ordered) - 1, int(len(ordered) * q))]


def validation_stress_tests(
    *,
    config: dict[str, Any],
    split: dict[str, int],
    symbols: list[str],
    dates: list[int],
    closes: dict[str, list[float]],
    scores: dict[tuple[int, str], float],
    candidate: dict[str, Any],
    threshold: float,
) -> list[dict[str, Any]]:
    robustness = config["robustness"]
    checks: list[dict[str, Any]] = []
    for period in robustness["validation_periods"]:
        start = parse_date(period["start"])
        end = parse_date(period["end"])
        checks.append({
            "name": period["name"],
            "kind": "period",
            "result": simulate(
                symbols=symbols,
                dates=dates,
                closes=closes,
                scores=scores,
                start=start,
                end=end,
                leverage=float(candidate["leverage"]),
                top_k=int(candidate["top_k"]),
                threshold=threshold,
                gate=candidate["gate"],
                rebalance_days=int(candidate["rebalance_days"]),
                fee_bps=float(config["fee_bps"]),
            ),
        })

    for fee_bps in robustness["fee_bps_stress"]:
        checks.append({
            "name": f"fee_{fee_bps:g}_bps",
            "kind": "fee_stress",
            "result": simulate(
                symbols=symbols,
                dates=dates,
                closes=closes,
                scores=scores,
                start=split["validation_start"],
                end=split["validation_end"],
                leverage=float(candidate["leverage"]),
                top_k=int(candidate["top_k"]),
                threshold=threshold,
                gate=candidate["gate"],
                rebalance_days=int(candidate["rebalance_days"]),
                fee_bps=float(fee_bps),
            ),
        })

    for signal_days in robustness["signal_timeframe_days"]:
        checks.append({
            "name": f"signal_{signal_days}d",
            "kind": "signal_timeframe",
            "result": simulate(
                symbols=symbols,
                dates=dates,
                closes=closes,
                scores=scores,
                start=split["validation_start"],
                end=split["validation_end"],
                leverage=float(candidate["leverage"]),
                top_k=int(candidate["top_k"]),
                threshold=threshold,
                gate=candidate["gate"],
                rebalance_days=int(candidate["rebalance_days"]),
                fee_bps=float(config["fee_bps"]),
                signal_timeframe_days=int(signal_days),
            ),
        })
    return checks


def stress_summary(checks: list[dict[str, Any]]) -> dict[str, float | int]:
    annualized = [float(check["result"]["annualized_return"]) for check in checks]
    drawdowns = [float(check["result"]["max_drawdown"]) for check in checks]
    active_days = [int(check["result"]["active_days"]) for check in checks]
    return {
        "minimum_annualized_return": min(annualized),
        "median_annualized_return": sorted(annualized)[len(annualized) // 2],
        "maximum_drawdown": max(drawdowns),
        "minimum_active_days": min(active_days),
        "checks": len(checks),
    }


def candidate_passes(
    validation: dict[str, float | int],
    stress: dict[str, float | int],
    config: dict[str, Any],
) -> bool:
    robustness = config["robustness"]
    return (
        float(validation["annualized_return"]) >= float(config["target_annualized_return"])
        and int(validation["active_days"]) >= int(robustness["minimum_validation_active_days"])
        and float(validation["max_drawdown"]) <= float(robustness["maximum_validation_drawdown"])
        and float(stress["minimum_annualized_return"]) >= float(robustness["minimum_stress_annualized_return"])
    )


def select_candidate(
    *,
    config: dict[str, Any],
    split: dict[str, int],
    symbols: list[str],
    dates: list[int],
    closes: dict[str, list[float]],
    rows: list[Row],
    rows_by_day: dict[int, list[Row]],
    train_rows: list[Row],
    feature_names: list[str],
) -> tuple[dict[str, Any], list[float], dict[tuple[int, str], float], list[dict[str, Any]]]:
    dropout_groups = [list(groups) for groups in config["robustness"]["dropout_feature_groups"]]
    candidates: list[dict[str, Any]] = []

    for horizon_days in config["training_horizons_days"]:
        for label in config["labels"]:
            weights = train_dropout_ensemble(
                rows_by_day,
                closes,
                split["train_end"],
                int(horizon_days),
                label,
                feature_names,
                dropout_groups,
            )
            scores = score_rows(rows, weights)
            train_score_values = [scores[(row.timestamp, row.symbol)] for row in train_rows]

            for leverage in config["candidate_grid"]["leverage"]:
                for top_k in config["candidate_grid"]["top_k"]:
                    for gate in config["candidate_grid"]["gates"]:
                        for threshold_quantile in config["candidate_grid"]["threshold_quantiles"]:
                            threshold = quantile(train_score_values, float(threshold_quantile))
                            for rebalance_days in config["candidate_grid"]["rebalance_days"]:
                                candidate = {
                                    "horizon_days": int(horizon_days),
                                    "label": label,
                                    "leverage": float(leverage),
                                    "top_k": int(top_k),
                                    "gate": gate,
                                    "threshold_quantile": float(threshold_quantile),
                                    "threshold": threshold,
                                    "rebalance_days": int(rebalance_days),
                                }
                                validation = simulate(
                                    symbols=symbols,
                                    dates=dates,
                                    closes=closes,
                                    scores=scores,
                                    start=split["validation_start"],
                                    end=split["validation_end"],
                                    leverage=float(leverage),
                                    top_k=int(top_k),
                                    threshold=threshold,
                                    gate=gate,
                                    rebalance_days=int(rebalance_days),
                                    fee_bps=float(config["fee_bps"]),
                                )
                                if (
                                    float(validation["annualized_return"])
                                    < float(config["target_annualized_return"])
                                    or int(validation["active_days"])
                                    < int(config["robustness"]["minimum_validation_active_days"])
                                    or float(validation["max_drawdown"])
                                    > float(config["robustness"]["maximum_validation_drawdown"])
                                ):
                                    continue
                                checks = validation_stress_tests(
                                    config=config,
                                    split=split,
                                    symbols=symbols,
                                    dates=dates,
                                    closes=closes,
                                    scores=scores,
                                    candidate=candidate,
                                    threshold=threshold,
                                )
                                stress = stress_summary(checks)
                                passed = candidate_passes(validation, stress, config)
                                candidates.append({
                                    "candidate": candidate,
                                    "validation": validation,
                                    "stress_summary": stress,
                                    "stress_checks": checks,
                                    "passed": passed,
                                    "weights": weights,
                                    "scores": scores,
                                })

    passed = [candidate for candidate in candidates if candidate["passed"]]
    if not passed:
        raise SystemExit("no candidate passed the robust validation gates")

    passed.sort(
        key=lambda item: (
            float(item["stress_summary"]["minimum_annualized_return"]),
            float(item["validation"]["annualized_return"]),
            -float(item["validation"]["max_drawdown"]),
        ),
        reverse=True,
    )
    selected = passed[0]
    report_limit = int(config["selection"].get("max_reported_candidates", 10))
    reported = [
        {
            "candidate": item["candidate"],
            "validation": item["validation"],
            "stress_summary": item["stress_summary"],
            "passed": item["passed"],
        }
        for item in passed[:report_limit]
    ]
    return selected, selected["weights"], selected["scores"], reported


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--config", default="ml/daily_linear_crypto_model_config.json")
    args = parser.parse_args()

    config_path = Path(args.config)
    config = json.loads(config_path.read_text())
    split = {name: parse_date(value) for name, value in config["splits"].items()}

    symbols, dates, closes, volumes = load_candles(Path(config["input"]))
    rows, feature_names = build_rows(symbols, dates, closes, volumes, config)
    rows, means, stds = normalize_train_only(rows, split["train_end"])

    rows_by_day: dict[int, list[Row]] = defaultdict(list)
    for row in rows:
        rows_by_day[row.timestamp].append(row)

    feature_count = len(feature_names)
    train_rows = [row for row in rows if split["train_start"] <= row.timestamp <= split["train_end"]]
    selected, weights, scores, reported_candidates = select_candidate(
        config=config,
        split=split,
        symbols=symbols,
        dates=dates,
        closes=closes,
        rows=rows,
        rows_by_day=rows_by_day,
        train_rows=train_rows,
        feature_names=feature_names,
    )
    candidate = selected["candidate"]
    threshold = float(candidate["threshold"])
    validation = selected["validation"]
    stress_checks = selected["stress_checks"]
    stress = selected["stress_summary"]

    final_test = simulate(
        symbols=symbols,
        dates=dates,
        closes=closes,
        scores=scores,
        start=split["final_test_start"],
        end=split["final_test_end"],
        leverage=float(candidate["leverage"]),
        top_k=int(candidate["top_k"]),
        threshold=threshold,
        gate=candidate["gate"],
        rebalance_days=int(candidate["rebalance_days"]),
        fee_bps=float(config["fee_bps"]),
    )

    output_dir = Path(config["output_dir"])
    output_dir.mkdir(parents=True, exist_ok=True)
    model_path = Path(config["model_output"])
    model_path.parent.mkdir(parents=True, exist_ok=True)

    model = {
        "model_type": "dropout_ensemble_train_only_class_mean_linear_score",
        "feature_names": feature_names,
        "normalization": {"means": means, "stds": stds},
        "weights": weights,
        "selected_candidate": candidate,
        "robustness": config["robustness"],
        "training_window": {
            "start": config["splits"]["train_start"],
            "end": config["splits"]["train_end"],
            "rows": len(train_rows),
        },
    }
    model_path.write_text(json.dumps(model, indent=2) + "\n")

    report = {
        "protocol": {
            "no_lookahead": True,
            "selection_rule": (
                "dropout ensemble candidates are ranked by validation stress tests; "
                "final_test is evaluated only after robust validation gates pass"
            ),
            "fee_bps": config["fee_bps"],
            "target_annualized_return": config["target_annualized_return"],
            "data": config["input"],
            "symbols": symbols,
        },
        "splits": config["splits"],
        "model_path": str(model_path),
        "selected_candidate": candidate,
        "validation": validation,
        "validation_stress_summary": stress,
        "validation_stress_checks": stress_checks,
        "reported_passing_candidates": reported_candidates,
        "final_test": final_test,
        "robust_validation_passed": selected["passed"],
        "target_hit_on_final_test": final_test["annualized_return"] >= float(config["target_annualized_return"]),
        "overall_target_hit": (
            selected["passed"]
            and final_test["annualized_return"] >= float(config["target_annualized_return"])
        ),
        "date_range": {
            "first": date_label(dates[0]),
            "last": date_label(dates[-1]),
        },
    }
    report_path = output_dir / "report.json"
    report_path.write_text(json.dumps(report, indent=2) + "\n")

    print(json.dumps({
        "report": str(report_path),
        "model": str(model_path),
        "selected_candidate": candidate,
        "validation": validation,
        "validation_stress_summary": stress,
        "final_test": final_test,
        "robust_validation_passed": selected["passed"],
        "target_hit_on_final_test": report["target_hit_on_final_test"],
        "overall_target_hit": report["overall_target_hit"],
    }, indent=2))


if __name__ == "__main__":
    main()
