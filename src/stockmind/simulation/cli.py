"""CLI for Week 8 comparative policy backtesting & sensitivity analysis."""

from __future__ import annotations

import argparse
import json

from stockmind.config import load_config
from stockmind.simulation.experiments import run_backtest_and_sensitivity


def main() -> None:
    parser = argparse.ArgumentParser(description="StockMind AI simulation & optimization CLI")
    parser.add_argument("command", choices=["backtest"], help="Run comparative policy backtest")
    parser.add_argument("--config", default=None, help="Optional YAML config path")
    args = parser.parse_args()

    cfg = load_config(args.config)
    res = run_backtest_and_sensitivity(
        subset_path=cfg["data"]["subset_path"],
        processed_dir=cfg["data"]["processed_dir"],
        splits_cfg=cfg["splits"],
        seed=cfg["project"]["random_seed"],
        review_period_days=cfg["simulation"]["default_review_period_days"],
    )
    print(json.dumps(res["backtest"]["scenarios"], indent=2))


if __name__ == "__main__":
    main()
