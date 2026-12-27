"""Mandatory Week 3 baseline forecasting models for cumulative demand horizons.

All baselines generate non-negative cumulative predictions strictly from history <= t:
1. historical_mean: horizon_days * expanding_mean_daily
2. moving_avg_7d:   horizon_days * roll_mean_7
3. moving_avg_28d:  horizon_days * roll_mean_28
4. seasonal_naive:  exact sum of trailing horizon_days [t-H+1 .. t]
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd

from stockmind.features.engineering import assign_chronological_splits, build_cumulative_dataset
from stockmind.forecasting.metrics import compute_mase_scale, evaluate_point_predictions


def predict_baselines(df: pd.DataFrame, horizon_days: int) -> dict[str, np.ndarray]:
    """Compute dictionary of baseline cumulative demand predictions."""
    return {
        "historical_mean": np.maximum(
            df["expanding_mean_daily"].to_numpy(dtype=float) * horizon_days, 0.0
        ),
        "moving_avg_7d": np.maximum(
            df["roll_mean_7"].to_numpy(dtype=float) * horizon_days, 0.0
        ),
        "moving_avg_28d": np.maximum(
            df["roll_mean_28"].to_numpy(dtype=float) * horizon_days, 0.0
        ),
        "seasonal_naive": np.maximum(df["seasonal_naive_cum"].to_numpy(dtype=float), 0.0),
    }


def run_baseline_benchmark(
    subset_path: Path | str,
    output_dir: Path | str,
    splits_cfg: dict[str, str],
    horizons: list[int] | None = None,
    lags: list[int] | None = None,
    rolling_windows: list[int] | None = None,
) -> dict[str, Any]:
    """Evaluate all Week 3 baseline models across horizons on Val & Test splits."""
    out_path = Path(output_dir)
    out_path.mkdir(parents=True, exist_ok=True)
    panel = pd.read_parquet(subset_path)

    horizons = horizons or [7, 14]
    lags = lags or [1, 7, 14, 28, 56]
    rolling_windows = rolling_windows or [7, 14, 28, 56]

    results: dict[str, Any] = {"horizons": {}}

    for h in horizons:
        ds = build_cumulative_dataset(
            panel_df=panel,
            horizon_days=h,
            lags=lags,
            rolling_windows=rolling_windows,
            filter_launched=True,
        )
        ds["split"] = assign_chronological_splits(
            ds,
            train_end=splits_cfg["train_end"],
            val_start=splits_cfg["val_start"],
            val_end=splits_cfg["val_end"],
            test_start=splits_cfg["test_start"],
            test_end=splits_cfg["test_end"],
        )

        train_df = ds[ds["split"] == "train"]
        val_df = ds[ds["split"] == "val"].copy()
        test_df = ds[ds["split"] == "test"].copy()
        scale = compute_mase_scale(train_df)

        h_res: dict[str, Any] = {
            "rows": {
                "train": int(len(train_df)),
                "val": int(len(val_df)),
                "test": int(len(test_df)),
                "purged": int((ds["split"] == "purge").sum()),
            },
            "mase_scale_train": round(scale, 4),
            "val": {},
            "test": {},
        }

        val_preds = predict_baselines(val_df, horizon_days=h)
        test_preds = predict_baselines(test_df, horizon_days=h)

        for name in val_preds:
            val_df[f"pred_{name}"] = val_preds[name]
            test_df[f"pred_{name}"] = test_preds[name]
            h_res["val"][name] = evaluate_point_predictions(
                val_df, "target_cum", f"pred_{name}", scale, group_col="sbc_class"
            )
            h_res["test"][name] = evaluate_point_predictions(
                test_df, "target_cum", f"pred_{name}", scale, group_col="sbc_class"
            )

        results["horizons"][f"{h}d"] = h_res

    (out_path / "baseline_results.json").write_text(
        json.dumps(results, indent=2), encoding="utf-8"
    )
    (out_path / "baseline_results.md").write_text(
        format_baseline_markdown(results), encoding="utf-8"
    )
    return results


def format_baseline_markdown(results: dict[str, Any]) -> str:
    """Render baseline benchmark results as Markdown tables."""
    lines = ["# Week 3 Baseline Forecasting Results (Cumulative Demand)", ""]
    for h_key, h_res in results["horizons"].items():
        r = h_res["rows"]
        lines.extend([
            f"## Horizon `{h_key}` (train={r['train']:,}, val={r['val']:,}, test={r['test']:,}, purged={r['purged']:,}, MASE scale={h_res['mase_scale_train']})",
            "",
            "### Overall Metrics",
            "",
            "| Split | Model | MAE | RMSE | WAPE | MASE | Bias |",
            "|---|---|---:|---:|---:|---:|---:|",
        ])
        for split in ("val", "test"):
            for model_name, m in h_res[split].items():
                lines.append(
                    f"| {split} | `{model_name}` | {m['mae']} | {m['rmse']} | "
                    f"{m['wape']} | {m['mase']} | {m['mean_bias']} |"
                )
        lines.extend([
            "",
            "### Test Set WAPE by SBC Demand Class",
            "",
            "| Model | Smooth | Erratic | Intermittent | Lumpy |",
            "|---|---:|---:|---:|---:|",
        ])
        for model_name, m in h_res["test"].items():
            g = m.get("by_sbc_class", {})
            lines.append(
                f"| `{model_name}` | {g.get('Smooth', {}).get('wape', 'n/a')} | "
                f"{g.get('Erratic', {}).get('wape', 'n/a')} | "
                f"{g.get('Intermittent', {}).get('wape', 'n/a')} | "
                f"{g.get('Lumpy', {}).get('wape', 'n/a')} |"
            )
        lines.append("")
    return "\n".join(lines)
