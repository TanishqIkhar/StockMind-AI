"""Week 4 ML point forecasting models for direct cumulative demand horizons.

Models benchmarked on identical purged chronological splits:
1. ridge_linear:    L2-regularized linear regression on numeric features (fast linear baseline)
2. random_forest:   Depth-capped RandomForestRegressor (subsampled train cap for laptop RAM/time)
3. lightgbm_point:  Global LightGBM L1 (MAE-aligned) regressor with native categorical support
                    and early stopping strictly on the validation split.

Predictions on Val and Test are saved to Parquet so Week 5 (empirical residual intervals)
and Week 8 (Policy 2 point-forecast replenishment simulation) reuse the exact same artifacts.
"""

from __future__ import annotations

import json
import time
from pathlib import Path
from typing import Any

import lightgbm as lgb
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestRegressor
from sklearn.impute import SimpleImputer
from sklearn.linear_model import Ridge
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

from stockmind.features.engineering import (
    CATEGORICAL_COLS,
    assign_chronological_splits,
    build_cumulative_dataset,
    get_feature_columns,
)
from stockmind.forecasting.baselines import predict_baselines
from stockmind.forecasting.metrics import compute_mase_scale, evaluate_point_predictions


def _prepare_lgbm_frame(
    df: pd.DataFrame,
    feature_cols: list[str],
    cat_categories: dict[str, list[Any]] | None = None,
) -> tuple[pd.DataFrame, dict[str, list[Any]], list[str]]:
    """Cast categorical columns consistently across train/val/test for LightGBM."""
    X = df[feature_cols].copy()
    cat_cols = [c for c in feature_cols if c in CATEGORICAL_COLS]
    categories: dict[str, list[Any]] = {} if cat_categories is None else cat_categories

    for col in cat_cols:
        if cat_categories is None:
            vals = sorted(X[col].dropna().unique().tolist(), key=lambda x: str(x))
            categories[col] = vals
        X[col] = pd.Categorical(X[col], categories=categories[col])
    return X, categories, cat_cols


def _numeric_feature_cols(feature_cols: list[str]) -> list[str]:
    """Return numeric-only features for linear/RF baselines."""
    return [c for c in feature_cols if c not in CATEGORICAL_COLS]


def train_and_evaluate_point_models(
    subset_path: Path | str,
    output_dir: Path | str,
    models_dir: Path | str,
    splits_cfg: dict[str, str],
    horizons: list[int] | None = None,
    lags: list[int] | None = None,
    rolling_windows: list[int] | None = None,
    seed: int = 42,
    rf_max_train_rows: int = 120_000,
    lgbm_num_boost_round: int = 1200,
) -> dict[str, Any]:
    """Train & benchmark Ridge, Random Forest, and LightGBM point models across horizons."""
    out_path = Path(output_dir)
    out_path.mkdir(parents=True, exist_ok=True)
    mdl_path = Path(models_dir)
    mdl_path.mkdir(parents=True, exist_ok=True)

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

        feature_cols = get_feature_columns(ds)
        num_cols = _numeric_feature_cols(feature_cols)

        train_df = ds[ds["split"] == "train"].copy()
        val_df = ds[ds["split"] == "val"].copy()
        test_df = ds[ds["split"] == "test"].copy()
        scale = compute_mase_scale(train_df)

        y_train = train_df["target_cum"].to_numpy(dtype=np.float32)
        y_val = val_df["target_cum"].to_numpy(dtype=np.float32)

        h_res: dict[str, Any] = {
            "mase_scale_train": round(scale, 4),
            "n_features_total": len(feature_cols),
            "n_features_numeric": len(num_cols),
            "timing_seconds": {},
            "val": {},
            "test": {},
            "lgbm_top_features_gain": [],
        }

        keep_cols = [
            "origin_date",
            "target_end_date",
            "store_nbr",
            "item_nbr",
            "sbc_class",
            "perishable",
            "target_cum",
            "split",
        ]
        val_preds_df = val_df[keep_cols].copy()
        test_preds_df = test_df[keep_cols].copy()

        # Include best baseline reference for direct comparison
        b_val = predict_baselines(val_df, horizon_days=h)
        b_test = predict_baselines(test_df, horizon_days=h)
        for bname in ("moving_avg_28d", "seasonal_naive"):
            val_preds_df[f"pred_{bname}"] = b_val[bname]
            test_preds_df[f"pred_{bname}"] = b_test[bname]
            h_res["val"][bname] = evaluate_point_predictions(
                val_preds_df, "target_cum", f"pred_{bname}", scale, group_col="sbc_class"
            )
            h_res["test"][bname] = evaluate_point_predictions(
                test_preds_df, "target_cum", f"pred_{bname}", scale, group_col="sbc_class"
            )

        # 1. Ridge Linear Regression (strictly fit on train)
        t0 = time.perf_counter()
        ridge = Pipeline(
            [
                ("imputer", SimpleImputer(strategy="median")),
                ("scaler", StandardScaler()),
                ("model", Ridge(alpha=10.0)),
            ]
        )
        ridge.fit(train_df[num_cols], y_train)
        h_res["timing_seconds"]["ridge_linear"] = round(time.perf_counter() - t0, 2)
        val_preds_df["pred_ridge_linear"] = np.maximum(ridge.predict(val_df[num_cols]), 0.0)
        test_preds_df["pred_ridge_linear"] = np.maximum(ridge.predict(test_df[num_cols]), 0.0)
        h_res["val"]["ridge_linear"] = evaluate_point_predictions(
            val_preds_df, "target_cum", "pred_ridge_linear", scale, group_col="sbc_class"
        )
        h_res["test"]["ridge_linear"] = evaluate_point_predictions(
            test_preds_df, "target_cum", "pred_ridge_linear", scale, group_col="sbc_class"
        )

        # 2. Random Forest (deterministic subsample if train exceeds cap for solo laptop speed)
        t0 = time.perf_counter()
        if len(train_df) > rf_max_train_rows:
            rf_train = train_df.sample(n=rf_max_train_rows, random_state=seed)
        else:
            rf_train = train_df
        rf = Pipeline(
            [
                ("imputer", SimpleImputer(strategy="median")),
                (
                    "model",
                    RandomForestRegressor(
                        n_estimators=80,
                        max_depth=16,
                        min_samples_leaf=20,
                        n_jobs=-1,
                        random_state=seed,
                    ),
                ),
            ]
        )
        rf.fit(rf_train[num_cols], rf_train["target_cum"].to_numpy(dtype=np.float32))
        h_res["timing_seconds"]["random_forest"] = round(time.perf_counter() - t0, 2)
        val_preds_df["pred_random_forest"] = np.maximum(rf.predict(val_df[num_cols]), 0.0)
        test_preds_df["pred_random_forest"] = np.maximum(rf.predict(test_df[num_cols]), 0.0)
        h_res["val"]["random_forest"] = evaluate_point_predictions(
            val_preds_df, "target_cum", "pred_random_forest", scale, group_col="sbc_class"
        )
        h_res["test"]["random_forest"] = evaluate_point_predictions(
            test_preds_df, "target_cum", "pred_random_forest", scale, group_col="sbc_class"
        )

        # 3. LightGBM global point model (L1 / MAE loss, native categoricals, val early stopping)
        t0 = time.perf_counter()
        X_tr, cats, cat_cols = _prepare_lgbm_frame(train_df, feature_cols)
        X_va, _, _ = _prepare_lgbm_frame(val_df, feature_cols, cat_categories=cats)
        X_te, _, _ = _prepare_lgbm_frame(test_df, feature_cols, cat_categories=cats)

        lgb_train = lgb.Dataset(X_tr, label=y_train, categorical_feature=cat_cols, free_raw_data=True)
        lgb_val = lgb.Dataset(X_va, label=y_val, categorical_feature=cat_cols, reference=lgb_train, free_raw_data=True)

        params = {
            "objective": "regression_l1",
            "metric": "mae",
            "learning_rate": 0.05,
            "num_leaves": 63,
            "min_child_samples": 50,
            "feature_fraction": 0.8,
            "bagging_fraction": 0.8,
            "bagging_freq": 1,
            "seed": seed,
            "n_jobs": -1,
            "verbose": -1,
        }
        booster = lgb.train(
            params,
            lgb_train,
            num_boost_round=lgbm_num_boost_round,
            valid_sets=[lgb_val],
            callbacks=[lgb.early_stopping(stopping_rounds=50, verbose=False)],
        )
        h_res["timing_seconds"]["lightgbm_point"] = round(time.perf_counter() - t0, 2)
        h_res["lightgbm_best_iteration"] = int(booster.best_iteration)

        booster.save_model(str(mdl_path / f"lgbm_point_{h}d.txt"))
        val_preds_df["pred_lightgbm_point"] = np.maximum(
            booster.predict(X_va, num_iteration=booster.best_iteration), 0.0
        )
        test_preds_df["pred_lightgbm_point"] = np.maximum(
            booster.predict(X_te, num_iteration=booster.best_iteration), 0.0
        )
        h_res["val"]["lightgbm_point"] = evaluate_point_predictions(
            val_preds_df, "target_cum", "pred_lightgbm_point", scale, group_col="sbc_class"
        )
        h_res["test"]["lightgbm_point"] = evaluate_point_predictions(
            test_preds_df, "target_cum", "pred_lightgbm_point", scale, group_col="sbc_class"
        )

        # Feature importance (gain)
        imp = booster.feature_importance(importance_type="gain")
        names = booster.feature_name()
        top_idx = np.argsort(imp)[::-1][:12]
        total_imp = max(float(imp.sum()), 1e-9)
        h_res["lgbm_top_features_gain"] = [
            {"feature": names[i], "gain_pct": round(100.0 * float(imp[i]) / total_imp, 2)}
            for i in top_idx
        ]

        # Save reusable Val + Test predictions Parquet for Week 5 & Week 8
        both_preds = pd.concat([val_preds_df, test_preds_df], ignore_index=True)
        both_preds.to_parquet(out_path / f"predictions_point_{h}d.parquet", index=False)

        results["horizons"][f"{h}d"] = h_res

    (out_path / "point_ml_results.json").write_text(
        json.dumps(results, indent=2), encoding="utf-8"
    )
    (out_path / "point_ml_results.md").write_text(
        format_point_ml_markdown(results), encoding="utf-8"
    )
    return results


def format_point_ml_markdown(results: dict[str, Any]) -> str:
    """Render Week 4 point ML comparison tables as Markdown."""
    lines = ["# Week 4 Point Forecasting Benchmark (Baselines vs. ML)", ""]
    for h_key, h_res in results["horizons"].items():
        lines.extend([
            f"## Horizon `{h_key}` (MASE scale={h_res['mase_scale_train']}, LightGBM best_iter={h_res.get('lightgbm_best_iteration')})",
            "",
            "### Test Set Comparison (Overall)",
            "",
            "| Model | MAE | RMSE | WAPE | MASE | Bias | Train Time (s) |",
            "|---|---:|---:|---:|---:|---:|---:|",
        ])
        for name, m in h_res["test"].items():
            t = h_res["timing_seconds"].get(name, "—")
            lines.append(
                f"| `{name}` | {m['mae']} | {m['rmse']} | {m['wape']} | "
                f"{m['mase']} | {m['mean_bias']} | {t} |"
            )

        lines.extend([
            "",
            "### Test Set WAPE by SBC Demand Class",
            "",
            "| Model | Smooth | Erratic | Intermittent | Lumpy |",
            "|---|---:|---:|---:|---:|",
        ])
        for name, m in h_res["test"].items():
            g = m.get("by_sbc_class", {})
            lines.append(
                f"| `{name}` | {g.get('Smooth', {}).get('wape', 'n/a')} | "
                f"{g.get('Erratic', {}).get('wape', 'n/a')} | "
                f"{g.get('Intermittent', {}).get('wape', 'n/a')} | "
                f"{g.get('Lumpy', {}).get('wape', 'n/a')} |"
            )

        lines.extend(["", "### Top LightGBM Features (Gain %)", "", "| Feature | Gain % |", "|---|---:|"])
        for row in h_res["lgbm_top_features_gain"][:10]:
            lines.append(f"| `{row['feature']}` | {row['gain_pct']}% |")
        lines.append("")
    return "\n".join(lines)
