"""CLI for Week 3 baseline forecasting benchmark."""

from __future__ import annotations

import argparse
import json

from stockmind.config import load_config
from stockmind.forecasting.baselines import run_baseline_benchmark
from stockmind.forecasting.point_models import train_and_evaluate_point_models
from stockmind.forecasting.probabilistic import train_and_evaluate_probabilistic


def main() -> None:
    parser = argparse.ArgumentParser(description="StockMind AI forecasting CLI")
    parser.add_argument(
        "command",
        choices=["baselines", "train-point", "train-prob"],
        help="Run baselines, Week 4 ML point training, or Week 5 probabilistic training",
    )
    parser.add_argument("--config", default=None, help="Optional YAML config path")
    args = parser.parse_args()

    cfg = load_config(args.config)
    if args.command == "baselines":
        res = run_baseline_benchmark(
            subset_path=cfg["data"]["subset_path"],
            output_dir=cfg["data"]["processed_dir"],
            splits_cfg=cfg["splits"],
            horizons=cfg["forecasting"]["horizons_days"],
            lags=cfg["forecasting"]["lags_days"],
            rolling_windows=cfg["forecasting"]["rolling_windows_days"],
        )
        print(json.dumps(res, indent=2))
        return

    if args.command == "train-point":
        res = train_and_evaluate_point_models(
            subset_path=cfg["data"]["subset_path"],
            output_dir=cfg["data"]["processed_dir"],
            models_dir="models",
            splits_cfg=cfg["splits"],
            horizons=cfg["forecasting"]["horizons_days"],
            lags=cfg["forecasting"]["lags_days"],
            rolling_windows=cfg["forecasting"]["rolling_windows_days"],
            seed=cfg["project"]["random_seed"],
        )
        print(json.dumps(res, indent=2))
        return

    res = train_and_evaluate_probabilistic(
        subset_path=cfg["data"]["subset_path"],
        output_dir=cfg["data"]["processed_dir"],
        models_dir="models",
        splits_cfg=cfg["splits"],
        horizons=cfg["forecasting"]["horizons_days"],
        quantiles=cfg["forecasting"]["quantiles"],
        lags=cfg["forecasting"]["lags_days"],
        rolling_windows=cfg["forecasting"]["rolling_windows_days"],
        seed=cfg["project"]["random_seed"],
    )
    print(json.dumps(res, indent=2))


if __name__ == "__main__":
    main()
