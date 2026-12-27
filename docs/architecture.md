# StockMind AI — System Architecture & API Design

## High-Level Architecture

```mermaid
flowchart LR
    subgraph Data["1. Data & Storage Layer"]
        RAW["Favorita CSVs (125.5M rows)"] --> ETL["DuckDB Streaming ETL"]
        ETL --> PQ["favorita_subset.parquet (998.7k rows)"]
        ETL --> AUD["audit_report.json & eda_summary.json"]
    end

    subgraph ML["2. Forecasting & Uncertainty Layer"]
        PQ --> FE["Leak-Free Cumulative Features"]
        FE --> BASE["Baselines (Mean, MA, Seasonal Naive)"]
        FE --> PT["Ridge, RF, LightGBM Point"]
        FE --> PR["LightGBM Quantiles (P10-P90) + Emp. Res. + CQR-SBC"]
    end

    subgraph OR["3. Optimization & Simulation Layer"]
        PR --> SCEN["Piecewise-Linear CDF Scenarios"]
        PARAMS["Simulated Params (c, h, p, L, I0)"] --> RISK["Risk Estimator P(D > IP)"]
        SCEN --> RISK
        SCEN --> MILP["Exact Budget SAA MILP (SciPy HiGHS)"]
        PARAMS --> MILP
        MILP --> EXPL["Shadow Price λ* & Driver Trace"]
        MILP --> SIM["137-Day Policy Backtester"]
    end

    subgraph Web["4. Full-Stack Application"]
        API["FastAPI + Pydantic + SQLite Log"]
        UI["Next.js 15 + Tailwind + Recharts"]
        API <--> UI
    end

    RISK --> API
    MILP --> API
    EXPL --> API
    SIM --> API
```

## REST API Surface (`src/stockmind/api/main.py`)

| Method | Endpoint | Description | Provenance Tiers |
|---|---|---|---|
| `GET` | `/api/health` | Service, data, model & experiment readiness | — |
| `GET` | `/api/overview` | KPI cards, risk tiers, top 10 risks, 65% budget backtest | `OBSERVED`, `ESTIMATED`, `SIMULATED` |
| `GET` | `/api/stores` | Store metadata, latest origin dates, ref. weekly budget | `OBSERVED`, `SIMULATED` |
| `GET` | `/api/skus` | Active SKU catalog (optional `?store_nbr=`) | `OBSERVED`, `SIMULATED` |
| `GET` | `/api/forecast` | Daily history, cumulative test forecasts & CQR-SBC bands | `OBSERVED`, `ESTIMATED` |
| `GET` | `/api/risk` | Ranked SKU stockout probabilities & deterministic reasons | `ESTIMATED`, `SIMULATED` |
| `POST` | `/api/optimize` | Live HiGHS MILP solve under user budget/MOQ/storage | `USER_INPUT`, `ESTIMATED`, `SIMULATED` |
| `GET` | `/api/optimize/history` | Recent optimization runs persisted in SQLite | `USER_INPUT`, `SIMULATED` |
| `POST` | `/api/simulate` | Live 137-day what-if policy replay across shocks | `USER_INPUT`, `OBSERVED`, `SIMULATED` |
| `GET` | `/api/monitoring` | Real audit, EDA, baselines, ML, quantiles, drift & RQ5 | `OBSERVED`, `ESTIMATED`, `SIMULATED` |

## SQLite Run-History Schema (`data/processed/stockmind.db`)

- `optimization_runs`: `id`, `created_at`, `origin_date`, `store_nbr`, `budget`, `total_spend`, `budget_utilization`, `expected_total_cost`, `shadow_price`, `solve_time_ms`, `status`, `params_json`.
- `simulation_runs`: `id`, `created_at`, `budget_per_cycle`, `params_json`, `summary_json`.
