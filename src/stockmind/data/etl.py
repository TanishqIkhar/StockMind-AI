"""Leak-free DuckDB/Parquet ETL and SBC-stratified subset builder for Favorita.

Key guarantees:
1. Never loads full 125M-row train.csv into Pandas RAM (streams in DuckDB).
2. Store & item selection uses strictly date <= selection_end_date (zero look-ahead).
3. Implicit missing dates for active store-item pairs are densified with 0.0 demand.
4. Customer returns (unit_sales < 0) are preserved in unit_sales_raw, flagged in
   is_return, and clipped to 0.0 in unit_sales for non-negative demand modeling.
5. Transferred holidays (transferred=True) are excluded as effective holidays.
6. Oil prices are forward-filled chronologically only (no backward-fill leakage).
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import duckdb
import numpy as np
import pandas as pd

SBC_ADI_THRESHOLD = 1.32
SBC_CV2_THRESHOLD = 0.49


def _sql_path(path: Path) -> str:
    """Return a single-quoted POSIX path safe for DuckDB SQL string literals."""
    return "'" + path.resolve().as_posix().replace("'", "''") + "'"


def classify_sbc(adi: float, cv2: float) -> str:
    """Syntetos-Boylan-Croston (2005) demand pattern classification."""
    if adi < SBC_ADI_THRESHOLD and cv2 < SBC_CV2_THRESHOLD:
        return "Smooth"
    if adi < SBC_ADI_THRESHOLD and cv2 >= SBC_CV2_THRESHOLD:
        return "Erratic"
    if adi >= SBC_ADI_THRESHOLD and cv2 < SBC_CV2_THRESHOLD:
        return "Intermittent"
    return "Lumpy"


def clean_holidays(holidays_df: pd.DataFrame) -> pd.DataFrame:
    """Keep only effective holidays (exclude transferred=True and Work Day rows).

    Note: Rows with type='Transfer' represent the *actual* date a moved holiday
    was celebrated and are retained as effective holidays.
    """
    df = holidays_df.copy()
    df["date"] = pd.to_datetime(df["date"])
    transferred = df["transferred"].astype(str).str.lower().isin({"true", "1", "t"})
    is_effective = (~transferred) & (df["type"].ne("Work Day"))
    df["is_effective_holiday"] = is_effective
    return df


def forward_fill_oil_chronological(
    date_index: pd.DatetimeIndex,
    oil_df: pd.DataFrame,
) -> pd.DataFrame:
    """Align oil prices to a complete daily index using chronological forward-fill only.

    Leading missing values stay NaN to avoid leaking future prices backward across time.
    """
    df = oil_df.copy()
    df["date"] = pd.to_datetime(df["date"])
    df = df.sort_values("date").drop_duplicates(subset=["date"], keep="last")
    full = pd.DataFrame({"date": pd.to_datetime(date_index)}).sort_values("date")
    merged = full.merge(df[["date", "dcoilwtico"]], on="date", how="left")
    merged["oil_price"] = merged["dcoilwtico"].ffill()
    merged["oil_was_missing"] = merged["dcoilwtico"].isna()
    return merged[["date", "oil_price", "oil_was_missing"]]


def select_stratified_items(
    item_stats: pd.DataFrame,
    num_items: int,
    seed: int = 42,
) -> pd.DataFrame:
    """Deterministically sample items stratified across SBC class and perishable flag.

    Parameters
    ----------
    item_stats:
        DataFrame with columns ['item_nbr', 'sbc_class', 'perishable', 'nonzero_days'].
        Must be computed strictly from training-period observations only!
    num_items:
        Target number of unique items to select.
    seed:
        Random seed for reproducibility.
    """
    if len(item_stats) <= num_items:
        return item_stats.sort_values("item_nbr").reset_index(drop=True)

    rng = np.random.default_rng(seed)
    df = item_stats.copy()
    df["_rand"] = rng.random(len(df))
    df = df.sort_values(["sbc_class", "perishable", "_rand"]).reset_index(drop=True)

    classes = ["Smooth", "Erratic", "Intermittent", "Lumpy"]
    present_classes = [c for c in classes if (df["sbc_class"] == c).any()]
    base_quota = num_items // max(len(present_classes), 1)
    remainder = num_items % max(len(present_classes), 1)

    selected_parts: list[pd.DataFrame] = []
    chosen_ids: set[Any] = set()

    for idx, sbc in enumerate(present_classes):
        quota = base_quota + (1 if idx < remainder else 0)
        pool = df[df["sbc_class"] == sbc]
        # Balance perishable vs non-perishable inside each SBC class where available
        p_yes = pool[pool["perishable"] == 1]
        p_no = pool[pool["perishable"] == 0]
        if len(p_yes) > 0 and len(p_no) > 0:
            half = quota // 2
            take_yes = p_yes.head(half)
            take_no = p_no.head(quota - len(take_yes))
            picked = pd.concat([take_yes, take_no], ignore_index=True)
            if len(picked) < quota:
                leftover = pool[~pool["item_nbr"].isin(picked["item_nbr"])].head(quota - len(picked))
                picked = pd.concat([picked, leftover], ignore_index=True)
        else:
            picked = pool.head(quota)

        selected_parts.append(picked)
        chosen_ids.update(picked["item_nbr"].tolist())

    selected = pd.concat(selected_parts, ignore_index=True)
    if len(selected) < num_items:
        backfill = df[~df["item_nbr"].isin(chosen_ids)].head(num_items - len(selected))
        selected = pd.concat([selected, backfill], ignore_index=True)

    return selected.drop(columns=["_rand"]).sort_values("item_nbr").reset_index(drop=True)


def build_subset_parquet(
    raw_dir: Path | str,
    processed_dir: Path | str,
    start_date: str = "2014-04-01",
    end_date: str = "2017-08-15",
    selection_end_date: str = "2016-10-31",
    num_stores: int = 5,
    num_items: int = 200,
    seed: int = 42,
    write_full_train_parquet: bool = False,
) -> dict[str, Any]:
    """Build a reproducible, leak-free, densified Parquet subset from raw Favorita CSVs.

    Returns a manifest dictionary summarizing selection counts and output paths.
    """
    raw_path = Path(raw_dir)
    out_path = Path(processed_dir)
    out_path.mkdir(parents=True, exist_ok=True)

    if selection_end_date > end_date:
        raise ValueError("selection_end_date must be <= end_date")
    if start_date >= selection_end_date:
        raise ValueError("start_date must be < selection_end_date")

    train_csv = raw_path / "train.csv"
    items_csv = raw_path / "items.csv"
    stores_csv = raw_path / "stores.csv"
    holidays_csv = raw_path / "holidays_events.csv"
    oil_csv = raw_path / "oil.csv"
    transactions_csv = raw_path / "transactions.csv"

    for required in (train_csv, items_csv, stores_csv):
        if not required.exists():
            raise FileNotFoundError(f"Required input file not found: {required}")

    con = duckdb.connect(database=":memory:")
    try:
        train_sql = _sql_path(train_csv)
        items_sql = _sql_path(items_csv)
        stores_sql = _sql_path(stores_csv)

        if write_full_train_parquet:
            full_pq = out_path / "train_full.parquet"
            con.execute(
                f"""
                COPY (
                    SELECT
                        id::BIGINT AS id,
                        date::DATE AS date,
                        store_nbr::SMALLINT AS store_nbr,
                        item_nbr::INTEGER AS item_nbr,
                        unit_sales::DOUBLE AS unit_sales,
                        TRY_CAST(onpromotion AS BOOLEAN) AS onpromotion
                    FROM read_csv_auto({train_sql}, sample_size=200000)
                ) TO {_sql_path(full_pq)} (FORMAT PARQUET, COMPRESSION ZSTD)
                """
            )
            source_expr = f"read_parquet({_sql_path(full_pq)})"
        else:
            source_expr = f"read_csv_auto({train_sql}, sample_size=200000)"

        # 1. Select diverse active stores strictly using data <= selection_end_date
        stores_df = con.execute(
            f"""
            WITH store_activity AS (
                SELECT
                    store_nbr::INTEGER AS store_nbr,
                    COUNT(DISTINCT date)::BIGINT AS active_days,
                    SUM(GREATEST(unit_sales, 0))::DOUBLE AS total_units
                FROM {source_expr}
                WHERE date BETWEEN DATE '{start_date}' AND DATE '{selection_end_date}'
                GROUP BY store_nbr
            )
            SELECT s.store_nbr, s.city, s.state, s.type, s.cluster,
                   a.active_days, a.total_units
            FROM read_csv_auto({stores_sql}) s
            JOIN store_activity a USING (store_nbr)
            ORDER BY s.type, a.total_units DESC, s.store_nbr
            """
        ).fetchdf()

        # Round-robin across store types for diversity, then fill by store_nbr
        picked_stores: list[int] = []
        grouped = {t: g["store_nbr"].tolist() for t, g in stores_df.groupby("type", sort=True)}
        while len(picked_stores) < min(num_stores, len(stores_df)):
            added = False
            for t in sorted(grouped.keys()):
                if grouped[t] and len(picked_stores) < num_stores:
                    picked_stores.append(int(grouped[t].pop(0)))
                    added = True
            if not added:
                break
        picked_stores = sorted(picked_stores)
        stores_in = ", ".join(str(s) for s in picked_stores)

        # 2. Compute SBC (ADI, CV^2) strictly inside [start_date, selection_end_date]
        total_sel_days = (pd.Timestamp(selection_end_date) - pd.Timestamp(start_date)).days + 1
        item_stats_df = con.execute(
            f"""
            WITH daily_item AS (
                SELECT
                    item_nbr::INTEGER AS item_nbr,
                    store_nbr::INTEGER AS store_nbr,
                    date::DATE AS date,
                    GREATEST(unit_sales, 0.0)::DOUBLE AS demand
                FROM {source_expr}
                WHERE date BETWEEN DATE '{start_date}' AND DATE '{selection_end_date}'
                  AND store_nbr IN ({stores_in})
            ),
            per_series AS (
                SELECT
                    item_nbr,
                    store_nbr,
                    COUNT(CASE WHEN demand > 0 THEN 1 END)::DOUBLE AS nonzero_days,
                    AVG(CASE WHEN demand > 0 THEN demand END)::DOUBLE AS nz_mean,
                    STDDEV_SAMP(CASE WHEN demand > 0 THEN demand END)::DOUBLE AS nz_std
                FROM daily_item
                GROUP BY item_nbr, store_nbr
                HAVING COUNT(CASE WHEN demand > 0 THEN 1 END) >= 5
            ),
            per_item AS (
                SELECT
                    item_nbr,
                    SUM(nonzero_days)::DOUBLE AS nonzero_days,
                    AVG({total_sel_days}::DOUBLE / nonzero_days)::DOUBLE AS adi,
                    AVG(CASE
                        WHEN nz_mean > 0 AND nz_std IS NOT NULL
                        THEN POWER(nz_std / nz_mean, 2)
                        ELSE 0.0
                    END)::DOUBLE AS cv2
                FROM per_series
                GROUP BY item_nbr
            )
            SELECT
                i.item_nbr::INTEGER AS item_nbr,
                i.family,
                i.class::INTEGER AS class,
                i.perishable::INTEGER AS perishable,
                p.nonzero_days,
                p.adi,
                p.cv2
            FROM per_item p
            JOIN read_csv_auto({items_sql}) i USING (item_nbr)
            """
        ).fetchdf()

        item_stats_df["sbc_class"] = [
            classify_sbc(a, c) for a, c in zip(item_stats_df["adi"], item_stats_df["cv2"])
        ]
        selected_items_df = select_stratified_items(item_stats_df, num_items=num_items, seed=seed)
        picked_items = [int(x) for x in selected_items_df["item_nbr"].tolist()]
        items_in = ", ".join(str(x) for x in picked_items)

        # 3. Extract raw filtered sales for the full [start_date, end_date] window
        sales_raw_df = con.execute(
            f"""
            SELECT
                date::DATE AS date,
                store_nbr::INTEGER AS store_nbr,
                item_nbr::INTEGER AS item_nbr,
                SUM(unit_sales)::DOUBLE AS unit_sales_raw,
                BOOL_OR(COALESCE(TRY_CAST(onpromotion AS BOOLEAN), FALSE))::BOOLEAN AS onpromotion,
                BOOL_OR(onpromotion IS NULL)::BOOLEAN AS onpromotion_missing,
                BOOL_OR(unit_sales < 0)::BOOLEAN AS is_return
            FROM {source_expr}
            WHERE date BETWEEN DATE '{start_date}' AND DATE '{end_date}'
              AND store_nbr IN ({stores_in})
              AND item_nbr IN ({items_in})
            GROUP BY date, store_nbr, item_nbr
            """
        ).fetchdf()

        items_meta_df = con.execute(
            f"""
            SELECT item_nbr::INTEGER AS item_nbr, family, class::INTEGER AS class,
                   perishable::INTEGER AS perishable
            FROM read_csv_auto({items_sql})
            WHERE item_nbr IN ({items_in})
            """
        ).fetchdf()

        stores_meta_df = con.execute(
            f"""
            SELECT store_nbr::INTEGER AS store_nbr, city, state, type AS store_type,
                   cluster::INTEGER AS cluster
            FROM read_csv_auto({stores_sql})
            WHERE store_nbr IN ({stores_in})
            """
        ).fetchdf()
    finally:
        con.close()

    # 4. Densify implicit zero-demand dates across active selected store-item pairs
    all_dates = pd.date_range(start=start_date, end=end_date, freq="D")
    active_pairs = sales_raw_df[["store_nbr", "item_nbr"]].drop_duplicates().sort_values(
        ["store_nbr", "item_nbr"]
    )
    grid = (
        pd.DataFrame({"date": all_dates})
        .assign(_k=1)
        .merge(active_pairs.assign(_k=1), on="_k")
        .drop(columns=["_k"])
    )

    sales_raw_df["date"] = pd.to_datetime(sales_raw_df["date"])
    panel = grid.merge(sales_raw_df, on=["date", "store_nbr", "item_nbr"], how="left")
    panel["was_implicit_zero"] = panel["unit_sales_raw"].isna()
    panel["unit_sales_raw"] = panel["unit_sales_raw"].fillna(0.0).astype("float32")
    panel["unit_sales"] = np.maximum(panel["unit_sales_raw"], 0.0).astype("float32")
    panel["is_return"] = panel["is_return"].fillna(False).astype(bool)
    panel["onpromotion"] = panel["onpromotion"].fillna(False).astype(bool)
    panel["onpromotion_missing"] = panel["onpromotion_missing"].fillna(False).astype(bool)

    # Join static metadata + training-only SBC class
    panel = panel.merge(items_meta_df, on="item_nbr", how="left")
    panel = panel.merge(
        selected_items_df[["item_nbr", "sbc_class", "adi", "cv2"]],
        on="item_nbr",
        how="left",
    )
    panel = panel.merge(stores_meta_df, on="store_nbr", how="left")

    # 5. Join cleaned effective holidays (national + matching store state/city)
    if holidays_csv.exists():
        hol_raw = pd.read_csv(holidays_csv)
        hol_clean = clean_holidays(hol_raw)
        hol_clean.to_parquet(out_path / "holidays_clean.parquet", index=False)

        eff = hol_clean[hol_clean["is_effective_holiday"]].copy()
        nat_dates = set(eff.loc[eff["locale"] == "National", "date"])
        reg_pairs = set(
            zip(
                eff.loc[eff["locale"] == "Regional", "date"],
                eff.loc[eff["locale"] == "Regional", "locale_name"],
            )
        )
        loc_pairs = set(
            zip(
                eff.loc[eff["locale"] == "Local", "date"],
                eff.loc[eff["locale"] == "Local", "locale_name"],
            )
        )
        panel["is_holiday_national"] = panel["date"].isin(nat_dates)
        panel["is_holiday_regional"] = [
            (d, s) in reg_pairs for d, s in zip(panel["date"], panel["state"])
        ]
        panel["is_holiday_local"] = [
            (d, c) in loc_pairs for d, c in zip(panel["date"], panel["city"])
        ]
        panel["is_holiday"] = (
            panel["is_holiday_national"]
            | panel["is_holiday_regional"]
            | panel["is_holiday_local"]
        )
    else:
        panel["is_holiday"] = False

    # 6. Join chronologically forward-filled oil prices
    if oil_csv.exists():
        oil_raw = pd.read_csv(oil_csv)
        oil_clean = forward_fill_oil_chronological(all_dates, oil_raw)
        panel = panel.merge(oil_clean, on="date", how="left")

    # 7. Join raw store transactions (MUST be safely lagged in Week 3 features!)
    if transactions_csv.exists():
        tx = pd.read_csv(transactions_csv)
        tx["date"] = pd.to_datetime(tx["date"])
        tx = tx[tx["store_nbr"].isin(picked_stores)]
        panel = panel.merge(tx[["date", "store_nbr", "transactions"]], on=["date", "store_nbr"], how="left")

    panel = panel.sort_values(["store_nbr", "item_nbr", "date"]).reset_index(drop=True)
    subset_path = out_path / "favorita_subset.parquet"
    panel.to_parquet(subset_path, index=False)

    sbc_counts = selected_items_df["sbc_class"].value_counts().to_dict()
    manifest: dict[str, Any] = {
        "provenance": "OBSERVED_WITH_ESTIMATED_SBC",
        "start_date": start_date,
        "end_date": end_date,
        "selection_end_date": selection_end_date,
        "seed": seed,
        "num_stores": len(picked_stores),
        "selected_stores": picked_stores,
        "num_items_selected": len(picked_items),
        "num_active_store_item_pairs": int(len(active_pairs)),
        "total_panel_rows": int(len(panel)),
        "sbc_item_counts": {k: int(v) for k, v in sbc_counts.items()},
        "perishable_item_count": int(selected_items_df["perishable"].sum()),
        "return_rows_count": int(panel["is_return"].sum()),
        "implicit_zero_rows_count": int(panel["was_implicit_zero"].sum()),
        "subset_parquet": str(subset_path.resolve()),
    }
    (out_path / "subset_manifest.json").write_text(
        json.dumps(manifest, indent=2), encoding="utf-8"
    )
    return manifest
