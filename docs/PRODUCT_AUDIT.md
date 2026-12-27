# Independent Product Audit — StockMind AI (Baseline `v0.1.0`)

**Audit Date:** 2026-12-27  
**Baseline Commit:** `984d78d` (`chore: checkpoint baseline MVP before product audit and redesign`)  
**Evidence Sources:** Full codebase inspection (`src/stockmind/**`, `frontend/src/**`, `docs/**`), automated test execution (`23/23` pytest passed), live API probes (`http://127.0.0.1:8000`), and live browser audit at `1440×900` across all 6 routes (`http://localhost:3000`).

---

## 1. Weighted Baseline Scorecard

| Category | Weight | Score (/10) | Weighted | Key Evidence |
|---|---:|---:|---:|---|
| **ML, Data & Research Rigor** | 20% | 7.8 | 1.56 | Real 125.5M Favorita audit, purged splits, CQR-SBC calibration, honest ablation; **penalties:** `n=3` RQ5 over-prominence, raw vs CQR-SBC mismatch in MILP, LP-relaxation shadow price mislabeled as exact dual |
| **Software Engineering & Architecture** | 15% | 7.5 | 1.13 | Clean modular FastAPI/Python/Pytest structure (`23/23` passing); **penalties:** CORS `"*"` + `credentials=True`, duplicate merge column bug (`pred_lightgbm_point_x/_y`), filter-dependent simulated `on_hand`, shadow price `0.0` skip bug, no CI workflow |
| **Visual Design Craft** | 15% | 4.2 | 0.63 | Generic dark `#090d16` AI SaaS look, sky-to-blue gradient CTAs, glowing shadows, repetitive neon-topped KPI cards, uppercase `λ*` → `Λ*` bug |
| **UI / UX & Information Architecture** | 15% | 4.8 | 0.72 | Clear 6-route nav intent; **penalties:** non-responsive `w-64` sidebar, 810-item unsearchable `<select>`, no SKU drill-down drawer, no CSV export, unformatted million ticks, truncated tables without disclosure |
| **Functional Completeness & Reliability** | 15% | 5.6 | 0.84 | Live HiGHS MILP & SQLite run log work (`0` violations); **critical live bugs:** HTML5 `step` validation blocks default Submit on `/optimize` (`226035`, `step=1000`) & `/simulator` (`267133`, `step=10000`), Recharts 2.x/React 19 chart clipping across `/forecast`, `/simulator`, `/monitoring`, silent `storage_capacity` clamping |
| **Portfolio & Recruiter Readiness** | 10% | 5.8 | 0.58 | Strong technical story underneath, weak first visual impression, lacks About/Methodology page, lacks per-SKU explainability (TreeSHAP), lacks before/after visual polish |
| **Deployment & Reproducibility** | 10% | 7.4 | 0.74 | `configs/default.yaml`, Dockerfiles, `docker-compose.yml`, clean `.gitignore`, local venv; **penalties:** no GitHub Actions CI, no saved static evaluation charts |
| **Total Weighted Score** | **100%** | — | **6.20 / 10** | Solid research/backend foundation held back by severe chart/form UX bugs, subtle API bugs, and generic AI visual design |

---

## 2. Prioritized Defect Log (All Verified)

### Critical / High Priority (Must Fix)
1. **[LIVE UI BUG — `/optimize`, `/simulator`]** HTML5 `step` validation blocks default submit (`226035` with `step=1000`; `267133` with `step=10000`).
2. **[LIVE CHART BUG — `/forecast`, `/simulator`, `/monitoring`]** Recharts 2.15.4 default animations/sizing on React 19 compress bars & lines into the leftmost fraction of plots (confirmed in live browser audit at `1440×900`, e.g., `final_step_24.png`).
3. **[BACKEND BUG — `milp.py:322`]** `total_spend >= budget - max(c.min(), 1.0)` returned `budget_shadow_price = 0.0` for binding `$200,000` run (`spend = $199,997.11`, `util = 100%`).
4. **[EPISTEMIC BUG — `milp.py`, `problem_spec.md`, UI]** `budget_shadow_price` is a finite-difference **LP-relaxation** approximation, NOT an exact MILP dual variable. Must be honestly relabeled everywhere.
5. **[SILENT DATA BUG — `service.py:372`]** `sub.merge(sub_pt, ...)` collided with existing `pred_lightgbm_point` column in `prob_7d`, producing `_x`/`_y` suffixes and silently falling back to `lgbm_q50`!
6. **[REPRODUCIBILITY BUG — `service.py:218`]** Simulated `on_hand`/`on_order` drew from `rng.uniform(..., len(df))`, causing the same SKU to receive *different* stock when filtering by store vs. viewing all stores!
7. **[SECURITY — `api/main.py:25`]** `allow_origins` contains `"*"` alongside `allow_credentials=True` (invalid/insecure CORS pattern).
8. **[LOGIC — `milp.py:207`]** `storage_capacity < sum(v * IP)` silently clamped remaining capacity to `0.0` instead of returning an explicit infeasibility status.

### Medium Priority (High UX / Portfolio Impact)
9. **[ALARM FATIGUE — `service.py:219`]** 525/810 SKUs (64.8%) flagged `Critical` because simulated stock spanned `0.22–1.01×` of 7d demand. Re-center simulated operating cycle (`0.25–2.15×`).
10. **[RESPONSIVENESS — `AppShell.tsx`]** Fixed `w-64` sidebar breaks mobile (`390px`) and tablet layouts.
11. **[TYPOGRAPHY — `UI.tsx`, `optimize/page.tsx`]** CSS `uppercase` transforms Greek `λ*` into `Λ*`; `USER INPUT` badge wraps onto 2 lines; numeric columns lack consistent `tabular-nums` alignment; raw ticks show `1500000`..`6000000` instead of `1.5M`..`6.0M`.
12. **[EXPLAINABILITY — `/forecast`]** Only global gain importance shown; add native LightGBM **TreeSHAP (`pred_contrib=True`)** per-SKU forecast driver breakdown.
13. **[ROUNDING — `risk.py`]** Minor mismatch (`1.2d` table cell vs. `1.1d` explanation text).
14. **[STATISTICAL HONESTY — RQ5]** Clearly qualify `n=3` Spearman `ρ=1.0` (`p=0.0`) as illustrative only, emphasizing the budget-regime reversal (`point_rf` beating `point_lgbm` at 85% & 110%).
15. **[CI / ENGINEERING]** Add `.github/workflows/ci.yml` running backend `pytest` + frontend `tsc --noEmit` + `npm run build`.
16. **[TRANSPARENCY]** Explain `810` active pairs out of `5 × 200 = 1,000` (190 pairs inactive/unstocked during pre-cutoff selection), add SKU search & CSV export on Risk/Optimizer tables, add About/Methodology view.

---

## 3. Baseline Evidence References
- Live screenshot (captured by Baseline UI Auditor subagent): `C:/Users/LOQ/.gemini/antigravity/brain/142d4a95-fa1d-4828-a8f3-92dc31302eba/browser_evidence/cbd6bcd3-5f0b-4252-ab20-e927c0d5527c/final_step_24.png`
- Verified tests: `23 passed, 1 warning in 3.78s`
- Live HTTP check: all 6 routes returned `200`, `0` console errors, `0` failed network requests.
