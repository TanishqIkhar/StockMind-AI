"""Deterministic simulated operational parameter generator (SIMULATED tier).

Corporación Favorita does NOT contain verified unit purchase costs, holding costs,
stockout penalties, supplier lead times, warehouse volumes, or actual stock on hand.
This module generates reproducible, seeded operational assumptions and explicitly tags
every parameter set with DataProvenance.SIMULATED.
"""

from __future__ import annotations

import numpy as np
import pandas as pd

from stockmind.config import DataProvenance

# Family-level relative cost multipliers (synthetic, domain-inspired grocery ordering)
_FAMILY_COST_BASE: dict[str, tuple[float, float]] = {
    "PRODUCE": (2.5, 6.0),
    "BREAD/BAKERY": (2.0, 5.0),
    "DAIRY": (3.0, 7.5),
    "EGGS": (3.0, 6.0),
    "BEVERAGES": (2.5, 8.0),
    "GROCERY I": (3.0, 12.0),
    "CLEANING": (5.0, 18.0),
    "DELI": (5.0, 14.0),
    "POULTRY": (7.0, 16.0),
    "MEATS": (8.0, 22.0),
    "SEAFOOD": (10.0, 25.0),
    "LIQUOR,WINE,BEER": (8.0, 24.0),
    "PERSONAL CARE": (6.0, 20.0),
    "FROZEN FOODS": (5.0, 14.0),
}


def build_sku_parameters(
    panel_df: pd.DataFrame,
    train_end: str = "2016-10-31",
    seed: int = 42,
    annual_holding_rate: float = 0.25,
    stockout_penalty_multiplier: float = 2.0,
    perishable_spoilage_daily: float = 0.05,
    lead_time_non_perishable: int = 3,
    lead_time_perishable: int = 1,
    initial_cover_days: float = 7.0,
    review_period_days: int = 7,
) -> pd.DataFrame:
    """Create reproducible SIMULATED cost/lead-time/inventory parameters per SKU.

    Uses strictly training-period demand statistics for initial inventory sizing
    to avoid look-ahead leakage.
    """
    df = panel_df.copy()
    df["date"] = pd.to_datetime(df["date"])
    tr = df[df["date"] <= pd.Timestamp(train_end)]

    meta = (
        df[["store_nbr", "item_nbr", "family", "class", "perishable", "sbc_class", "store_type", "city"]]
        .drop_duplicates(subset=["store_nbr", "item_nbr"])
        .sort_values(["store_nbr", "item_nbr"])
        .reset_index(drop=True)
    )

    tr_means = (
        tr.groupby(["store_nbr", "item_nbr"], as_index=False)["unit_sales"]
        .mean()
        .rename(columns={"unit_sales": "train_mean_daily"})
    )
    meta = meta.merge(tr_means, on=["store_nbr", "item_nbr"], how="left")
    meta["train_mean_daily"] = meta["train_mean_daily"].fillna(0.5).astype(float)

    # Seed unit costs deterministically by item_nbr so the same item has the same cost across stores
    rng = np.random.default_rng(seed)
    unique_items = sorted(meta["item_nbr"].unique().tolist())
    item_meta = (
        meta[["item_nbr", "family", "perishable"]]
        .drop_duplicates("item_nbr")
        .set_index("item_nbr")
    )
    item_cost: dict[int, float] = {}
    item_vol: dict[int, float] = {}
    item_moq: dict[int, int] = {}
    for item_id in unique_items:
        fam = str(item_meta.loc[item_id, "family"])
        lo, hi = _FAMILY_COST_BASE.get(fam, (3.0, 15.0))
        item_cost[int(item_id)] = round(float(rng.uniform(lo, hi)), 2)
        item_vol[int(item_id)] = round(float(rng.uniform(0.5, 3.0)), 2)
        item_moq[int(item_id)] = int(rng.choice([4, 6, 8, 12]))

    meta["unit_cost"] = meta["item_nbr"].map(item_cost).astype(float)
    meta["unit_volume"] = meta["item_nbr"].map(item_vol).astype(float)
    meta["moq"] = meta["item_nbr"].map(item_moq).astype(int)

    # Daily holding cost + optional spoilage rate for perishables
    meta["holding_cost_daily"] = (
        meta["unit_cost"] * (annual_holding_rate / 365.0)
        + meta["perishable"] * meta["unit_cost"] * perishable_spoilage_daily
    ).round(4)
    # Cycle overage cost over review period (used in single-cycle SAA MILP)
    meta["overage_cost_cycle"] = (meta["holding_cost_daily"] * review_period_days).round(4)
    meta["stockout_penalty"] = (meta["unit_cost"] * stockout_penalty_multiplier).round(4)
    meta["lead_time_days"] = np.where(
        meta["perishable"] == 1, lead_time_perishable, lead_time_non_perishable
    ).astype(int)
    meta["initial_on_hand"] = np.maximum(
        np.round(meta["train_mean_daily"] * initial_cover_days), 0.0
    ).astype(int)
    meta["provenance"] = DataProvenance.SIMULATED.value
    return meta
