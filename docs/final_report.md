# StockMind AI — Final Empirical Research & Engineering Report

**Academic Title:** *A Decision-Oriented Framework for Retail Inventory Optimization Using Probabilistic Machine Learning Forecasts Under Budget and Operational Constraints*  
**Author:** Tanishq Ikhar (B.Tech AI & ML, 3rd Year, RBU Nagpur)  
**Primary Dataset:** [Corporación Favorita Grocery Sales Forecasting](https://www.kaggle.com/c/favorita-grocery-sales-forecasting)  
**Status:** Complete Full-Stack Implementation & Empirical Evaluation

> [!IMPORTANT]
> **Provenance Integrity Statement:** Historical sales (`unit_sales`), promotions, holidays, oil prices, and store/item metadata are **`OBSERVED`** from Corporación Favorita. Forecast quantiles, SBC classes, and stockout probabilities are **`ESTIMATED`**. Unit purchase costs, holding/spoilage rates, stockout penalties, initial stock on hand, lead times, and procurement budgets are **`SIMULATED`** (seeded deterministically, `seed=42`). No simulated cost reduction should be interpreted as verified savings from an actual retailer.

---

## 1. Executive Summary of Measured Findings

| Research Question | Verified Experimental Answer |
|---|---|
| **RQ1 (Point Accuracy)** | Global `lightgbm_point` outperformed every baseline and ML benchmark overall: **7d Test WAPE `0.2318`** (−12.4% relative vs. `moving_avg_28d` `0.2647`); **14d Test WAPE `0.2162`** (−9.0% vs. `0.2376`). However, at 14d, `random_forest` beat `lightgbm_point` on `Intermittent` (`0.1716` vs. `0.1796`) and `Lumpy` (`0.2733` vs. `0.2875`) SKUs. |
| **RQ2 (Probabilistic Calibration)** | Direct cumulative `lightgbm_quantile` achieved the lowest pinball loss (**`6.1355`** 7d; **`11.5082`** 14d) but under-covered nominal 80% intervals (`PICP-80 = 0.7627` / `0.7306`, raw crossing `13.8%` / `22.0%`). Post-hoc **Split CQR-SBC** restored calibrated coverage to **`0.8109` (7d)** and **`0.7987` (14d)**. Simple `empirical_residual` intervals delivered narrower widths (`40.80` vs. `51.95` at 7d) with solid coverage (`0.8196` / `0.8075`), echoing Spiliotis et al. (2021). |
| **RQ3 (Constrained Probabilistic Policies vs. Baselines)** | Probabilistic policies outperformed heuristic and point-forecast baselines at **every** budget level (`tight_45pct` through `comfortable_110pct`) with **0 budget violations**. At `comfortable_110pct`, `prob_milp` reached **`96.60%` fill rate** and **`1,863,140` operational cost** (**−52.2%** vs. `hist_avg` `3,897,924`; **−35.9%** vs. `point_lgbm` `2,907,989`). |
| **RQ4 (Budget & Parameter Sensitivity)** | Budget tightness dominated service levels (`~50%` fill rate at 45% budget vs. `~96.6%` at 110%). Sensitivity sweeps (`penalty_multiplier_sweep` and `delivery_delay_sweep`) are persisted in `data/processed/sensitivity_results.json` and exposed interactively in `/simulator`. |
| **RQ5 (Accuracy vs. Inventory Cost)** | **Budget-regime dependent!** At tight `65%` budget, WAPE rank matched cost rank (`ma28 > rf > lgbm`, Spearman `ρ = +1.00`, `n=3`). At `85%` and `110%` budgets, **`point_rf` (worse WAPE `0.2460`) outperformed `point_lgbm` (better WAPE `0.2318`) in operational cost AND fill rate** (`2,712,037` / `89.36%` vs. `2,907,989` / `87.90%` at 110%) because L1-loss LightGBM systematically under-forecasted right-skewed demand (`bias = -2.08`). |
| **RQ6 (Feasibility, Explainability & Deployment)** | Exact HiGHS MILP achieved **0% budget / integrality / non-negativity violations** across all tests and backtests, solving an 810-SKU × 10-scenario tight-budget cycle in **`875 ms`** with **`99.999%` budget utilization**, deterministic LP shadow-price explanations (`λ*`), SQLite run logging, FastAPI REST endpoints, Next.js 15 dashboard (6 pages), Docker Compose, and **23/23 passing automated tests**. |

---

## 2. Verified Dataset Audit (Corporación Favorita — `OBSERVED`)

- `train.csv`: **`125,497,040` rows** (4.997 GB), `2013-01-01` → `2017-08-15`, `54` stores, **`4,036` unique items**, `0` null sales, `0` explicit zeros (100% implicit), `0` duplicate `(date, store_nbr, item_nbr)` keys, `7,795` negative returns (`0.0062%`).
- `onpromotion` rollout boundary: last null = **`2014-03-31`**, first non-null = **`2014-04-01`** (`21,657,651` nulls = `17.26%`). Modeling window `2014-04-01` → `2017-08-15` yields **`0.0%` missing promos**.
- `items.csv`: **`4,100` items** (`33` families, `337` classes, `986` perishable = `24.0%`); `test.csv` has `60` cold-start items absent from `train.csv`.
- `holidays_events.csv`: `350` rows; `12` `transferred=True` matched cleanly with `12` `type='Transfer'`.
- **Reproducible Subset (`seed=42`, selected strictly `<= 2016-10-31`):** `5` stores (`[3, 11, 28, 40, 44]`, one per type A–E), `200` items (`50` each Smooth/Erratic/Intermittent/Lumpy; `100` perishable / `100` non-perishable), `810` active pairs, **`998,730` densified rows** (`31.32%` zero days, `37` returns flagged & clipped).
- **Behavioral EDA Highlights:** Naive promo lift = **`2.2×`** (`21.64` vs. `9.84`); weekend peak (`Sun 13.69` vs. `Thu 8.18`); April 16, 2016 Ecuador earthquake caused **`+22.04%`** post-15d demand jump (peaking `14,156` on `2016-04-17`). Right-skew confirmed: mean `10.53` vs. median `3.0` vs. P99 `118.0` vs. max `1,700.0`.

---

## 3. Forecasting & Probabilistic Evaluation Summary (`ESTIMATED`)

### Point Forecasting (Test Set)

| Model | 7d MAE | 7d WAPE | 7d MASE | 7d Bias | 14d WAPE | 14d MASE |
|---|---:|---:|---:|---:|---:|---:|
| `historical_mean` | 32.33 | 0.4460 | 1.4291 | +1.41 | 0.4235 | 1.5522 |
| `seasonal_naive` | 20.07 | 0.2769 | 0.8873 | +0.87 | 0.2439 | 0.8940 |
| `moving_avg_28d` | 19.19 | 0.2647 | 0.8482 | +0.80 | 0.2376 | 0.8708 |
| `ridge_linear` | 18.65 | 0.2573 | 0.8243 | +0.26 | 0.2362 | 0.8658 |
| `random_forest` | 17.83 | 0.2460 | 0.7883 | +1.05 | 0.2248 | 0.8240 |
| **`lightgbm_point`** | **16.80** | **0.2318** | **0.7428** | **−2.08** | **0.2162** | **0.7922** |

### Probabilistic Uncertainty (7d & 14d Test Set, Nominal 80% `[P10, P90]`)

| Horizon | Method | Mean Pinball Loss | PICP-80 | MPIW-80 |
|---|---|---:|---:|---:|
| `7d` | `lightgbm_quantile` (crossing fix from 13.80%) | **6.1355** | 0.7627 | 50.73 |
| `7d` | `empirical_residual` (Spiliotis benchmark) | 7.0906 | 0.8196 | **40.80** |
| `7d` | `cqr_global_80` (`q̂ = 0.5156`) | — | 0.8088 | 51.69 |
| `7d` | **`cqr_sbc_80`** | — | **0.8109** | 51.95 |
| `14d` | `lightgbm_quantile` (crossing fix from 21.96%) | **11.5082** | 0.7306 | 91.23 |
| `14d` | `empirical_residual` | 13.2823 | 0.8075 | **74.02** |
| `14d` | `cqr_global_80` (`q̂ = 1.7926`) | — | 0.7930 | 94.64 |
| `14d` | **`cqr_sbc_80`** | — | **0.7987** | 95.12 |

---

## 4. Inventory Policy Simulation (`OBSERVED` Demand + `SIMULATED` Operations)

137-day chronological replay (`2017-04-01` → `2017-08-15`, `810` SKUs, reference weekly spend = `410,973.47`). **All policies incurred `0` budget violations.**

| Budget Scenario | `hist_avg` Cost (Fill) | `point_lgbm` Cost (Fill) | `prob_unconstrained_rep` Cost (Fill) | `emp_milp` Cost (Fill) | `prob_milp` Cost (Fill) |
|---|---:|---:|---:|---:|---:|
| `tight_45pct` (`184,938`) | 8.51M (48.9%) | 8.34M (50.1%) | 8.34M (49.6%) | 8.35M (51.1%) | **8.33M** (50.0%) |
| `constrained_65pct` (`267,133`) | 5.88M (66.9%) | 5.58M (68.7%) | **5.44M** (69.1%) | 5.51M (69.7%) | 5.46M (69.0%) |
| `moderate_85pct` (`349,327`) | 3.93M (81.7%) | 3.26M (85.3%) | **2.81M** (88.1%) | 2.97M (87.5%) | 2.94M (87.6%) |
| `comfortable_110pct` (`452,071`) | 3.90M (82.0%) | 2.91M (87.9%) | **1.86M** (96.3%) | 2.18M (94.2%) | 1.86M (**96.6%**) |

### Critical Honest Ablation Finding
At `65%` and `85%` budgets, `prob_unconstrained_rep` slightly edged `prob_milp` in total operational cost because our **myopic single-cycle** MILP (`alpha=0`) under-utilized ~5% of budget at `moderate_85pct` (`95.0%` vs. `100.0%`), failing to value carryover inventory across future cycles. This empirically reinforces Huber et al. (2019) (*calibrated demand uncertainty drives the majority of gains*) and highlights **multi-period stochastic programming** as the most promising future research extension.

---

## 5. Limitations & Future Work

1. **Right-censored historical demand:** Favorita logs observed sales rather than unconstrained demand during historical stockouts.
2. **Simulated operational economics:** Unit costs, penalties, lead times, and stock-on-hand are synthetic (explicitly labeled across UI/API/docs).
3. **Single-cycle MILP horizon:** Extending the optimizer to rolling multi-period stochastic programming or decision-focused learning (`SPO+`) is a natural next research step.
4. **Full-catalog scaling:** Current MVP uses 5 stores × 200 items (`810` pairs); architecture is Parquet/DuckDB-ready to scale to all 54 stores.

---

## 6. Reproducibility & System Verification

- Automated tests: **`23/23` passed** (`tests/test_config.py`, `test_data_etl.py`, `test_features_and_baselines.py`, `test_point_models.py`, `test_probabilistic.py`, `test_optimization_and_sim.py`, `test_api.py`).
- Full-stack build: **`next build` compiled cleanly (0 errors)** across all 6 pages; FastAPI + SQLite run log + Docker Compose configured.
