"""Smoke test for Week 4 ML point model training pipeline."""

from pathlib import Path

import pandas as pd

from stockmind.forecasting.point_models import train_and_evaluate_point_models


def test_point_models_smoke_pipeline(tmp_path: Path) -> None:
    days = 160
    dates = pd.date_range("2016-01-01", periods=days, freq="D")
    rows = []
    for store in (1, 2):
        for item, sbc in ((101, "Smooth"), (102, "Lumpy")):
            for i, d in enumerate(dates):
                promo = i % 9 == 0
                base = 10.0 + (2.0 if d.day_of_week >= 5 else 0.0) + (8.0 if promo else 0.0)
                if sbc == "Lumpy" and i % 3 != 0:
                    sales = 0.0
                else:
                    sales = base + float((i + store) % 4)
                rows.append(
                    {
                        "date": d,
                        "store_nbr": store,
                        "item_nbr": item,
                        "unit_sales": sales,
                        "unit_sales_raw": sales,
                        "is_return": False,
                        "was_implicit_zero": sales == 0.0,
                        "onpromotion": promo,
                        "onpromotion_missing": False,
                        "is_holiday": i % 20 == 0,
                        "perishable": item % 2,
                        "family": "GROCERY I",
                        "class": 1001,
                        "store_type": "A" if store == 1 else "B",
                        "cluster": store,
                        "city": "Quito",
                        "state": "Pichincha",
                        "sbc_class": sbc,
                        "oil_price": 45.0 + 0.05 * i,
                        "transactions": 150.0 + i,
                    }
                )

    sub_path = tmp_path / "subset.parquet"
    pd.DataFrame(rows).to_parquet(sub_path, index=False)

    splits = {
        "train_end": "2016-04-10",
        "val_start": "2016-04-11",
        "val_end": "2016-05-10",
        "test_start": "2016-05-11",
        "test_end": "2016-06-08",
    }
    res = train_and_evaluate_point_models(
        subset_path=sub_path,
        output_dir=tmp_path / "out",
        models_dir=tmp_path / "models",
        splits_cfg=splits,
        horizons=[7],
        lags=[1, 7],
        rolling_windows=[7, 28],
        seed=42,
        rf_max_train_rows=500,
        lgbm_num_boost_round=50,
    )
    assert "lightgbm_point" in res["horizons"]["7d"]["test"]
    assert "ridge_linear" in res["horizons"]["7d"]["test"]
    assert "random_forest" in res["horizons"]["7d"]["test"]
    assert (tmp_path / "out" / "predictions_point_7d.parquet").exists()
    assert (tmp_path / "models" / "lgbm_point_7d.txt").exists()
