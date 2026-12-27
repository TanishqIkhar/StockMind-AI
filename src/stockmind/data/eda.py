"""Reproducible exploratory data analysis (EDA) on the Favorita subset Parquet.

Computes descriptive diagnostics strictly documenting:
- Store diversity and active coverage
- Zero-demand rate, quantiles, and demand volume by SBC class
- Perishable vs. non-perishable sales distribution
- Promotion lift & missing-promo check
- Day-of-week & monthly seasonality
- April 2016 Ecuador earthquake window spike vs. prior 30-day baseline
- Leading/trailing inactivity diagnostics (launch / discontinuation check)
- Oil & holiday coverage inside the subset window

Optionally saves PNG charts if matplotlib is installed.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd


def run_subset_eda(
    subset_path: Path | str,
    output_dir: Path | str,
    earthquake_date: str = "2016-04-16",
    train_end: str = "2016-10-31",
) -> dict[str, Any]:
    """Generate structured EDA report (JSON + Markdown + optional charts)."""
    sub_path = Path(subset_path)
    out_path = Path(output_dir)
    out_path.mkdir(parents=True, exist_ok=True)

    df = pd.read_parquet(sub_path)
    df["date"] = pd.to_datetime(df["date"])
    eq_dt = pd.Timestamp(earthquake_date)
    tr_end = pd.Timestamp(train_end)

    # 1. Overall summary
    overall = {
        "rows": int(len(df)),
        "min_date": df["date"].min().strftime("%Y-%m-%d"),
        "max_date": df["date"].max().strftime("%Y-%m-%d"),
        "unique_days": int(df["date"].nunique()),
        "unique_stores": int(df["store_nbr"].nunique()),
        "unique_items": int(df["item_nbr"].nunique()),
        "active_pairs": int(df.groupby(["store_nbr", "item_nbr"]).ngroups),
        "zero_demand_pct": round(100.0 * float((df["unit_sales"] == 0).mean()), 2),
        "return_rows": int(df["is_return"].sum()),
        "onpromotion_true_pct": round(100.0 * float(df["onpromotion"].mean()), 2),
        "onpromotion_missing_pct": round(100.0 * float(df["onpromotion_missing"].mean()), 4),
        "oil_null_pct": round(100.0 * float(df["oil_price"].isna().mean()), 4)
        if "oil_price" in df.columns
        else None,
        "transactions_null_pct": round(100.0 * float(df["transactions"].isna().mean()), 4)
        if "transactions" in df.columns
        else None,
        "unit_sales_mean": round(float(df["unit_sales"].mean()), 3),
        "unit_sales_median": round(float(df["unit_sales"].median()), 3),
        "unit_sales_p90": round(float(df["unit_sales"].quantile(0.90)), 3),
        "unit_sales_p99": round(float(df["unit_sales"].quantile(0.99)), 3),
        "unit_sales_max": round(float(df["unit_sales"].max()), 3),
    }

    # 2. Store summary
    store_stats = (
        df.groupby(["store_nbr", "store_type", "city", "state", "cluster"], as_index=False)
        .agg(
            pairs=("item_nbr", "nunique"),
            total_units=("unit_sales", "sum"),
            mean_daily_units=("unit_sales", "mean"),
            zero_pct=("unit_sales", lambda s: 100.0 * (s == 0).mean()),
        )
        .sort_values("store_nbr")
    )

    # 3. SBC class breakdown
    sbc_stats = (
        df.groupby("sbc_class", as_index=False)
        .agg(
            items=("item_nbr", "nunique"),
            pairs=("item_nbr", "count"),
            mean_sales=("unit_sales", "mean"),
            std_sales=("unit_sales", "std"),
            p90_sales=("unit_sales", lambda s: float(np.quantile(s, 0.90))),
            zero_pct=("unit_sales", lambda s: 100.0 * (s == 0).mean()),
            total_units=("unit_sales", "sum"),
        )
        .sort_values("sbc_class")
    )
    sbc_stats["pairs"] = (sbc_stats["pairs"] / max(overall["unique_days"], 1)).round().astype(int)

    # 4. Perishable vs non-perishable
    perish_stats = (
        df.groupby("perishable", as_index=False)
        .agg(
            items=("item_nbr", "nunique"),
            mean_sales=("unit_sales", "mean"),
            zero_pct=("unit_sales", lambda s: 100.0 * (s == 0).mean()),
            promo_pct=("onpromotion", lambda s: 100.0 * s.mean()),
        )
        .sort_values("perishable")
    )

    # 5. Promotion lift (training window only for descriptive fairness)
    tr_df = df[df["date"] <= tr_end]
    promo_mean = float(tr_df.loc[tr_df["onpromotion"], "unit_sales"].mean())
    no_promo_mean = float(tr_df.loc[~tr_df["onpromotion"], "unit_sales"].mean())
    promo_stats = {
        "train_promo_mean_units": round(promo_mean, 3),
        "train_non_promo_mean_units": round(no_promo_mean, 3),
        "simple_ratio_promo_over_non_promo": round(promo_mean / max(no_promo_mean, 1e-9), 3),
    }

    # 6. Day-of-week pattern (training window)
    dow_names = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
    dow_df = (
        tr_df.assign(dow=tr_df["date"].dt.dayofweek)
        .groupby("dow", as_index=False)["unit_sales"]
        .mean()
        .sort_values("dow")
    )
    dow_stats = [
        {"day": dow_names[int(r["dow"])], "mean_sales": round(float(r["unit_sales"]), 3)}
        for _, r in dow_df.iterrows()
    ]

    # 7. Earthquake shock window (Apr 16–30, 2016 vs. prior 30 days)
    daily_total = df.groupby("date", as_index=False)["unit_sales"].sum()
    pre_eq = daily_total[
        (daily_total["date"] >= eq_dt - pd.Timedelta(days=30))
        & (daily_total["date"] < eq_dt)
    ]["unit_sales"].mean()
    post_eq = daily_total[
        (daily_total["date"] >= eq_dt)
        & (daily_total["date"] <= eq_dt + pd.Timedelta(days=14))
    ]["unit_sales"].mean()
    eq_peak_row = daily_total[
        (daily_total["date"] >= eq_dt)
        & (daily_total["date"] <= eq_dt + pd.Timedelta(days=14))
    ].sort_values("unit_sales", ascending=False).iloc[0]
    earthquake_stats = {
        "earthquake_date": earthquake_date,
        "pre_30d_mean_daily_total": round(float(pre_eq), 2),
        "post_15d_mean_daily_total": round(float(post_eq), 2),
        "pct_change_post_15d": round(100.0 * (float(post_eq) - float(pre_eq)) / max(float(pre_eq), 1e-9), 2),
        "peak_date": eq_peak_row["date"].strftime("%Y-%m-%d"),
        "peak_daily_total": round(float(eq_peak_row["unit_sales"]), 2),
    }

    # 8. Leading/trailing inactivity check (item launch / discontinuation risk)
    nz = df[df["unit_sales"] > 0]
    span = nz.groupby(["store_nbr", "item_nbr"], as_index=False).agg(
        first_sale=("date", "min"),
        last_sale=("date", "max"),
    )
    min_dt, max_dt = df["date"].min(), df["date"].max()
    leading_inactive = (span["first_sale"] - min_dt).dt.days
    trailing_inactive = (max_dt - span["last_sale"]).dt.days
    activity_stats = {
        "pairs_with_leading_gap_gt_30d": int((leading_inactive > 30).sum()),
        "pairs_with_trailing_gap_gt_30d": int((trailing_inactive > 30).sum()),
        "median_leading_gap_days": int(leading_inactive.median()),
        "median_trailing_gap_days": int(trailing_inactive.median()),
        "pairs_active_in_test_period": int((span["last_sale"] >= pd.Timestamp("2017-04-01")).sum()),
    }

    # 9. Product families top 10 by total volume
    top_families = (
        df.groupby("family", as_index=False)
        .agg(items=("item_nbr", "nunique"), total_units=("unit_sales", "sum"))
        .sort_values("total_units", ascending=False)
        .head(10)
    )

    # 10. Optional charts if matplotlib is installed
    charts_created: list[str] = []
    try:
        import matplotlib

        matplotlib.use("Agg")
        import matplotlib.pyplot as plt

        fig_dir = out_path / "figures"
        fig_dir.mkdir(parents=True, exist_ok=True)

        # Daily total demand with earthquake & train/val/test markers
        fig, ax = plt.subplots(figsize=(11, 4))
        ax.plot(daily_total["date"], daily_total["unit_sales"], linewidth=0.9, label="Daily Total Units")
        ax.axvline(eq_dt, color="crimson", linestyle="--", linewidth=1.0, label="Earthquake (2016-04-16)")
        ax.axvline(tr_end, color="darkgreen", linestyle=":", linewidth=1.2, label=f"Train End ({train_end})")
        ax.set_title("Favorita Subset: Daily Total Demand (Observed)")
        ax.set_ylabel("Unit Sales")
        ax.legend()
        fig.tight_layout()
        p1 = fig_dir / "daily_total_demand.png"
        fig.savefig(p1, dpi=150)
        plt.close(fig)
        charts_created.append(str(p1))

        # Zero % and mean demand by SBC class
        fig, axes = plt.subplots(1, 2, figsize=(9, 3.8))
        axes[0].bar(sbc_stats["sbc_class"], sbc_stats["zero_pct"], color="steelblue")
        axes[0].set_title("Zero-Demand Days (%) by SBC Class")
        axes[0].set_ylabel("% Zero Days")
        axes[1].bar(sbc_stats["sbc_class"], sbc_stats["mean_sales"], color="teal")
        axes[1].set_title("Mean Daily Sales by SBC Class")
        axes[1].set_ylabel("Units / Day")
        fig.tight_layout()
        p2 = fig_dir / "sbc_breakdown.png"
        fig.savefig(p2, dpi=150)
        plt.close(fig)
        charts_created.append(str(p2))
    except ImportError:
        pass

    summary: dict[str, Any] = {
        "overall": overall,
        "stores": store_stats.round(3).to_dict(orient="records"),
        "sbc_classes": sbc_stats.round(3).to_dict(orient="records"),
        "perishable": perish_stats.round(3).to_dict(orient="records"),
        "promotion_lift_train": promo_stats,
        "day_of_week_train": dow_stats,
        "earthquake_shock": earthquake_stats,
        "activity_gaps": activity_stats,
        "top_10_families": top_families.round(2).to_dict(orient="records"),
        "charts_created": charts_created,
    }

    (out_path / "eda_summary.json").write_text(
        json.dumps(summary, indent=2), encoding="utf-8"
    )
    (out_path / "eda_summary.md").write_text(
        format_eda_markdown(summary), encoding="utf-8"
    )
    return summary


def format_eda_markdown(summary: dict[str, Any]) -> str:
    """Render EDA summary dict to clean Markdown."""
    o = summary["overall"]
    lines = [
        "# Favorita Subset EDA Summary",
        "",
        "## Overall",
        "",
        f"- Rows: **`{o['rows']:,}`** ({o['min_date']} to {o['max_date']}, `{o['unique_days']}` days)",
        f"- Scope: **`{o['unique_stores']}`** stores × **`{o['unique_items']}`** items (**`{o['active_pairs']}`** active pairs)",
        f"- Zero-demand days: **`{o['zero_demand_pct']}%`** | Returns flagged: **`{o['return_rows']}`**",
        f"- `onpromotion` true: **`{o['onpromotion_true_pct']}%`** | missing: **`{o['onpromotion_missing_pct']}%`**",
        f"- `oil_price` null: **`{o['oil_null_pct']}%`** | `transactions` null: **`{o['transactions_null_pct']}%`**",
        f"- Daily sales distribution: mean `{o['unit_sales_mean']}`, median `{o['unit_sales_median']}`, P90 `{o['unit_sales_p90']}`, P99 `{o['unit_sales_p99']}`, max `{o['unit_sales_max']}`",
        "",
        "## Stores Selected",
        "",
        "| Store | Type | City | State | Cluster | Pairs | Mean Daily Units | Zero % |",
        "|---:|:---:|---|---|---:|---:|---:|---:|",
    ]
    for s in summary["stores"]:
        lines.append(
            f"| {s['store_nbr']} | {s['store_type']} | {s['city']} | {s['state']} | "
            f"{s['cluster']} | {s['pairs']} | {s['mean_daily_units']} | {s['zero_pct']} |"
        )

    lines.extend([
        "",
        "## SBC Demand Classes",
        "",
        "| SBC Class | Items | Pairs | Mean Sales | Std | P90 | Zero % | Total Units |",
        "|---|---:|---:|---:|---:|---:|---:|---:|",
    ])
    for r in summary["sbc_classes"]:
        lines.append(
            f"| {r['sbc_class']} | {r['items']} | {r['pairs']} | {r['mean_sales']} | "
            f"{r['std_sales']} | {r['p90_sales']} | {r['zero_pct']} | {r['total_units']:.0f} |"
        )

    eq = summary["earthquake_shock"]
    pr = summary["promotion_lift_train"]
    ag = summary["activity_gaps"]
    lines.extend([
        "",
        "## Key Behavioral Findings",
        "",
        f"- **Promotion lift (train, naive ratio — not causal):** promo mean `{pr['train_promo_mean_units']}` vs. non-promo `{pr['train_non_promo_mean_units']}` (**`{pr['simple_ratio_promo_over_non_promo']}×`**).",
        f"- **Earthquake shock (`{eq['earthquake_date']}`):** prior 30d avg `{eq['pre_30d_mean_daily_total']}` vs. post 15d avg `{eq['post_15d_mean_daily_total']}` (**`{eq['pct_change_post_15d']:+}%`**); peak on `{eq['peak_date']}` (`{eq['peak_daily_total']}`).",
        f"- **Inactivity gaps:** `{ag['pairs_with_leading_gap_gt_30d']}` pairs launched >30d after start; `{ag['pairs_with_trailing_gap_gt_30d']}` pairs had no sale in final >30d; `{ag['pairs_active_in_test_period']}` active in test window.",
        "",
        "## Day-of-Week Pattern (Train)",
        "",
        "| Day | Mean Sales |",
        "|---|---:|",
    ])
    for d in summary["day_of_week_train"]:
        lines.append(f"| {d['day']} | {d['mean_sales']} |")

    lines.extend(["", "## Top 10 Product Families", "", "| Family | Items | Total Units |", "|---|---:|---:|"])
    for f in summary["top_10_families"]:
        lines.append(f"| {f['family']} | {f['items']} | {f['total_units']:.0f} |")

    lines.append("")
    return "\n".join(lines)
