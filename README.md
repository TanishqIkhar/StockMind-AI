# StockMind AI

**Probabilistic Demand Forecasting & Budget-Constrained Inventory Optimization**

> *Academic Title:* A Decision-Oriented Framework for Retail Inventory Optimization Using Probabilistic Machine Learning Forecasts Under Budget and Operational Constraints

---

## What It Is

StockMind AI is an open-source, reproducible, full-stack inventory decision-support system built on **125.5M rows of real retail grocery sales (Corporación Favorita)**. It connects:

1. **Streaming Data Engineering** (`DuckDB` → `Parquet`, audit report, SBC stratification)
2. **Demand Forecasting** (baselines vs. Ridge, Random Forest & global LightGBM)
3. **Probabilistic Forecasting & Calibration** (direct cumulative `P10–P90` LightGBM quantiles, crossing correction, empirical residual intervals, split CQR-SBC calibration)
4. **Inventory Risk Estimation** (stockout probability `P(D > IP)`, expected unmet demand, days of coverage, deterministic explanations)
5. **Budget-Constrained Multi-Item Optimization** (exact Scenario-Based SAA MILP via `SciPy`/`HiGHS`, integer orders, optional MOQ/storage caps, LP shadow price `λ*`)
6. **Chronological Policy Backtesting** (137-day test simulation comparing heuristic, point, unconstrained-repaired, empirical-MILP, and LightGBM-MILP policies + RQ4/RQ5 sweeps)
7. **Interactive Decision-Support Dashboard** (`FastAPI` + `SQLite` run log + `Next.js 15` + `Tailwind` + `Recharts` + `Docker Compose`)

## Data Provenance Contract

Every metric, table, and API response is explicitly tagged:
- **`OBSERVED`** — Real Corporación Favorita historical data (`unit_sales`, `onpromotion`, `holidays_events`, `oil`).
- **`ESTIMATED`** — Model outputs (forecasts, SBC classes, stockout probabilities, shadow price `λ*`).
- **`USER_INPUT`** — User-configured budgets, penalties, lead-time offsets, and constraints.
- **`SIMULATED`** — Synthetic operational assumptions absent from Favorita (unit costs, holding/spoilage rates, penalties, initial stock, lead times, delivery delays).

## Repository Structure

```text
StockMindAI/
├── configs/default.yaml              # Reproducible subset, split & simulation config
├── data/
│   ├── raw/                          # Downloaded Favorita CSVs (gitignored)
│   └── processed/                    # Parquet, JSON/MD reports, SQLite run log (gitignored)
├── docs/
│   ├── architecture.md               # Mermaid architecture, API & DB schema
│   ├── data_dictionary.md            # Verified Favorita audit numbers & leakage rules
│   ├── final_report.md               # Research report with real measured results
│   ├── literature_review.md          # Literature matrix & evidence basis
│   └── problem_spec.md               # RQs & mathematical MILP formulation
├── frontend/                         # Next.js 15 + Tailwind + Recharts (6 pages)
├── models/                           # Trained LightGBM point & quantile models (gitignored)
├── src/stockmind/
│   ├── data/                         # audit.py, etl.py, eda.py, cli.py
│   ├── features/                     # engineering.py (anti-leakage cumulative features)
│   ├── forecasting/                  # metrics.py, baselines.py, point_models.py, probabilistic.py
│   ├── optimization/                 # params.py, scenarios.py, risk.py, milp.py
│   ├── simulation/                   # engine.py, experiments.py, cli.py
│   └── api/                          # schemas.py, store.py, service.py, main.py
├── tests/                            # 23 automated Pytest unit & API integration tests
├── Dockerfile.backend
└── docker-compose.yml
```

## Quick Start (Local)

### 1. Backend & ML Pipeline (Python 3.10+)

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -e ".[all]"

# Run full automated test suite
pytest -v

# Re-run pipeline stages (if raw Favorita CSVs are in data/raw/)
python -m stockmind.data.cli audit
python -m stockmind.data.cli build-subset
python -m stockmind.data.cli eda
python -m stockmind.forecasting.cli baselines
python -m stockmind.forecasting.cli train-point
python -m stockmind.forecasting.cli train-prob
python -m stockmind.simulation.cli backtest

# Start FastAPI backend on http://127.0.0.1:8000
uvicorn stockmind.api.main:app --host 127.0.0.1 --port 8000
```

### 2. Frontend Dashboard (Node 20+)

```powershell
cd frontend
npm install
npm run dev
# Open http://localhost:3000
```

### 3. Docker Compose (Optional One-Command Run)

```powershell
docker compose up --build
```
*(Requires `data/processed/` and `models/` generated locally first.)*

## Dashboard Pages

| Route | Page | What It Does |
|---|---|---|
| `/` | Inventory Overview | KPIs, risk tier distribution, top 10 at-risk SKUs, policy cost comparison |
| `/forecast` | Demand Forecasting | Store/item selector, 7d/14d CQR-SBC fan chart, history, LightGBM gain importance |
| `/risk` | Stockout Risk | Filterable urgency monitor, coverage bars, deterministic explanations |
| `/optimize` | Purchase Optimizer | Live HiGHS MILP solver under budget/MOQ/storage caps, shadow price `λ*`, SQLite log |
| `/simulator` | What-If Simulator | Live 137-day shock replay + precomputed RQ4 penalty sensitivity sweep |
| `/monitoring` | Monitoring & Evals | Real test metrics, quantile calibration curve, PICP-80 by SBC, drift & RQ5 |

## Dataset

[Corporación Favorita Grocery Sales Forecasting (Kaggle)](https://www.kaggle.com/c/favorita-grocery-sales-forecasting). Accept the competition rules before downloading; never commit raw or processed data files.
