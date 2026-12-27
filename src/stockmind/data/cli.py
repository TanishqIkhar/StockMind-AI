"""Command-line interface for Week 2 data audit and DuckDB/Parquet ETL."""

from __future__ import annotations

import argparse
import json

from stockmind.config import load_config
from stockmind.data.audit import audit_raw_dataset
from stockmind.data.eda import run_subset_eda
from stockmind.data.etl import build_subset_parquet


def main() -> None:
    parser = argparse.ArgumentParser(description="StockMind AI data engineering CLI")
    parser.add_argument(
        "command",
        choices=["audit", "build-subset", "eda"],
        help="Run raw CSV audit, build stratified Parquet subset, or run subset EDA",
    )
    parser.add_argument("--config", default=None, help="Optional YAML config path")
    parser.add_argument(
        "--write-full-parquet",
        action="store_true",
        help="Also materialize full train_full.parquet (ZSTD compressed)",
    )
    args = parser.parse_args()

    cfg = load_config(args.config)
    data_cfg = cfg["data"]
    subset_cfg = data_cfg["subset"]

    if args.command == "audit":
        report = audit_raw_dataset(
            raw_dir=data_cfg["raw_dir"],
            output_dir=data_cfg["processed_dir"],
        )
        print(json.dumps(report, indent=2))
        return

    if args.command == "eda":
        summary = run_subset_eda(
            subset_path=data_cfg["subset_path"],
            output_dir=data_cfg["processed_dir"],
            earthquake_date=cfg["splits"]["earthquake_date"],
            train_end=cfg["splits"]["train_end"],
        )
        print(json.dumps(summary, indent=2))
        return

    manifest = build_subset_parquet(
        raw_dir=data_cfg["raw_dir"],
        processed_dir=data_cfg["processed_dir"],
        start_date=subset_cfg["start_date"],
        end_date=subset_cfg["end_date"],
        selection_end_date=subset_cfg["selection_end_date"],
        num_stores=subset_cfg["num_stores"],
        num_items=subset_cfg["num_items"],
        seed=cfg["project"]["random_seed"],
        write_full_train_parquet=args.write_full_parquet,
    )
    print(json.dumps(manifest, indent=2))


if __name__ == "__main__":
    main()
