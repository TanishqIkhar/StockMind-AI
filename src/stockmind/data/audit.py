"""Memory-efficient DuckDB audit of raw Corporación Favorita CSV files.

Streams CSVs directly through DuckDB without loading the 125M-row train.csv
into Pandas RAM. Outputs both JSON and Markdown summary reports.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import duckdb

EXPECTED_FILES = (
    "train.csv",
    "test.csv",
    "items.csv",
    "stores.csv",
    "holidays_events.csv",
    "oil.csv",
    "transactions.csv",
)


def _sql_path(path: Path) -> str:
    """Return a single-quoted POSIX path safe for DuckDB SQL string literals."""
    return "'" + path.resolve().as_posix().replace("'", "''") + "'"


def audit_raw_dataset(
    raw_dir: Path | str,
    output_dir: Path | str | None = None,
) -> dict[str, Any]:
    """Inspect all available Favorita CSV files and return exact data quality stats."""
    raw_path = Path(raw_dir)
    present_files = {name: (raw_path / name).exists() for name in EXPECTED_FILES}
    report: dict[str, Any] = {
        "raw_dir": str(raw_path.resolve()),
        "files_present": present_files,
        "tables": {},
    }

    con = duckdb.connect(database=":memory:")
    try:
        if present_files["train.csv"]:
            train_sql = _sql_path(raw_path / "train.csv")
            stats = con.execute(
                f"""
                SELECT
                    COUNT(*)::BIGINT AS row_count,
                    MIN(date)::VARCHAR AS min_date,
                    MAX(date)::VARCHAR AS max_date,
                    COUNT(DISTINCT store_nbr)::BIGINT AS unique_stores,
                    COUNT(DISTINCT item_nbr)::BIGINT AS unique_items,
                    SUM(CASE WHEN unit_sales IS NULL THEN 1 ELSE 0 END)::BIGINT AS null_unit_sales,
                    SUM(CASE WHEN unit_sales < 0 THEN 1 ELSE 0 END)::BIGINT AS negative_unit_sales,
                    SUM(CASE WHEN unit_sales = 0 THEN 1 ELSE 0 END)::BIGINT AS zero_unit_sales,
                    SUM(CASE WHEN TRY_CAST(onpromotion AS BOOLEAN) IS NULL THEN 1 ELSE 0 END)::BIGINT AS null_onpromotion,
                    MIN(CASE WHEN TRY_CAST(onpromotion AS BOOLEAN) IS NOT NULL THEN date END)::VARCHAR AS first_non_null_promo_date,
                    MAX(CASE WHEN TRY_CAST(onpromotion AS BOOLEAN) IS NULL THEN date END)::VARCHAR AS last_null_promo_date,
                    COUNT(*) - COUNT(DISTINCT (date, store_nbr, item_nbr))::BIGINT AS duplicate_keys
                FROM read_csv_auto({train_sql}, sample_size=200000)
                """
            ).fetchone()
            keys = [
                "row_count",
                "min_date",
                "max_date",
                "unique_stores",
                "unique_items",
                "null_unit_sales",
                "negative_unit_sales",
                "zero_unit_sales",
                "null_onpromotion",
                "first_non_null_promo_date",
                "last_null_promo_date",
                "duplicate_keys",
            ]
            train_dict = dict(zip(keys, stats))
            row_count = max(train_dict["row_count"], 1)
            train_dict["pct_null_onpromotion"] = round(
                100.0 * train_dict["null_onpromotion"] / row_count, 4
            )
            train_dict["pct_negative_unit_sales"] = round(
                100.0 * train_dict["negative_unit_sales"] / row_count, 4
            )
            report["tables"]["train"] = train_dict

        if present_files["test.csv"]:
            test_sql = _sql_path(raw_path / "test.csv")
            row_count, min_d, max_d, stores, items, null_promo = con.execute(
                f"""
                SELECT
                    COUNT(*)::BIGINT,
                    MIN(date)::VARCHAR,
                    MAX(date)::VARCHAR,
                    COUNT(DISTINCT store_nbr)::BIGINT,
                    COUNT(DISTINCT item_nbr)::BIGINT,
                    SUM(CASE WHEN onpromotion IS NULL THEN 1 ELSE 0 END)::BIGINT
                FROM read_csv_auto({test_sql})
                """
            ).fetchone()
            test_dict: dict[str, Any] = {
                "row_count": row_count,
                "min_date": min_d,
                "max_date": max_d,
                "unique_stores": stores,
                "unique_items": items,
                "null_onpromotion": null_promo,
            }
            if present_files["train.csv"]:
                train_sql = _sql_path(raw_path / "train.csv")
                unseen_items = con.execute(
                    f"""
                    SELECT COUNT(DISTINCT t.item_nbr)::BIGINT
                    FROM read_csv_auto({test_sql}) t
                    LEFT JOIN (
                        SELECT DISTINCT item_nbr FROM read_csv_auto({train_sql}, sample_size=200000)
                    ) tr USING (item_nbr)
                    WHERE tr.item_nbr IS NULL
                    """
                ).fetchone()[0]
                test_dict["cold_start_items_not_in_train"] = unseen_items
            report["tables"]["test"] = test_dict

        if present_files["items.csv"]:
            items_sql = _sql_path(raw_path / "items.csv")
            row_count, unique_items, families, classes, perishable = con.execute(
                f"""
                SELECT
                    COUNT(*)::BIGINT,
                    COUNT(DISTINCT item_nbr)::BIGINT,
                    COUNT(DISTINCT family)::BIGINT,
                    COUNT(DISTINCT class)::BIGINT,
                    SUM(CASE WHEN perishable = 1 THEN 1 ELSE 0 END)::BIGINT
                FROM read_csv_auto({items_sql})
                """
            ).fetchone()
            report["tables"]["items"] = {
                "row_count": row_count,
                "unique_items": unique_items,
                "unique_families": families,
                "unique_classes": classes,
                "perishable_items": perishable,
            }

        if present_files["stores.csv"]:
            stores_sql = _sql_path(raw_path / "stores.csv")
            row_count, cities, states, types, clusters = con.execute(
                f"""
                SELECT
                    COUNT(*)::BIGINT,
                    COUNT(DISTINCT city)::BIGINT,
                    COUNT(DISTINCT state)::BIGINT,
                    COUNT(DISTINCT type)::BIGINT,
                    COUNT(DISTINCT cluster)::BIGINT
                FROM read_csv_auto({stores_sql})
                """
            ).fetchone()
            report["tables"]["stores"] = {
                "row_count": row_count,
                "unique_cities": cities,
                "unique_states": states,
                "unique_types": types,
                "unique_clusters": clusters,
            }

        if present_files["holidays_events.csv"]:
            hol_sql = _sql_path(raw_path / "holidays_events.csv")
            row_count, min_d, max_d, transferred_cnt, transfer_type_cnt = con.execute(
                f"""
                SELECT
                    COUNT(*)::BIGINT,
                    MIN(date)::VARCHAR,
                    MAX(date)::VARCHAR,
                    SUM(CASE WHEN transferred THEN 1 ELSE 0 END)::BIGINT,
                    SUM(CASE WHEN type = 'Transfer' THEN 1 ELSE 0 END)::BIGINT
                FROM read_csv_auto({hol_sql})
                """
            ).fetchone()
            report["tables"]["holidays_events"] = {
                "row_count": row_count,
                "min_date": min_d,
                "max_date": max_d,
                "transferred_true_count": transferred_cnt,
                "type_transfer_count": transfer_type_cnt,
            }

        if present_files["oil.csv"]:
            oil_sql = _sql_path(raw_path / "oil.csv")
            row_count, min_d, max_d, null_cnt = con.execute(
                f"""
                SELECT
                    COUNT(*)::BIGINT,
                    MIN(date)::VARCHAR,
                    MAX(date)::VARCHAR,
                    SUM(CASE WHEN dcoilwtico IS NULL THEN 1 ELSE 0 END)::BIGINT
                FROM read_csv_auto({oil_sql})
                """
            ).fetchone()
            report["tables"]["oil"] = {
                "row_count": row_count,
                "min_date": min_d,
                "max_date": max_d,
                "null_oil_price": null_cnt,
            }

        if present_files["transactions.csv"]:
            tx_sql = _sql_path(raw_path / "transactions.csv")
            row_count, min_d, max_d, stores = con.execute(
                f"""
                SELECT
                    COUNT(*)::BIGINT,
                    MIN(date)::VARCHAR,
                    MAX(date)::VARCHAR,
                    COUNT(DISTINCT store_nbr)::BIGINT
                FROM read_csv_auto({tx_sql})
                """
            ).fetchone()
            report["tables"]["transactions"] = {
                "row_count": row_count,
                "min_date": min_d,
                "max_date": max_d,
                "unique_stores": stores,
            }
    finally:
        con.close()

    if output_dir is not None:
        out_path = Path(output_dir)
        out_path.mkdir(parents=True, exist_ok=True)
        (out_path / "audit_report.json").write_text(
            json.dumps(report, indent=2), encoding="utf-8"
        )
        (out_path / "audit_report.md").write_text(
            format_audit_markdown(report), encoding="utf-8"
        )

    return report


def format_audit_markdown(report: dict[str, Any]) -> str:
    """Render an audit report dictionary as a concise Markdown summary."""
    lines = [
        "# Favorita Raw Dataset Audit Report",
        "",
        f"**Raw directory:** `{report['raw_dir']}`",
        "",
        "## Files Present",
        "",
        "| File | Present |",
        "|---|---|",
    ]
    for fname, present in report["files_present"].items():
        lines.append(f"| `{fname}` | {'Yes' if present else 'No'} |")

    for table_name, metrics in report["tables"].items():
        lines.extend(["", f"## `{table_name}`", "", "| Metric | Value |", "|---|---|"])
        for k, v in metrics.items():
            lines.append(f"| `{k}` | `{v}` |")

    lines.append("")
    return "\n".join(lines)
