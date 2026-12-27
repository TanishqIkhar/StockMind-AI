"""Chronological daily multi-SKU inventory policy simulator.

Evaluates replenishment policies under identical initial conditions, daily observed
realized demand (from Favorita test set, as a sales-as-demand proxy), supplier lead times,
optional delivery delays, shared procurement budgets, holding/spoilage costs, and
stockout penalties.

Strictly zero look-ahead: on review day t, policies see ONLY on-hand stock, incoming
pipeline stock, and forecasts produced at origin_date = t.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

import numpy as np
import pandas as pd

from stockmind.optimization.milp import (
    repair_orders_to_budget,
    solve_budget_milp,
    solve_unconstrained_newsvendor,
)
from stockmind.optimization.scenarios import quantiles_to_scenarios


@dataclass
class SimulationSummary:
    """Aggregate KPIs and daily trajectory for one simulated policy run."""

    policy_name: str
    budget_per_cycle: float
    total_demand: float
    total_sold: float
    total_unmet_demand: float
    fill_rate: float
    stockout_sku_day_events: int
    stockout_event_rate: float
    avg_on_hand_units: float
    total_holding_cost: float
    total_stockout_cost: float
    total_operational_cost: float
    total_procurement_spend: float
    avg_budget_utilization: float
    budget_violations: int
    daily_df: pd.DataFrame

    def to_metrics_dict(self) -> dict[str, Any]:
        return {
            "policy_name": self.policy_name,
            "budget_per_cycle": round(self.budget_per_cycle, 2),
            "total_demand": round(self.total_demand, 2),
            "total_sold": round(self.total_sold, 2),
            "total_unmet_demand": round(self.total_unmet_demand, 2),
            "fill_rate": round(self.fill_rate, 4),
            "stockout_sku_day_events": int(self.stockout_sku_day_events),
            "stockout_event_rate": round(self.stockout_event_rate, 4),
            "avg_on_hand_units": round(self.avg_on_hand_units, 2),
            "total_holding_cost": round(self.total_holding_cost, 2),
            "total_stockout_cost": round(self.total_stockout_cost, 2),
            "total_operational_cost": round(self.total_operational_cost, 2),
            "total_procurement_spend": round(self.total_procurement_spend, 2),
            "avg_budget_utilization": round(self.avg_budget_utilization, 4),
            "budget_violations": int(self.budget_violations),
        }


def simulate_policy(
    sku_params: pd.DataFrame,
    demand_matrix: np.ndarray,
    sim_dates: list[pd.Timestamp],
    policy_name: str,
    budget_per_cycle: float,
    review_period_days: int = 7,
    forecasts_by_date: dict[pd.Timestamp, dict[str, np.ndarray]] | None = None,
    q_probs: list[float] | None = None,
    num_scenarios: int = 40,
    delivery_delay_days: int = 0,
    demand_multiplier: float = 1.0,
    stockout_penalty_override: float | None = None,
    holding_rate_multiplier: float = 1.0,
    integer_orders: bool = True,
) -> SimulationSummary:
    """Run a chronological daily simulation over shape (T, N) demand matrix.

    Supported policy_name values:
    - 'hist_avg':                 Order-up-to using training mean daily demand * (L+R) + safety buffer
    - 'point_lgbm':               Order-up-to using Week 4 LightGBM point forecast (repaired to B)
    - 'prob_unconstrained_rep':   Closed-form independent newsvendor quantiles (repaired to B)
    - 'prob_milp':                LightGBM quantiles + exact budget-constrained SAA MILP
    - 'emp_milp':                 Empirical residual quantiles + exact budget-constrained SAA MILP
    - 'point_ma28':               Order-up-to using moving_avg_28d baseline (repaired to B)
    - 'point_rf':                 Order-up-to using Random Forest point forecast (repaired to B)
    """
    t_days, n_skus = demand_matrix.shape
    if len(sku_params) != n_skus:
        raise ValueError("sku_params length must match demand_matrix columns")
    if len(sim_dates) != t_days:
        raise ValueError("sim_dates length must match demand_matrix rows")

    q_probs = q_probs or [0.10, 0.25, 0.50, 0.75, 0.90]
    params = sku_params.reset_index(drop=True).copy()

    unit_cost = params["unit_cost"].to_numpy(dtype=float)
    hold_daily = params["holding_cost_daily"].to_numpy(dtype=float) * holding_rate_multiplier
    overage_cycle = hold_daily * review_period_days
    if stockout_penalty_override is not None:
        penalty = unit_cost * float(stockout_penalty_override)
    else:
        penalty = params["stockout_penalty"].to_numpy(dtype=float)
    lead_times = params["lead_time_days"].to_numpy(dtype=int) + int(delivery_delay_days)
    train_mean = params["train_mean_daily"].to_numpy(dtype=float)
    on_hand = params["initial_on_hand"].to_numpy(dtype=float).copy()

    # Pipeline orders: map arrival_day_idx -> vector(N)
    pipeline: dict[int, np.ndarray] = {}

    total_demand = 0.0
    total_sold = 0.0
    total_unmet = 0.0
    stockout_events = 0
    total_hold_cost = 0.0
    total_stockout_cost = 0.0
    total_spend = 0.0
    budget_violations = 0
    cycle_utils: list[float] = []
    daily_records: list[dict[str, Any]] = []

    work_df = params[["store_nbr", "item_nbr", "unit_cost", "moq", "unit_volume"]].copy()
    work_df["overage_cost_cycle"] = overage_cycle
    work_df["stockout_penalty"] = penalty

    for day_idx, dt in enumerate(sim_dates):
        # 1. Receive scheduled pipeline arrivals
        arriving = pipeline.pop(day_idx, None)
        if arriving is not None:
            on_hand += arriving

        on_order = np.zeros(n_skus, dtype=float)
        for arr_vec in pipeline.values():
            on_order += arr_vec
        ip = on_hand + on_order

        # 2. Periodic review & replenishment ordering
        cycle_spend = 0.0
        if day_idx % review_period_days == 0:
            day_fc = forecasts_by_date.get(dt) if forecasts_by_date else None
            q_order = np.zeros(n_skus, dtype=float)

            if policy_name == "hist_avg":
                # Classic fixed order-up-to target: mean * (L + R + 1 safety day)
                target = train_mean * (lead_times + review_period_days + 1.0)
                raw_q = np.maximum(target - ip, 0.0)
                q_order = repair_orders_to_budget(raw_q, unit_cost, budget_per_cycle, integer_orders)

            elif policy_name in ("point_lgbm", "point_ma28", "point_rf"):
                key = {
                    "point_lgbm": "pred_lightgbm_point",
                    "point_ma28": "pred_moving_avg_28d",
                    "point_rf": "pred_random_forest",
                }[policy_name]
                if day_fc is not None and key in day_fc:
                    fc_7d = day_fc[key]
                else:
                    fc_7d = train_mean * review_period_days
                # Scale 7d forecast gently for SKU protection window (L + R) / R
                prot_scale = (lead_times + review_period_days) / max(float(review_period_days), 1.0)
                target = fc_7d * prot_scale
                raw_q = np.maximum(target - ip, 0.0)
                q_order = repair_orders_to_budget(raw_q, unit_cost, budget_per_cycle, integer_orders)

            elif policy_name == "prob_unconstrained_rep":
                q_mat = (
                    day_fc["lgbm_quantiles"]
                    if day_fc is not None and "lgbm_quantiles" in day_fc
                    else np.repeat((train_mean * review_period_days)[:, None], len(q_probs), axis=1)
                )
                prot_scale = ((lead_times + review_period_days) / max(float(review_period_days), 1.0))[:, None]
                scenarios = quantiles_to_scenarios(q_mat * prot_scale, q_probs=q_probs, num_scenarios=num_scenarios)
                raw_q = solve_unconstrained_newsvendor(
                    ip, scenarios, overage_cycle, penalty, unit_cost, integer_orders=integer_orders
                )
                q_order = repair_orders_to_budget(raw_q, unit_cost, budget_per_cycle, integer_orders)

            elif policy_name in ("prob_milp", "emp_milp"):
                mat_key = "lgbm_quantiles" if policy_name == "prob_milp" else "emp_quantiles"
                q_mat = (
                    day_fc[mat_key]
                    if day_fc is not None and mat_key in day_fc
                    else np.repeat((train_mean * review_period_days)[:, None], len(q_probs), axis=1)
                )
                prot_scale = ((lead_times + review_period_days) / max(float(review_period_days), 1.0))[:, None]
                scenarios = quantiles_to_scenarios(q_mat * prot_scale, q_probs=q_probs, num_scenarios=num_scenarios)
                work_df["on_hand"] = on_hand
                work_df["on_order"] = on_order
                opt_res = solve_budget_milp(
                    work_df,
                    scenarios=scenarios,
                    budget=budget_per_cycle,
                    integer_orders=integer_orders,
                    alpha=0.0,
                    compute_shadow_price=False,
                )
                # Re-align sorted orders_df back to original SKU order!
                order_map = opt_res.orders_df.set_index(["store_nbr", "item_nbr"])["order_qty"]
                q_order = np.array(
                    [
                        float(order_map.loc[(int(s), int(it))])
                        for s, it in zip(params["store_nbr"], params["item_nbr"])
                    ],
                    dtype=float,
                )
            else:
                raise ValueError(f"Unknown policy_name: {policy_name}")

            cycle_spend = float(np.dot(unit_cost, q_order))
            if cycle_spend > budget_per_cycle + 1e-6:
                budget_violations += 1
            total_spend += cycle_spend
            if budget_per_cycle > 0 and np.isfinite(budget_per_cycle):
                cycle_utils.append(cycle_spend / budget_per_cycle)

            # Schedule arriving orders per SKU lead time (+ delivery delay)
            for i in range(n_skus):
                if q_order[i] > 0:
                    arr_day = day_idx + max(int(lead_times[i]), 1)
                    if arr_day not in pipeline:
                        pipeline[arr_day] = np.zeros(n_skus, dtype=float)
                    pipeline[arr_day][i] += q_order[i]

        # 3. Realize daily demand & fulfill from on-hand stock
        dem = np.maximum(demand_matrix[day_idx] * demand_multiplier, 0.0)
        sold = np.minimum(on_hand, dem)
        unmet = dem - sold
        on_hand = on_hand - sold

        # 4. Costs & counters
        d_hold = float(np.dot(hold_daily, on_hand))
        d_short = float(np.dot(penalty, unmet))
        d_events = int(np.sum(unmet > 1e-9))

        total_demand += float(np.sum(dem))
        total_sold += float(np.sum(sold))
        total_unmet += float(np.sum(unmet))
        stockout_events += d_events
        total_hold_cost += d_hold
        total_stockout_cost += d_short

        daily_records.append(
            {
                "date": dt.strftime("%Y-%m-%d"),
                "demand": round(float(np.sum(dem)), 2),
                "sold": round(float(np.sum(sold)), 2),
                "unmet_demand": round(float(np.sum(unmet)), 2),
                "on_hand_units": round(float(np.sum(on_hand)), 2),
                "holding_cost": round(d_hold, 2),
                "stockout_cost": round(d_short, 2),
                "operational_cost": round(d_hold + d_short, 2),
                "procurement_spend": round(cycle_spend, 2),
                "stockout_events": d_events,
            }
        )

    daily_df = pd.DataFrame(daily_records)
    fill_rate = (total_sold / total_demand) if total_demand > 0 else 1.0
    event_rate = stockout_events / max(t_days * n_skus, 1)
    avg_util = float(np.mean(cycle_utils)) if cycle_utils else 0.0

    return SimulationSummary(
        policy_name=policy_name,
        budget_per_cycle=budget_per_cycle,
        total_demand=total_demand,
        total_sold=total_sold,
        total_unmet_demand=total_unmet,
        fill_rate=fill_rate,
        stockout_sku_day_events=stockout_events,
        stockout_event_rate=event_rate,
        avg_on_hand_units=float(daily_df["on_hand_units"].mean()) if len(daily_df) else 0.0,
        total_holding_cost=total_hold_cost,
        total_stockout_cost=total_stockout_cost,
        total_operational_cost=total_hold_cost + total_stockout_cost,
        total_procurement_spend=total_spend,
        avg_budget_utilization=avg_util,
        budget_violations=budget_violations,
        daily_df=daily_df,
    )
