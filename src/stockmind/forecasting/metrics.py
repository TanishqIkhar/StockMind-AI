"""Forecasting evaluation metrics (point & probabilistic).

Notes on metric suitability for intermittent grocery retail:
- MAPE is intentionally omitted because zero-demand horizons cause division-by-zero explosion.
- WAPE is safe when aggregated across SKUs/periods (sum|e| / sum|y|).
- MASE scales MAE by an in-sample seasonal-naive MAE; returns NaN if denominator is 0.
"""

from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd


def mae(y_true: np.ndarray, y_pred: np.ndarray) -> float:
    """Mean Absolute Error."""
    y_t = np.asarray(y_true, dtype=float)
    y_p = np.asarray(y_pred, dtype=float)
    return float(np.mean(np.abs(y_t - y_p)))


def rmse(y_true: np.ndarray, y_pred: np.ndarray) -> float:
    """Root Mean Squared Error."""
    y_t = np.asarray(y_true, dtype=float)
    y_p = np.asarray(y_pred, dtype=float)
    return float(np.sqrt(np.mean((y_t - y_p) ** 2)))


def wape(y_true: np.ndarray, y_pred: np.ndarray) -> float:
    """Weighted Absolute Percentage Error (returns NaN if sum(|y_true|) == 0)."""
    y_t = np.asarray(y_true, dtype=float)
    y_p = np.asarray(y_pred, dtype=float)
    denom = float(np.sum(np.abs(y_t)))
    if denom == 0.0:
        return float("nan")
    return float(np.sum(np.abs(y_t - y_p)) / denom)


def mase(y_true: np.ndarray, y_pred: np.ndarray, scale: float) -> float:
    """Mean Absolute Scaled Error using precomputed training-period naive MAE scale."""
    if not np.isfinite(scale) or scale <= 0.0:
        return float("nan")
    return mae(y_true, y_pred) / float(scale)


def pinball_loss(y_true: np.ndarray, y_pred: np.ndarray, tau: float) -> float:
    """Pinball (check / quantile) loss for quantile level tau in (0, 1)."""
    if not 0.0 < tau < 1.0:
        raise ValueError("tau must lie strictly in (0, 1)")
    y_t = np.asarray(y_true, dtype=float)
    y_p = np.asarray(y_pred, dtype=float)
    diff = y_t - y_p
    return float(np.mean(np.maximum(tau * diff, (tau - 1.0) * diff)))


def compute_mase_scale(train_df: pd.DataFrame, target_col: str = "target_cum", naive_col: str = "seasonal_naive_cum") -> float:
    """Compute global in-sample naive MAE scale strictly from training observations."""
    return mae(train_df[target_col].to_numpy(), train_df[naive_col].to_numpy())


def evaluate_point_predictions(
    df: pd.DataFrame,
    target_col: str,
    pred_col: str,
    mase_scale: float,
    group_col: str | None = None,
) -> dict[str, Any]:
    """Compute MAE, RMSE, WAPE, MASE, and bias overall (and optionally by group)."""
    y = df[target_col].to_numpy(dtype=float)
    p = df[pred_col].to_numpy(dtype=float)
    out: dict[str, Any] = {
        "n_rows": int(len(df)),
        "mae": round(mae(y, p), 4),
        "rmse": round(rmse(y, p), 4),
        "wape": round(wape(y, p), 4),
        "mase": round(mase(y, p, mase_scale), 4),
        "mean_bias": round(float(np.mean(p - y)), 4),
    }

    if group_col is not None and group_col in df.columns:
        by_group: dict[str, dict[str, float | int]] = {}
        for gval, gdf in df.groupby(group_col, sort=True):
            gy = gdf[target_col].to_numpy(dtype=float)
            gp = gdf[pred_col].to_numpy(dtype=float)
            by_group[str(gval)] = {
                "n_rows": int(len(gdf)),
                "mae": round(mae(gy, gp), 4),
                "rmse": round(rmse(gy, gp), 4),
                "wape": round(wape(gy, gp), 4),
                "mase": round(mase(gy, gp, mase_scale), 4),
                "mean_bias": round(float(np.mean(gp - gy)), 4),
            }
        out[f"by_{group_col}"] = by_group
    return out
