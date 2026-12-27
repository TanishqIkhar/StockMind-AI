"use client";

import React, { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api, fmtNum, fmtPct, POLICY_LABELS } from "@/lib/api";
import { ErrorState, PageHeader, ProvenanceBadge } from "@/components/UI";

const LINE_COLORS: Record<string, string> = {
  hist_avg: "#fb7185",
  point_lgbm: "#fbbf24",
  prob_unconstrained_rep: "#38bdf8",
  prob_milp: "#34d399",
};

export default function SimulatorPage() {
  const [refBudget, setRefBudget] = useState<number>(300000);
  const [budget, setBudget] = useState<number>(200000);
  const [penaltyMult, setPenaltyMult] = useState<number>(2.0);
  const [delayDays, setDelayDays] = useState<number>(0);
  const [demandMult, setDemandMult] = useState<number>(1.0);
  const [holdMult, setHoldMult] = useState<number>(1.0);
  const [running, setRunning] = useState<boolean>(false);
  const [simResult, setSimResult] = useState<any>(null);
  const [sensitivity, setSensitivity] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .stores()
      .then((r) => {
        const ref = r.reference_weekly_budget || 300000;
        setRefBudget(Math.round(ref));
        setBudget(Math.round(ref * 0.65));
      })
      .catch(() => {});
    api
      .monitoring()
      .then((m) => setSensitivity(m.sensitivity || null))
      .catch(() => {});
  }, []);

  async function handleRun(e?: React.FormEvent) {
    if (e) e.preventDefault();
    setRunning(true);
    setError(null);
    try {
      const res = await api.simulate({
        budget_per_cycle: Number(budget),
        review_period_days: 7,
        stockout_penalty_multiplier: Number(penaltyMult),
        holding_rate_multiplier: Number(holdMult),
        delivery_delay_days: Number(delayDays),
        demand_multiplier: Number(demandMult),
        policies: ["hist_avg", "point_lgbm", "prob_unconstrained_rep", "prob_milp"],
        num_scenarios: 12,
      });
      setSimResult(res);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setRunning(false);
    }
  }

  // Merge cumulative cost trajectory for line chart
  const trajData: any[] = [];
  if (simResult?.trajectories) {
    const keys = Object.keys(simResult.trajectories);
    const len = keys.length > 0 ? simResult.trajectories[keys[0]].length : 0;
    const cum: Record<string, number> = {};
    keys.forEach((k) => (cum[k] = 0));
    for (let i = 0; i < len; i++) {
      const row: any = { date: simResult.trajectories[keys[0]][i].date };
      for (const k of keys) {
        cum[k] += simResult.trajectories[k][i].operational_cost;
        row[k] = Number(cum[k].toFixed(0));
      }
      trajData.push(row);
    }
  }

  // Penalty sweep grouped chart from precomputed Week 8 experiments
  const penChart: any[] = [];
  if (sensitivity?.penalty_multiplier_sweep) {
    const mults = Array.from(
      new Set(sensitivity.penalty_multiplier_sweep.map((r: any) => r.penalty_multiplier))
    ).sort();
    for (const m of mults) {
      const row: any = { mult: `${m}×` };
      for (const r of sensitivity.penalty_multiplier_sweep) {
        if (r.penalty_multiplier === m) {
          row[r.policy_name] = Math.round(r.total_operational_cost);
        }
      }
      penChart.push(row);
    }
  }

  return (
    <div>
      <PageHeader
        title="What-If Inventory Simulator"
        subtitle="Stress-test replenishment policies chronologically across budgets, demand shocks, supplier delays & cost penalties"
        badges={["USER_INPUT", "OBSERVED", "SIMULATED"]}
      />

      <form onSubmit={handleRun} className="card mb-6 p-5">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className="mb-1 block text-xs text-slate-400">
              Budget / Cycle (Ref {fmtNum(refBudget, 0)})
            </label>
            <input
              type="number"
              min={10000}
              step={10000}
              className="input-dark w-full"
              value={budget}
              onChange={(e) => setBudget(Number(e.target.value))}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-400">
              Demand Shock: <strong className="text-white">{demandMult.toFixed(2)}×</strong>
            </label>
            <input
              type="range"
              min={0.7}
              max={1.5}
              step={0.05}
              value={demandMult}
              onChange={(e) => setDemandMult(Number(e.target.value))}
              className="mt-2 w-full accent-sky-400"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-400">
              Delivery Delay: <strong className="text-white">+{delayDays}d</strong>
            </label>
            <input
              type="range"
              min={0}
              max={4}
              step={1}
              value={delayDays}
              onChange={(e) => setDelayDays(Number(e.target.value))}
              className="mt-2 w-full accent-rose-400"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-400">
              Stockout Penalty: <strong className="text-white">{penaltyMult}×</strong>
            </label>
            <input
              type="range"
              min={0.5}
              max={5.0}
              step={0.5}
              value={penaltyMult}
              onChange={(e) => setPenaltyMult(Number(e.target.value))}
              className="mt-2 w-full accent-amber-400"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-400">
              Holding Rate Mult: <strong className="text-white">{holdMult}×</strong>
            </label>
            <input
              type="range"
              min={0.5}
              max={3.0}
              step={0.25}
              value={holdMult}
              onChange={(e) => setHoldMult(Number(e.target.value))}
              className="mt-2 w-full accent-violet-400"
            />
          </div>
        </div>
        <div className="mt-4 flex items-center justify-between border-t border-slate-800 pt-4">
          <p className="text-xs text-slate-400">
            Replays all 810 SKUs across the 137-day test window (~10–25s to solve 20 weekly MILP cycles).
          </p>
          <button type="submit" disabled={running} className="btn-primary text-sm">
            {running ? "Running 137-Day Simulation..." : "Run What-If Simulation"}
          </button>
        </div>
      </form>

      {error ? <ErrorState message={error} /> : null}

      {simResult ? (
        <div className="mb-6 space-y-6">
          <div className="card overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
              <h2 className="text-sm font-semibold text-white">
                Simulated Outcome Comparison (Run #{simResult.run_id})
              </h2>
              <ProvenanceBadge tier="SIMULATED" />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-900/70 text-slate-400">
                  <tr>
                    <th className="px-4 py-2.5">Policy</th>
                    <th className="px-4 py-2.5 text-right">Total Op. Cost</th>
                    <th className="px-4 py-2.5 text-right">Holding</th>
                    <th className="px-4 py-2.5 text-right">Stockout</th>
                    <th className="px-4 py-2.5 text-right">Fill Rate</th>
                    <th className="px-4 py-2.5 text-right">Unmet Units</th>
                    <th className="px-4 py-2.5 text-right">Budget Util</th>
                    <th className="px-4 py-2.5 text-right">Violations</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {simResult.metrics.map((m: any) => (
                    <tr key={m.policy_name}>
                      <td className="px-4 py-2.5 font-medium text-white">
                        {POLICY_LABELS[m.policy_name] || m.policy_name}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold text-sky-300">
                        {fmtNum(m.total_operational_cost, 0)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono">{fmtNum(m.total_holding_cost, 0)}</td>
                      <td className="px-4 py-2.5 text-right font-mono">{fmtNum(m.total_stockout_cost, 0)}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-emerald-300">
                        {fmtPct(m.fill_rate, 2)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono">{fmtNum(m.total_unmet_demand, 0)}</td>
                      <td className="px-4 py-2.5 text-right font-mono">
                        {fmtPct(m.avg_budget_utilization, 1)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono">{m.budget_violations}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="card p-5">
            <h2 className="mb-3 text-sm font-semibold text-white">
              Cumulative Operational Cost Trajectory (Lower is Better)
            </h2>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trajData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e2a42" />
                  <XAxis dataKey="date" stroke="#94a3b8" fontSize={10} minTickGap={25} />
                  <YAxis stroke="#94a3b8" fontSize={11} />
                  <Tooltip
                    formatter={(v: any) => fmtNum(Number(v), 0)}
                    contentStyle={{
                      background: "#0f172a",
                      border: "1px solid #334155",
                      borderRadius: "8px",
                      fontSize: "12px",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "12px" }} />
                  {Object.keys(simResult.trajectories).map((pol) => (
                    <Line
                      key={pol}
                      type="monotone"
                      dataKey={pol}
                      name={POLICY_LABELS[pol] || pol}
                      stroke={LINE_COLORS[pol] || "#a78bfa"}
                      strokeWidth={2}
                      dot={false}
                    />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      ) : null}

      {penChart.length > 0 ? (
        <div className="card p-5">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-white">
                Precomputed Sensitivity: Stockout Penalty Multiplier (p/c) vs. Total Cost
              </h2>
              <p className="text-xs text-slate-400">
                Week 8 RQ4 sweep at 65% budget across identical 137-day test demand
              </p>
            </div>
            <ProvenanceBadge tier="SIMULATED" />
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={penChart}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e2a42" />
                <XAxis dataKey="mult" stroke="#94a3b8" fontSize={12} />
                <YAxis stroke="#94a3b8" fontSize={11} />
                <Tooltip
                  formatter={(v: any) => fmtNum(Number(v), 0)}
                  contentStyle={{
                    background: "#0f172a",
                    border: "1px solid #334155",
                    borderRadius: "8px",
                    fontSize: "12px",
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "12px" }} />
                <Bar dataKey="hist_avg" name="Hist. Avg" fill="#fb7185" radius={[4, 4, 0, 0]} />
                <Bar dataKey="point_lgbm" name="Point LightGBM" fill="#fbbf24" radius={[4, 4, 0, 0]} />
                <Bar dataKey="prob_milp" name="LightGBM Quant + MILP" fill="#34d399" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      ) : null}
    </div>
  );
}
