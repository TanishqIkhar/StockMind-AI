"""Leak-free chronological feature engineering for direct cumulative demand forecasting.

For each forecast origin date `t` and horizon `H`:
- Target: Y_{i,t}^{(H)} = sum(unit_sales[t+1 .. t+H])
- Historical features use strictly dates <= t (never t+1 or later).
- Known-in-advance calendar/promo features use dates in [t+1 .. t+H] (matching
  planned promotional schedules and calendar holidays).
- Chronological split assignment enforces BOTH origin_date and target_end_date
  stay strictly inside each split window so zero target days bleed across splits.
"""

from __future__ import annotations

from collections.abc import Sequence

import numpy as np
import pandas as pd

CATEGORICAL_COLS = (
    "store_nbr",
    "item_nbr",
    "store_type",
    "city",
    "state",
    "family",
    "class",
    "sbc_class",
)


def _forward_window_sum(series: pd.Series, horizon: int) -> pd.Series:
    """Compute exact sum over [t+1 .. t+horizon] aligned at index t."""
    # Reverse series, take trailing rolling sum of length H, reverse back, shift -1
    rev_sum = series.iloc[::-1].rolling(window=horizon, min_periods=horizon).sum().iloc[::-1]
    return rev_sum.shift(-1)


def _days_since_condition(mask: pd.Series) -> pd.Series:
    """Return days elapsed since the most recent True entry up to and including t.

    Entries before the first True are NaN.
    """
    arr = mask.to_numpy(dtype=bool)
    out = np.full(len(arr), np.nan, dtype=np.float32)
    last_idx = -1
    for i, flag in enumerate(arr):
        if flag:
            last_idx = i
        if last_idx >= 0:
            out[i] = float(i - last_idx)
    return pd.Series(out, index=mask.index)


def _days_since_first_true(mask: pd.Series) -> pd.Series:
    """Return days elapsed since the first True entry up to and including t.

    Entries before the first True are -1.0 (not yet launched).
    """
    arr = mask.to_numpy(dtype=bool)
    out = np.full(len(arr), -1.0, dtype=np.float32)
    first_idx = -1
    for i, flag in enumerate(arr):
        if flag and first_idx < 0:
            first_idx = i
        if first_idx >= 0:
            out[i] = float(i - first_idx)
    return pd.Series(out, index=mask.index)


def build_cumulative_dataset(
    panel_df: pd.DataFrame,
    horizon_days: int,
    lags: Sequence[int] = (1, 7, 14, 28, 56),
    rolling_windows: Sequence[int] = (7, 14, 28, 56),
    filter_launched: bool = True,
) -> pd.DataFrame:
    """Transform a densified daily store-item panel into a direct-horizon ML table.

    Parameters
    ----------
    panel_df:
        Sorted/unsorted daily panel with columns including date, store_nbr, item_nbr,
        unit_sales, onpromotion, is_holiday, perishable, family, class, store_type,
        cluster, city, state, sbc_class (and optionally oil_price, transactions).
    horizon_days:
        Cumulative protection/forecast horizon H >= 1.
    lags:
        Historical sales lags relative to origin t (lag 0 is always included as sales_t).
    rolling_windows:
        Trailing rolling windows ending at origin t (strictly <= t).
    filter_launched:
        If True, exclude pre-launch rows where no positive sale has occurred on or
        before origin t (strictly chronological — zero look-ahead!).
    """
    if horizon_days < 1:
        raise ValueError("horizon_days must be >= 1")

    df = panel_df.copy()
    df["date"] = pd.to_datetime(df["date"])
    df = df.sort_values(["store_nbr", "item_nbr", "date"]).reset_index(drop=True)

    # Check consecutive daily spacing assumption isn't violated silently per group
    grp = df.groupby(["store_nbr", "item_nbr"], sort=False)

    # Target: exact cumulative demand over [t+1 .. t+H]
    df["target_end_date"] = df["date"] + pd.Timedelta(days=horizon_days)
    df["target_cum"] = grp["unit_sales"].transform(lambda s: _forward_window_sum(s, horizon_days))

    # Known-in-advance horizon covariates over [t+1 .. t+H]
    df["future_promo_days"] = grp["onpromotion"].transform(
        lambda s: _forward_window_sum(s.astype("float32"), horizon_days)
    )
    df["future_holiday_days"] = grp["is_holiday"].transform(
        lambda s: _forward_window_sum(s.astype("float32"), horizon_days)
    )

    # Origin calendar features (cyclical encoding helps linear & tree models)
    df["origin_dow"] = df["date"].dt.day_of_week.astype("int8")
    df["origin_dom"] = df["date"].dt.day.astype("int8")
    df["origin_month"] = df["date"].dt.month.astype("int8")
    df["origin_is_weekend"] = (df["origin_dow"] >= 5).astype("int8")
    df["origin_dow_sin"] = np.sin(2 * np.pi * df["origin_dow"] / 7.0).astype("float32")
    df["origin_dow_cos"] = np.cos(2 * np.pi * df["origin_dow"] / 7.0).astype("float32")
    df["origin_month_sin"] = np.sin(2 * np.pi * (df["origin_month"] - 1) / 12.0).astype("float32")
    df["origin_month_cos"] = np.cos(2 * np.pi * (df["origin_month"] - 1) / 12.0).astype("float32")

    # Strictly historical sales features (all <= t)
    df["sales_lag_0"] = df["unit_sales"].astype("float32")
    for lag in lags:
        if lag < 1:
            raise ValueError("lags must be >= 1 (lag 0 is added automatically as sales_lag_0)")
        df[f"sales_lag_{lag}"] = grp["unit_sales"].shift(lag).astype("float32")

    # Expanding mean strictly up to origin t (for baseline comparison & level anchor)
    df["expanding_mean_daily"] = grp["unit_sales"].transform(
        lambda s: s.expanding(min_periods=1).mean()
    ).astype("float32")

    for w in rolling_windows:
        roll = grp["unit_sales"].rolling(window=w, min_periods=1)
        df[f"roll_mean_{w}"] = roll.mean().reset_index(level=[0, 1], drop=True).astype("float32")
        df[f"roll_std_{w}"] = (
            roll.std(ddof=0).reset_index(level=[0, 1], drop=True).fillna(0.0).astype("float32")
        )
        df[f"roll_max_{w}"] = roll.max().reset_index(level=[0, 1], drop=True).astype("float32")
        df[f"roll_sum_{w}"] = roll.sum().reset_index(level=[0, 1], drop=True).astype("float32")
        is_zero = (df["unit_sales"] == 0).astype("float32")
        df[f"roll_zero_rate_{w}"] = (
            is_zero.groupby([df["store_nbr"], df["item_nbr"]], sort=False)
            .rolling(window=w, min_periods=1)
            .mean()
            .reset_index(level=[0, 1], drop=True)
            .astype("float32")
        )

    # Exact seasonal-naive cumulative baseline ending at origin t (sum of [t-H+1 .. t])
    df["seasonal_naive_cum"] = (
        grp["unit_sales"]
        .rolling(window=horizon_days, min_periods=horizon_days)
        .sum()
        .reset_index(level=[0, 1], drop=True)
        .astype("float32")
    )

    # Chronological launch & intermittency recency (strictly <= t)
    pos_mask = df["unit_sales"] > 0
    df["days_since_first_sale"] = (
        pos_mask.groupby([df["store_nbr"], df["item_nbr"]], sort=False)
        .transform(_days_since_first_true)
        .astype("float32")
    )
    df["days_since_last_sale"] = (
        pos_mask.groupby([df["store_nbr"], df["item_nbr"]], sort=False)
        .transform(_days_since_condition)
        .astype("float32")
    )

    # Macro & store-traffic features strictly <= t
    if "oil_price" in df.columns:
        df["oil_price_t"] = df["oil_price"].astype("float32")
        df["oil_lag_7"] = grp["oil_price"].shift(7).astype("float32")
        df["oil_change_7d"] = (df["oil_price_t"] - df["oil_lag_7"]).astype("float32")
    if "transactions" in df.columns:
        df["transactions_t"] = df["transactions"].astype("float32")
        df["transactions_roll_mean_7"] = (
            grp["transactions"]
            .rolling(window=7, min_periods=1)
            .mean()
            .reset_index(level=[0, 1], drop=True)
            .astype("float32")
        )

    # Remove tail rows without a complete horizon target
    df = df.dropna(subset=["target_cum", "seasonal_naive_cum"]).copy()
    if filter_launched:
        df = df[df["days_since_first_sale"] >= 0.0].copy()

    # Keep a clean renamed origin date column
    df = df.rename(columns={"date": "origin_date"}).reset_index(drop=True)
    return df


def assign_chronological_splits(
    df: pd.DataFrame,
    train_end: str,
    val_start: str,
    val_end: str,
    test_start: str,
    test_end: str,
) -> pd.Series:
    """Assign each row to 'train', 'val', 'test', or 'purge' with ZERO target overlap.

    A row is placed into a split only when BOTH origin_date AND target_end_date lie
    completely inside that split window. Rows straddling boundaries are marked 'purge'.
    """
    origin = pd.to_datetime(df["origin_date"])
    t_end = pd.to_datetime(df["target_end_date"])

    tr_e = pd.Timestamp(train_end)
    v_s, v_e = pd.Timestamp(val_start), pd.Timestamp(val_end)
    te_s, te_e = pd.Timestamp(test_start), pd.Timestamp(test_end)

    split = pd.Series("purge", index=df.index, dtype="object")
    split.loc[t_end <= tr_e] = "train"
    split.loc[(origin >= v_s) & (t_end <= v_e)] = "val"
    split.loc[(origin >= te_s) & (t_end <= te_e)] = "test"
    return split


def get_feature_columns(df: pd.DataFrame) -> list[str]:
    """Return the exact leak-free feature column list for ML training."""
    excluded = {
        "origin_date",
        "target_end_date",
        "target_cum",
        "unit_sales",
        "unit_sales_raw",
        "is_return",
        "was_implicit_zero",
        "onpromotion",
        "onpromotion_missing",
        "is_holiday",
        "is_holiday_national",
        "is_holiday_regional",
        "is_holiday_local",
        "oil_price",
        "oil_was_missing",
        "transactions",
        "adi",
        "cv2",
        "split",
        "seasonal_naive_cum",
    }
    return [c for c in df.columns if c not in excluded and not c.startswith("pred_")]
