"use client";

import React, { useEffect, useState } from "react";
import { api, fmtNum, fmtPct } from "@/lib/api";
import { ErrorState, KpiCard, LoadingState, PageHeader } from "@/components/UI";

const TIER_COLORS: Record<string, string> = {
  Critical: "#fb7185",
  High: "#fbbf24",
  Medium: "#38bdf8",
  Low: "#34d399",
};

export default function RiskPage() {
  const [stores, setStores] = useState<any[]>([]);
  const [storeFilter, setStoreFilter] = useState<string>("");
  const [horizon, setHorizon] = useState<number>(7);
  const [minProb, setMinProb] = useState<number>(0);
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.stores().then((r) => setStores(r.stores || [])).catch(() => {});
  }, []);

  useEffect(() => {
    setError(null);
    api
      .risk({
        store_nbr: storeFilter ? Number(storeFilter) : undefined,
        horizon_days: horizon,
        min_stockout_prob: minProb / 100,
      })
      .then(setData)
      .catch((e) => setError(e.message));
  }, [storeFilter, horizon, minProb]);

  if (error) return <ErrorState message={error} />;
  if (!data) return <LoadingState label="Computing scenario-based stockout risk..." />;

  const s = data.summary;
  return (
    <div>
      <PageHeader
        title="Stockout Risk Monitor"
        subtitle={`Scenario-based shortage probabilities P(D > IP) at origin ${data.origin_date}`}
        badges={["ESTIMATED", "SIMULATED"]}
      />

      <div className="mb-6 grid grid-cols-1 gap-4 md:grid-cols-4">
        <KpiCard title="Critical SKUs" value={fmtNum(s.critical)} accent="rose" provenance="ESTIMATED" />
        <KpiCard title="High Risk SKUs" value={fmtNum(s.high)} accent="amber" provenance="ESTIMATED" />
        <KpiCard
          title="Avg Stockout Prob."
          value={fmtPct(s.avg_stockout_prob, 1)}
          accent="sky"
          provenance="ESTIMATED"
        />
        <KpiCard
          title="Est. Unmet Units"
          value={fmtNum(s.total_expected_unmet, 0)}
          subtitle={`${horizon}-day cumulative window`}
          accent="violet"
          provenance="ESTIMATED"
        />
      </div>

      <div className="card mb-5 flex flex-wrap items-end gap-4 p-4">
        <div>
          <label className="mb-1 block text-xs text-slate-400">Store Filter</label>
          <select
            className="input-dark"
            value={storeFilter}
            onChange={(e) => setStoreFilter(e.target.value)}
          >
            <option value="">All 5 Stores</option>
            {stores.map((st) => (
              <option key={st.store_nbr} value={st.store_nbr}>
                Store {st.store_nbr} ({st.city}, Type {st.store_type})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs text-slate-400">Horizon</label>
          <select
            className="input-dark"
            value={horizon}
            onChange={(e) => setHorizon(Number(e.target.value))}
          >
            <option value={7}>7 Days</option>
            <option value={14}>14 Days</option>
          </select>
        </div>

        <div className="min-w-[200px]">
          <label className="mb-1 block text-xs text-slate-400">
            Min Stockout Probability: <strong className="text-white">{minProb}%</strong>
          </label>
          <input
            type="range"
            min={0}
            max={90}
            step={5}
            value={minProb}
            onChange={(e) => setMinProb(Number(e.target.value))}
            className="w-full accent-sky-400"
          />
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-900/70 text-slate-400">
              <tr>
                <th className="px-3 py-2.5">SKU</th>
                <th className="px-3 py-2.5">Family / SBC</th>
                <th className="px-3 py-2.5 text-right">On-Hand</th>
                <th className="px-3 py-2.5 text-right">Pipeline</th>
                <th className="px-3 py-2.5 text-right">Lead Time</th>
                <th className="px-3 py-2.5 text-right">Exp. Dem.</th>
                <th className="px-3 py-2.5 text-right">Stockout %</th>
                <th className="px-3 py-2.5 text-right">Coverage</th>
                <th className="px-3 py-2.5">Urgency</th>
                <th className="px-3 py-2.5">Deterministic Explanation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {data.items.slice(0, 100).map((it: any) => (
                <tr key={`${it.store_nbr}-${it.item_nbr}`} className="hover:bg-slate-800/30">
                  <td className="px-3 py-2.5 font-mono text-slate-200 whitespace-nowrap">
                    S{it.store_nbr} · #{it.item_nbr}
                  </td>
                  <td className="px-3 py-2.5 text-slate-300">
                    {it.family}
                    <span className="ml-1.5 text-[10px] text-slate-500">({it.sbc_class})</span>
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono">{it.on_hand}</td>
                  <td className="px-3 py-2.5 text-right font-mono text-sky-300">{it.on_order}</td>
                  <td className="px-3 py-2.5 text-right font-mono">{it.lead_time_days}d</td>
                  <td className="px-3 py-2.5 text-right font-mono">
                    {fmtNum(it.expected_demand_horizon, 1)}
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <div className="flex items-center justify-end gap-2">
                      <div className="h-1.5 w-14 overflow-hidden rounded-full bg-slate-800">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.min(100, it.stockout_probability * 100)}%`,
                            backgroundColor: TIER_COLORS[it.urgency_tier],
                          }}
                        />
                      </div>
                      <span className="w-9 font-mono text-slate-100">
                        {fmtPct(it.stockout_probability, 0)}
                      </span>
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono">
                    {fmtNum(it.days_of_coverage, 1)}d
                  </td>
                  <td className="px-3 py-2.5">
                    <span
                      className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
                      style={{
                        backgroundColor: `${TIER_COLORS[it.urgency_tier]}22`,
                        color: TIER_COLORS[it.urgency_tier],
                      }}
                    >
                      {it.urgency_tier}
                    </span>
                  </td>
                  <td className="max-w-xs px-3 py-2.5 text-[11px] text-slate-400">
                    {it.risk_explanation}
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
