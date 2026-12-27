# StockMind AI

**Probabilistic Demand Forecasting & Budget-Constrained Inventory Optimization**

> *Academic Title:* A Decision-Oriented Framework for Retail Inventory Optimization Using Probabilistic Machine Learning Forecasts Under Budget and Operational Constraints

---

## Overview

StockMind AI is an open-source, reproducible inventory decision-support system built on real retail grocery sales data (**Corporación Favorita**). Rather than stopping at point-forecast accuracy (`MAE`/`RMSE`), it connects:

1. **Data Engineering & Validation** (`DuckDB` + `Parquet`)
2. **Demand Forecasting** (statistical baselines + global `LightGBM`)
3. **Probabilistic Forecasting & Calibration** (direct cumulative quantiles, empirical residual intervals, optional conformal calibration)
4. **Inventory Risk Estimation** (stockout probability, expected unmet demand, days of coverage)
5. **Budget-Constrained Multi-Item Optimization** (exact SAA MILP via `SciPy`/`HiGHS` with shadow-price explanations)
6. **Chronological Backtesting & Sensitivity Simulation** (comparing heuristic, point-forecast, and probabilistic constrained policies)
7. **Decision-Support Web App** (`FastAPI` + `Next.js` + `Recharts` + `MLflow`)

## Data Provenance Contract

Every metric and field in StockMind AI is tagged into one of four explicit tiers:

- `OBSERVED` — Real historical data from Corporación Favorita (e.g., `unit_sales` as a demand proxy, `onpromotion`, `holidays_events`, `oil`).
- `ESTIMATED` — Model outputs (e.g., quantile forecasts, SBC demand class, stockout probabilities).
- `USER_INPUT` — Parameters entered by the decision-maker (e.g., procurement budget, custom lead times, cost overrides).
- `SIMULATED` — Synthetic operational values absent from the sales dataset (e.g., initial stock, unit cost, holding cost, stockout penalty, delivery delays).

Simulated cost reductions and stockout metrics are **experimental simulation outcomes**, not verified savings from an actual retailer.

## Repository Structure

```text
StockMindAI/
├── configs/
│   └── default.yaml          # Reproducible subset, split, and simulation defaults
├── data/
│   ├── raw/                  # Downloaded Kaggle CSVs (gitignored)
│   └── processed/            # Parquet tables & subset artifacts (gitignored)
├── docs/
│   ├── data_dictionary.md    # Favorita schema, quirks, and leakage rules
│   ├── literature_review.md  # Verified papers, matrix, and full-text reading log
│   └── problem_spec.md       # Problem statement, RQs, math formulation, provenance
├── notebooks/                # EDA and diagnostic notebooks
├── src/stockmind/            # Modular Python package
│   ├── data/                 # Ingestion, Parquet conversion, validation
│   ├── features/             # Chronological leak-free feature engineering
│   ├── forecasting/          # Baselines, LightGBM point & quantile models
│   ├── optimization/         # Risk estimation, SAA MILP, driver explanations
│   ├── simulation/           # Chronological daily policy backtester
│   └── api/                  # FastAPI service & Pydantic schemas
├── tests/                    # Automated Pytest suite
├── .gitignore
└── pyproject.toml
```

## Quick Start (Environment Setup)

Requires Python 3.10+.

```bash
python -m venv .venv
# Windows (PowerShell)
.\.venv\Scripts\Activate.ps1
# Install package in editable mode with dev tools
pip install -e ".[dev]"
```

## Project Roadmap (12 Weeks)

- **Week 1 (Current):** Literature validation, problem spec, repo skeleton, Kaggle access
- **Week 2:** Favorita download, DuckDB/Parquet ETL, reproducible subset, EDA
- **Week 3:** Leak-free features & baseline models
- **Week 4:** Point ML forecasting (LightGBM & benchmarks)
- **Week 5:** Probabilistic cumulative quantiles & calibration
- **Week 6:** Inventory risk & chronological simulation engine
- **Week 7:** Budget-constrained SAA MILP optimizer & shadow-price explanations
- **Week 8:** Comparative backtesting, sensitivity sweeps & ablations
- **Week 9:** FastAPI backend & SQLite/DuckDB run storage
- **Week 10:** Next.js dashboard & What-If Simulator
- **Week 11:** Monitoring, Docker Compose, profiling & tests
- **Week 12:** Final academic report, demo video & portfolio kit

## Dataset

Primary dataset: [Corporación Favorita Grocery Sales Forecasting (Kaggle)](https://www.kaggle.com/c/favorita-grocery-sales-forecasting). You must accept the competition terms on Kaggle before downloading. Do not commit raw or processed data files to Git.
