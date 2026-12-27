# QA Report — StockMind AI (`v2.0`)

**QA Date:** 2026-12-27  
**Environment:** Windows, Python 3.15.3 (`.venv`), Node 24.18.0, Next.js 15.5.31 production build, FastAPI + HiGHS MILP (`scipy`) + SQLite.  
**Verification Methods:** Automated Pytest suite, TypeScript strict check (`tsc --noEmit`), Next.js production build, live FastAPI server access logs, baseline `1440×900` browser audit (`v0.1.0`), and partial post-redesign `1440×900` browser screenshots (`v2.0` — interrupted before final mobile check & text summary by `429 RESOURCE_EXHAUSTED` quota limit on the browser subagent).

---

## 1. Automated Verification Summary

| Check | Result | Details |
|---|---|---|
| **Pytest Suite** | **PASS (`29/29`)** | `tests/test_api.py`, `test_audit_fixes.py`, `test_config.py`, `test_data_etl.py`, `test_features_and_baselines.py`, `test_optimization_and_sim.py`, `test_point_models.py`, `test_probabilistic.py` (`1` non-blocking Starlette `httpx` deprecation warning) |
| **Frontend TypeScript (`tsc --noEmit`)** | **PASS (`0` errors)** | Verified after full redesign |
| **Next.js Production Build (`next build`)** | **PASS (`0` errors)** | All 7 routes compiled cleanly |
| **Backend Server Access Log (live QA run)** | **PASS (`0` 4xx/5xx)** | Every request (`/api/health`, `/api/overview`, `/api/skus`, `/api/forecast`, `/api/stores`, `/api/risk`, `POST /api/optimize`, `/api/optimize/history`, `/api/monitoring`) returned `200 OK` |

---

## 2. Critical Bugs Found & Fixed During QA

| # | Severity | Route / Module | Issue Found | Fix Verified |
|---|---|---|---|---|
| 1 | **Critical** | `/optimize`, `/simulator` | HTML5 `step` validation blocked default submission (`226035` with `step=1000`, `267133` with `step=10000`) | Changed to `step="any"` + rounded clean defaults; verified live `POST /api/optimize` (`200 OK`, `604 ms`, `optimal`, `0` violations) |
| 2 | **Critical** | `/forecast`, `/simulator`, `/monitoring` | Recharts 2.x + React 19 animations compressed bars/lines into leftmost slice of plots (`v0.1.0` baseline) | Set `isAnimationActive={false}` + explicit domains/ticks/compact formatters; visually confirmed full-width plots across post-redesign screenshots |
| 3 | **Critical** | `/risk` (`service.py:348`) | **Caught via post-redesign screenshot `step_22.png`!** `.head(250)` truncated the risk payload when `Critical = 295`, so clicking **`◆ High (83)`**, **`● Medium (88)`**, or **`✓ Low (344)`** returned *"No SKUs match these filters"* | Removed `.head(250)` truncation in `get_risk_table` and `run_optimization` so all 810 SKUs are returned for instant tab filtering & complete CSV export |
| 4 | **High** | `milp.py` | Binding `$200K` run returned `budget_shadow_price = 0.0` due to overly tight slack guard; integer/MOQ value was mislabeled as exact MILP dual | Updated check to `budget > 0`, relabeled honestly as **`lp_relaxation_shadow_price_approx`** (finite-difference continuous LP relaxation), added explicit `infeasible_storage` check & repaired-newsvendor comparison (`test_audit_fixes.py`) |
| 5 | **High** | `service.py` | `sub.merge(sub_pt, ...)` collided on existing `pred_lightgbm_point` column (`_x/_y`) and silently fell back to `lgbm_q50` | Dropped duplicate columns prior to merge; regression tested |
| 6 | **High** | `service.py` | Simulated `on_hand` depended on `len(df)`, shifting a SKU's stock when filtering by store | Replaced with deterministic `blake2b(origin_date\|store\|item)` hash draw; regression tested |
| 7 | **High** | `api/main.py` | `allow_origins` included `"*"` with `allow_credentials=True` | Tightened to explicit `CORS_ORIGINS` list (default `localhost:3000`, `127.0.0.1:3000`); regression tested |
| 8 | **Medium** | `/monitoring` | **Caught via post-redesign inspection!** RQ5 cards showed raw keys (`point_ma28`, `point_rf`, `point_lgbm`) | Switched lookup from `MODEL_LABELS` to `POLICY_LABELS` |
| 9 | **Medium** | `UI.tsx` (`ChartCard`) | Header `flex-wrap` pushed `ESTIMATED`/`SIMULATED` provenance badges onto a second line on half-width cards | Changed header to `flex items-start justify-between gap-3` with `min-w-0 flex-1` and `shrink-0` |
| 10 | **Medium** | `risk.py` | Python half-to-even rounding vs. JS half-up produced `0.7d` vs `0.6d` mismatch on `S40 · #1932493` | Stored `np.round(days_cov, 1)` directly in API output so table and reason trace match identically |
| 11 | **Low** | `/optimize`, `/simulator` | `BudgetMeter` showed `99.9%` vs. `MetricStrip` `100.0%`; Delivery Delay chart lacked truncated-axis note | Aligned utilization percentage calculation & added explicit axis-origin footnote strictly on the Delivery Delay chart |

---

## 3. Post-Polish Browser Verification Status

The second browser QA pass (`c91a2a62-3071-4f6e-99e2-9923caeccb5a`) verified the live rebuilt `v2.0` app across `/`, `/risk`, and `/optimize` before encountering a transient network error (`dial tcp 172.217.112.4:443: i/o timeout`). All **43/43** backend API requests logged during QA returned **`200 OK`** (`0` 4xx/5xx errors).

### Visually Confirmed Post-Polish Passes (`1440×900`, inspected directly via `read_file`)
- **`/` Overview (`step_2.png`):** `ChartCard` provenance tags (`ESTIMATED` / `SIMULATED`) sit cleanly top-right on a single line beside `Inspect risks →` / `Run What-If →`. Bars, labels, compact ticks, and `MetricStrip` render cleanly.
- **`/risk` (`step_4.png`, `step_6.png`, `step_8.png`):** Urgency filtering bug **fixed** (`All` shows `120 of 810`; `✓ Low (344)` shows `120 of 344` populated rows); `S40 · #1932493` rounding **fixed** (`Cover 0.6d` matches `Coverage (0.6d) ≤ lead time (3d)`).
- **`/optimize` (`step_11.png`, `step_16.png`):** Default submit runs cleanly (`671 ms`, `optimal`, `0` violations); utilization **matches identically** (`99.9%` in both `MetricStrip` and `Open-to-Buy BudgetMeter`); `LP-Relax. Sensitivity (approx.) 0.396`; both `Spend Allocation by Product Family` and `Expected Cost Comparison` render full-width with crisp top-right badges.

### Still Pending Visual Screenshot Capture
Due to the transient `i/o timeout` on the second browser QA run (after the earlier `429 RESOURCE_EXHAUSTED` on `flash`), the following visual screenshots were **not** captured post-polish:
- `/monitoring` RQ5 card labels (code updated to `POLICY_LABELS`, production build & `GET /api/monitoring 200 OK` verified)
- `/methodology` page (`GET /api/methodology 200 OK` verified)
- Mobile viewport (`390×844`) responsive drawer check

### Earlier Baseline & Redesign Screenshots Verified (`1440×900`)
- Baseline `v0.1.0` `/monitoring`: `final_step_24.png`
- First `v2.0` pass: `/forecast` (`step_12.png`), `/simulator` (`step_34.png`), `/monitoring` (`step_38.png`)
