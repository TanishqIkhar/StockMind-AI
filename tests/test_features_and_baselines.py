"""Anti-leakage, split-boundary, metric, and baseline unit tests (Week 3)."""

import numpy as np
import pandas as pd
import pytest

from stockmind.features.engineering import (
    assign_chronological_splits,
    build_cumulative_dataset,
    get_feature_columns,
)
from stockmind.forecasting.baselines import predict_baselines
from stockmind.forecasting.metrics import mae, mase, pinball_loss, rmse, wape


def _make_panel(days: int = 80) -> pd.DataFrame:
    dates = pd.date_range("2016-01-01", periods=days, freq="D")
    rows = []
    for i in range(days):
        # First 5 days are pre-launch zeros for item 1
        sales = 0.0 if i < 5 else float((i % 7) + 1)
        rows.append(
            {
                "date": dates[i],
                "store_nbr": 1,
                "item_nbr": 101,
                "unit_sales": sales,
                "unit_sales_raw": sales,
                "is_return": False,
                "was_implicit_zero": sales == 0.0,
                "onpromotion": (i % 10 == 0),
                "onpromotion_missing": False,
                "is_holiday": (i % 15 == 0),
                "perishable": 0,
                "family": "GROCERY I",
                "class": 1001,
                "store_type": "A",
                "cluster": 1,
                "city": "Quito",
                "state": "Pichincha",
                "sbc_class": "Smooth",
                "oil_price": 40.0 + 0.1 * i,
                "transactions": 100.0 + i,
            }
        )
    return pd.DataFrame(rows)


def test_metrics_hand_calculated_and_edge_cases() -> None:
    y = np.array([10.0, 0.0, 20.0])
    p = np.array([8.0, 2.0, 20.0])
    assert mae(y, p) == pytest.approx(4.0 / 3.0)
    assert rmse(y, p) == pytest.approx(np.sqrt(8.0 / 3.0))
    assert wape(y, p) == pytest.approx(4.0 / 30.0)
    assert mase(y, p, scale=2.0) == pytest.approx((4.0 / 3.0) / 2.0)
    assert np.isnan(wape(np.zeros(3), np.ones(3)))
    assert np.isnan(mase(y, p, scale=0.0))
    # Pinball loss at tau=0.9 penalizes underprediction 9x more than overprediction
    assert pinball_loss([10.0], [9.0], 0.9) == pytest.approx(0.9)
    assert pinball_loss([9.0], [10.0], 0.9) == pytest.approx(0.1)


def test_cumulative_target_matches_manual_sum_and_filters_prelaunch() -> None:
    panel = _make_panel(days=40)
    ds = build_cumulative_dataset(panel, horizon_days=7, lags=[1, 7], rolling_windows=[7])
    # Pre-launch rows (days 0..4) must be filtered out
    assert ds["origin_date"].min() == pd.Timestamp("2016-01-07")  # day 6 has seasonal_naive valid
    # Manually verify exact cumulative target sum for origin_date = 2016-01-10
    t0 = pd.Timestamp("2016-01-10")
    row = ds[ds["origin_date"] == t0].iloc[0]
    expected = panel[(panel["date"] > t0) & (panel["date"] <= t0 + pd.Timedelta(days=7))][
        "unit_sales"
    ].sum()
    assert row["target_cum"] == pytest.approx(expected)


def test_historical_features_have_zero_future_leakage() -> None:
    panel_a = _make_panel(days=80)
    panel_b = panel_a.copy()
    cutoff = pd.Timestamp("2016-02-10")
    # Corrupt ALL future unit_sales, oil_price, and transactions after cutoff
    panel_b.loc[panel_b["date"] > cutoff, "unit_sales"] = 99999.0
    panel_b.loc[panel_b["date"] > cutoff, "oil_price"] = 999.0
    panel_b.loc[panel_b["date"] > cutoff, "transactions"] = 99999.0

    ds_a = build_cumulative_dataset(panel_a, horizon_days=7, lags=[1, 7, 14], rolling_windows=[7, 14, 28])
    ds_b = build_cumulative_dataset(panel_b, horizon_days=7, lags=[1, 7, 14], rolling_windows=[7, 14, 28])

    feat_cols = get_feature_columns(ds_a)
    row_a = ds_a[ds_a["origin_date"] == cutoff][feat_cols].reset_index(drop=True)
    row_b = ds_b[ds_b["origin_date"] == cutoff][feat_cols].reset_index(drop=True)

    pd.testing.assert_frame_equal(row_a, row_b)
    # Also ensure baselines are strictly non-negative
    preds = predict_baselines(ds_a, horizon_days=7)
    for arr in preds.values():
        assert np.all(arr >= 0.0)


def test_split_assignment_purges_boundary_straddlers() -> None:
    df = pd.DataFrame(
        {
            "origin_date": ["2016-10-20", "2016-10-28", "2016-11-01", "2016-11-10"],
            "target_end_date": ["2016-10-27", "2016-11-04", "2016-11-08", "2016-11-17"],
        }
    )
    splits = assign_chronological_splits(
        df,
        train_end="2016-10-31",
        val_start="2016-11-01",
        val_end="2016-11-15",
        test_start="2016-11-16",
        test_end="2016-12-31",
    )
    assert splits.tolist() == ["train", "purge", "val", "purge"]
