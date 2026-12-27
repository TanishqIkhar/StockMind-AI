# Research Methodology & Limitations — StockMind AI

This document maintains strict epistemic transparency across StockMind AI's data, modeling, optimization, and empirical claims.

---

## 1. Four-Tier Data Provenance Contract

| Tier | Definition | Examples in StockMind AI |
|---|---|---|
| **`OBSERVED`** | Directly recorded in the public Corporación Favorita Kaggle dataset (`125.5M` train rows) | `unit_sales` (returns flagged/clipped), `onpromotion`, `holidays_events`, `oil`, store/item metadata |
| **`ESTIMATED`** | Statistical or ML outputs derived strictly from past observations (`≤ origin_date`) | SBC classification, LightGBM point & quantile forecasts, CQR-SBC calibrated bands, TreeSHAP contributions, stockout probabilities, LP-relaxation shadow price approx. |
| **`USER_INPUT`** | Parameters selected interactively by the user | Procurement budget `B`, horizon (`7d`/`14d`), penalty multiplier, holding rate, MOQ/storage toggles, demand/delay shock settings |
| **`SIMULATED`** | Synthetic operational quantities unavailable in Favorita | Unit costs (`unit_cost`), daily holding/spoilage rates, stockout penalty costs, lead times (`1d` perishable / `3d` non-perishable), warehouse volumes, MOQs, initial/snapshot on-hand stock |

> **Important:** No simulated operational cost comparison in this repository or dashboard may be presented as verified financial savings achieved at an actual retailer.

---

## 2. Specific Technical & Scientific Limitations

1. **Right-Censored Historical Demand (Sales ≠ Unconstrained Demand)**  
   Favorita records *completed sales*, not lost demand during historical stockouts. Zero-sales days may reflect true zero demand or unobserved out-of-stock events.

2. **LP-Relaxation Sensitivity vs. Exact MILP Dual Variable**  
   Integer programs (`q_i ∈ ℤ≥0`, optional binary MOQ `z_i ∈ {0,1}`) do **not** possess exact dual variables. The reported `lp_relaxation_shadow_price_approx` (alias kept backwards-compatible as `budget_shadow_price` in API payloads) is computed via **finite-difference perturbation of the continuous LP relaxation** around budget `B` (`δ = max(1.0, 0.01 * B)`). It is an *approximate* marginal cost-reduction indicator — not an exact discrete MILP marginal value, especially when MOQ binaries are active.

3. **Simulated On-Hand Stock Snapshot in Live API**  
   For interactive `/risk` and `/optimize` views, SKU `on_hand` and `on_order` values are deterministically simulated relative to training mean daily demand and `origin_date` (hashed per `(origin_date, store_nbr, item_nbr)` so filtering by store never alters a SKU's stock). They do **not** represent live ERP inventory.

4. **Statistical Power of RQ5 Correlation (`n = 3`)**  
   The precomputed RQ5 accuracy-vs-cost comparison correlates 7-day test WAPE against simulated operational cost across only **3 point-forecast models** (`moving_avg_28d`, `random_forest`, `lightgbm_point`). A Spearman rank correlation of `ρ = 1.0` (`p = 0.0`) at `n = 3` is **purely illustrative and statistically underpowered** — it must NOT be treated as strong causal or generalizable evidence. To compensate, StockMind AI explicitly reports **cross-budget regime reversals** (where `point_rf`, despite worse WAPE `0.2460`, beat `point_lgbm` `0.2318` on cost and fill rate at 85% and 110% budgets due to L1 median under-bias) and **per-SBC stratification**.

5. **Quantile Calibration vs. Optimization Scenario Input**  
   - On `/forecast` and `/monitoring`, both raw `lightgbm_quantile` intervals and post-hoc **Split CQR-SBC** calibrated `[P10, P90]` intervals are shown (`PICP-80` restored from `0.7627` → `0.8109` at 7d, `0.7306` → `0.7987` at 14d).
   - Inside the default MILP optimizer and backtest, 5-quantile piecewise linear interpolation (`lgbm_q10..q90`) or empirical residuals (`emp_q10..q90`) generate demand scenarios. Optional CQR-calibrated interval tails can be inspected explicitly; full distributional conformalization across all 5 interior quantiles remains future work.

6. **Myopic Single-Cycle MILP Horizon (`α = 0`)**  
   The optimizer minimizes expected holding + stockout cost over a single protection cycle with procurement cost weight `α = 0`. In the 137-day chronological backtest at 65% and 85% budgets, this caused slight budget under-utilization (`~95.0%` at `moderate_85pct`), allowing the independent newsvendor + repair ablation (`prob_unconstrained_rep`, `100%` utilization) to slightly edge `prob_milp` on total cost. Multi-period stochastic programming is identified as the primary mathematical extension.

7. **Discrete Zero Point-Mass in Intermittent SKUs**  
   For intermittent/lumpy retail items, `P10 = 0` frequently hits the zero boundary, producing apparent empirical CDF distortion (`P(y ≤ q_10) = 0.215` vs. nominal `0.10` at 7d). Standard split CQR helps overall coverage without modeling discrete hurdle/zero-inflated distributions directly.

8. **Literature Review Evidence Basis**  
   As recorded in [`literature_review.md`](file:///d:/StockMindAI/docs/literature_review.md), five core paywalled papers (Huber et al. 2019; Punia et al. 2020; Spiliotis et al. 2021; Makridakis et al. 2022; Theodorou et al. 2025) were reviewed from **abstracts, RePEc entries, and bibliographic summaries only**. Numerical results from those papers are never fabricated or quoted without full-text verification.

9. **Subset Scale vs. Full Catalog**  
   The reproducible modeling panel covers 5 stores (one per store type A–E) × 200 SBC-stratified items (`810` active pairs, `998,730` densified rows) out of the 54-store, 4,036-item full Favorita dataset. Architecture uses DuckDB/Parquet so scaling is primarily compute/RAM-bounded.

10. **Deployment & Security Scope**  
    The application is configured for **local / private Docker Compose** portfolio evaluation (explicit localhost CORS origins, Pydantic validation, no authentication layer). Production enterprise deployment would require SSO/RBAC, rate limiting, HTTPS termination, secrets management, and real ERP data ingestion.
