"""Strict mathematical & conservation tests for optimization and simulation (Weeks 6–7)."""

import numpy as np
import pandas as pd
import pytest

from stockmind.optimization.milp import repair_orders_to_budget, solve_budget_milp
from stockmind.optimization.risk import estimate_sku_risk
from stockmind.optimization.scenarios import quantiles_to_scenarios
from stockmind.simulation.engine import simulate_policy


def _toy_skus() -> pd.DataFrame:
    return pd.DataFrame(
        [
            {
                "store_nbr": 1,
                "item_nbr": 101,
                "on_hand": 2.0,
                "on_order": 0.0,
                "unit_cost": 10.0,
                "holding_cost_daily": 0.1,
                "overage_cost_cycle": 0.7,
                "stockout_penalty": 20.0,
                "lead_time_days": 2,
                "train_mean_daily": 5.0,
                "initial_on_hand": 2,
                "unit_volume": 1.0,
                "moq": 5,
            },
            {
                "store_nbr": 1,
                "item_nbr": 102,
                "on_hand": 1.0,
                "on_order": 0.0,
                "unit_cost": 5.0,
                "holding_cost_daily": 0.1,
                "overage_cost_cycle": 0.7,
                "stockout_penalty": 25.0,
                "lead_time_days": 1,
                "train_mean_daily": 4.0,
                "initial_on_hand": 1,
                "unit_volume": 1.0,
                "moq": 4,
            },
        ]
    )


def test_quantiles_to_scenarios_monotonic_and_nonnegative() -> None:
    q = np.array([[2.0, 5.0, 10.0, 18.0, 30.0], [0.0, 0.0, 1.0, 4.0, 12.0]])
    sc = quantiles_to_scenarios(q, num_scenarios=50)
    assert sc.shape == (2, 50)
    assert np.all(sc >= 0.0)
    assert np.all(np.diff(sc, axis=1) >= -1e-9)


def test_risk_estimator_exact_bounds() -> None:
    df = _toy_skus()
    sc = np.array([[10.0, 10.0, 10.0, 10.0], [0.0, 0.0, 0.0, 0.0]])
    out = estimate_sku_risk(df, sc, horizon_days=7)
    # SKU 101 has IP=2, demand=10 -> 100% stockout, 8 unmet
    assert out.loc[0, "stockout_probability"] == pytest.approx(1.0)
    assert out.loc[0, "expected_unmet_demand"] == pytest.approx(8.0)
    # SKU 102 has IP=1, demand=0 -> 0% stockout, 1 excess
    assert out.loc[1, "stockout_probability"] == pytest.approx(0.0)
    assert out.loc[1, "expected_excess_stock"] == pytest.approx(1.0)


def test_milp_respects_budget_integrality_and_moq() -> None:
    df = _toy_skus()
    sc = np.array([[15.0, 18.0, 20.0, 22.0], [10.0, 12.0, 14.0, 16.0]])
    budget = 100.0
    res = solve_budget_milp(df, sc, budget=budget, integer_orders=True)
    assert res.feasible is True
    assert res.constraints_checked["budget_violation"] == 0.0
    assert res.constraints_checked["integer_violations"] == 0
    assert res.constraints_checked["negative_violations"] == 0
    assert res.total_spend <= budget + 1e-6
    assert res.budget_shadow_price >= 0.0
    # SKU 102 has much higher penalty-per-cost (25/5=5 vs 20/10=2), so MILP prioritizes it!
    q_map = res.orders_df.set_index("item_nbr")["order_qty"].to_dict()
    assert q_map[102] >= q_map[101]

    # MOQ constraint test
    res_moq = solve_budget_milp(df, sc, budget=budget, integer_orders=True, enforce_moq=True)
    assert res_moq.feasible is True
    for _, row in res_moq.orders_df.iterrows():
        q_i = int(row["order_qty"])
        assert q_i == 0 or q_i >= int(row["moq"])


def test_repair_orders_strictly_obeys_budget() -> None:
    q = np.array([10.0, 15.0, 20.0])
    c = np.array([5.0, 8.0, 12.0])
    repaired = repair_orders_to_budget(q, c, budget=100.0, integer_orders=True)
    assert np.dot(c, repaired) <= 100.0 + 1e-9
    assert np.all(repaired == np.round(repaired))


def test_simulation_conservation_of_stock_hand_worked() -> None:
    df = _toy_skus().iloc[[0]].copy().reset_index(drop=True)
    df["initial_on_hand"] = 5
    dates = list(pd.date_range("2017-04-01", periods=5, freq="D"))
    dem = np.array([[2.0], [2.0], [2.0], [2.0], [2.0]])
    sim = simulate_policy(
        sku_params=df,
        demand_matrix=dem,
        sim_dates=dates,
        policy_name="hist_avg",
        budget_per_cycle=0.0,  # Force zero orders to check pure depletion balance!
        review_period_days=7,
    )
    # Initial 5 units facing 10 demand -> sold 5, unmet 5, fill rate 0.5, end on_hand 0
    assert sim.total_demand == pytest.approx(10.0)
    assert sim.total_sold == pytest.approx(5.0)
    assert sim.total_unmet_demand == pytest.approx(5.0)
    assert sim.fill_rate == pytest.approx(0.5)
    assert sim.budget_violations == 0
    assert sim.daily_df["on_hand_units"].iloc[-1] == pytest.approx(0.0)
