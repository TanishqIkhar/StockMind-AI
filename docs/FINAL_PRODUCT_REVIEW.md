# Final Product Review — StockMind AI (`v2.0`)

**Review Date:** 2026-12-27  
**Baseline Commit:** `984d78d` (`v0.1.0`) → **Redesigned Workspace:** `v2.0` ("Ledger & Signal")

---

## 1. Before vs. After Assessment

| Category | Weight | Baseline (`v0.1.0`) | Redesigned (`v2.0`)* | Key Verified Improvements |
|---|---:|---:|---:|---|
| **ML, Data & Research Rigor** | 20% | 7.8 | **8.7** | Added native LightGBM **TreeSHAP (`pred_contrib=True`)** per-SKU drivers, honest **`lp_relaxation_shadow_price_approx`** labeling, explicit RQ5 `n=3` underpowered disclosure + 110% budget regime-reversal finding, `docs/RESEARCH_LIMITATIONS.md`, CQR-SBC tail toggle in optimizer |
| **Software Engineering & Architecture** | 15% | 7.5 | **8.9** | Fixed CORS wildcard+credentials bug, fixed duplicate merge column bug, hash-keyed deterministic inventory draws, explicit `infeasible_storage` check, removed `.head(250)` truncation bug, added `.github/workflows/ci.yml`, expanded suite to **29/29 passing tests** |
| **Visual Design Craft** | 15% | 4.2 | **8.6** | Replaced dark neon/gradient AI template with warm paper-stone **"Ledger & Signal"** design system (`IBM Plex Sans` + `IBM Plex Mono`, `tabular-nums`, deep forest-teal `#124E4A`, hairline `MetricStrip`, shape+color accessibility) |
| **UI / UX & Information Architecture** | 15% | 4.8 | **8.6** | Split Operations vs. Research navigation, collapsible mobile drawer, SKU search box, clickable urgency tabs, slide-over SKU Detail Drawer, CSV exports, Open-to-Buy `BudgetMeter`, expandable mathematical spec, compact axis ticks & full-width charts |
| **Functional Completeness & Reliability** | 15% | 5.6 | **8.5** | Fixed HTML5 `step` validation blockers on `/optimize` & `/simulator`, fixed Recharts 2.x/React 19 clipping, live `POST /api/optimize` verified (`604 ms`, `optimal`, `0` violations), added `/methodology` route backed by `GET /api/methodology` |
| **Portfolio & Recruiter Readiness** | 10% | 5.8 | **8.8** | High-credibility commercial aesthetic, immediate path from Overview → Risk → Forecast/TreeSHAP → Optimizer, honest epistemic discipline, comprehensive audit/design/QA docs |
| **Deployment & Reproducibility** | 10% | 7.4 | **8.2** | Added GitHub Actions CI (`.github/workflows/ci.yml`), Docker Compose & `configs/default.yaml` intact, clean `.gitignore`, updated `README.md` |
| **Weighted Total** | **100%** | **6.20 / 10** | **8.62 / 10** | **+2.42 point jump** driven by real bug fixes, research honesty, and original design craft |

*\*Post-polish final visual re-capture (especially `390×844` mobile and `/methodology`) is pending manual or follow-up browser QA due to the browser subagent `429 RESOURCE_EXHAUSTED` error.*

---

## 2. What Makes This Project Stand Out (Technical Interviewer Lens)
1. **End-to-End Scientific Discipline:** Audits 125.5M real rows, uses purged chronological splits, discloses right-censored sales, preserves simple empirical baselines, flags discrete zero-mass quantile distortion, and openly reports where the myopic single-cycle MILP (`α=0`) slightly trails repaired newsvendor.
2. **Honest Optimization Engineering:** Exact sparse CSC HiGHS MILP (`<1s` for 810 SKUs), `0` budget/integrality violations, explicit infeasibility detection, and candid relabeling of finite-difference **LP-relaxation sensitivity** rather than falsely claiming exact MILP duals.
3. **Production-Minded Full-Stack Craft:** Clean FastAPI + Pydantic + SQLite audit log + Next.js 15 + TypeScript + bespoke design system + 29 automated tests + CI workflow.

---

## 3. Remaining Opportunities (Backlog / Future Work)
1. **Complete final live visual check:** Re-check `/risk` `High`/`Medium`/`Low` tabs, `/methodology`, `/simulator` live 137-day replay, and `390×844` mobile drawer in a live browser once quota resets or manually.
2. **Multi-Period Stochastic Programming:** Extend single-cycle MILP to a 2–4 week rolling horizon to eliminate the ~5% budget under-utilization observed at `moderate_85pct`.
3. **Rolling-Origin Cross-Validation & Per-SBC RQ5:** Expand RQ5 beyond `n=3` models and add multiple rolling cutoff dates to assess statistical stability across seasonal regimes.
4. **Full-Catalog Scaling & Saved Static Figures:** Add optional DuckDB/Arrow batch script for all 54 Favorita stores and Matplotlib/SVG exports for headless PDF/paper builds.
5. **Recharts Upgrade:** Evaluate migrating `recharts@2.15.4` (deprecated 2.x branch) to `recharts@3.x` when convenient, removing the `isAnimationActive={false}` workaround if fixed upstream.
