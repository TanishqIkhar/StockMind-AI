"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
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
import { api, fmtNum, fmtPct, POLICY_LABELS } from "@/lib/api";
import { ErrorState, KpiCard, LoadingState, PageHeader, ProvenanceBadge } from "@/components/UI";

const TIER_COLORS: Record<string, string> = {
  Critical: "#fb7185",
  High: "#fbbf24",
  Medium: "#38bdf8",
  Low: "#34d399",
};

export default function OverviewPage() {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .overview()
      .then(setData)
      .catch((e) => setError(e.message));
  }, []);

  if (error) return <ErrorState message={error} />;
  if (!data) return <LoadingState label="Loading inventory overview from FastAPI..." />;

  const k = data.kpis;
  const btRows = (data.backtest_65pct || []).map((r: any) => ({
    name: POLICY_LABELS[r.policy_name] || r.policy_name,
    rawName: r.policy_name,
    cost: r.total_operational_cost,
    fillRate: Number((r.fill_rate * 100).toFixed(1)),
  }));

  return (
    <div>
      <PageHeader
        title="Inventory Overview"
        subtitle={`Real-time decision summary for ${k.active_skus} store-item SKUs across 5 Favorita stores (snapshot origin: ${data.origin_date})`}
        badges={["OBSERVED", "ESTIMATED", "SIMULATED"]}
      />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          title="Active SKUs"
          value={fmtNum(k.active_skus)}
          subtitle="5 stores × 200 SBC-stratified items"
          provenance="OBSERVED"
          accent="emerald"
        />
        <KpiCard
          title="At-Risk (Critical / High)"
          value={`${k.critical_risk_skus} / ${k.high_risk_skus}`}
          subtitle={`${fmtNum(k.total_expected_unmet_7d, 1)} est. unmet units (7d)`}
          provenance="ESTIMATED"
          accent="rose"
        />
        <KpiCard
          title="LightGBM 7d WAPE"
          value={fmtPct(k.lgbm_7d_wape, 2)}
          subtitle={`vs. MA-28d baseline ${fmtPct(k.baseline_7d_wape, 2)}`}
          provenance="ESTIMATED"
          accent="sky"
        />
        <KpiCard
          title="CQR-SBC 80% Coverage"
          value={fmtPct(k.cqr_7d_picp80, 1)}
          subtitle="Target: 80.0% (test split, calibrated)"
          provenance="ESTIMATED"
          accent="violet"
        />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
        <KpiCard
          title="Ref. Weekly Spend Baseline"
          value={fmtNum(k.reference_weekly_budget, 0)}
          subtitle="Train-mean weekly procurement units"
          provenance="SIMULATED"
          accent="amber"
        />
        <KpiCard
          title="MILP Policy Cost (65% Budget)"
          value={k.sim_milp_cost_65pct ? fmtNum(k.sim_milp_cost_65pct, 0) : "Running..."}
          subtitle={
            k.sim_hist_cost_65pct
              ? `vs. Hist. Avg ${fmtNum(k.sim_hist_cost_65pct, 0)}`
              : "Backtest computing"
          }
          provenance="SIMULATED"
          accent="emerald"
        />
        <KpiCard
          title="MILP Fill Rate (65% Budget)"
          value={k.sim_milp_fill_rate_65pct ? fmtPct(k.sim_milp_fill_rate_65pct, 1) : "Running..."}
          subtitle={
            k.sim_hist_fill_rate_65pct
              ? `vs. Hist. Avg ${fmtPct(k.sim_hist_fill_rate_65pct, 1)}`
              : "137-day test simulation"
          }
          provenance="SIMULATED"
          accent="sky"
        />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="card p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-white">Stockout Risk Distribution</h2>
              <p className="text-xs text-slate-400">SKUs grouped by urgency tier (7d horizon)</p>
            </div>
            <ProvenanceBadge tier="ESTIMATED" />
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.risk_tiers}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e2a42" />
                <XAxis dataKey="tier" stroke="#94a3b8" fontSize={12} />
                <YAxis stroke="#94a3b8" fontSize={12} />
                <Tooltip
                  contentStyle={{
                    background: "#0f172a",
                    border: "1px solid #334155",
                    borderRadius: "8px",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                  {data.risk_tiers.map((entry: any) => (
                    <Cell key={entry.tier} fill={TIER_COLORS[entry.tier] || "#38bdf8"} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-white">
                Policy Operational Cost (65% Budget Backtest)
              </h2>
              <p className="text-xs text-slate-400">
                Lower is better — identical initial stock & costs
              </p>
            </div>
            <ProvenanceBadge tier="SIMULATED" />
          </div>
          {btRows.length > 0 ? (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={btRows} layout="vertical" margin={{ left: 20, right: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e2a42" />
                  <XAxis type="number" stroke="#94a3b8" fontSize={11} />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={150}
                    stroke="#94a3b8"
                    fontSize={11}
                  />
                  <Tooltip
                    formatter={(v: any) => fmtNum(Number(v), 0)}
                    contentStyle={{
                      background: "#0f172a",
                      border: "1px solid #334155",
                      borderRadius: "8px",
                      fontSize: "12px",
                    }}
                  />
                  <Bar dataKey="cost" radius={[0, 6, 6, 0]}>
                    {btRows.map((entry: any) => (
                      <Cell
                        key={entry.rawName}
                        fill={entry.rawName === "prob_milp" ? "#34d399" : "#38bdf8"}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="py-16 text-center text-sm text-slate-400">
              Backtest results will appear once Week 8 simulation finishes.
            </p>
          )}
        </div>
      </div>

      <div className="card mt-6 overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold text-white">Top 10 Highest-Risk SKUs</h2>
            <p className="text-xs text-slate-400">
              Sorted by stockout probability and expected unmet 7-day demand
            </p>
          </div>
          <Link href="/risk" className="text-xs font-medium text-sky-400 hover:text-sky-300">
            View all risks →
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-900/60 text-slate-400">
              <tr>
                <th className="px-4 py-2.5">Store / Item</th>
                <th className="px-4 py-2.5">Family</th>
                <th className="px-4 py-2.5">SBC</th>
                <th className="px-4 py-2.5 text-right">IP (Stock+Pipe)</th>
                <th className="px-4 py-2.5 text-right">Exp. 7d Dem.</th>
                <th className="px-4 py-2.5 text-right">Stockout Prob.</th>
                <th className="px-4 py-2.5 text-right">Coverage</th>
                <th className="px-4 py-2.5">Urgency</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {data.top_at_risk.map((item: any) => (
                <tr key={`${item.store_nbr}-${item.item_nbr}`} className="hover:bg-slate-800/30">
                  <td className="px-4 py-2.5 font-mono text-slate-200">
                    S{item.store_nbr} · #{item.item_nbr}
                  </td>
                  <td className="px-4 py-2.5 text-slate-300">{item.family}</td>
                  <td className="px-4 py-2.5 text-slate-400">{item.sbc_class}</td>
                  <td className="px-4 py-2.5 text-right font-mono">{fmtNum(item.inventory_position, 0)}</td>
                  <td className="px-4 py-2.5 text-right font-mono">
                    {fmtNum(item.expected_demand_horizon, 1)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono text-rose-300">
                    {fmtPct(item.stockout_probability, 0)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono">
                    {fmtNum(item.days_of_coverage, 1)}d
                  </td>
                  <td className="px-4 py-2.5">
                    <span
                      className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
                      style={{
                        backgroundColor: `${TIER_COLORS[item.urgency_tier]}22`,
                        color: TIER_COLORS[item.urgency_tier],
                      }}
                    >
                      {item.urgency_tier}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
