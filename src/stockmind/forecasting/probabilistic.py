"""Week 5 probabilistic cumulative demand forecasting & calibration.

Implements and benchmarks three distribution-free uncertainty approaches on identical
purged chronological splits (avoiding the invalid sum-of-daily-quantiles assumption):

1. lightgbm_quantile:    Direct cumulative LightGBM quantile regression (pinball loss)
                         for tau in [0.10, 0.25, 0.50, 0.75, 0.90], with crossing correction.
2. empirical_residual:   SBC-stratified empirical residual quantiles added to the
                         Week 4 LightGBM point forecast (Spiliotis et al., 2021 benchmark).
3. cqr_global / cqr_sbc: Split Conformalized Quantile Regression (80% target coverage)
                         calibrated strictly on the validation split (Cao, 2024/2025 inspired).

All artifacts (quantile predictions + metrics) are saved to Parquet/JSON/Markdown so
Weeks 6–9 (risk estimation, SAA MILP, simulation, FastAPI) reuse them directly.
"""

from __future__ import annotations

import json
import time
from pathlib import Path
from typing import Any

import lightgbm as lgb
import numpy as np
import pandas as pd

from stockmind.features.engineering import (
    assign_chronological_splits,
    build_cumulative_dataset,
    get_feature_columns,
)
from stockmind.forecasting.metrics import pinball_loss
from stockmind.forecasting.point_models import _prepare_lgbm_frame


def enforce_non_crossing(q_matrix: np.ndarray) -> tuple[np.ndarray, float]:
    """Sort quantile predictions monotonically across columns and clip >= 0.

    Returns (fixed_matrix, crossing_row_fraction_before_fix).
    """
    arr = np.asarray(q_matrix, dtype=float)
    if arr.ndim != 2 or arr.shape[1] < 2:
        return np.maximum(arr, 0.0), 0.0
    crossed_rows = np.any(np.diff(arr, axis=1) < 0.0, axis=1)
    crossing_rate = float(np.mean(crossed_rows))
    fixed = np.maximum(np.sort(arr, axis=1), 0.0)
    return fixed, crossing_rate


def conformal_cqr_adjustment(
    y_cal: np.ndarray,
    low_cal: np.ndarray,
    high_cal: np.ndarray,
    alpha: float = 0.20,
) -> float:
    """Compute finite-sample split-CQR adjustment Q_hat for nominal (1 - alpha) coverage.

    Nonconformity score: E_i = max(low_i - y_i, y_i - high_i).
    Adding Q_hat expands under-covering intervals and shrinks over-covering ones.
    """
    y = np.asarray(y_cal, dtype=float)
    lo = np.asarray(low_cal, dtype=float)
    hi = np.asarray(high_cal, dtype=float)
    n = len(y)
    if n == 0:
        return 0.0
    scores = np.maximum(lo - y, y - hi)
    q_level = min(1.0, (1.0 - alpha) * (n + 1.0) / n)
    return float(np.quantile(scores, q_level, method="higher"))


def evaluate_interval_metrics(
    y_true: np.ndarray,
    low: np.ndarray,
    high: np.ndarray,
    tau_low: float = 0.10,
    tau_high: float = 0.90,
) -> dict[str, float]:
    """Compute PICP coverage, MPIW sharpness, and boundary pinball losses."""
    y = np.asarray(y_true, dtype=float)
    lo = np.asarray(low, dtype=float)
    hi = np.asarray(high, dtype=float)
    covered = (y >= lo) & (y <= hi)
    return {
        "picp": round(float(np.mean(covered)), 4),
        "mpiw": round(float(np.mean(hi - lo)), 4),
        "pinball_low": round(pinball_loss(y, lo, tau_low), 4),
        "pinball_high": round(pinball_loss(y, hi, tau_high), 4),
        "below_low_rate": round(float(np.mean(y < lo)), 4),
        "above_high_rate": round(float(np.mean(y > hi)), 4),
    }


def evaluate_quantile_suite(
    df: pd.DataFrame,
    quantiles: list[float],
    prefix: str,
    target_col: str = "target_cum",
    group_col: str = "sbc_class",
) -> dict[str, Any]:
    """Evaluate pinball loss, calibration rates, and 80% PI metrics overall & by group."""
    y = df[target_col].to_numpy(dtype=float)
    pb_by_q: dict[str, float] = {}
    cal_by_q: dict[str, float] = {}
    pb_vals: list[float] = []

    for tau in quantiles:
        col = f"{prefix}_q{int(round(tau * 100)):02d}"
        preds = df[col].to_numpy(dtype=float)
        pb = pinball_loss(y, preds, tau)
        pb_by_q[f"p{int(round(tau * 100)):02d}"] = round(pb, 4)
        pb_vals.append(pb)
        cal_by_q[f"p{int(round(tau * 100)):02d}"] = round(float(np.mean(y <= preds)), 4)

    lo_col = f"{prefix}_q10"
    hi_col = f"{prefix}_q90"
    pi_overall = (
        evaluate_interval_metrics(y, df[lo_col].to_numpy(), df[hi_col].to_numpy(), 0.10, 0.90)
        if lo_col in df.columns and hi_col in df.columns
        else {}
    )

    out: dict[str, Any] = {
        "n_rows": int(len(df)),
        "mean_pinball_loss": round(float(np.mean(pb_vals)), 4),
        "pinball_by_quantile": pb_by_q,
        "empirical_cdf_at_quantile": cal_by_q,
        "pi_80": pi_overall,
    }

    if group_col in df.columns and lo_col in df.columns and hi_col in df.columns:
        by_g: dict[str, Any] = {}
        for gval, gdf in df.groupby(group_col, sort=True):
            gy = gdf[target_col].to_numpy(dtype=float)
            g_pb = [
                pinball_loss(gy, gdf[f"{prefix}_q{int(round(t * 100)):02d}"].to_numpy(dtype=float), t)
                for t in quantiles
            ]
            g_pi = evaluate_interval_metrics(
                gy, gdf[lo_col].to_numpy(), gdf[hi_col].to_numpy(), 0.10, 0.90
            )
            by_g[str(gval)] = {
                "n_rows": int(len(gdf)),
                "mean_pinball_loss": round(float(np.mean(g_pb)), 4),
                "picp_80": g_pi["picp"],
                "mpiw_80": g_pi["mpiw"],
            }
        out[f"by_{group_col}"] = by_g
    return out


def train_and_evaluate_probabilistic(
    subset_path: Path | str,
    output_dir: Path | str,
    models_dir: Path | str,
    splits_cfg: dict[str, str],
    horizons: list[int] | None = None,
    quantiles: list[float] | None = None,
    lags: list[int] | None = None,
    rolling_windows: list[int] | None = None,
    seed: int = 42,
    lgbm_num_boost_round: int = 1000,
) -> dict[str, Any]:
    """Train direct cumulative quantile LightGBM models + empirical + CQR benchmarks."""
    out_path = Path(output_dir)
    out_path.mkdir(parents=True, exist_ok=True)
    mdl_path = Path(models_dir)
    mdl_path.mkdir(parents=True, exist_ok=True)

    panel = pd.read_parquet(subset_path)
    horizons = horizons or [7, 14]
    quantiles = sorted(quantiles or [0.10, 0.25, 0.50, 0.75, 0.90])
    lags = lags or [1, 7, 14, 28, 56]
    rolling_windows = rolling_windows or [7, 14, 28, 56]

    results: dict[str, Any] = {"quantiles": quantiles, "horizons": {}}

    for h in horizons:
        point_preds_path = out_path / f"predictions_point_{h}d.parquet"
        if not point_preds_path.exists():
            raise FileNotFoundError(
                f"Expected Week 4 point predictions at {point_preds_path}. Run `train-point` first."
            )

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
        train_df = ds[ds["split"] == "train"].copy()
        val_df = ds[ds["split"] == "val"].copy()
        test_df = ds[ds["split"] == "test"].copy()

        y_train = train_df["target_cum"].to_numpy(dtype=np.float32)
        y_val = val_df["target_cum"].to_numpy(dtype=np.float32)
        y_test = test_df["target_cum"].to_numpy(dtype=np.float32)

        X_tr, cats, cat_cols = _prepare_lgbm_frame(train_df, feature_cols)
        X_va, _, _ = _prepare_lgbm_frame(val_df, feature_cols, cat_categories=cats)
        X_te, _, _ = _prepare_lgbm_frame(test_df, feature_cols, cat_categories=cats)

        lgb_train = lgb.Dataset(X_tr, label=y_train, categorical_feature=cat_cols, free_raw_data=False)
        lgb_val = lgb.Dataset(
            X_va, label=y_val, categorical_feature=cat_cols, reference=lgb_train, free_raw_data=False
        )

        t0 = time.perf_counter()
        raw_val_q = np.zeros((len(val_df), len(quantiles)), dtype=float)
        raw_test_q = np.zeros((len(test_df), len(quantiles)), dtype=float)
        best_iters: dict[str, int] = {}

        for j, tau in enumerate(quantiles):
            q_tag = f"q{int(round(tau * 100)):02d}"
            params = {
                "objective": "quantile",
                "alpha": float(tau),
                "metric": "quantile",
                "learning_rate": 0.05,
                "num_leaves": 63,
                "min_child_samples": 50,
                "feature_fraction": 0.8,
                "bagging_fraction": 0.8,
                "bagging_freq": 1,
                "seed": seed + j,
                "n_jobs": -1,
                "verbose": -1,
            }
            booster = lgb.train(
                params,
                lgb_train,
                num_boost_round=lgbm_num_boost_round,
                valid_sets=[lgb_val],
                callbacks=[lgb.early_stopping(stopping_rounds=40, verbose=False)],
            )
            best_iters[q_tag] = int(booster.best_iteration)
            booster.save_model(str(mdl_path / f"lgbm_{q_tag}_{h}d.txt"))
            raw_val_q[:, j] = booster.predict(X_va, num_iteration=booster.best_iteration)
            raw_test_q[:, j] = booster.predict(X_te, num_iteration=booster.best_iteration)

        lgbm_q_time = round(time.perf_counter() - t0, 2)

        fixed_val_q, val_cross_rate = enforce_non_crossing(raw_val_q)
        fixed_test_q, test_cross_rate = enforce_non_crossing(raw_test_q)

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
        val_out = val_df[keep_cols].copy()
        test_out = test_df[keep_cols].copy()
        for j, tau in enumerate(quantiles):
            q_tag = f"q{int(round(tau * 100)):02d}"
            val_out[f"lgbm_{q_tag}"] = fixed_val_q[:, j].astype("float32")
            test_out[f"lgbm_{q_tag}"] = fixed_test_q[:, j].astype("float32")

        # 2. Empirical Residual Intervals (calibrated on val split, per SBC class!)
        pt_df = pd.read_parquet(point_preds_path)
        join_keys = ["origin_date", "store_nbr", "item_nbr", "split"]
        val_pt = pt_df[pt_df["split"] == "val"][join_keys + ["pred_lightgbm_point"]]
        test_pt = pt_df[pt_df["split"] == "test"][join_keys + ["pred_lightgbm_point"]]
        val_out = val_out.merge(val_pt, on=join_keys, how="left")
        test_out = test_out.merge(test_pt, on=join_keys, how="left")

        val_resid = val_out["target_cum"].to_numpy(dtype=float) - val_out["pred_lightgbm_point"].to_numpy(dtype=float)
        global_r_q = {t: float(np.quantile(val_resid, t)) for t in quantiles}
        sbc_r_q: dict[str, dict[float, float]] = {}
        for sbc, gdf in val_out.groupby("sbc_class"):
            r = gdf["target_cum"].to_numpy(dtype=float) - gdf["pred_lightgbm_point"].to_numpy(dtype=float)
            sbc_r_q[str(sbc)] = {t: float(np.quantile(r, t)) for t in quantiles} if len(r) >= 30 else global_r_q

        emp_test_q = np.zeros((len(test_out), len(quantiles)), dtype=float)
        base_test = test_out["pred_lightgbm_point"].to_numpy(dtype=float)
        sbc_arr = test_out["sbc_class"].astype(str).to_numpy()
        for j, tau in enumerate(quantiles):
            offsets = np.array([sbc_r_q.get(s, global_r_q)[tau] for s in sbc_arr], dtype=float)
            emp_test_q[:, j] = base_test + offsets
        emp_test_q, _ = enforce_non_crossing(emp_test_q)
        for j, tau in enumerate(quantiles):
            q_tag = f"q{int(round(tau * 100)):02d}"
            test_out[f"emp_{q_tag}"] = emp_test_q[:, j].astype("float32")

        # 3. Split Conformalized Quantile Regression (80% target coverage: P10/P90)
        cqr_qhat_global = 0.0
        cqr_qhat_sbc: dict[str, float] = {}
        if "lgbm_q10" in test_out.columns and "lgbm_q90" in test_out.columns:
            cqr_qhat_global = conformal_cqr_adjustment(
                y_val,
                val_out["lgbm_q10"].to_numpy(),
                val_out["lgbm_q90"].to_numpy(),
                alpha=0.20,
            )
            test_out["cqr_global_q10"] = np.maximum(
                test_out["lgbm_q10"].to_numpy(dtype=float) - cqr_qhat_global, 0.0
            ).astype("float32")
            test_out["cqr_global_q90"] = np.maximum(
                test_out["lgbm_q90"].to_numpy(dtype=float) + cqr_qhat_global, 0.0
            ).astype("float32")

            for sbc, gdf in val_out.groupby("sbc_class"):
                cqr_qhat_sbc[str(sbc)] = (
                    conformal_cqr_adjustment(
                        gdf["target_cum"].to_numpy(),
                        gdf["lgbm_q10"].to_numpy(),
                        gdf["lgbm_q90"].to_numpy(),
                        alpha=0.20,
                    )
                    if len(gdf) >= 50
                    else cqr_qhat_global
                )
            offsets_cqr = np.array([cqr_qhat_sbc.get(s, cqr_qhat_global) for s in sbc_arr], dtype=float)
            test_out["cqr_sbc_q10"] = np.maximum(
                test_out["lgbm_q10"].to_numpy(dtype=float) - offsets_cqr, 0.0
            ).astype("float32")
            test_out["cqr_sbc_q90"] = np.maximum(
                test_out["lgbm_q90"].to_numpy(dtype=float) + offsets_cqr, 0.0
            ).astype("float32")

        # Evaluate on strictly held-out TEST split
        lgbm_test_eval = evaluate_quantile_suite(test_out, quantiles, prefix="lgbm")
        emp_test_eval = evaluate_quantile_suite(test_out, quantiles, prefix="emp")

        cqr_global_eval: dict[str, Any] = {}
        cqr_sbc_eval: dict[str, Any] = {}
        if "cqr_global_q10" in test_out.columns:
            cqr_global_eval = {
                "qhat": round(cqr_qhat_global, 4),
                "overall": evaluate_interval_metrics(
                    y_test,
                    test_out["cqr_global_q10"].to_numpy(),
                    test_out["cqr_global_q90"].to_numpy(),
                    0.10,
                    0.90,
                ),
                "by_sbc_class": {
                    str(g): evaluate_interval_metrics(
                        gdf["target_cum"].to_numpy(),
                        gdf["cqr_global_q10"].to_numpy(),
                        gdf["cqr_global_q90"].to_numpy(),
                        0.10,
                        0.90,
                    )
                    for g, gdf in test_out.groupby("sbc_class", sort=True)
                },
            }
            cqr_sbc_eval = {
                "qhat_by_sbc": {k: round(v, 4) for k, v in cqr_qhat_sbc.items()},
                "overall": evaluate_interval_metrics(
                    y_test,
                    test_out["cqr_sbc_q10"].to_numpy(),
                    test_out["cqr_sbc_q90"].to_numpy(),
                    0.10,
                    0.90,
                ),
                "by_sbc_class": {
                    str(g): evaluate_interval_metrics(
                        gdf["target_cum"].to_numpy(),
                        gdf["cqr_sbc_q10"].to_numpy(),
                        gdf["cqr_sbc_q90"].to_numpy(),
                        0.10,
                        0.90,
                    )
                    for g, gdf in test_out.groupby("sbc_class", sort=True)
                },
            }

        # Save reusable test & val quantile forecasts
        test_out.to_parquet(out_path / f"predictions_prob_{h}d.parquet", index=False)

        results["horizons"][f"{h}d"] = {
            "lgbm_train_time_seconds": lgbm_q_time,
            "best_iterations": best_iters,
            "crossing_rate_before_fix": {
                "val": round(val_cross_rate, 5),
                "test": round(test_cross_rate, 5),
            },
            "test_lightgbm_quantile": lgbm_test_eval,
            "test_empirical_residual": emp_test_eval,
            "test_cqr_global_80": cqr_global_eval,
            "test_cqr_sbc_80": cqr_sbc_eval,
        }

    (out_path / "probabilistic_results.json").write_text(
        json.dumps(results, indent=2), encoding="utf-8"
    )
    (out_path / "probabilistic_results.md").write_text(
        format_probabilistic_markdown(results), encoding="utf-8"
    )
    return results


def format_probabilistic_markdown(results: dict[str, Any]) -> str:
    """Render Week 5 probabilistic forecasting & calibration results as Markdown."""
    lines = ["# Week 5 Probabilistic Forecasting & Calibration (Test Set)", ""]
    for h_key, h_res in results["horizons"].items():
        lq = h_res["test_lightgbm_quantile"]
        eq = h_res["test_empirical_residual"]
        cg = h_res["test_cqr_global_80"]
        cs = h_res["test_cqr_sbc_80"]
        lines.extend([
            f"## Horizon `{h_key}` (train time={h_res['lgbm_train_time_seconds']}s, test crossing before fix={100*h_res['crossing_rate_before_fix']['test']:.2f}%)",
            "",
            "### Overall Comparison (Nominal 80% Interval: `[P10, P90]`)",
            "",
            "| Method | Mean Pinball Loss | PICP-80 (Target 0.80) | MPIW-80 (Width) | Below P10 | Above P90 |",
            "|---|---:|---:|---:|---:|---:|",
            f"| `lightgbm_quantile` | {lq['mean_pinball_loss']} | {lq['pi_80'].get('picp')} | {lq['pi_80'].get('mpiw')} | {lq['pi_80'].get('below_low_rate')} | {lq['pi_80'].get('above_high_rate')} |",
            f"| `empirical_residual` | {eq['mean_pinball_loss']} | {eq['pi_80'].get('picp')} | {eq['pi_80'].get('mpiw')} | {eq['pi_80'].get('below_low_rate')} | {eq['pi_80'].get('above_high_rate')} |",
        ])
        if cg:
            lines.append(
                f"| `cqr_global_80` (qhat={cg['qhat']}) | — | {cg['overall']['picp']} | {cg['overall']['mpiw']} | {cg['overall']['below_low_rate']} | {cg['overall']['above_high_rate']} |"
            )
            lines.append(
                f"| `cqr_sbc_80` | — | {cs['overall']['picp']} | {cs['overall']['mpiw']} | {cs['overall']['below_low_rate']} | {cs['overall']['above_high_rate']} |"
            )

        lines.extend([
            "",
            "### Quantile Calibration — LightGBM (`P(y <= q_tau)` vs. nominal `tau`)",
            "",
            "| Quantile | Nominal | Empirical CDF | Pinball Loss |",
            "|---|---:|---:|---:|",
        ])
        for q_key, emp_val in lq["empirical_cdf_at_quantile"].items():
            nom = float(q_key[1:]) / 100.0
            pb = lq["pinball_by_quantile"][q_key]
            lines.append(f"| `{q_key}` | {nom:.2f} | {emp_val:.4f} | {pb:.4f} |")

        lines.extend([
            "",
            "### PICP-80 & Width by SBC Class (Test)",
            "",
            "| SBC Class | LGBM PICP | LGBM Width | Emp. PICP | Emp. Width | CQR-SBC PICP | CQR-SBC Width |",
            "|---|---:|---:|---:|---:|---:|---:|",
        ])
        for sbc in sorted(lq.get("by_sbc_class", {}).keys()):
            l_s = lq["by_sbc_class"][sbc]
            e_s = eq["by_sbc_class"][sbc]
            c_s = cs.get("by_sbc_class", {}).get(sbc, {}) if cs else {}
            lines.append(
                f"| {sbc} | {l_s['picp_80']} | {l_s['mpiw_80']} | "
                f"{e_s['picp_80']} | {e_s['mpiw_80']} | "
                f"{c_s.get('picp', '—')} | {c_s.get('mpiw', '—')} |"
            )
        lines.append("")
    return "\n".join(lines)
