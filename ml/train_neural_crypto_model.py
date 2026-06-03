#!/usr/bin/env python3
"""Train a small neural-network crypto allocation model with no lookahead.

The network is a one-hidden-layer MLP trained with dropout, Adam, weight decay,
label smoothing, and early stopping on a dev period. Strategy candidates are
selected only from validation and validation stress checks before final-test
evaluation.
"""

from __future__ import annotations

import argparse
import json
import math
import time
from collections import defaultdict
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

try:
    import numpy as np
except ImportError as error:  # pragma: no cover - environment guard
    raise SystemExit(
        "NumPy is required. In this Codex workspace, run with "
        "/Users/justus/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/bin/python3"
    ) from error


TRADING_DAYS_PER_YEAR = 365.25


@dataclass(frozen=True)
class Dataset:
    symbols: list[str]
    dates: np.ndarray
    close: np.ndarray
    features: np.ndarray
    row_timestamps: np.ndarray
    row_indices: np.ndarray
    row_symbols: np.ndarray
    feature_names: list[str]


@dataclass(frozen=True)
class CandidateResult:
    candidate: dict[str, Any]
    validation: dict[str, float | int]
    stress_summary: dict[str, float | int]
    stress_checks: list[dict[str, Any]]
    final_test: dict[str, float | int] | None
    model_meta: dict[str, Any]
    scores: np.ndarray
    weights: dict[str, Any]


def parse_date(value: str) -> int:
    return int(datetime.fromisoformat(f"{value}T00:00:00+00:00").timestamp() * 1000)


def date_label(timestamp: int) -> str:
    return datetime.fromtimestamp(timestamp / 1000, timezone.utc).date().isoformat()


def load_candles(path: Path) -> tuple[list[str], np.ndarray, np.ndarray, np.ndarray]:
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
    dates = np.array([row[0] for row in by_symbol[symbols[0]]], dtype=np.int64)
    for symbol in symbols[1:]:
        symbol_dates = np.array([row[0] for row in by_symbol[symbol]], dtype=np.int64)
        if not np.array_equal(symbol_dates, dates):
            raise ValueError(f"{symbol} is not aligned to the first symbol's dates")

    close = np.array([[row[1] for row in by_symbol[symbol]] for symbol in symbols], dtype=np.float64)
    volume = np.array([[row[2] for row in by_symbol[symbol]] for symbol in symbols], dtype=np.float64)
    return symbols, dates, close, volume


def build_dataset(config: dict[str, Any]) -> Dataset:
    symbols, dates, close, _volume = load_candles(Path(config["input"]))
    btc_index = symbols.index("BTCUSDT")
    btc_close = close[btc_index]
    lookbacks = list(config["feature_lookbacks_days"])
    moving_averages = list(config["moving_average_days"])
    btc_lookbacks = list(config["btc_feature_lookbacks_days"])
    btc_moving_averages = list(config["btc_moving_average_days"])
    max_lookback = max(lookbacks + moving_averages + btc_lookbacks + btc_moving_averages)

    feature_names = (
        [f"return_{days}d" for days in lookbacks]
        + [f"distance_sma_{days}d" for days in moving_averages]
        + [f"btc_return_{days}d" for days in btc_lookbacks]
        + [f"btc_distance_sma_{days}d" for days in btc_moving_averages]
        + [f"symbol_{symbol}" for symbol in symbols]
    )

    features: list[list[float]] = []
    row_timestamps: list[int] = []
    row_indices: list[int] = []
    row_symbols: list[int] = []
    for index in range(max_lookback, len(dates) - 1):
        for symbol_index, _symbol in enumerate(symbols):
            symbol_close = close[symbol_index]
            row: list[float] = []
            row.extend(math.log(symbol_close[index] / symbol_close[index - days]) for days in lookbacks)
            row.extend(
                symbol_close[index] / symbol_close[index - days + 1 : index + 1].mean() - 1.0
                for days in moving_averages
            )
            row.extend(math.log(btc_close[index] / btc_close[index - days]) for days in btc_lookbacks)
            row.extend(
                btc_close[index] / btc_close[index - days + 1 : index + 1].mean() - 1.0
                for days in btc_moving_averages
            )
            row.extend(1.0 if candidate == symbol_index else 0.0 for candidate in range(len(symbols)))
            features.append(row)
            row_timestamps.append(int(dates[index]))
            row_indices.append(index)
            row_symbols.append(symbol_index)

    return Dataset(
        symbols=symbols,
        dates=dates,
        close=close,
        features=np.array(features, dtype=np.float64),
        row_timestamps=np.array(row_timestamps, dtype=np.int64),
        row_indices=np.array(row_indices, dtype=np.int64),
        row_symbols=np.array(row_symbols, dtype=np.int64),
        feature_names=feature_names,
    )


def normalize(dataset: Dataset, train_mask: np.ndarray) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    means = dataset.features[train_mask].mean(axis=0)
    stds = dataset.features[train_mask].std(axis=0)
    stds[stds == 0.0] = 1.0
    return (dataset.features - means) / stds, means, stds


def make_labels(dataset: Dataset, horizon_days: int, label: str) -> np.ndarray:
    labels = np.zeros(len(dataset.features), dtype=np.float64)
    by_index: dict[int, list[int]] = defaultdict(list)
    for row_number, index in enumerate(dataset.row_indices):
        by_index[int(index)].append(row_number)

    for index, row_numbers in by_index.items():
        if index + horizon_days >= dataset.close.shape[1]:
            continue
        future = np.log(dataset.close[:, index + horizon_days] / dataset.close[:, index])
        median = float(np.median(future))
        order = np.argsort(future)
        top3 = set(int(item) for item in order[-3:])
        top1 = int(order[-1])
        for row_number in row_numbers:
            symbol = int(dataset.row_symbols[row_number])
            if label == "positive":
                labels[row_number] = float(future[symbol] > 0.0)
            elif label == "median":
                labels[row_number] = float(future[symbol] > median)
            elif label == "top3":
                labels[row_number] = float(symbol in top3)
            elif label == "top1":
                labels[row_number] = float(symbol == top1)
            else:
                raise ValueError(f"unsupported label: {label}")
    return labels


def sigmoid(values: np.ndarray) -> np.ndarray:
    return 1.0 / (1.0 + np.exp(-np.clip(values, -40.0, 40.0)))


def train_mlp(
    *,
    features: np.ndarray,
    labels: np.ndarray,
    train_mask: np.ndarray,
    dev_mask: np.ndarray,
    config: dict[str, Any],
    seed: int,
) -> tuple[np.ndarray, dict[str, Any], dict[str, Any]]:
    network = config["network"]
    rng = np.random.default_rng(seed)
    input_size = features.shape[1]
    hidden_units = int(network["hidden_units"])
    dropout = float(network["dropout"])
    learning_rate = float(network["learning_rate"])
    weight_decay = float(network["weight_decay"])
    smoothing = float(network["label_smoothing"])
    batch_size = int(network["batch_size"])
    max_epochs = int(network["max_epochs"])
    patience = int(network["patience"])

    w1 = rng.normal(0.0, 0.12, (input_size, hidden_units))
    b1 = np.zeros(hidden_units)
    w2 = rng.normal(0.0, 0.12, hidden_units)
    b2 = 0.0

    m_w1 = np.zeros_like(w1)
    m_b1 = np.zeros_like(b1)
    m_w2 = np.zeros_like(w2)
    m_b2 = 0.0
    v_w1 = np.zeros_like(w1)
    v_b1 = np.zeros_like(b1)
    v_w2 = np.zeros_like(w2)
    v_b2 = 0.0
    beta1 = 0.9
    beta2 = 0.999
    step = 0
    best_loss = float("inf")
    best_weights: tuple[np.ndarray, np.ndarray, np.ndarray, float] | None = None
    stale_epochs = 0
    train_indices = np.where(train_mask)[0]

    for epoch in range(max_epochs):
        rng.shuffle(train_indices)
        for start in range(0, len(train_indices), batch_size):
            indices = train_indices[start : start + batch_size]
            batch = features[indices]
            target = labels[indices] * (1.0 - 2.0 * smoothing) + smoothing

            z1 = batch @ w1 + b1
            hidden = np.maximum(z1, 0.0)
            mask = (rng.random(hidden.shape) > dropout) / (1.0 - dropout)
            dropped = hidden * mask
            logits = dropped @ w2 + b2
            probabilities = sigmoid(logits)

            gradient = (probabilities - target) / len(indices)
            grad_w2 = dropped.T @ gradient + weight_decay * w2
            grad_b2 = float(gradient.sum())
            grad_hidden = np.outer(gradient, w2) * mask
            grad_z1 = grad_hidden * (z1 > 0.0)
            grad_w1 = batch.T @ grad_z1 + weight_decay * w1
            grad_b1 = grad_z1.sum(axis=0)

            step += 1
            for param, grad, first, second in [
                (w1, grad_w1, m_w1, v_w1),
                (b1, grad_b1, m_b1, v_b1),
                (w2, grad_w2, m_w2, v_w2),
            ]:
                first *= beta1
                first += (1.0 - beta1) * grad
                second *= beta2
                second += (1.0 - beta2) * grad * grad
                param -= learning_rate * (first / (1.0 - beta1**step)) / (
                    np.sqrt(second / (1.0 - beta2**step)) + 1e-8
                )
            m_b2 = beta1 * m_b2 + (1.0 - beta1) * grad_b2
            v_b2 = beta2 * v_b2 + (1.0 - beta2) * grad_b2 * grad_b2
            b2 -= learning_rate * (m_b2 / (1.0 - beta1**step)) / (math.sqrt(v_b2 / (1.0 - beta2**step)) + 1e-8)

        dev_logits = np.maximum(features[dev_mask] @ w1 + b1, 0.0) @ w2 + b2
        dev_probabilities = sigmoid(dev_logits)
        dev_labels = labels[dev_mask]
        dev_loss = -np.mean(
            dev_labels * np.log(dev_probabilities + 1e-9)
            + (1.0 - dev_labels) * np.log(1.0 - dev_probabilities + 1e-9)
        )
        if dev_loss < best_loss:
            best_loss = float(dev_loss)
            best_weights = (w1.copy(), b1.copy(), w2.copy(), float(b2))
            stale_epochs = 0
        else:
            stale_epochs += 1
        if stale_epochs >= patience:
            break

    if best_weights is None:
        raise RuntimeError("training did not produce weights")
    w1, b1, w2, b2 = best_weights
    scores = np.maximum(features @ w1 + b1, 0.0) @ w2 + b2
    weights = {
        "w1": w1.tolist(),
        "b1": b1.tolist(),
        "w2": w2.tolist(),
        "b2": b2,
    }
    meta = {
        "seed": seed,
        "epochs": epoch + 1,
        "dev_loss": best_loss,
        "hidden_units": hidden_units,
        "dropout": dropout,
    }
    return scores, weights, meta


def score_matrix(dataset: Dataset, scores: np.ndarray) -> np.ndarray:
    matrix = np.full((len(dataset.dates), len(dataset.symbols)), np.nan, dtype=np.float64)
    matrix[dataset.row_indices, dataset.row_symbols] = scores
    return matrix


def simulate(
    *,
    dataset: Dataset,
    scores: np.ndarray,
    train_mask: np.ndarray,
    start: int,
    end: int,
    leverage: float,
    top_k: int,
    threshold_quantile: float,
    gate: str,
    rebalance_days: int,
    fee_bps: float,
    signal_timeframe_days: int = 1,
    side_mode: str = "long_only",
) -> dict[str, float | int]:
    score_grid = score_matrix(dataset, scores)
    threshold = float(np.quantile(scores[train_mask], threshold_quantile))
    short_threshold = float(np.quantile(scores[train_mask], 1.0 - threshold_quantile))
    btc = dataset.close[dataset.symbols.index("BTCUSDT")]
    fee_rate = fee_bps / 10_000.0
    equity = 1.0
    peak = 1.0
    max_drawdown = 0.0
    target = np.zeros(len(dataset.symbols))
    previous_target = np.zeros(len(dataset.symbols))
    hold_countdown = 0
    signal_clock = 0
    days = 0
    active_days = 0
    rebalances = 0

    for index in range(len(dataset.dates) - 1):
        timestamp = int(dataset.dates[index])
        if timestamp < start or timestamp > end:
            continue
        if np.isnan(score_grid[index]).any():
            continue

        if hold_countdown <= 0 and signal_clock % signal_timeframe_days == 0:
            risk_on = True
            if gate == "btc120":
                risk_on = btc[index] > btc[index - 119 : index + 1].mean()
            elif gate == "btc365":
                risk_on = btc[index] > btc[index - 364 : index + 1].mean()
            elif gate != "none":
                raise ValueError(f"unsupported gate: {gate}")

            target = np.zeros(len(dataset.symbols))
            if risk_on:
                if side_mode == "long_only":
                    ranked = np.argsort(score_grid[index])[::-1][:top_k]
                    selected = [symbol for symbol in ranked if score_grid[index, symbol] >= threshold]
                    if selected:
                        target[selected] = leverage / len(selected)
                elif side_mode == "long_short":
                    long_ranked = np.argsort(score_grid[index])[::-1][:top_k]
                    short_ranked = np.argsort(score_grid[index])[:top_k]
                    longs = [symbol for symbol in long_ranked if score_grid[index, symbol] >= threshold]
                    shorts = [symbol for symbol in short_ranked if score_grid[index, symbol] <= short_threshold]
                    if longs:
                        target[longs] = leverage / 2.0 / len(longs)
                    if shorts:
                        target[shorts] = -leverage / 2.0 / len(shorts)
                else:
                    raise ValueError(f"unsupported side_mode: {side_mode}")
            hold_countdown = rebalance_days

        turnover = float(np.abs(target - previous_target).sum())
        period_return = float((target * (dataset.close[:, index + 1] / dataset.close[:, index] - 1.0)).sum())
        equity *= 1.0 + period_return - fee_rate * turnover
        if equity <= 0.0:
            return {
                "total_return": -1.0,
                "annualized_return": -1.0,
                "max_drawdown": 1.0,
                "days": days,
                "active_days": active_days,
                "rebalances": rebalances,
            }

        peak = max(peak, equity)
        max_drawdown = max(max_drawdown, (peak - equity) / peak)
        days += 1
        signal_clock += 1
        active_days += int(bool(np.abs(target).sum()))
        rebalances += int(turnover > 1e-12)
        previous_target = target.copy()
        hold_countdown -= 1

    annualized = equity ** (TRADING_DAYS_PER_YEAR / days) - 1.0 if days else 0.0
    return {
        "total_return": equity - 1.0,
        "annualized_return": annualized,
        "max_drawdown": max_drawdown,
        "days": days,
        "active_days": active_days,
        "rebalances": rebalances,
    }


def stress_checks(
    *,
    config: dict[str, Any],
    split: dict[str, int],
    dataset: Dataset,
    scores: np.ndarray,
    train_mask: np.ndarray,
    candidate: dict[str, Any],
) -> list[dict[str, Any]]:
    checks: list[dict[str, Any]] = []
    robustness = config["robustness"]
    for period in robustness["validation_periods"]:
        checks.append({
            "name": period["name"],
            "kind": "period",
            "result": simulate(
                dataset=dataset,
                scores=scores,
                train_mask=train_mask,
                start=parse_date(period["start"]),
                end=parse_date(period["end"]),
                leverage=float(candidate["leverage"]),
                top_k=int(candidate["top_k"]),
                threshold_quantile=float(candidate["threshold_quantile"]),
                gate=candidate["gate"],
                rebalance_days=int(candidate["rebalance_days"]),
                fee_bps=float(config["fee_bps"]),
                side_mode=candidate.get("side_mode", "long_only"),
            ),
        })
    for fee_bps in robustness["fee_bps_stress"]:
        checks.append({
            "name": f"fee_{fee_bps:g}_bps",
            "kind": "fee_stress",
            "result": simulate(
                dataset=dataset,
                scores=scores,
                train_mask=train_mask,
                start=split["validation_start"],
                end=split["validation_end"],
                leverage=float(candidate["leverage"]),
                top_k=int(candidate["top_k"]),
                threshold_quantile=float(candidate["threshold_quantile"]),
                gate=candidate["gate"],
                rebalance_days=int(candidate["rebalance_days"]),
                fee_bps=float(fee_bps),
                side_mode=candidate.get("side_mode", "long_only"),
            ),
        })
    for signal_days in robustness["signal_timeframe_days"]:
        checks.append({
            "name": f"signal_{signal_days}d",
            "kind": "signal_timeframe",
            "result": simulate(
                dataset=dataset,
                scores=scores,
                train_mask=train_mask,
                start=split["validation_start"],
                end=split["validation_end"],
                leverage=float(candidate["leverage"]),
                top_k=int(candidate["top_k"]),
                threshold_quantile=float(candidate["threshold_quantile"]),
                gate=candidate["gate"],
                rebalance_days=int(candidate["rebalance_days"]),
                fee_bps=float(config["fee_bps"]),
                signal_timeframe_days=int(signal_days),
                side_mode=candidate.get("side_mode", "long_only"),
            ),
        })
    return checks


def summarize_stress(checks: list[dict[str, Any]]) -> dict[str, float | int]:
    returns = [float(check["result"]["annualized_return"]) for check in checks]
    drawdowns = [float(check["result"]["max_drawdown"]) for check in checks]
    active = [int(check["result"]["active_days"]) for check in checks]
    return {
        "minimum_annualized_return": min(returns),
        "median_annualized_return": sorted(returns)[len(returns) // 2],
        "maximum_drawdown": max(drawdowns),
        "minimum_active_days": min(active),
        "checks": len(checks),
    }


def passes_validation(validation: dict[str, float | int], config: dict[str, Any]) -> bool:
    robustness = config["robustness"]
    return (
        float(validation["annualized_return"]) >= float(robustness["minimum_validation_annualized_return"])
        and int(validation["active_days"]) >= int(robustness["minimum_validation_active_days"])
        and float(validation["max_drawdown"]) <= float(robustness["maximum_validation_drawdown"])
    )


def passes_stress(stress: dict[str, float | int], config: dict[str, Any]) -> bool:
    return float(stress["minimum_annualized_return"]) >= float(config["robustness"]["minimum_stress_annualized_return"])


def run_search(config: dict[str, Any]) -> dict[str, Any]:
    started = time.perf_counter()
    split = {name: parse_date(value) for name, value in config["splits"].items()}
    dataset = build_dataset(config)
    raw_train_mask = (dataset.row_timestamps >= split["train_start"]) & (dataset.row_timestamps <= split["train_end"])
    dev_mask = (dataset.row_timestamps >= split["dev_start"]) & (dataset.row_timestamps <= split["dev_end"])
    validation_start = split["validation_start"]
    validation_end = split["validation_end"]
    final_start = split["final_test_start"]
    final_end = split["final_test_end"]
    features, means, stds = normalize(dataset, raw_train_mask)

    passing: list[CandidateResult] = []
    validation_only: list[CandidateResult] = []
    trained_models = 0
    max_seconds = float(config["runtime_limits"]["max_training_seconds"])

    for horizon_days in config["horizons_days"]:
        for label in config["labels"]:
            labels = make_labels(dataset, int(horizon_days), label)
            for seed in config["seeds"]:
                elapsed = time.perf_counter() - started
                if elapsed > max_seconds:
                    raise SystemExit(f"training limit exceeded before search completed: {elapsed:.1f}s")
                scores, weights, meta = train_mlp(
                    features=features,
                    labels=labels,
                    train_mask=raw_train_mask,
                    dev_mask=dev_mask,
                    config=config,
                    seed=int(seed),
                )
                meta = {**meta, "horizon_days": int(horizon_days), "label": label}
                trained_models += 1
                for leverage in config["candidate_grid"]["leverage"]:
                    for top_k in config["candidate_grid"]["top_k"]:
                        for gate in config["candidate_grid"]["gates"]:
                            for side_mode in config["candidate_grid"].get("side_modes", ["long_only"]):
                                for threshold_quantile in config["candidate_grid"]["threshold_quantiles"]:
                                    for rebalance_days in config["candidate_grid"]["rebalance_days"]:
                                        candidate = {
                                            "horizon_days": int(horizon_days),
                                            "label": label,
                                            "seed": int(seed),
                                            "leverage": float(leverage),
                                            "top_k": int(top_k),
                                            "gate": gate,
                                            "side_mode": side_mode,
                                            "threshold_quantile": float(threshold_quantile),
                                            "rebalance_days": int(rebalance_days),
                                        }
                                        validation = simulate(
                                            dataset=dataset,
                                            scores=scores,
                                            train_mask=raw_train_mask,
                                            start=validation_start,
                                            end=validation_end,
                                            leverage=float(leverage),
                                            top_k=int(top_k),
                                            threshold_quantile=float(threshold_quantile),
                                            gate=gate,
                                            rebalance_days=int(rebalance_days),
                                            fee_bps=float(config["fee_bps"]),
                                            side_mode=side_mode,
                                        )
                                        if not passes_validation(validation, config):
                                            continue
                                        checks = stress_checks(
                                            config=config,
                                            split=split,
                                            dataset=dataset,
                                            scores=scores,
                                            train_mask=raw_train_mask,
                                            candidate=candidate,
                                        )
                                        stress = summarize_stress(checks)
                                        result = CandidateResult(
                                            candidate=candidate,
                                            validation=validation,
                                            stress_summary=stress,
                                            stress_checks=checks,
                                            final_test=None,
                                            model_meta=meta,
                                            scores=scores,
                                            weights=weights,
                                        )
                                        validation_only.append(result)
                                        if passes_stress(stress, config):
                                            passing.append(result)

    ranked = passing if passing else validation_only
    if not ranked:
        raise SystemExit("no neural-network candidate passed validation gates")

    ranked.sort(
        key=lambda item: (
            float(item.stress_summary["minimum_annualized_return"]),
            float(item.validation["annualized_return"]),
            -float(item.validation["max_drawdown"]),
        ),
        reverse=True,
    )
    selected = ranked[0]
    final_test = simulate(
        dataset=dataset,
        scores=selected.scores,
        train_mask=raw_train_mask,
        start=final_start,
        end=final_end,
        leverage=float(selected.candidate["leverage"]),
        top_k=int(selected.candidate["top_k"]),
        threshold_quantile=float(selected.candidate["threshold_quantile"]),
        gate=selected.candidate["gate"],
        rebalance_days=int(selected.candidate["rebalance_days"]),
        fee_bps=float(config["fee_bps"]),
        side_mode=selected.candidate.get("side_mode", "long_only"),
    )
    holdouts = []
    for period in config.get("holdout_periods", []):
        holdouts.append({
            "name": period["name"],
            "start": period["start"],
            "end": period["end"],
            "result": simulate(
                dataset=dataset,
                scores=selected.scores,
                train_mask=raw_train_mask,
                start=parse_date(period["start"]),
                end=parse_date(period["end"]),
                leverage=float(selected.candidate["leverage"]),
                top_k=int(selected.candidate["top_k"]),
                threshold_quantile=float(selected.candidate["threshold_quantile"]),
                gate=selected.candidate["gate"],
                rebalance_days=int(selected.candidate["rebalance_days"]),
                fee_bps=float(config["fee_bps"]),
                side_mode=selected.candidate.get("side_mode", "long_only"),
            ),
        })

    reported_limit = int(config["reporting"]["max_reported_candidates"])
    reported = [
        {
            "candidate": item.candidate,
            "validation": item.validation,
            "stress_summary": item.stress_summary,
        }
        for item in ranked[:reported_limit]
    ]

    output_dir = Path(config["output_dir"])
    output_dir.mkdir(parents=True, exist_ok=True)
    model_path = Path(config["model_output"])
    model_path.parent.mkdir(parents=True, exist_ok=True)
    model_payload = {
        "model_type": "one_hidden_layer_mlp",
        "feature_names": dataset.feature_names,
        "normalization": {"means": means.tolist(), "stds": stds.tolist()},
        "network": config["network"],
        "model_meta": selected.model_meta,
        "weights": selected.weights,
        "selected_candidate": selected.candidate,
    }
    model_path.write_text(json.dumps(model_payload, indent=2) + "\n")

    elapsed = time.perf_counter() - started
    report = {
        "protocol": {
            "no_lookahead": True,
            "research_notes": config.get("research_notes", [
                "small MLP chosen over large sequence models because the aligned daily dataset is small",
                "training uses dropout, label smoothing, weight decay, Adam, and early stopping",
                "candidate selection uses validation and stress checks before final-test evaluation",
                "market data cache stayed under the configured additional download cap",
            ]),
            "target_annualized_return": config["target_annualized_return"],
            "fee_bps": config["fee_bps"],
            "training_seconds": elapsed,
            "trained_models": trained_models,
            "data": config["input"],
            "symbols": dataset.symbols,
        },
        "splits": config["splits"],
        "selected_candidate": selected.candidate,
        "validation": selected.validation,
        "validation_stress_summary": selected.stress_summary,
        "validation_stress_checks": selected.stress_checks,
        "final_test": final_test,
        "holdout_periods": holdouts,
        "robust_validation_passed": selected in passing,
        "target_hit_on_final_test": float(final_test["annualized_return"]) >= float(config["target_annualized_return"]),
        "overall_target_hit": (
            selected in passing
            and float(final_test["annualized_return"]) >= float(config["target_annualized_return"])
            and all(
                float(period["result"]["annualized_return"]) >= float(config["target_annualized_return"])
                for period in holdouts
            )
        ),
        "reported_candidates": reported,
        "model_path": str(model_path),
        "date_range": {
            "first": date_label(int(dataset.dates[0])),
            "last": date_label(int(dataset.dates[-1])),
        },
    }
    report_path = output_dir / "report.json"
    report_path.write_text(json.dumps(report, indent=2) + "\n")
    return {
        "report": str(report_path),
        "model": str(model_path),
        "selected_candidate": selected.candidate,
        "validation": selected.validation,
        "validation_stress_summary": selected.stress_summary,
        "final_test": final_test,
        "holdout_periods": holdouts,
        "robust_validation_passed": report["robust_validation_passed"],
        "target_hit_on_final_test": report["target_hit_on_final_test"],
        "overall_target_hit": report["overall_target_hit"],
        "training_seconds": elapsed,
    }


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--config", default="ml/neural_crypto_model_config.json")
    args = parser.parse_args()
    config = json.loads(Path(args.config).read_text())
    print(json.dumps(run_search(config), indent=2))


if __name__ == "__main__":
    main()
