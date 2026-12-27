"""Inventory risk estimation from cumulative demand scenarios and inventory position.

Computes calibrated-style empirical risk quantities (NOT arbitrary heuristic scores):
- stockout_probability:   P(D > IP) across demand scenarios
- expected_unmet_demand:  E[max(0, D - IP)]
- expected_excess_stock:  E[max(0, IP - D)]
- days_of_coverage:       IP / max(expected_daily_demand, eps)
- urgency_tier:           Critical / High / Medium / Low mapped from explicit thresholds
- reason:                 Deterministic, auditable text explanation (zero LLM hallucination)
"""

from __future__ import annotations

import numpy as np
import pandas as pd

from stockmind.config import DataProvenance


def urgency_from_risk(stockout_prob: float, days_coverage: float, lead_time_days: int) -> str:
    """Map stockout probability and coverage relative to lead time into an urgency tier."""
    if stockout_prob >= 0.60 or days_coverage <= max(lead_time_days, 1):
        return "Critical"
    if stockout_prob >= 0.35 or days_coverage <= lead_time_days + 2.0:
        return "High"
    if stockout_prob >= 0.15 or days_coverage <= lead_time_days + 5.0:
        return "Medium"
    return "Low"


def estimate_sku_risk(
    sku_df: pd.DataFrame,
    scenarios: np.ndarray,
    horizon_days: int = 7,
    on_hand_col: str = "on_hand",
    on_order_col: str = "on_order",
    lead_time_col: str = "lead_time_days",
) -> pd.DataFrame:
    """Compute per-SKU shortage risk metrics & deterministic explanations."""
    if len(sku_df) != scenarios.shape[0]:
        raise ValueError("sku_df row count must match scenarios.shape[0]")

    df = sku_df.copy().reset_index(drop=True)
    on_hand = df[on_hand_col].to_numpy(dtype=float)
    on_order = df[on_order_col].to_numpy(dtype=float) if on_order_col in df.columns else np.zeros(len(df))
    ip = on_hand + on_order
    lead_times = df[lead_time_col].to_numpy(dtype=int) if lead_time_col in df.columns else np.full(len(df), 3)

    # Vectorized scenario expectations
    shortfall = np.maximum(scenarios - ip[:, None], 0.0)
    excess = np.maximum(ip[:, None] - scenarios, 0.0)
    stockout_prob = np.mean(scenarios > ip[:, None], axis=1)
    exp_unmet = np.mean(shortfall, axis=1)
    exp_excess = np.mean(excess, axis=1)
    exp_demand = np.mean(scenarios, axis=1)
    p90_demand = np.quantile(scenarios, 0.90, axis=1)
    p10_demand = np.quantile(scenarios, 0.10, axis=1)
    exp_daily = np.maximum(exp_demand / max(float(horizon_days), 1.0), 1e-6)
    days_cov = np.minimum(ip / exp_daily, 999.0)
    safety_gap = np.maximum(p90_demand - ip, 0.0)

    tiers: list[str] = []
    reasons: list[str] = []
    for i in range(len(df)):
        tier = urgency_from_risk(float(stockout_prob[i]), float(days_cov[i]), int(lead_times[i]))
        tiers.append(tier)
        spread = float(p90_demand[i] - p10_demand[i])
        parts = []
        days_cov_disp = round(float(days_cov[i]), 1)
        if days_cov_disp <= lead_times[i]:
            parts.append(f"Coverage ({days_cov_disp:.1f}d) ≤ lead time ({lead_times[i]}d)")
        elif stockout_prob[i] >= 0.35:
            parts.append(f"{100*stockout_prob[i]:.0f}% chance {horizon_days}d demand exceeds stock ({ip[i]:.0f})")
        else:
            parts.append(f"Buffer covers ~{days_cov_disp:.1f}d at expected demand ({exp_daily[i]:.1f}/d)")
        if spread > max(exp_demand[i] * 0.8, 10.0):
            parts.append(f"high uncertainty (P90−P10 = {spread:.1f})")
        reasons.append("; ".join(parts))

    df["inventory_position"] = np.round(ip, 2)
    df["expected_demand_horizon"] = np.round(exp_demand, 2)
    df["expected_daily_demand"] = np.round(exp_daily, 3)
    df["stockout_probability"] = np.round(stockout_prob, 4)
    df["expected_unmet_demand"] = np.round(exp_unmet, 2)
    df["expected_excess_stock"] = np.round(exp_excess, 2)
    df["days_of_coverage"] = np.round(days_cov, 1)
    df["safety_gap_p90"] = np.round(safety_gap, 2)
    df["urgency_tier"] = tiers
    df["risk_explanation"] = reasons
    df["risk_provenance"] = DataProvenance.ESTIMATED.value
    return df
