"use client";

import React, { useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronUp, Download, Info } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  api,
  CHART_TOOLTIP_STYLE,
  downloadCsv,
  fmtCompact,
  fmtNum,
  fmtPct,
} from "@/lib/api";
import {
  BudgetMeter,
  ChartCard,
  ErrorState,
  MetricStrip,
  PageHeader,
  ProvenanceTag,
} from "@/components/UI";

export default function OptimizePage() {
  const [stores, setStores] = useState<any[]>([]);
  const [refBudget, setRefBudget] = useState<number>(411000);
  const [budget, setBudget] = useState<string>("120000");
  const [storeNbr, setStoreNbr] = useState<string>("");
  const [horizon, setHorizon] = useState<number>(7);
  const [penaltyMult, setPenaltyMult] = useState<number>(2.0);
  const [holdingRate, setHoldingRate] = useState<number>(0.25);
  const [leadOffset, setLeadOffset] = useState<number>(0);
  const [enforceMoq, setEnforceMoq] = useState<boolean>(false);
  const [useEmpirical, setUseEmpirical] = useState<boolean>(false);
  const [useCqrTails, setUseCqrTails] = useState<boolean>(false);
  const [storageCap, setStorageCap] = useState<string>("");
  const [showSpec, setShowSpec] = useState<boolean>(false);
  const [orderedOnly, setOrderedOnly] = useState<boolean>(false);
  const [skuSearch, setSkuSearch] = useState<string>("");
  const [running, setRunning] = useState<boolean>(false);
  const [result, setResult] = useState<any>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .stores()
      .then((r) => {
        setStores(r.stores || []);
        const ref = Math.round(r.reference_weekly_budget || 411000);
        setRefBudget(ref);
        // Pick a binding, clean rounded default budget (~30% of ref so LP sensitivity is meaningful)
        setBudget(String(Math.round((ref * 0.25) / 5000) * 5000));
      })
      .catch(() => {});
    api.optimizeHistory().then((h) => setHistory(h.runs || [])).catch(() => {});
  }, []);

  async function runSolve(e?: React.FormEvent) {
    if (e) e.preventDefault();
    const numBudget = Number(budget);
    if (!Number.isFinite(numBudget) || numBudget <= 0) {
      setError("Procurement budget must be a positive number.");
      return;
    }
    setRunning(true);
    setError(null);
    try {
      const payload: any = {
        budget: numBudget,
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
      };
      if (storageCap.trim() !== "") {
        const capVal = Number(storageCap);
        if (Number.isFinite(capVal) && capVal > 0) payload.storage_capacity = capVal;
      }
      const res = await api.optimize(payload);
      setResult(res);
      api.optimizeHistory().then((h) => setHistory(h.runs || [])).catch(() => {});
    } catch (err: any) {
      setError(err.message);
    } finally {
      setRunning(false);
    }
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
    downloadCsv(`stockmind_order_plan_run_${result.run_id}.csv`, filteredRecs, [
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

  const tradeOffData = result
    ? [
        {
          name: "MILP Optimal",
          cost: Math.round(result.expected_total_cost),
          fill: "#124e4a",
        },
        {
          name: "Repaired Newsvendor",
          cost: Math.round(result.baseline_repaired_cost || 0),
          fill: "#2c6e8f",
        },
        {
          name: "Unconstrained Ref.",
          cost: Math.round(result.unconstrained_expected_cost),
          fill: "#98a2ad",
        },
      ]
    : [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Budget-Constrained Purchase Optimizer"
        subtitle="Signature SAA MILP workspace solved live via SciPy HiGHS — integer orders, constraint audit, allocation breakdown & LP-relaxation sensitivity"
        badges={["USER_INPUT", "ESTIMATED", "SIMULATED"]}
      />

      <form onSubmit={runSolve} className="surface p-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label
              htmlFor="opt-budget"
              className="mb-1 flex items-center justify-between text-[11px] font-medium uppercase tracking-[0.04em] text-[var(--text-muted)]"
            >
              <span>Budget Cap (B)</span>
              <span className="tabular-nums font-mono normal-case text-[var(--text-muted)]">
                Ref {fmtCompact(refBudget)}
              </span>
            </label>
            <input
              id="opt-budget"
              type="number"
              min={1}
              step="any"
              className="field-input tabular-nums w-full font-mono"
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
            />
            <div className="mt-1.5 flex gap-1.5">
              {[0.2, 0.35, 0.55].map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() =>
                    setBudget(String(Math.round((refBudget * pct) / 1000) * 1000))
                  }
                  className="rounded border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10.5px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                >
                  {Math.round(pct * 100)}% ref
                </button>
              ))}
            </div>
          </div>

          <div>
            <label
              htmlFor="opt-store"
              className="mb-1 block text-[11px] font-medium uppercase tracking-[0.04em] text-[var(--text-muted)]"
            >
              Store Scope
            </label>
            <select
              id="opt-store"
              className="field-input w-full"
              value={storeNbr}
              onChange={(e) => setStoreNbr(e.target.value)}
            >
              <option value="">All 5 Stores (810 SKUs)</option>
              {stores.map((st) => (
                <option key={st.store_nbr} value={st.store_nbr}>
                  Store {st.store_nbr} — {st.city} ({st.sku_count} SKUs)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="opt-penalty"
              className="mb-1 block text-[11px] font-medium uppercase tracking-[0.04em] text-[var(--text-muted)]"
            >
              Stockout Penalty (p/c):{" "}
              <strong className="font-mono text-[var(--text-primary)]">{penaltyMult}×</strong>
            </label>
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
            <label
              htmlFor="opt-holding"
              className="mb-1 block text-[11px] font-medium uppercase tracking-[0.04em] text-[var(--text-muted)]"
            >
              Annual Holding Rate:{" "}
              <strong className="font-mono text-[var(--text-primary)]">
                {(holdingRate * 100).toFixed(0)}%
              </strong>
            </label>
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

          <div>
            <label
              htmlFor="opt-horizon"
              className="mb-1 block text-[11px] font-medium uppercase tracking-[0.04em] text-[var(--text-muted)]"
            >
              Forecast Horizon
            </label>
            <select
              id="opt-horizon"
              className="field-input w-full"
              value={horizon}
              onChange={(e) => setHorizon(Number(e.target.value))}
            >
              <option value={7}>7 Days</option>
              <option value={14}>14 Days</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="opt-lead"
              className="mb-1 block text-[11px] font-medium uppercase tracking-[0.04em] text-[var(--text-muted)]"
            >
              Extra Lead-Time (days)
            </label>
            <input
              id="opt-lead"
              type="number"
              min={0}
              max={7}
              step={1}
              className="field-input tabular-nums w-full font-mono"
              value={leadOffset}
              onChange={(e) => setLeadOffset(Number(e.target.value))}
            />
          </div>

          <div>
            <label
              htmlFor="opt-storage"
              className="mb-1 block text-[11px] font-medium uppercase tracking-[0.04em] text-[var(--text-muted)]"
            >
              Storage Cap (optional vol.)
            </label>
            <input
              id="opt-storage"
              type="number"
              step="any"
              placeholder="Unconstrained"
              className="field-input tabular-nums w-full font-mono"
              value={storageCap}
              onChange={(e) => setStorageCap(e.target.value)}
            />
          </div>

          <div className="flex flex-col justify-center gap-1.5 text-[12px] text-[var(--text-secondary)]">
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
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-hairline)] pt-4">
          <button
            type="button"
            onClick={() => setShowSpec((s) => !s)}
            className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <Info className="h-3.5 w-3.5" aria-hidden="true" />
            Mathematical Formulation & Solver Notes
            {showSpec ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>

          <button type="submit" disabled={running} className="btn-primary">
            {running ? "Solving HiGHS MILP…" : "Run Exact Optimization"}
          </button>
        </div>

        {showSpec ? (
          <div className="mt-4 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-4 text-[12px] leading-relaxed text-[var(--text-secondary)]">
            <p className="font-mono text-[11.5px] text-[var(--text-primary)]">
              min Σ_i (1/S) Σ_s [ h_i · u_{"{i,s}"} + p_i · w_{"{i,s}"} ]  s.t.  u ≥ IP+q−D,  w ≥ D−IP−q,  Σ c_i·q_i ≤ B,  q_i ∈ ℤ≥0
            </p>
            <p className="mt-2">
              Optional constraints: warehouse volume cap <code className="font-mono">Σ v_i·(IP_i+q_i) ≤ V_max</code> and binary MOQ links{" "}
              <code className="font-mono">moq_i·z_i ≤ q_i ≤ Q_max·z_i</code>. Because integer/binary MILPs lack exact dual prices,{" "}
              <strong>LP-relaxation sensitivity</strong> estimates marginal cost reduction per +1 unit of budget via finite-difference perturbation on the continuous relaxation (δ = max(1, 1% of B)).
            </p>
          </div>
        ) : null}
      </form>

      {error ? <ErrorState message={error} /> : null}

      {result ? (
        <div className="space-y-5">
          {!result.feasible ? (
            <div
              role="alert"
              className="rounded-lg border border-[var(--critical-bd)] bg-[var(--critical-bg)] p-4 text-[13px] text-[var(--critical-fg)]"
            >
              <strong>Infeasible configuration:</strong> {result.status}
            </div>
          ) : null}

          <MetricStrip
            items={[
              {
                label: "Total Spend / Cap",
                value: fmtNum(result.total_spend, 0),
                detail: `${result.budget > 0 ? ((result.total_spend / result.budget) * 100).toFixed(1) : "0.0"}% used · ${result.skus_ordered}/${result.skus_total} SKUs ordered`,
                provenance: "USER_INPUT",
              },
              {
                label: "LP-Relax. Sensitivity (approx.)",
                value: (result.lp_relaxation_shadow_price_approx ?? result.budget_shadow_price).toFixed(3),
                detail: "Est. cost saved / +1 budget (not exact MILP dual)",
                provenance: "ESTIMATED",
                tone: "teal",
              },
              {
                label: "Expected Op. Cost",
                value: fmtNum(result.expected_total_cost, 0),
                detail: `Repaired NV: ${fmtNum(result.baseline_repaired_cost, 0)}`,
                provenance: "SIMULATED",
              },
              {
                label: "HiGHS Solve Time",
                value: `${result.solve_time_ms.toFixed(0)} ms`,
                detail: `${result.status} · ${result.constraints_checked.budget_violation} budget violations`,
                provenance: "ESTIMATED",
              },
            ]}
          />

          <BudgetMeter
            spent={result.total_spend}
            budget={result.budget}
            unconstrained={result.unconstrained_budget_needed}
          />

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <ChartCard
              title="Spend Allocation by Product Family (Top 10)"
              subtitle={`Quantile source: ${result.quantile_source} · Run #${result.run_id}`}
              provenance="SIMULATED"
            >
              <div className="h-[250px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={result.allocation_by_family || []}
                    layout="vertical"
                    margin={{ top: 4, right: 24, left: 6, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="2 3" stroke="#e0ddd4" horizontal={false} />
                    <XAxis
                      type="number"
                      tickFormatter={(v) => fmtCompact(v)}
                      tick={{ fontSize: 11, fill: "#5d6773" }}
                      axisLine={{ stroke: "#c8c3b8" }}
                      tickLine={false}
                    />
                    <YAxis
                      type="category"
                      dataKey="family"
                      width={126}
                      tick={{ fontSize: 10.5, fill: "#4c5561" }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={CHART_TOOLTIP_STYLE}
                      formatter={(v: any, _n: any, props: any) => [
                        `${fmtNum(Number(v), 0)} (${props.payload.units} units, ${props.payload.skus} SKUs)`,
                        "Spend",
                      ]}
                    />
                    <Bar dataKey="spend" fill="#124e4a" radius={[0, 3, 3, 0]} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>

            <ChartCard
              title="Expected Cost Comparison (Same Demand Scenarios)"
              subtitle="MILP vs. proportional-repair newsvendor vs. unconstrained reference"
              provenance="SIMULATED"
            >
              <div className="h-[250px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={tradeOffData}
                    margin={{ top: 16, right: 16, left: 4, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="2 3" stroke="#e0ddd4" vertical={false} />
                    <XAxis
                      dataKey="name"
                      tick={{ fontSize: 11.5, fill: "#4c5561" }}
                      axisLine={{ stroke: "#c8c3b8" }}
                      tickLine={false}
                    />
                    <YAxis
                      tickFormatter={(v) => fmtCompact(v)}
                      tick={{ fontSize: 11, fill: "#5d6773" }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={CHART_TOOLTIP_STYLE}
                      formatter={(v: any) => [fmtNum(Number(v), 0), "Expected Cost"]}
                    />
                    <Bar dataKey="cost" radius={[4, 4, 0, 0]} maxBarSize={68} isAnimationActive={false}>
                      {tradeOffData.map((d) => (
                        <Cell key={d.name} fill={d.fill} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>
          </div>

          <section className="surface overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] px-5 py-4">
              <div>
                <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
                  Recommended Purchase Plan (Sorted by Expected Cost Saved)
                </h2>
                <p className="mt-0.5 text-[12px] text-[var(--text-secondary)]">
                  Run #{result.run_id} · Origin {result.origin_date} · Showing {Math.min(100, filteredRecs.length)} of {filteredRecs.length} matched (export CSV for all {result.recommendations.length})
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="search"
                  placeholder="Filter SKU / family…"
                  className="field-input w-44"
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
              <table className="w-full text-left text-[12px]">
                <thead className="border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[11px] uppercase tracking-[0.04em] text-[var(--text-secondary)]">
                  <tr>
                    <th scope="col" className="px-3 py-2.5 font-medium">Rank</th>
                    <th scope="col" className="px-3 py-2.5 font-medium">SKU</th>
                    <th scope="col" className="px-3 py-2.5 font-medium">Family</th>
                    <th scope="col" className="px-3 py-2.5 text-right font-medium">IP</th>
                    <th scope="col" className="px-3 py-2.5 text-right font-medium">Order Qty</th>
                    <th scope="col" className="px-3 py-2.5 text-right font-medium">Uncon.</th>
                    <th scope="col" className="px-3 py-2.5 text-right font-medium">Spend</th>
                    <th scope="col" className="px-3 py-2.5 text-right font-medium">Cost Saved</th>
                    <th scope="col" className="px-3 py-2.5 text-right font-medium">ROI/Spend</th>
                    <th scope="col" className="px-3 py-2.5 font-medium">Reason Trace</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {filteredRecs.slice(0, 100).map((row: any) => (
                    <tr
                      key={`${row.store_nbr}-${row.item_nbr}`}
                      className={`hover:bg-[var(--bg-hover)] ${row.order_qty > 0 ? "" : "opacity-60"}`}
                    >
                      <td className="tabular-nums px-3 py-2 font-mono text-[var(--text-muted)]">
                        #{row.priority_rank}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 font-mono font-medium text-[var(--text-primary)]">
                        S{row.store_nbr} · #{row.item_nbr}
                      </td>
                      <td className="px-3 py-2 text-[var(--text-primary)]">{row.family}</td>
                      <td className="tabular-nums px-3 py-2 text-right font-mono">
                        {fmtNum(row.inventory_position, 0)}
                      </td>
                      <td className="tabular-nums px-3 py-2 text-right font-mono font-semibold text-[var(--accent-primary)]">
                        {row.order_qty}
                      </td>
                      <td className="tabular-nums px-3 py-2 text-right font-mono text-[var(--text-muted)]">
                        {row.unconstrained_order_qty}
                      </td>
                      <td className="tabular-nums px-3 py-2 text-right font-mono">
                        {fmtNum(row.spend, 0)}
                      </td>
                      <td className="tabular-nums px-3 py-2 text-right font-mono text-[var(--low-fg)]">
                        {fmtNum(row.expected_cost_saved, 0)}
                      </td>
                      <td className="tabular-nums px-3 py-2 text-right font-mono">
                        {row.marginal_roi_per_spend.toFixed(2)}×
                      </td>
                      <td className="max-w-xs px-3 py-2 text-[11px] leading-snug text-[var(--text-secondary)]">
                        {row.decision_explanation}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      ) : (
        <div className="surface px-6 py-10 text-center text-[13px] text-[var(--text-secondary)]">
          Adjust the procurement budget and constraints above, then click{" "}
          <strong className="font-semibold text-[var(--text-primary)]">Run Exact Optimization</strong> to solve the HiGHS MILP live and inspect budget trade-offs.
        </div>
      )}

      {history.length > 0 ? (
        <section className="surface overflow-hidden">
          <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-5 py-3.5">
            <h3 className="text-[13px] font-semibold text-[var(--text-primary)]">
              Optimization Run History (SQLite Audit Trail)
            </h3>
            <ProvenanceTag tier="SIMULATED" label="Run Log" />
          </div>
          <div className="overflow-x-auto" tabIndex={0} aria-label="Optimization run history">
            <table className="w-full text-left text-[12px]">
              <thead className="border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[11px] uppercase tracking-[0.04em] text-[var(--text-secondary)]">
                <tr>
                  <th scope="col" className="px-4 py-2 font-medium">Run</th>
                  <th scope="col" className="px-4 py-2 font-medium">Origin</th>
                  <th scope="col" className="px-4 py-2 font-medium">Store</th>
                  <th scope="col" className="px-4 py-2 text-right font-medium">Budget</th>
                  <th scope="col" className="px-4 py-2 text-right font-medium">Spend</th>
                  <th scope="col" className="px-4 py-2 text-right font-medium">Util</th>
                  <th scope="col" className="px-4 py-2 text-right font-medium">LP Sens. (approx.)</th>
                  <th scope="col" className="px-4 py-2 text-right font-medium">Solve (ms)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {history.slice(0, 8).map((r: any) => (
                  <tr key={r.id} className="hover:bg-[var(--bg-hover)]">
                    <td className="tabular-nums px-4 py-2 font-mono">#{r.id}</td>
                    <td className="px-4 py-2 font-mono text-[var(--text-secondary)]">{r.origin_date}</td>
                    <td className="px-4 py-2">{r.store_nbr ? `Store ${r.store_nbr}` : "All 5"}</td>
                    <td className="tabular-nums px-4 py-2 text-right font-mono">{fmtNum(r.budget, 0)}</td>
                    <td className="tabular-nums px-4 py-2 text-right font-mono">{fmtNum(r.total_spend, 0)}</td>
                    <td className="tabular-nums px-4 py-2 text-right font-mono">{fmtPct(r.budget_utilization, 1)}</td>
                    <td className="tabular-nums px-4 py-2 text-right font-mono text-[var(--accent-primary)]">
                      {Number(r.shadow_price).toFixed(3)}
                    </td>
                    <td className="tabular-nums px-4 py-2 text-right font-mono">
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
  );
}
