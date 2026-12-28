# StockMind AI

[![StockMind AI CI](https://github.com/TanishqIkhar/StockMind-AI/actions/workflows/ci.yml/badge.svg)](https://github.com/TanishqIkhar/StockMind-AI/actions/workflows/ci.yml)

**Probabilistic Demand Forecasting & Budget-Constrained Inventory Optimization**

> *Academic Title:* A Decision-Oriented Framework for Retail Inventory Optimization Using Probabilistic Machine Learning Forecasts Under Budget and Operational Constraints

---

## What It Is

StockMind AI is an open-source, reproducible, full-stack inventory decision-support workbench built on **125.5M rows of real retail grocery sales (Corporación Favorita)**. It connects:

1. **Streaming Data Engineering** (`DuckDB` → `Parquet`, audit report, SBC stratification)
2. **Demand Forecasting** (baselines vs. Ridge, Random Forest & global LightGBM)
3. **Probabilistic Forecasting & Calibration** (direct cumulative `P10–P90` LightGBM quantiles, crossing correction, empirical residual intervals, split CQR-SBC calibration)
4. **Per-SKU Forecast Explainability** (exact native LightGBM **TreeSHAP** `pred_contrib=True` — forecast inputs only, cleanly separated from optimizer logic)
5. **Inventory Risk Estimation** (stockout probability `P(D > IP)`, expected unmet demand, days of coverage, deterministic explanations, drill-down drawer & CSV export)
6. **Budget-Constrained Multi-Item Optimization** (exact Scenario-Based SAA MILP via `SciPy`/`HiGHS`, integer orders, optional MOQ/storage caps, CQR tail option, **finite-difference LP-relaxation sensitivity approximation**, and baseline comparisons)
7. **Chronological Policy Backtesting & What-If Simulation** (137-day test replay comparing heuristic, point, unconstrained-repaired, empirical-MILP, and LightGBM-MILP policies with side-by-side baseline deltas)
8. **Editorial Operations Workbench** (`FastAPI` + `SQLite` audit trail + `Next.js 15` + `Tailwind v4` + `IBM Plex` + `Recharts`, responsive desktop/tablet/mobile, WCAG 2.2 AA practices)

---

## Four-Tier Data Provenance Contract

Every metric, chart, table, and API payload explicitly separates:
- **`OBSERVED`** — Real Corporación Favorita historical data (`unit_sales`, `onpromotion`, `holidays_events`, `oil`, metadata).
- **`ESTIMATED`** — Model outputs (forecasts, CQR-SBC bounds, TreeSHAP contributions, stockout probabilities, LP-relaxation sensitivity approx.).
- **`USER_INPUT`** — Interactive parameters (budgets, horizons, penalties, holding rates, shock multipliers, MOQ/storage constraints).
- **`SIMULATED`** — Synthetic operational assumptions absent from Favorita (unit costs, holding/spoilage rates, penalties, lead times, MOQs, volumes, snapshot on-hand stock).

*No simulated cost reduction should be interpreted as verified savings from an actual retailer.*

---

## Repository Structure

```text
StockMindAI/
├── .github/workflows/ci.yml          # GitHub Actions CI (Pytest + TS check + Next build)
├── configs/default.yaml              # Reproducible subset, split & simulation config
├── data/
│   ├── raw/                          # Downloaded Favorita CSVs (gitignored)
│   └── processed/                    # Parquet, JSON/MD reports, SQLite run log (gitignored)
├── docs/
│   ├── PRODUCT_AUDIT.md              # Independent baseline audit & weighted scorecard
│   ├── DESIGN_RESEARCH.md            # 18-product UI/UX benchmark matrix & standards
│   ├── DESIGN_SYSTEM.md              # "Ledger & Signal" tokens, typography & components
│   ├── RESEARCH_LIMITATIONS.md       # Scientific caveats, LP-relaxation & RQ5 honesty notes
│   ├── architecture.md               # Mermaid architecture, API & DB schema
│   ├── data_dictionary.md            # Verified Favorita audit numbers & leakage rules
│   ├── final_report.md               # Empirical research report with measured results
│   ├── literature_review.md          # Literature matrix & evidence basis
│   └── problem_spec.md               # RQs & mathematical MILP formulation
├── frontend/                         # Next.js 15 + Tailwind v4 + Recharts (7 routes)
├── models/                           # Trained LightGBM point & quantile models (gitignored)
├── src/stockmind/
│   ├── data/                         # audit.py, etl.py, eda.py, cli.py
│   ├── features/                     # engineering.py (anti-leakage cumulative features)
│   ├── forecasting/                  # metrics.py, baselines.py, point_models.py, probabilistic.py
│   ├── optimization/                 # params.py, scenarios.py, risk.py, milp.py
│   ├── simulation/                   # engine.py, experiments.py, cli.py
│   └── api/                          # schemas.py, store.py, service.py, main.py
├── tests/                            # 29 automated Pytest unit, API & regression tests
├── Dockerfile.backend
└── docker-compose.yml
```

---

## Quick Start (Local)

### 1. Backend & ML Pipeline (Python 3.10+)

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -e ".[all]"

# Run full automated test suite (29 tests)
pytest -v

# Start FastAPI backend on http://127.0.0.1:8000
uvicorn stockmind.api.main:app --host 127.0.0.1 --port 8000
```

### 2. Frontend Workbench (Node 20+)

```powershell
cd frontend
npm install
npm run build
npm run start
# Open http://localhost:3000
```

### 3. Docker Compose (Optional One-Command Run)

```powershell
docker compose up --build
```
*(Requires `data/processed/` and `models/` generated locally or fetched via `ARTIFACTS_URL`.)*

### 4. Cloud Deployment (Vercel Frontend + Render/Docker Backend)

1. Upload `stockmind-artifacts-v1.zip` (containing `data/processed/` and `models/`) to a **GitHub Release** on your repo.
2. Deploy the FastAPI backend via [render.yaml](render.yaml) or [Dockerfile.backend](Dockerfile.backend) (set `ARTIFACTS_URL` to the Release zip asset URL and `CORS_ORIGINS` to your Vercel URL).
3. Import the repo in **Vercel** (`Root Directory: frontend`) and set `INTERNAL_API_URL` to your backend HTTPS URL.

---

## Application Routes

| Route | Page | What It Does |
|---|---|---|
| `/` | Overview | Unified 4-KPI strip, urgency tier distribution, 65% budget cost comparison, clickable priority queue |
| `/forecast` | Demand Forecast | Searchable SKU picker, 7d/14d CQR-SBC fan chart, 120d history, native **TreeSHAP** per-SKU drivers |
| `/risk` | Stockout Risk | Clickable urgency tabs, search/store/horizon/prob filters, CSV export, slide-over SKU detail drawer |
| `/optimize` | Purchase Optimizer | Live HiGHS MILP solver, Open-to-Buy budget meter, allocation & trade-off charts, expandable math spec, CSV export, SQLite log |
| `/simulator` | What-If Simulator | Live 137-day replay with deltas vs. 65% baseline + penalty & delivery-delay sensitivity charts |
| `/monitoring` | Monitoring & Evals | Test WAPE, quantile calibration, PICP-80 by SBC, monthly drift, illustrative RQ5 + regime reversal |
| `/methodology` | Methodology & Limits | Live provenance contract, dataset scope (810/1,000 active pairs), caveats & literature matrix |

---

## Dataset

[Corporación Favorita Grocery Sales Forecasting (Kaggle)](https://www.kaggle.com/c/favorita-grocery-sales-forecasting). Accept the competition rules before downloading; never commit raw or processed data files.
