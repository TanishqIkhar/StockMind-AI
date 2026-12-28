"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Download } from "lucide-react";
import { api, downloadCsv, fmtCompact, fmtNum, fmtPct } from "@/lib/api";
import { ErrorState, LoadingState, PageHeader } from "@/components/UI";

export default function OptimizePage() {
  const [stores, setStores] = useState<any[]>([]);
  const [refBudget, setRefBudget] = useState<number>(411000);
  const [budget, setBudget] = useState<number>(105000);
  const [storeNbr, setStoreNbr] = useState<string>("");
  const [horizon, setHorizon] = useState<number>(7);
  const [penaltyMult, setPenaltyMult] = useState<number>(2.0);
  const [holdingRate, setHoldingRate] = useState<number>(0.25);
  const [leadOffset, setLeadOffset] = useState<number>(0);
  const [enforceMoq, setEnforceMoq] = useState<boolean>(false);
  const [useEmpirical, setUseEmpirical] = useState<boolean>(false);
  const [useCqrTails, setUseCqrTails] = useState<boolean>(false);
  const [storageCap, setStorageCap] = useState<string>("");
  const [showTechPolicy, setShowTechPolicy] = useState<boolean>(false);
  const [orderedOnly, setOrderedOnly] = useState<boolean>(false);
  const [skuSearch, setSkuSearch] = useState<string>("");
  const [running, setRunning] = useState<boolean>(false);
  const [result, setResult] = useState<any>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);

  async function executeSolve(budgetValue: number, persistRun: boolean) {
    if (!Number.isFinite(budgetValue) || budgetValue <= 0) {
      setError("Procurement budget must be a positive number.");
      return;
    }
    setRunning(true);
    setError(null);
    try {
      const payload: any = {
        budget: budgetValue,
        horizon_days: horizon,
        store_nbr: storeNbr ? Number(storeNbr) : null,
        stockout_penalty_multiplier: Number(penaltyMult),
        annual_holding_rate: Number(holdingRate),
        lead_time_offset_days: Number(leadOffset),
        integer_orders: true,
        enforce_moq: enforceMoq,
        use_empirical_quantiles: useEmpirical,
        use_cqr_calibrated_tails: useCqrTails,
        num_scenarios: 15,
        persist: persistRun,
      };
      if (storageCap.trim() !== "") {
        const capVal = Number(storageCap);
        if (Number.isFinite(capVal) && capVal > 0) payload.storage_capacity = capVal;
      }
      const res = await api.optimize(payload);
      setResult(res);
      if (persistRun) {
        api.optimizeHistory().then((h) => setHistory(h.runs || [])).catch(() => {});
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setRunning(false);
    }
  }

  useEffect(() => {
    let active = true;
    api
      .stores()
      .then((r) => {
        if (!active) return;
        setStores(r.stores || []);
        const ref = Math.round(r.reference_weekly_budget || 411000);
        setRefBudget(ref);
        const initialBudget = Math.round((ref * 0.25) / 5000) * 5000;
        setBudget(initialBudget);
        executeSolve(initialBudget, false);
      })
      .catch(() => {
        if (active) executeSolve(105000, false);
      });
    api.optimizeHistory().then((h) => setHistory(h.runs || [])).catch(() => {});
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function runSolve(e?: React.FormEvent) {
    if (e) e.preventDefault();
    executeSolve(Number(budget), true);
  }

  const filteredRecs = useMemo(() => {
    const rows = result?.recommendations || [];
    const q = skuSearch.trim().toLowerCase();
    return rows.filter((r: any) => {
      if (orderedOnly && !(r.order_qty > 0)) return false;
      if (!q) return true;
      return (
        `${r.store_nbr}`.includes(q) ||
        `${r.item_nbr}`.includes(q) ||
        String(r.family).toLowerCase().includes(q)
      );
    });
  }, [result, orderedOnly, skuSearch]);

  const exportPlan = () => {
    if (!result) return;
    downloadCsv(`stockmind_order_plan_${result.run_id ? `run_${result.run_id}` : "preview"}.csv`, filteredRecs, [
      { key: "priority_rank", label: "priority_rank" },
      { key: "store_nbr", label: "store_nbr" },
      { key: "item_nbr", label: "item_nbr" },
      { key: "family", label: "family" },
      { key: "inventory_position", label: "inventory_position" },
      { key: "order_qty", label: "order_qty" },
      { key: "unconstrained_order_qty", label: "unconstrained_order_qty" },
      { key: "spend", label: "spend" },
      { key: "expected_cost_saved", label: "expected_cost_saved" },
      { key: "marginal_roi_per_spend", label: "roi_per_spend" },
      { key: "decision_explanation", label: "decision_reason" },
    ]);
  };

  const maxPolicyCost = result?.policy_comparison?.length
    ? Math.max(...result.policy_comparison.map((p: any) => Number(p.expected_cost) || 1))
    : 1;
  const plainLabels: Record<string, string> = {
    H0: "Past-average rule",
    P1: "Average forecast rule",
    NV: "Single-item forecast",
    MILP: "StockMind optimized plan",
  };
  const topFamilies = (result?.allocation_by_family || []).slice(0, 6);
  const maxFamSpend = topFamilies.length
    ? Math.max(...topFamilies.map((f: any) => Number(f.spend) || 1))
    : 1;
  const pctCovered = refBudget > 0 ? Math.min(100, Math.round((Number(budget) / refBudget) * 100)) : 0;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Purchase Optimization"
        title="Purchase optimization"
        subtitle="Allocate one shared procurement budget across all SKUs to minimize expected holding and stockout costs."
      />

      {/* Two-column layout matching reference screenshot 5 */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[310px_minmax(0,1fr)] lg:items-start">
        {/* Left parameter sidebar cards */}
        <form onSubmit={runSolve} className="space-y-4">
          <div className="surface p-5">
            <label
              htmlFor="opt-budget"
              className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]"
            >
              Weekly procurement budget
            </label>
            <input
              id="opt-budget"
              type="number"
              min={1}
              step="any"
              className="field-input tabular-nums mt-2 w-full font-mono text-[14px] font-medium"
              value={budget}
              onChange={(e) => setBudget(Number(e.target.value))}
            />
            <input
              aria-label="Procurement budget slider"
              type="range"
              min={10000}
              max={Math.max(450000, refBudget)}
              step={5000}
              value={Math.min(Math.max(10000, Number(budget) || 10000), Math.max(450000, refBudget))}
              onChange={(e) => setBudget(Number(e.target.value))}
              className="range-teal mt-3 w-full"
            />
            <p className="mt-2 text-[12px] leading-relaxed text-[var(--text-muted)]">
              Reference weekly mean spend is{" "}
              <span className="font-mono text-[var(--text-primary)]">{fmtNum(refBudget, 0)}</span>. Your cap covers{" "}
              <strong className="font-medium text-[var(--text-primary)]">{pctCovered}%</strong> of it.
            </p>
          </div>

          <div className="surface space-y-4 p-5">
            <div>
              <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
                <label htmlFor="opt-lead">Extra lead time</label>
                <span className="font-mono text-[13px] font-semibold normal-case text-[var(--text-primary)]">
                  +{leadOffset} days
                </span>
              </div>
              <input
                id="opt-lead"
                type="range"
                min={0}
                max={7}
                step={1}
                value={leadOffset}
                onChange={(e) => setLeadOffset(Number(e.target.value))}
                className="range-teal mt-2 w-full"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
                <label htmlFor="opt-penalty">Stockout penalty</label>
                <span className="font-mono text-[13px] font-semibold normal-case text-[var(--text-primary)]">
                  {penaltyMult}× unit cost
                </span>
              </div>
              <input
                id="opt-penalty"
                type="range"
                min={0.5}
                max={6.0}
                step={0.5}
                value={penaltyMult}
                onChange={(e) => setPenaltyMult(Number(e.target.value))}
                className="range-teal mt-2 w-full"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
                <label htmlFor="opt-holding">Annual holding rate</label>
                <span className="font-mono text-[13px] font-semibold normal-case text-[var(--text-primary)]">
                  {(holdingRate * 100).toFixed(0)}%
                </span>
              </div>
              <input
                id="opt-holding"
                type="range"
                min={0.05}
                max={0.6}
                step={0.05}
                value={holdingRate}
                onChange={(e) => setHoldingRate(Number(e.target.value))}
                className="range-teal mt-2 w-full"
              />
            </div>

            <div className="grid grid-cols-2 gap-3 border-t border-[var(--border-hairline)] pt-3">
              <div>
                <label htmlFor="opt-store" className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
                  Store
                </label>
                <select
                  id="opt-store"
                  className="field-input w-full text-[12px]"
                  value={storeNbr}
                  onChange={(e) => setStoreNbr(e.target.value)}
                >
                  <option value="">All 5 (810)</option>
                  {stores.map((st) => (
                    <option key={st.store_nbr} value={st.store_nbr}>
                      S{st.store_nbr} ({st.city})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="opt-horizon" className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
                  Horizon
                </label>
                <select
                  id="opt-horizon"
                  className="field-input w-full text-[12px]"
                  value={horizon}
                  onChange={(e) => setHorizon(Number(e.target.value))}
                >
                  <option value={7}>7 days</option>
                  <option value={14}>14 days</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="opt-storage" className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
                Storage cap (optional vol.)
              </label>
              <input
                id="opt-storage"
                type="number"
                step="any"
                placeholder="Unconstrained"
                className="field-input tabular-nums w-full font-mono text-[12px]"
                value={storageCap}
                onChange={(e) => setStorageCap(e.target.value)}
              />
            </div>

            <div className="space-y-1.5 border-t border-[var(--border-hairline)] pt-3 text-[12px] text-[var(--text-secondary)]">
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={enforceMoq}
                  onChange={(e) => setEnforceMoq(e.target.checked)}
                  className="accent-[var(--accent-primary)]"
                />
                Enforce MOQ binaries
              </label>
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={useEmpirical}
                  onChange={(e) => setUseEmpirical(e.target.checked)}
                  className="accent-[var(--accent-primary)]"
                />
                Empirical residual quantiles
              </label>
              <label className={`flex cursor-pointer items-center gap-2 ${useEmpirical ? "opacity-40" : ""}`}>
                <input
                  type="checkbox"
                  disabled={useEmpirical}
                  checked={useCqrTails && !useEmpirical}
                  onChange={(e) => setUseCqrTails(e.target.checked)}
                  className="accent-[var(--accent-primary)]"
                />
                Apply CQR-SBC tail bounds
              </label>
            </div>

            <button type="submit" disabled={running} className="btn-primary w-full">
              {running ? "Solving HiGHS MILP…" : "Run exact optimization"}
            </button>
          </div>
        </form>

        {/* Right results column */}
        <div className="space-y-5 min-w-0">
          {error ? <ErrorState message={error} /> : null}

          {result ? (
            <>
              {!result.feasible ? (
                <div
                  role="alert"
                  className="rounded-xl border border-[var(--critical-bd)] bg-[var(--critical-bg)] p-4 text-[13px] text-[var(--critical-fg)]"
                >
                  <strong>Infeasible configuration:</strong> {result.status}
                </div>
              ) : null}

              {/* 4 clean white KPI cards matching screenshot 5 */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <div className="surface p-5">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
                    Planned spend
                  </p>
                  <p className="tabular-nums mt-2 text-[26px] font-semibold leading-none tracking-[-0.03em] text-[var(--text-primary)]">
                    {fmtCompact(result.total_spend)}
                  </p>
                  <p className="mt-2 text-[12px] text-[var(--text-muted)]">
                    {result.budget > 0 ? ((result.total_spend / result.budget) * 100).toFixed(1) : "0.0"}% of budget ({fmtNum(result.total_spend, 0)})
                  </p>
                </div>

                <div className="surface p-5">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
                    Remaining budget
                  </p>
                  <p className="tabular-nums mt-2 text-[26px] font-semibold leading-none tracking-[-0.03em] text-[var(--accent-primary)]">
                    {fmtNum(result.remaining_budget, 0)}
                  </p>
                  <p className="mt-2 text-[12px] text-[var(--text-muted)]">
                    Unallocated after integer rounding
                  </p>
                </div>

                <div className="surface p-5">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
                    Products ordered
                  </p>
                  <p className="tabular-nums mt-2 text-[26px] font-semibold leading-none tracking-[-0.03em] text-[var(--text-primary)]">
                    {result.skus_ordered}
                  </p>
                  <p className="mt-2 text-[12px] text-[var(--text-muted)]">
                    {result.skus_total - result.skus_ordered} deferred · {result.solve_time_ms.toFixed(0)} ms
                  </p>
                </div>

                <div className="surface p-5">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
                    Budget sensitivity (λ̃)
                  </p>
                  <p className="tabular-nums mt-2 text-[26px] font-semibold leading-none tracking-[-0.03em] text-[#d97706]">
                    {(result.lp_relaxation_shadow_price_approx ?? result.budget_shadow_price).toFixed(3)}
                  </p>
                  <p className="mt-2 text-[12px] text-[var(--text-muted)]">
                    Expected cost saved per +1 unit of budget
                  </p>
                </div>
              </div>

              {/* Plain-English plan impact + Category spend breakdown (with optional technical view toggle) */}
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                {result.policy_comparison?.length ? (
                  <section className="surface p-6">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
                          {showTechPolicy ? "Policy cost comparison" : "Expected in-stock impact"}
                        </h2>
                        <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">
                          {showTechPolicy
                            ? "Single-period holding + stockout cost (lower is better)"
                            : "Share of 7-day demand fulfilled at this budget (higher is better)"}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowTechPolicy((v) => !v)}
                        className="shrink-0 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                      >
                        {showTechPolicy ? "Plain view" : "Technical view"}
                      </button>
                    </div>

                    <div className="mt-5 space-y-4">
                      {result.policy_comparison.map((p: any) => {
                        const fillPct = Math.round((Number(p.expected_fill_rate) || 0) * 1000) / 10;
                        const barWidth = showTechPolicy
                          ? Math.max(8, Math.round((p.expected_cost / maxPolicyCost) * 100))
                          : Math.max(10, Math.min(100, Math.round(fillPct)));
                        return (
                          <div key={p.code}>
                            <div className="flex items-center justify-between gap-2 text-[13px]">
                              <div className="flex items-center gap-2 min-w-0">
                                {showTechPolicy ? (
                                  <span
                                    className={`inline-flex h-5 min-w-[26px] items-center justify-center rounded px-1.5 font-mono text-[10.5px] font-semibold ${
                                      p.is_best
                                        ? "bg-[var(--accent-primary)] text-white"
                                        : "bg-slate-100 text-[var(--text-secondary)]"
                                    }`}
                                  >
                                    {p.code}
                                  </span>
                                ) : null}
                                <span
                                  className={`truncate ${
                                    p.is_best ? "font-semibold text-[var(--text-primary)]" : "font-medium text-[var(--text-primary)]"
                                  }`}
                                >
                                  {showTechPolicy ? p.label : plainLabels[p.code] || p.label}
                                </span>
                              </div>
                              <div className="flex shrink-0 items-center gap-2 font-mono text-[12.5px]">
                                <span className="tabular-nums font-semibold text-[var(--text-primary)]">
                                  {showTechPolicy ? fmtCompact(p.expected_cost) : `${fillPct.toFixed(1)}%`}
                                </span>
                                {p.is_best ? (
                                  <span className="rounded-full bg-[var(--accent-primary-soft)] px-2 py-0.5 font-sans text-[10.5px] font-semibold text-[var(--accent-primary)]">
                                    {showTechPolicy ? "best" : "recommended"}
                                  </span>
                                ) : null}
                              </div>
                            </div>
                            <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                              <div
                                className="h-full rounded-full"
                                style={{
                                  width: `${barWidth}%`,
                                  backgroundColor: p.is_best ? "#0f6b54" : "#cbd5e1",
                                }}
                              />
                            </div>
                            <p className="tabular-nums mt-1 text-[11.5px] text-[var(--text-muted)]">
                              {showTechPolicy
                                ? `spend ${fmtCompact(p.spend)} · fill ${fmtPct(p.expected_fill_rate, 1)} · unmet ${fmtNum(p.expected_unmet, 0)} u`
                                : `spend ${fmtCompact(p.spend)} · ${fmtNum(p.expected_unmet, 0)} missed units`}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                ) : null}

                {topFamilies.length > 0 ? (
                  <section className="surface p-6">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
                          Where your budget goes
                        </h2>
                        <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">
                          Top departments funded out of {fmtCompact(result.total_spend)} planned spend
                        </p>
                      </div>
                      <span className="shrink-0 text-[12px] text-[var(--text-muted)]">
                        Top {topFamilies.length}
                      </span>
                    </div>

                    <div className="mt-5 space-y-3.5">
                      {topFamilies.map((f: any) => {
                        const share =
                          result.total_spend > 0 ? (Number(f.spend) / result.total_spend) * 100 : 0;
                        const widthPct = Math.max(8, Math.round((Number(f.spend) / maxFamSpend) * 100));
                        return (
                          <div key={f.family}>
                            <div className="flex items-center justify-between gap-2 text-[12.5px]">
                              <span className="font-medium text-[var(--text-primary)]">{f.family}</span>
                              <span className="tabular-nums font-mono text-[var(--text-primary)]">
                                <strong>{fmtCompact(f.spend)}</strong>{" "}
                                <span className="text-[11px] text-[var(--text-muted)]">
                                  ({share.toFixed(0)}%)
                                </span>
                              </span>
                            </div>
                            <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                              <div
                                className="h-full rounded-full bg-[#0f6b54]"
                                style={{ width: `${widthPct}%` }}
                              />
                            </div>
                            <p className="tabular-nums mt-0.5 text-[11px] text-[var(--text-muted)]">
                              {fmtNum(f.units, 0)} units across {f.skus} SKUs
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                ) : null}
              </div>

              {/* Recommended purchases table matching screenshot 5 */}
              <section className="surface overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] px-6 py-4">
                  <div>
                    <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                      Recommended purchases
                    </h2>
                    <p className="mt-0.5 text-[12.5px] text-[var(--text-muted)]">
                      {result.run_id ? `Run #${result.run_id} · ` : "Initial preview · "}
                      Origin {result.origin_date} · {result.constraints_checked.budget_violation} violations · Showing {Math.min(100, filteredRecs.length)} of {filteredRecs.length}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="search"
                      placeholder="Filter SKU / family…"
                      className="field-input w-40"
                      value={skuSearch}
                      onChange={(e) => setSkuSearch(e.target.value)}
                    />
                    <label className="flex cursor-pointer items-center gap-1.5 text-[12px] text-[var(--text-secondary)]">
                      <input
                        type="checkbox"
                        checked={orderedOnly}
                        onChange={(e) => setOrderedOnly(e.target.checked)}
                        className="accent-[var(--accent-primary)]"
                      />
                      Ordered only
                    </label>
                    <button
                      type="button"
                      onClick={exportPlan}
                      className="btn-secondary inline-flex items-center gap-1.5"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      CSV
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto" tabIndex={0} aria-label="Recommended purchase plan table">
                  <table className="w-full text-left">
                    <thead className="border-b border-[var(--border-hairline)] text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
                      <tr>
                        <th scope="col" className="px-4 py-3">Priority</th>
                        <th scope="col" className="px-4 py-3">Product</th>
                        <th scope="col" className="px-3 py-3 text-right">In stock</th>
                        <th scope="col" className="px-3 py-3 text-right">Uncon.</th>
                        <th scope="col" className="px-3 py-3 text-right">Order</th>
                        <th scope="col" className="px-3 py-3 text-right">Cost</th>
                        <th scope="col" className="px-3 py-3 text-right">ROI</th>
                        <th scope="col" className="px-4 py-3">Reason</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-hairline)]">
                      {filteredRecs.slice(0, 100).map((row: any) => (
                        <tr
                          key={`${row.store_nbr}-${row.item_nbr}`}
                          className={`hover:bg-[var(--bg-hover)] ${row.order_qty > 0 ? "" : "opacity-55"}`}
                        >
                          <td className="tabular-nums px-4 py-3 font-mono text-[12px] text-[var(--text-muted)]">
                            #{row.priority_rank}
                          </td>
                          <td className="px-4 py-3">
                            <p className="text-[13px] font-semibold text-[var(--text-primary)]">
                              Item #{row.item_nbr} · {row.family}
                            </p>
                            <p className="text-[11.5px] text-[var(--text-muted)]">
                              Store {row.store_nbr} · {row.city}
                            </p>
                          </td>
                          <td className="tabular-nums px-3 py-3 text-right font-mono text-[12.5px]">
                            {fmtNum(row.inventory_position, 0)}
                          </td>
                          <td className="tabular-nums px-3 py-3 text-right font-mono text-[12.5px] text-[var(--text-muted)]">
                            {row.unconstrained_order_qty}
                          </td>
                          <td className="tabular-nums px-3 py-3 text-right font-mono text-[13px] font-semibold text-[var(--accent-primary)]">
                            {row.order_qty}
                          </td>
                          <td className="tabular-nums px-3 py-3 text-right font-mono text-[12.5px]">
                            {fmtNum(row.spend, 0)}
                          </td>
                          <td className="tabular-nums px-3 py-3 text-right font-mono text-[12.5px]">
                            {row.marginal_roi_per_spend.toFixed(2)}×
                          </td>
                          <td className="max-w-xs px-4 py-3 text-[11.5px] leading-snug text-[var(--text-secondary)]">
                            {row.decision_explanation}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          ) : (
            <LoadingState label="Solving initial HiGHS MILP purchase plan…" />
          )}

          {history.length > 0 ? (
            <section className="surface overflow-hidden">
              <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-6 py-3.5">
                <h3 className="text-[13.5px] font-semibold text-[var(--text-primary)]">
                  Optimization run history (SQLite audit trail)
                </h3>
                <span className="text-[11.5px] text-[var(--text-muted)]">Recent runs</span>
              </div>
              <div className="overflow-x-auto" tabIndex={0} aria-label="Optimization run history">
                <table className="w-full text-left text-[12px]">
                  <thead className="border-b border-[var(--border-hairline)] text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
                    <tr>
                      <th scope="col" className="px-4 py-2.5">Run</th>
                      <th scope="col" className="px-4 py-2.5">Origin</th>
                      <th scope="col" className="px-4 py-2.5">Store</th>
                      <th scope="col" className="px-4 py-2.5 text-right">Budget</th>
                      <th scope="col" className="px-4 py-2.5 text-right">Spend</th>
                      <th scope="col" className="px-4 py-2.5 text-right">Util</th>
                      <th scope="col" className="px-4 py-2.5 text-right">λ̃ (approx.)</th>
                      <th scope="col" className="px-4 py-2.5 text-right">Solve (ms)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-hairline)]">
                    {history.slice(0, 8).map((r: any) => (
                      <tr key={r.id} className="hover:bg-[var(--bg-hover)]">
                        <td className="tabular-nums px-4 py-2.5 font-mono">#{r.id}</td>
                        <td className="px-4 py-2.5 font-mono text-[var(--text-secondary)]">{r.origin_date}</td>
                        <td className="px-4 py-2.5">{r.store_nbr ? `Store ${r.store_nbr}` : "All 5"}</td>
                        <td className="tabular-nums px-4 py-2.5 text-right font-mono">{fmtNum(r.budget, 0)}</td>
                        <td className="tabular-nums px-4 py-2.5 text-right font-mono">{fmtNum(r.total_spend, 0)}</td>
                        <td className="tabular-nums px-4 py-2.5 text-right font-mono">{fmtPct(r.budget_utilization, 1)}</td>
                        <td className="tabular-nums px-4 py-2.5 text-right font-mono text-[var(--accent-primary)]">
                          {Number(r.shadow_price).toFixed(3)}
                        </td>
                        <td className="tabular-nums px-4 py-2.5 text-right font-mono">
                          {Number(r.solve_time_ms).toFixed(0)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ) : null}
        </div>
      </div>
    </div>
  );
}
