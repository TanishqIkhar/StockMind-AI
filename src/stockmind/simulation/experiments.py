"""Week 8 comparative backtesting, sensitivity analysis & RQ5 accuracy-vs-cost runner.

Executes identical chronological simulations over the real Favorita test window
(`2017-04-01` to `2017-08-15`) comparing:
1. hist_avg                (Conventional historical-average fixed reorder)
2. point_ma28              (Best statistical baseline)
3. point_rf                (Random Forest point forecast)
4. point_lgbm              (LightGBM point forecast)
5. prob_unconstrained_rep  (Probabilistic newsvendor + proportional repair ablation)
6. emp_milp                (Empirical residual quantiles + exact budget MILP)
7. prob_milp               (Direct LightGBM quantiles + exact budget MILP)

Saves:
- data/processed/backtest_results.json & .md
- data/processed/sensitivity_results.json
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
from scipy.stats import spearmanr

from stockmind.optimization.params import build_sku_parameters
from stockmind.simulation.engine import simulate_policy


def prepare_simulation_inputs(
    subset_path: Path | str,
    point_preds_path: Path | str,
    prob_preds_path: Path | str,
    test_start: str = "2017-04-01",
    test_end: str = "2017-08-15",
    train_end: str = "2016-10-31",
    seed: int = 42,
    stockout_penalty_multiplier: float = 2.0,
    review_period_days: int = 7,
) -> tuple[pd.DataFrame, np.ndarray, list[pd.Timestamp], dict[pd.Timestamp, dict[str, np.ndarray]], float]:
    """Load real Parquet panel + saved model predictions aligned for chronological sim."""
    panel = pd.read_parquet(subset_path)
    panel["date"] = pd.to_datetime(panel["date"])
    sku_params = build_sku_parameters(
        panel,
        train_end=train_end,
        seed=seed,
        stockout_penalty_multiplier=stockout_penalty_multiplier,
        review_period_days=review_period_days,
    )

    test_panel = panel[
        (panel["date"] >= pd.Timestamp(test_start))
        & (panel["date"] <= pd.Timestamp(test_end))
    ].copy()
    sim_dates = sorted(test_panel["date"].unique().tolist())

    # Pivot to (T, N) aligned strictly to sku_params order
    pair_keys = list(zip(sku_params["store_nbr"].astype(int), sku_params["item_nbr"].astype(int)))
    piv = test_panel.pivot_table(
        index="date", columns=["store_nbr", "item_nbr"], values="unit_sales", aggfunc="sum", fill_value=0.0
    )
    piv = piv.reindex(index=sim_dates, columns=pd.MultiIndex.from_tuples(pair_keys), fill_value=0.0)
    demand_matrix = np.maximum(piv.to_numpy(dtype=float), 0.0)

    # Align forecasts by origin_date (only test split origins)
    pt_df = pd.read_parquet(point_preds_path)
    pt_df = pt_df[pt_df["split"] == "test"].copy()
    pt_df["origin_date"] = pd.to_datetime(pt_df["origin_date"])

    pr_df = pd.read_parquet(prob_preds_path)
    pr_df["origin_date"] = pd.to_datetime(pr_df["origin_date"])

    lgbm_q_cols = ["lgbm_q10", "lgbm_q25", "lgbm_q50", "lgbm_q75", "lgbm_q90"]
    emp_q_cols = ["emp_q10", "emp_q25", "emp_q50", "emp_q75", "emp_q90"]
    idx_tuples = pd.MultiIndex.from_tuples(pair_keys, names=["store_nbr", "item_nbr"])

    forecasts_by_date: dict[pd.Timestamp, dict[str, np.ndarray]] = {}
    pt_groups = {d: g for d, g in pt_df.groupby("origin_date")}
    pr_groups = {d: g for d, g in pr_df.groupby("origin_date")}

    review_dates = [sim_dates[i] for i in range(0, len(sim_dates), review_period_days)]
    for dt in review_dates:
        entry: dict[str, np.ndarray] = {}
        fallback_7d = sku_params["train_mean_daily"].to_numpy(dtype=float) * review_period_days

        if dt in pt_groups:
            g = pt_groups[dt].set_index(["store_nbr", "item_nbr"]).reindex(idx_tuples)
            for col in ("pred_lightgbm_point", "pred_moving_avg_28d", "pred_random_forest"):
                if col in g.columns:
                    arr = g[col].to_numpy(dtype=float)
                    entry[col] = np.where(np.isnan(arr), fallback_7d, np.maximum(arr, 0.0))

        if dt in pr_groups:
            gp = pr_groups[dt].set_index(["store_nbr", "item_nbr"]).reindex(idx_tuples)
            l_mat = gp[lgbm_q_cols].to_numpy(dtype=float)
            e_mat = gp[emp_q_cols].to_numpy(dtype=float)
            fb_mat = np.repeat(fallback_7d[:, None], len(lgbm_q_cols), axis=1)
            entry["lgbm_quantiles"] = np.where(np.isnan(l_mat), fb_mat, np.maximum(l_mat, 0.0))
            entry["emp_quantiles"] = np.where(np.isnan(e_mat), fb_mat, np.maximum(e_mat, 0.0))

        forecasts_by_date[pd.Timestamp(dt)] = entry

    # Reference weekly unconstrained spend based on training mean demand * unit cost
    ref_weekly_spend = float(
        np.sum(sku_params["train_mean_daily"].to_numpy(dtype=float) * review_period_days * sku_params["unit_cost"].to_numpy(dtype=float))
    )
    return sku_params, demand_matrix, [pd.Timestamp(d) for d in sim_dates], forecasts_by_date, ref_weekly_spend


def run_backtest_and_sensitivity(
    subset_path: Path | str,
    processed_dir: Path | str,
    splits_cfg: dict[str, str],
    seed: int = 42,
    review_period_days: int = 7,
) -> dict[str, Any]:
    """Run Week 8 comparative policy benchmark, sensitivity sweeps & RQ5 analysis."""
    out_path = Path(processed_dir)
    sku_params, demand_matrix, sim_dates, fc_by_date, ref_budget = prepare_simulation_inputs(
        subset_path=subset_path,
        point_preds_path=out_path / "predictions_point_7d.parquet",
        prob_preds_path=out_path / "predictions_prob_7d.parquet",
        test_start=splits_cfg["test_start"],
        test_end=splits_cfg["test_end"],
        train_end=splits_cfg["train_end"],
        seed=seed,
        stockout_penalty_multiplier=2.0,
        review_period_days=review_period_days,
    )

    policies = [
        "hist_avg",
        "point_ma28",
        "point_rf",
        "point_lgbm",
        "prob_unconstrained_rep",
        "emp_milp",
        "prob_milp",
    ]

    # Span binding tight-budget through comfortable/unconstrained regimes
    budget_scenarios = {
        "tight_45pct": round(ref_budget * 0.45, 2),
        "constrained_65pct": round(ref_budget * 0.65, 2),
        "moderate_85pct": round(ref_budget * 0.85, 2),
        "comfortable_110pct": round(ref_budget * 1.10, 2),
    }

    backtest_results: dict[str, Any] = {
        "provenance": "OBSERVED_DEMAND_WITH_SIMULATED_OPERATIONS",
        "test_window": {
            "start": sim_dates[0].strftime("%Y-%m-%d"),
            "end": sim_dates[-1].strftime("%Y-%m-%d"),
            "days": len(sim_dates),
            "skus": int(len(sku_params)),
        },
        "reference_weekly_spend": round(ref_budget, 2),
        "scenarios": {},
        "sample_daily_trajectories_65pct": {},
    }

    for sc_name, b_val in budget_scenarios.items():
        print(f"[backtest] scenario={sc_name} B={b_val:,.2f}", flush=True)
        sc_rows: list[dict[str, Any]] = []
        for pol in policies:
            sim = simulate_policy(
                sku_params=sku_params,
                demand_matrix=demand_matrix,
                sim_dates=sim_dates,
                policy_name=pol,
                budget_per_cycle=b_val,
                review_period_days=review_period_days,
                forecasts_by_date=fc_by_date,
                num_scenarios=10,
            )
            sc_rows.append(sim.to_metrics_dict())
            if sc_name == "constrained_65pct" and pol in ("hist_avg", "point_lgbm", "prob_milp"):
                backtest_results["sample_daily_trajectories_65pct"][pol] = sim.daily_df.to_dict(
                    orient="records"
                )
        backtest_results["scenarios"][sc_name] = sc_rows

    # RQ4 Sensitivity Sweeps (stockout penalty multiplier & delivery delays at 65% tight budget)
    print("[backtest] running penalty multiplier sweep...", flush=True)
    b_focus = budget_scenarios["constrained_65pct"]
    penalty_sweep = []
    for mult in (0.5, 1.0, 2.0, 4.0):
        for pol in ("hist_avg", "point_lgbm", "prob_milp"):
            sim = simulate_policy(
                sku_params=sku_params,
                demand_matrix=demand_matrix,
                sim_dates=sim_dates,
                policy_name=pol,
                budget_per_cycle=b_focus,
                review_period_days=review_period_days,
                forecasts_by_date=fc_by_date,
                stockout_penalty_override=mult,
                num_scenarios=10,
            )
            m = sim.to_metrics_dict()
            m["penalty_multiplier"] = mult
            penalty_sweep.append(m)

    print("[backtest] running delivery delay sweep...", flush=True)
    delay_sweep = []
    for d_days in (0, 1, 2):
        for pol in ("hist_avg", "point_lgbm", "prob_milp"):
            sim = simulate_policy(
                sku_params=sku_params,
                demand_matrix=demand_matrix,
                sim_dates=sim_dates,
                policy_name=pol,
                budget_per_cycle=b_focus,
                review_period_days=review_period_days,
                forecasts_by_date=fc_by_date,
                delivery_delay_days=d_days,
                num_scenarios=10,
            )
            m = sim.to_metrics_dict()
            m["delivery_delay_days"] = d_days
            delay_sweep.append(m)

    # RQ5: Spearman rank correlation between statistical WAPE (7d test) & simulated cost
    point_res = json.loads((out_path / "point_ml_results.json").read_text(encoding="utf-8"))
    wape_map = {
        "point_ma28": point_res["horizons"]["7d"]["test"]["moving_avg_28d"]["wape"],
        "point_rf": point_res["horizons"]["7d"]["test"]["random_forest"]["wape"],
        "point_lgbm": point_res["horizons"]["7d"]["test"]["lightgbm_point"]["wape"],
    }
    cost_map_65 = {
        r["policy_name"]: r["total_operational_cost"]
        for r in backtest_results["scenarios"]["constrained_65pct"]
        if r["policy_name"] in wape_map
    }
    wapes = [wape_map[k] for k in wape_map]
    costs = [cost_map_65[k] for k in wape_map]
    rho, pval = spearmanr(wapes, costs)

    sensitivity = {
        "provenance": "SIMULATED_SENSITIVITY_ON_OBSERVED_TEST_DEMAND",
        "budget_sweep_base": backtest_results["scenarios"],
        "penalty_multiplier_sweep": penalty_sweep,
        "delivery_delay_sweep": delay_sweep,
        "rq5_point_accuracy_vs_cost": {
            "note": "Compares 3 point models (ma28, rf, lgbm) at 65% budget & p/c=2.0. Small n=3 is illustrative only.",
            "wape_7d_test": wape_map,
            "operational_cost_65pct": cost_map_65,
            "spearman_rho": round(float(rho), 4) if np.isfinite(rho) else None,
            "spearman_pvalue": round(float(pval), 4) if np.isfinite(pval) else None,
        },
    }

    (out_path / "backtest_results.json").write_text(
        json.dumps(backtest_results, indent=2), encoding="utf-8"
    )
    (out_path / "sensitivity_results.json").write_text(
        json.dumps(sensitivity, indent=2), encoding="utf-8"
    )
    (out_path / "backtest_results.md").write_text(
        format_backtest_markdown(backtest_results, sensitivity), encoding="utf-8"
    )
    return {"backtest": backtest_results, "sensitivity": sensitivity}


def format_backtest_markdown(bt: dict[str, Any], sens: dict[str, Any]) -> str:
    """Render Week 8 comparative policy benchmark as clean Markdown."""
    tw = bt["test_window"]
    lines = [
        "# Week 8 Inventory Policy Backtest & Sensitivity Results",
        "",
        f"> **Provenance:** `{bt['provenance']}` — Observed historical Favorita test demand (`{tw['start']}` to `{tw['end']}`, `{tw['days']}` days, `{tw['skus']}` SKUs) with **simulated** unit costs, holding/spoilage costs, stockout penalties, initial stock, and lead times. Do **not** interpret as verified retailer savings.",
        "",
        f"Reference weekly spend (train-mean basis): **`{bt['reference_weekly_spend']:,.2f}`**",
        "",
    ]
    for sc_name, rows in bt["scenarios"].items():
        b_val = rows[0]["budget_per_cycle"] if rows else 0.0
        lines.extend([
            f"## Budget Scenario: `{sc_name}` (B = `{b_val:,.2f}` / cycle)",
            "",
            "| Policy | Op. Cost | Holding | Stockout | Fill Rate | Unmet Units | Avg Stock | Budget Util | Violations |",
            "|---|---:|---:|---:|---:|---:|---:|---:|---:|",
        ])
        for r in rows:
            lines.append(
                f"| `{r['policy_name']}` | {r['total_operational_cost']:,.2f} | "
                f"{r['total_holding_cost']:,.2f} | {r['total_stockout_cost']:,.2f} | "
                f"{100*r['fill_rate']:.2f}% | {r['total_unmet_demand']:,.1f} | "
                f"{r['avg_on_hand_units']:,.1f} | {100*r['avg_budget_utilization']:.1f}% | "
                f"{r['budget_violations']} |"
            )
        lines.append("")

    rq5 = sens["rq5_point_accuracy_vs_cost"]
    lines.extend([
        "## RQ5: Point Forecast Accuracy vs. Operational Cost (65% Budget)",
        "",
        f"- 7d WAPE: `{rq5['wape_7d_test']}`",
        f"- Total Operational Cost: `{rq5['operational_cost_65pct']}`",
        f"- Spearman ρ: `{rq5['spearman_rho']}` (p = `{rq5['spearman_pvalue']}`)",
        "",
    ])
    return "\n".join(lines)
