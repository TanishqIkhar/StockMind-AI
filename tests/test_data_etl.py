"""Unit tests for Week 2 Favorita audit & ETL using synthetic CSV fixtures."""

from pathlib import Path

import pandas as pd
import pytest

from stockmind.data.audit import audit_raw_dataset
from stockmind.data.etl import (
    build_subset_parquet,
    classify_sbc,
    clean_holidays,
    forward_fill_oil_chronological,
)


def _write_synthetic_favorita(raw_dir: Path) -> None:
    """Create a minimal synthetic Favorita-like dataset in tmp_path."""
    raw_dir.mkdir(parents=True, exist_ok=True)

    pd.DataFrame(
        [
            {"store_nbr": 1, "city": "Quito", "state": "Pichincha", "type": "A", "cluster": 1},
            {"store_nbr": 2, "city": "Guayaquil", "state": "Guayas", "type": "B", "cluster": 2},
        ]
    ).to_csv(raw_dir / "stores.csv", index=False)

    pd.DataFrame(
        [
            {"item_nbr": 101, "family": "GROCERY I", "class": 1001, "perishable": 0},
            {"item_nbr": 102, "family": "PRODUCE", "class": 2001, "perishable": 1},
        ]
    ).to_csv(raw_dir / "items.csv", index=False)

    # Create 10 days of sales for items 101 and 102 in Jan 2015, plus a return and implicit zero
    rows = []
    idx = 0
    for day in range(1, 11):
        d = f"2015-01-{day:02d}"
        if day != 4:  # Day 4 is implicit zero for item 101
            rows.append(
                {
                    "id": idx,
                    "date": d,
                    "store_nbr": 1,
                    "item_nbr": 101,
                    "unit_sales": -2.0 if day == 3 else float(day),
                    "onpromotion": False if day % 2 else True,
                }
            )
            idx += 1
        rows.append(
            {
                "id": idx,
                "date": d,
                "store_nbr": 2,
                "item_nbr": 102,
                "unit_sales": 5.0 if day % 2 == 1 else 1.0,
                "onpromotion": None if day == 1 else False,
            }
        )
        idx += 1
    # Item 103 appears ONLY after selection_end_date (must NEVER be selected!)
    for day in range(12, 20):
        rows.append(
            {
                "id": idx,
                "date": f"2015-01-{day:02d}",
                "store_nbr": 1,
                "item_nbr": 103,
                "unit_sales": 999.0,
                "onpromotion": False,
            }
        )
        idx += 1

    pd.DataFrame(rows).to_csv(raw_dir / "train.csv", index=False)
    pd.DataFrame(
        [
            {
                "date": "2015-01-02",
                "type": "Holiday",
                "locale": "National",
                "locale_name": "Ecuador",
                "description": "Moved Holiday",
                "transferred": True,
            },
            {
                "date": "2015-01-05",
                "type": "Transfer",
                "locale": "National",
                "locale_name": "Ecuador",
                "description": "Actual Holiday",
                "transferred": False,
            },
            {
                "date": "2015-01-06",
                "type": "Work Day",
                "locale": "National",
                "locale_name": "Ecuador",
                "description": "Makeup Workday",
                "transferred": False,
            },
        ]
    ).to_csv(raw_dir / "holidays_events.csv", index=False)

    # First day missing intentionally: must NOT backward-fill!
    pd.DataFrame(
        [
            {"date": "2015-01-02", "dcoilwtico": 50.0},
            {"date": "2015-01-04", "dcoilwtico": 52.0},
        ]
    ).to_csv(raw_dir / "oil.csv", index=False)

    pd.DataFrame(
        [
            {"date": "2015-01-01", "store_nbr": 1, "transactions": 100},
            {"date": "2015-01-02", "store_nbr": 1, "transactions": 120},
        ]
    ).to_csv(raw_dir / "transactions.csv", index=False)


def test_classify_sbc_thresholds() -> None:
    assert classify_sbc(1.1, 0.2) == "Smooth"
    assert classify_sbc(1.1, 0.6) == "Erratic"
    assert classify_sbc(1.5, 0.2) == "Intermittent"
    assert classify_sbc(1.5, 0.6) == "Lumpy"


def test_clean_holidays_respects_transferred_and_workday() -> None:
    df = pd.DataFrame(
        [
            {"date": "2015-01-02", "type": "Holiday", "transferred": True},
            {"date": "2015-01-05", "type": "Transfer", "transferred": False},
            {"date": "2015-01-06", "type": "Work Day", "transferred": False},
        ]
    )
    cleaned = clean_holidays(df)
    assert cleaned["is_effective_holiday"].tolist() == [False, True, False]


def test_forward_fill_oil_never_backfills() -> None:
    idx = pd.date_range("2015-01-01", "2015-01-04", freq="D")
    oil = pd.DataFrame([{"date": "2015-01-02", "dcoilwtico": 50.0}])
    out = forward_fill_oil_chronological(idx, oil)
    assert pd.isna(out.loc[0, "oil_price"])  # Jan 1 stays NaN!
    assert out.loc[1, "oil_price"] == pytest.approx(50.0)
    assert out.loc[3, "oil_price"] == pytest.approx(50.0)


def test_audit_and_build_subset_pipeline(tmp_path: Path) -> None:
    raw_dir = tmp_path / "raw"
    processed_dir = tmp_path / "processed"
    _write_synthetic_favorita(raw_dir)

    report = audit_raw_dataset(raw_dir, output_dir=processed_dir)
    assert report["tables"]["train"]["negative_unit_sales"] == 1
    assert report["tables"]["train"]["null_onpromotion"] == 1
    assert (processed_dir / "audit_report.json").exists()
    assert (processed_dir / "audit_report.md").exists()

    manifest = build_subset_parquet(
        raw_dir=raw_dir,
        processed_dir=processed_dir,
        start_date="2015-01-01",
        end_date="2015-01-20",
        selection_end_date="2015-01-10",
        num_stores=2,
        num_items=2,
        seed=42,
    )
    assert manifest["num_items_selected"] == 2

    panel = pd.read_parquet(processed_dir / "favorita_subset.parquet")
    # Item 103 appeared after selection_end_date -> MUST be excluded!
    assert 103 not in panel["item_nbr"].unique()

    # Check return flagged & clipped
    ret_row = panel[(panel["item_nbr"] == 101) & (panel["date"] == "2015-01-03")].iloc[0]
    assert bool(ret_row["is_return"]) is True
    assert ret_row["unit_sales_raw"] == pytest.approx(-2.0)
    assert ret_row["unit_sales"] == pytest.approx(0.0)

    # Check implicit zero densified on Jan 4 for item 101
    zero_row = panel[(panel["item_nbr"] == 101) & (panel["date"] == "2015-01-04")].iloc[0]
    assert bool(zero_row["was_implicit_zero"]) is True
    assert zero_row["unit_sales"] == pytest.approx(0.0)

    # Check transferred holiday excluded, Transfer date included, Work Day excluded
    h_map = (
        panel[panel["store_nbr"] == 1]
        .set_index("date")["is_holiday"]
        .to_dict()
    )
    assert bool(h_map[pd.Timestamp("2015-01-02")]) is False
    assert bool(h_map[pd.Timestamp("2015-01-05")]) is True
    assert bool(h_map[pd.Timestamp("2015-01-06")]) is False

    # Check oil price NOT backfilled on Jan 1
    jan1_oil = panel[panel["date"] == "2015-01-01"]["oil_price"].iloc[0]
    assert pd.isna(jan1_oil)
