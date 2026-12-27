"use client";

import React, { useEffect, useState } from "react";
import { api, fmtNum, fmtPct } from "@/lib/api";
import { ErrorState, KpiCard, PageHeader, ProvenanceBadge } from "@/components/UI";

export default function OptimizePage() {
  const [stores, setStores] = useState<any[]>([]);
  const [refBudget, setRefBudget] = useState<number>(200000);
  const [budget, setBudget] = useState<number>(120000);
  const [storeNbr, setStoreNbr] = useState<string>("");
  const [horizon, setHorizon] = useState<number>(7);
  const [penaltyMult, setPenaltyMult] = useState<number>(2.0);
  const [holdingRate, setHoldingRate] = useState<number>(0.25);
  const [leadOffset, setLeadOffset] = useState<number>(0);
  const [enforceMoq, setEnforceMoq] = useState<boolean>(false);
  const [useEmpirical, setUseEmpirical] = useState<boolean>(false);
  const [storageCap, setStorageCap] = useState<string>("");
  const [running, setRunning] = useState<boolean>(false);
  const [result, setResult] = useState<any>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .stores()
      .then((r) => {
        setStores(r.stores || []);
        const ref = r.reference_weekly_budget || 200000;
        setRefBudget(Math.round(ref));
        setBudget(Math.round(ref * 0.55));
      })
      .catch(() => {});
    api.optimizeHistory().then((h) => setHistory(h.runs || [])).catch(() => {});
  }, []);

  async function runSolve(e?: React.FormEvent) {
    if (e) e.preventDefault();
    setRunning(true);
    setError(null);
    try {
      const payload: any = {
        budget: Number(budget),
        horizon_days: horizon,
        store_nbr: storeNbr ? Number(storeNbr) : null,
        stockout_penalty_multiplier: Number(penaltyMult),
        annual_holding_rate: Number(holdingRate),
        lead_time_offset_days: Number(leadOffset),
        integer_orders: true,
        enforce_moq: enforceMoq,
        use_empirical_quantiles: useEmpirical,
        num_scenarios: 15,
      };
      if (storageCap && Number(storageCap) > 0) {
        payload.storage_capacity = Number(storageCap);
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

  return (
    <div>
      <PageHeader
        title="Budget-Constrained Purchase Optimizer"
        subtitle="Exact Scenario-Based SAA MILP solved live with SciPy HiGHS — zero budget violations, integer orders, shadow-price explanations"
        badges={["USER_INPUT", "ESTIMATED", "SIMULATED"]}
      />

      <form onSubmit={runSolve} className="card mb-6 p-5">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1 flex items-center justify-between text-xs text-slate-400">
              <span>Procurement Budget (B)</span>
              <span className="text-[10px] text-slate-500">Ref: {fmtNum(refBudget, 0)}</span>
            </label>
            <input
              type="number"
              min={1000}
              step={1000}
              className="input-dark w-full"
              value={budget}
              onChange={(e) => setBudget(Number(e.target.value))}
            />
          </div>

          <div>
            <label className="mb-1 block text-xs text-slate-400">Scope (Store)</label>
            <select
              className="input-dark w-full"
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
            <label className="mb-1 block text-xs text-slate-400">
              Stockout Penalty Multiplier (p/c): <strong className="text-white">{penaltyMult}×</strong>
            </label>
            <input
              type="range"
              min={0.5}
              max={6.0}
              step={0.5}
              value={penaltyMult}
              onChange={(e) => setPenaltyMult(Number(e.target.value))}
              className="mt-2 w-full accent-sky-400"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs text-slate-400">
              Annual Holding Rate: <strong className="text-white">{(holdingRate * 100).toFixed(0)}%</strong>
            </label>
            <input
              type="range"
              min={0.05}
              max={0.60}
              step={0.05}
              value={holdingRate}
              onChange={(e) => setHoldingRate(Number(e.target.value))}
              className="mt-2 w-full accent-amber-400"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs text-slate-400">Forecast Horizon</label>
            <select
              className="input-dark w-full"
              value={horizon}
              onChange={(e) => setHorizon(Number(e.target.value))}
            >
              <option value={7}>7 Days</option>
              <option value={14}>14 Days</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs text-slate-400">Extra Lead-Time Offset (d)</label>
            <input
              type="number"
              min={0}
              max={7}
              className="input-dark w-full"
              value={leadOffset}
              onChange={(e) => setLeadOffset(Number(e.target.value))}
            />
          </div>

          <div>
            <label className="mb-1 block text-xs text-slate-400">
              Optional Storage Cap (vol)
            </label>
            <input
              type="number"
              placeholder="Unconstrained"
              className="input-dark w-full"
              value={storageCap}
              onChange={(e) => setStorageCap(e.target.value)}
            />
          </div>

          <div className="flex flex-col justify-end gap-2 text-xs text-slate-300">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={enforceMoq}
                onChange={(e) => setEnforceMoq(e.target.checked)}
                className="accent-sky-400"
              />
              Enforce MOQ binary constraints
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={useEmpirical}
                onChange={(e) => setUseEmpirical(e.target.checked)}
                className="accent-sky-400"
              />
              Use Empirical Residual quantiles
            </label>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-4">
          <p className="text-xs text-slate-400">
            Objective: minimize expected holding + stockout cost subject to{" "}
            <code className="text-sky-300">Σ cᵢ qᵢ ≤ B</code> and{" "}
            <code className="text-sky-300">qᵢ ∈ ℤ≥0</code>.
          </p>
          <button type="submit" disabled={running} className="btn-primary text-sm">
            {running ? "Solving HiGHS MILP..." : "Run Exact Optimization"}
          </button>
        </div>
      </form>

      {error ? <ErrorState message={error} /> : null}

      {result ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
            <KpiCard
              title="Total Spend / Budget"
              value={fmtNum(result.total_spend, 0)}
              subtitle={`${fmtPct(result.budget_utilization, 1)} used · Remaining ${fmtNum(result.remaining_budget, 0)}`}
              provenance="USER_INPUT"
              accent="emerald"
            />
            <KpiCard
              title="Budget Shadow Price (λ*)"
              value={result.budget_shadow_price.toFixed(3)}
              subtitle="Expected cost saved per +1 unit of budget"
              provenance="ESTIMATED"
              accent="violet"
            />
            <KpiCard
              title="Expected Operational Cost"
              value={fmtNum(result.expected_total_cost, 0)}
              subtitle={`Unconstrained: ${fmtNum(result.unconstrained_expected_cost, 0)}`}
              provenance="SIMULATED"
              accent="amber"
            />
            <KpiCard
              title="Solver Status & Speed"
              value={`${result.solve_time_ms.toFixed(0)} ms`}
              subtitle={`${result.status} · ${result.skus_ordered}/${result.skus_total} SKUs ordered · ${result.constraints_checked.budget_violation} violations`}
              provenance="ESTIMATED"
              accent="sky"
            />
          </div>

          <div className="card overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
              <div>
                <h2 className="text-sm font-semibold text-white">
                  Recommended Purchase Plan (Top 100 by Priority Rank)
                </h2>
                <p className="text-xs text-slate-400">
                  Run #{result.run_id} · Origin {result.origin_date} · Deterministic mathematical driver trace (no LLM text)
                </p>
              </div>
              <ProvenanceBadge tier="SIMULATED" label="ORDER PLAN" />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-900/70 text-slate-400">
                  <tr>
                    <th className="px-3 py-2.5">Rank</th>
                    <th className="px-3 py-2.5">SKU</th>
                    <th className="px-3 py-2.5">Family</th>
                    <th className="px-3 py-2.5 text-right">IP</th>
                    <th className="px-3 py-2.5 text-right">Order Qty</th>
                    <th className="px-3 py-2.5 text-right">Uncon. Qty</th>
                    <th className="px-3 py-2.5 text-right">Spend</th>
                    <th className="px-3 py-2.5 text-right">Cost Saved</th>
                    <th className="px-3 py-2.5 text-right">ROI / Spend</th>
                    <th className="px-3 py-2.5">Decision Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {result.recommendations.slice(0, 100).map((row: any) => (
                    <tr
                      key={`${row.store_nbr}-${row.item_nbr}`}
                      className={row.order_qty > 0 ? "hover:bg-slate-800/30" : "opacity-55"}
                    >
                      <td className="px-3 py-2.5 font-mono text-slate-400">#{row.priority_rank}</td>
                      <td className="px-3 py-2.5 font-mono text-slate-200 whitespace-nowrap">
                        S{row.store_nbr} · #{row.item_nbr}
                      </td>
                      <td className="px-3 py-2.5 text-slate-300">{row.family}</td>
                      <td className="px-3 py-2.5 text-right font-mono">{fmtNum(row.inventory_position, 0)}</td>
                      <td className="px-3 py-2.5 text-right font-mono font-bold text-emerald-300">
                        {row.order_qty}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-slate-400">
                        {row.unconstrained_order_qty}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono">{fmtNum(row.spend, 0)}</td>
                      <td className="px-3 py-2.5 text-right font-mono text-sky-300">
                        {fmtNum(row.expected_cost_saved, 0)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono">
                        {row.marginal_roi_per_spend.toFixed(2)}×
                      </td>
                      <td className="max-w-xs px-3 py-2.5 text-[11px] text-slate-400">
                        {row.decision_explanation}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <div className="card p-10 text-center text-sm text-slate-400">
          Set your procurement budget and constraints above, then click{" "}
          <strong className="text-sky-300">Run Exact Optimization</strong> to solve the HiGHS MILP live.
        </div>
      )}

      {history.length > 0 ? (
        <div className="card mt-6 overflow-hidden">
          <div className="border-b border-slate-800 px-5 py-3.5">
            <h3 className="text-sm font-semibold text-white">Recent Optimization Runs (SQLite Log)</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-900/60 text-slate-400">
                <tr>
                  <th className="px-4 py-2">Run</th>
                  <th className="px-4 py-2">Origin</th>
                  <th className="px-4 py-2">Store</th>
                  <th className="px-4 py-2 text-right">Budget</th>
                  <th className="px-4 py-2 text-right">Spend</th>
                  <th className="px-4 py-2 text-right">Util</th>
                  <th className="px-4 py-2 text-right">Shadow λ*</th>
                  <th className="px-4 py-2 text-right">Solve (ms)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {history.slice(0, 8).map((r: any) => (
                  <tr key={r.id}>
                    <td className="px-4 py-2 font-mono">#{r.id}</td>
                    <td className="px-4 py-2 font-mono text-slate-400">{r.origin_date}</td>
                    <td className="px-4 py-2">{r.store_nbr ? `Store ${r.store_nbr}` : "All"}</td>
                    <td className="px-4 py-2 text-right font-mono">{fmtNum(r.budget, 0)}</td>
                    <td className="px-4 py-2 text-right font-mono">{fmtNum(r.total_spend, 0)}</td>
                    <td className="px-4 py-2 text-right font-mono">{fmtPct(r.budget_utilization, 1)}</td>
                    <td className="px-4 py-2 text-right font-mono text-violet-300">
                      {Number(r.shadow_price).toFixed(3)}
                    </td>
                    <td className="px-4 py-2 text-right font-mono">{Number(r.solve_time_ms).toFixed(0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </div>
  );
}
