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
import {
  api,
  CHART_TOOLTIP_STYLE,
  fmtCompact,
  fmtNum,
  fmtPct,
  POLICY_LABELS,
} from "@/lib/api";
import {
  ChartCard,
  ErrorState,
  PageHeader,
  ProvenanceTag,
} from "@/components/UI";

const LINE_COLORS: Record<string, string> = {
  hist_avg: "#9b1c1c",
  point_lgbm: "#b45309",
  prob_unconstrained_rep: "#2c6e8f",
  prob_milp: "#124e4a",
};

export default function SimulatorPage() {
  const [refBudget, setRefBudget] = useState<number>(411000);
  const [budget, setBudget] = useState<string>("267000");
  const [penaltyMult, setPenaltyMult] = useState<number>(2.0);
  const [delayDays, setDelayDays] = useState<number>(0);
  const [demandMult, setDemandMult] = useState<number>(1.0);
  const [holdMult, setHoldMult] = useState<number>(1.0);
  const [running, setRunning] = useState<boolean>(false);
  const [simResult, setSimResult] = useState<any>(null);
  const [baseline65, setBaseline65] = useState<Record<string, any>>({});
  const [sensitivity, setSensitivity] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .stores()
      .then((r) => {
        const ref = Math.round(r.reference_weekly_budget || 411000);
        setRefBudget(ref);
        setBudget(String(Math.round((ref * 0.65) / 1000) * 1000));
      })
      .catch(() => {});
    api
      .monitoring()
      .then((m) => {
        setSensitivity(m.sensitivity || null);
        const rows = m.backtest?.scenarios?.constrained_65pct || [];
        const map: Record<string, any> = {};
        rows.forEach((r: any) => {
          map[r.policy_name] = r;
        });
        setBaseline65(map);
      })
      .catch(() => {});
  }, []);

  async function handleRun(e?: React.FormEvent) {
    if (e) e.preventDefault();
    const numB = Number(budget);
    if (!Number.isFinite(numB) || numB <= 0) {
      setError("Budget per cycle must be a positive number.");
      return;
    }
    setRunning(true);
    setError(null);
    try {
      const res = await api.simulate({
        budget_per_cycle: numB,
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

  // Precomputed penalty sweep grouped bar chart
  const penChart: any[] = [];
  if (sensitivity?.penalty_multiplier_sweep) {
    const mults = Array.from(
      new Set(sensitivity.penalty_multiplier_sweep.map((r: any) => r.penalty_multiplier))
    ).sort((a: any, b: any) => Number(a) - Number(b));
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

  // Precomputed delay sweep chart
  const delayChart: any[] = [];
  if (sensitivity?.delivery_delay_sweep) {
    const delays = Array.from(
      new Set(sensitivity.delivery_delay_sweep.map((r: any) => r.delivery_delay_days))
    ).sort((a: any, b: any) => Number(a) - Number(b));
    for (const d of delays) {
      const row: any = { delay: `+${d}d` };
      for (const r of sensitivity.delivery_delay_sweep) {
        if (r.delivery_delay_days === d) {
          row[r.policy_name] = Math.round(r.total_operational_cost);
        }
      }
      delayChart.push(row);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="What-If Inventory Simulator"
        subtitle="Chronological 137-day replay on observed Favorita test demand — stress-test policies against budget caps, demand shocks, supplier delays & cost ratios"
        badges={["USER_INPUT", "OBSERVED", "SIMULATED"]}
      />

      <form onSubmit={handleRun} className="surface p-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label
              htmlFor="sim-budget"
              className="mb-1 flex items-center justify-between text-[11px] font-medium uppercase tracking-[0.04em] text-[var(--text-muted)]"
            >
              <span>Budget / Cycle</span>
              <span className="font-mono normal-case">Ref {fmtCompact(refBudget)}</span>
            </label>
            <input
              id="sim-budget"
              type="number"
              min={1}
              step="any"
              className="field-input tabular-nums w-full font-mono"
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
            />
          </div>

          <div>
            <label
              htmlFor="sim-demand"
              className="mb-1 block text-[11px] font-medium uppercase tracking-[0.04em] text-[var(--text-muted)]"
            >
              Demand Shock:{" "}
              <strong className="font-mono text-[var(--text-primary)]">{demandMult.toFixed(2)}×</strong>
            </label>
            <input
              id="sim-demand"
              type="range"
              min={0.7}
              max={1.5}
              step={0.05}
              value={demandMult}
              onChange={(e) => setDemandMult(Number(e.target.value))}
              className="range-teal mt-2 w-full"
            />
          </div>

          <div>
            <label
              htmlFor="sim-delay"
              className="mb-1 block text-[11px] font-medium uppercase tracking-[0.04em] text-[var(--text-muted)]"
            >
              Delivery Delay:{" "}
              <strong className="font-mono text-[var(--text-primary)]">+{delayDays}d</strong>
            </label>
            <input
              id="sim-delay"
              type="range"
              min={0}
              max={4}
              step={1}
              value={delayDays}
              onChange={(e) => setDelayDays(Number(e.target.value))}
              className="range-teal mt-2 w-full"
            />
          </div>

          <div>
            <label
              htmlFor="sim-penalty"
              className="mb-1 block text-[11px] font-medium uppercase tracking-[0.04em] text-[var(--text-muted)]"
            >
              Stockout Penalty:{" "}
              <strong className="font-mono text-[var(--text-primary)]">{penaltyMult}×</strong>
            </label>
            <input
              id="sim-penalty"
              type="range"
              min={0.5}
              max={5.0}
              step={0.5}
              value={penaltyMult}
              onChange={(e) => setPenaltyMult(Number(e.target.value))}
              className="range-teal mt-2 w-full"
            />
          </div>

          <div>
            <label
              htmlFor="sim-holding"
              className="mb-1 block text-[11px] font-medium uppercase tracking-[0.04em] text-[var(--text-muted)]"
            >
              Holding Mult.:{" "}
              <strong className="font-mono text-[var(--text-primary)]">{holdMult}×</strong>
            </label>
            <input
              id="sim-holding"
              type="range"
              min={0.5}
              max={3.0}
              step={0.25}
              value={holdMult}
              onChange={(e) => setHoldMult(Number(e.target.value))}
              className="range-teal mt-2 w-full"
            />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-hairline)] pt-4">
          <p className="text-[12px] text-[var(--text-secondary)]">
            Replays all 810 SKUs across 137 test days (~10–25s to solve 20 weekly MILP cycles). Compares deltas against the 65% budget baseline.
          </p>
          <button type="submit" disabled={running} className="btn-primary">
            {running ? "Running 137-Day Replay…" : "Run What-If Simulation"}
          </button>
        </div>
      </form>

      {error ? <ErrorState message={error} /> : null}

      {simResult ? (
        <div className="space-y-5">
          <section className="surface overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] px-5 py-3.5">
              <div>
                <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
                  Scenario Outcome vs. 65% Baseline (Run #{simResult.run_id})
                </h2>
                <p className="text-[12px] text-[var(--text-secondary)]">
                  Delta shows change relative to reference 65% budget run (negative cost delta = lower cost)
                </p>
              </div>
              <ProvenanceTag tier="SIMULATED" />
            </div>
            <div className="overflow-x-auto" tabIndex={0} aria-label="Simulation outcome comparison table">
              <table className="w-full text-left text-[12.5px]">
                <thead className="border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[11px] uppercase tracking-[0.04em] text-[var(--text-secondary)]">
                  <tr>
                    <th scope="col" className="px-4 py-2.5 font-medium">Policy</th>
                    <th scope="col" className="px-4 py-2.5 text-right font-medium">Total Op. Cost</th>
                    <th scope="col" className="px-4 py-2.5 text-right font-medium">Δ vs 65% Base</th>
                    <th scope="col" className="px-4 py-2.5 text-right font-medium">Holding</th>
                    <th scope="col" className="px-4 py-2.5 text-right font-medium">Stockout</th>
                    <th scope="col" className="px-4 py-2.5 text-right font-medium">Fill Rate</th>
                    <th scope="col" className="px-4 py-2.5 text-right font-medium">Budget Util</th>
                    <th scope="col" className="px-4 py-2.5 text-right font-medium">Viol.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {simResult.metrics.map((m: any) => {
                    const baseCost = baseline65[m.policy_name]?.total_operational_cost;
                    const delta =
                      baseCost && baseCost > 0
                        ? ((m.total_operational_cost - baseCost) / baseCost) * 100
                        : null;
                    return (
                      <tr key={m.policy_name} className="hover:bg-[var(--bg-hover)]">
                        <td className="px-4 py-2.5 font-medium text-[var(--text-primary)]">
                          {POLICY_LABELS[m.policy_name] || m.policy_name}
                        </td>
                        <td className="tabular-nums px-4 py-2.5 text-right font-mono font-semibold">
                          {fmtNum(m.total_operational_cost, 0)}
                        </td>
                        <td
                          className={`tabular-nums px-4 py-2.5 text-right font-mono font-medium ${
                            delta === null
                              ? "text-[var(--text-muted)]"
                              : delta <= 0
                              ? "text-[var(--low-fg)]"
                              : "text-[var(--critical-fg)]"
                          }`}
                        >
                          {delta === null ? "—" : `${delta > 0 ? "+" : ""}${delta.toFixed(1)}%`}
                        </td>
                        <td className="tabular-nums px-4 py-2.5 text-right font-mono">
                          {fmtNum(m.total_holding_cost, 0)}
                        </td>
                        <td className="tabular-nums px-4 py-2.5 text-right font-mono">
                          {fmtNum(m.total_stockout_cost, 0)}
                        </td>
                        <td className="tabular-nums px-4 py-2.5 text-right font-mono font-medium text-[var(--accent-primary)]">
                          {fmtPct(m.fill_rate, 2)}
                        </td>
                        <td className="tabular-nums px-4 py-2.5 text-right font-mono">
                          {fmtPct(m.avg_budget_utilization, 1)}
                        </td>
                        <td className="tabular-nums px-4 py-2.5 text-right font-mono">
                          {m.budget_violations}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <ChartCard
            title="Cumulative Operational Cost Trajectory"
            subtitle="Lower curve indicates lower cumulative holding + stockout cost over 137 test days"
            provenance="SIMULATED"
          >
            <div className="h-[300px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trajData} margin={{ top: 10, right: 16, left: 4, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="2 3" stroke="#e0ddd4" vertical={false} />
                  <XAxis
                    dataKey="date"
                    tick={{ fontSize: 11, fill: "#5d6773" }}
                    minTickGap={28}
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
                    formatter={(v: any) => fmtNum(Number(v), 0)}
                  />
                  <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }} />
                  {Object.keys(simResult.trajectories).map((pol) => (
                    <Line
                      key={pol}
                      type="monotone"
                      dataKey={pol}
                      name={POLICY_LABELS[pol] || pol}
                      stroke={LINE_COLORS[pol] || "#4a3468"}
                      strokeWidth={2}
                      dot={false}
                      isAnimationActive={false}
                    />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </div>
          </ChartCard>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {penChart.length > 0 ? (
          <ChartCard
            title="Sensitivity: Stockout Penalty (p/c) vs. Op. Cost"
            subtitle="Precomputed 137-day test sweep at 65% budget across penalty multipliers"
            provenance="SIMULATED"
          >
            <div className="h-[280px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={penChart} margin={{ top: 10, right: 12, left: 4, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="2 3" stroke="#e0ddd4" vertical={false} />
                  <XAxis
                    dataKey="mult"
                    tick={{ fontSize: 12, fill: "#4c5561" }}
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
                    formatter={(v: any) => fmtNum(Number(v), 0)}
                  />
                  <Legend wrapperStyle={{ fontSize: "11.5px", paddingTop: "6px" }} />
                  <Bar dataKey="hist_avg" name="Hist. Avg" fill="#9b1c1c" radius={[3, 3, 0, 0]} isAnimationActive={false} />
                  <Bar dataKey="point_lgbm" name="Point LightGBM" fill="#b45309" radius={[3, 3, 0, 0]} isAnimationActive={false} />
                  <Bar dataKey="prob_milp" name="LightGBM + MILP" fill="#124e4a" radius={[3, 3, 0, 0]} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </ChartCard>
        ) : null}

        {delayChart.length > 0 ? (
          <ChartCard
            title="Sensitivity: Supplier Delivery Delay vs. Op. Cost"
            subtitle="Precomputed 137-day test sweep at 65% budget across lead-time delays"
            provenance="SIMULATED"
          >
            <div className="h-[280px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={delayChart} margin={{ top: 10, right: 12, left: 4, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="2 3" stroke="#e0ddd4" vertical={false} />
                  <XAxis
                    dataKey="delay"
                    tick={{ fontSize: 12, fill: "#4c5561" }}
                    axisLine={{ stroke: "#c8c3b8" }}
                    tickLine={false}
                  />
                  <YAxis
                    domain={["dataMin - 200000", "dataMax + 200000"]}
                    tickFormatter={(v) => fmtCompact(v)}
                    tick={{ fontSize: 11, fill: "#5d6773" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={CHART_TOOLTIP_STYLE}
                    formatter={(v: any) => fmtNum(Number(v), 0)}
                  />
                  <Legend wrapperStyle={{ fontSize: "11.5px", paddingTop: "6px" }} />
                  <Bar dataKey="hist_avg" name="Hist. Avg" fill="#9b1c1c" radius={[3, 3, 0, 0]} isAnimationActive={false} />
                  <Bar dataKey="point_lgbm" name="Point LightGBM" fill="#b45309" radius={[3, 3, 0, 0]} isAnimationActive={false} />
                  <Bar dataKey="prob_milp" name="LightGBM + MILP" fill="#124e4a" radius={[3, 3, 0, 0]} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <p className="mt-2 text-[11px] text-[var(--text-muted)]">
              Note: Y-axis starts above 0 to reveal inter-policy gaps across +0d, +1d, and +2d supplier delivery delays.
            </p>
          </ChartCard>
        ) : null}
      </div>
    </div>
  );
}
