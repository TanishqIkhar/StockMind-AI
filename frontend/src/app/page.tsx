"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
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
  LoadingState,
  MetricStrip,
  PageHeader,
  UrgencyBadge,
} from "@/components/UI";

const TIER_COLORS: Record<string, string> = {
  Critical: "#9b1c1c",
  High: "#b45309",
  Medium: "#1b4f72",
  Low: "#166534",
};

export default function OverviewPage() {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  const load = () => {
    setError(null);
    api
      .overview()
      .then(setData)
      .catch((e) => setError(e.message));
  };

  useEffect(() => {
    load();
  }, []);

  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!data) return <LoadingState label="Loading inventory overview…" />;

  const k = data.kpis;
  const btRows = (data.backtest_65pct || []).map((r: any) => ({
    name: POLICY_LABELS[r.policy_name] || r.policy_name,
    rawName: r.policy_name,
    cost: Math.round(r.total_operational_cost),
    fillRate: Number((r.fill_rate * 100).toFixed(1)),
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Inventory Overview"
        subtitle={`Decision summary for ${k.active_skus} active store-item SKUs across 5 Favorita stores · Snapshot origin ${data.origin_date}`}
        badges={["OBSERVED", "ESTIMATED", "SIMULATED"]}
        actions={
          <Link href="/optimize" className="btn-primary inline-flex items-center gap-1.5">
            Open Purchase Optimizer
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        }
      />

      <MetricStrip
        items={[
          {
            label: "Active SKUs",
            value: fmtNum(k.active_skus),
            detail: "810 active of 5×200 stratified pairs",
            provenance: "OBSERVED",
          },
          {
            label: "At-Risk SKUs",
            value: `${k.critical_risk_skus} / ${k.high_risk_skus}`,
            detail: `Critical / High · ${fmtCompact(k.total_expected_unmet_7d)} est. unmet (7d)`,
            provenance: "ESTIMATED",
            tone: "critical",
          },
          {
            label: "LightGBM 7d WAPE",
            value: fmtPct(k.lgbm_7d_wape, 2),
            detail: `vs. MA-28d baseline ${fmtPct(k.baseline_7d_wape, 2)}`,
            provenance: "ESTIMATED",
            tone: "teal",
          },
          {
            label: "CQR-SBC 80% Coverage",
            value: fmtPct(k.cqr_7d_picp80, 1),
            detail: "Nominal target 80.0% (test split)",
            provenance: "ESTIMATED",
          },
        ]}
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <ChartCard
          title="Stockout Risk Distribution"
          subtitle="SKUs by 7-day urgency tier (click Risk Monitor to filter & inspect)"
          provenance="ESTIMATED"
          rightSlot={
            <Link
              href="/risk"
              className="text-[12px] font-medium text-[var(--accent-primary)] hover:underline"
            >
              Inspect risks →
            </Link>
          }
        >
          <div className="h-[268px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data.risk_tiers}
                margin={{ top: 20, right: 16, left: 0, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="2 3" stroke="#e0ddd4" vertical={false} />
                <XAxis
                  dataKey="tier"
                  stroke="#5d6773"
                  tick={{ fontSize: 12, fill: "#4c5561" }}
                  axisLine={{ stroke: "#c8c3b8" }}
                  tickLine={false}
                />
                <YAxis
                  stroke="#5d6773"
                  tick={{ fontSize: 11, fill: "#5d6773" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={CHART_TOOLTIP_STYLE}
                  formatter={(v: any) => [`${fmtNum(Number(v))} SKUs`, "Count"]}
                />
                <Bar
                  dataKey="count"
                  radius={[4, 4, 0, 0]}
                  isAnimationActive={false}
                  maxBarSize={68}
                >
                  {data.risk_tiers.map((entry: any) => (
                    <Cell key={entry.tier} fill={TIER_COLORS[entry.tier] || "#1b4f72"} />
                  ))}
                  <LabelList
                    dataKey="count"
                    position="top"
                    fill="#161b22"
                    fontSize={12}
                    fontWeight={600}
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard
          title="Policy Operational Cost (65% Budget Backtest)"
          subtitle="137-day chronological replay · Lower cost is better · 0 budget violations"
          provenance="SIMULATED"
          rightSlot={
            <Link
              href="/simulator"
              className="text-[12px] font-medium text-[var(--accent-primary)] hover:underline"
            >
              Run What-If →
            </Link>
          }
        >
          {btRows.length > 0 ? (
            <div className="h-[268px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={btRows}
                  layout="vertical"
                  margin={{ top: 4, right: 48, left: 4, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="2 3" stroke="#e0ddd4" horizontal={false} />
                  <XAxis
                    type="number"
                    domain={[5_000_000, "dataMax"]}
                    tickFormatter={(v) => fmtCompact(v)}
                    tick={{ fontSize: 11, fill: "#5d6773" }}
                    axisLine={{ stroke: "#c8c3b8" }}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={142}
                    tick={{ fontSize: 11.5, fill: "#4c5561" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={CHART_TOOLTIP_STYLE}
                    formatter={(v: any, _n: any, props: any) => [
                      `${fmtNum(Number(v))} (Fill ${props.payload.fillRate}%)`,
                      "Op. Cost",
                    ]}
                  />
                  <Bar
                    dataKey="cost"
                    radius={[0, 4, 4, 0]}
                    isAnimationActive={false}
                    barSize={20}
                  >
                    {btRows.map((entry: any) => (
                      <Cell
                        key={entry.rawName}
                        fill={
                          entry.rawName === "prob_milp"
                            ? "#124e4a"
                            : entry.rawName === "prob_unconstrained_rep"
                            ? "#2c6e8f"
                            : "#98a2ad"
                        }
                      />
                    ))}
                    <LabelList
                      dataKey="cost"
                      position="right"
                      formatter={(v: any) => fmtCompact(Number(v))}
                      fill="#161b22"
                      fontSize={11}
                      fontWeight={500}
                    />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="py-16 text-center text-[13px] text-[var(--text-secondary)]">
              Backtest results are not yet available.
            </p>
          )}
          <p className="mt-2 text-[11px] text-[var(--text-muted)]">
            Note: X-axis starts at 5.0M to reveal real inter-policy gaps across the 5.44M–5.88M simulated range. Not verified retailer savings.
          </p>
        </ChartCard>
      </div>

      <section className="surface overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] px-5 py-4">
          <div>
            <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
              Priority Replenishment Queue (Top 10 Highest-Risk SKUs)
            </h2>
            <p className="mt-0.5 text-[12px] text-[var(--text-secondary)]">
              Ranked by scenario stockout probability and expected 7-day unmet units · Click any row to inspect forecast
            </p>
          </div>
          <Link
            href="/risk"
            className="text-[12px] font-medium text-[var(--accent-primary)] hover:underline"
          >
            View all {fmtNum(k.active_skus)} SKUs →
          </Link>
        </div>
        <div className="overflow-x-auto" tabIndex={0} aria-label="Top 10 highest-risk SKUs table">
          <table className="w-full text-left text-[12.5px]">
            <thead className="border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[11px] uppercase tracking-[0.04em] text-[var(--text-secondary)]">
              <tr>
                <th scope="col" className="px-4 py-2.5 font-medium">SKU</th>
                <th scope="col" className="px-4 py-2.5 font-medium">Family</th>
                <th scope="col" className="px-4 py-2.5 font-medium">SBC Class</th>
                <th scope="col" className="px-4 py-2.5 text-right font-medium">Inv. Pos.</th>
                <th scope="col" className="px-4 py-2.5 text-right font-medium">Exp. 7d Dem.</th>
                <th scope="col" className="px-4 py-2.5 text-right font-medium">Stockout Prob.</th>
                <th scope="col" className="px-4 py-2.5 text-right font-medium">Coverage</th>
                <th scope="col" className="px-4 py-2.5 font-medium">Urgency</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)]">
              {data.top_at_risk.map((item: any) => (
                <tr
                  key={`${item.store_nbr}-${item.item_nbr}`}
                  className="transition-colors hover:bg-[var(--bg-hover)]"
                >
                  <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[12px] font-medium">
                    <Link
                      href={`/forecast?store=${item.store_nbr}&item=${item.item_nbr}`}
                      className="text-[var(--accent-primary)] hover:underline"
                    >
                      S{item.store_nbr} · #{item.item_nbr}
                    </Link>
                  </td>
                  <td className="px-4 py-2.5 text-[var(--text-primary)]">{item.family}</td>
                  <td className="px-4 py-2.5 text-[var(--text-secondary)]">{item.sbc_class}</td>
                  <td className="tabular-nums px-4 py-2.5 text-right font-mono">
                    {fmtNum(item.inventory_position, 0)}
                  </td>
                  <td className="tabular-nums px-4 py-2.5 text-right font-mono">
                    {fmtNum(item.expected_demand_horizon, 1)}
                  </td>
                  <td className="tabular-nums px-4 py-2.5 text-right font-mono font-medium text-[var(--critical-fg)]">
                    {fmtPct(item.stockout_probability, 0)}
                  </td>
                  <td className="tabular-nums px-4 py-2.5 text-right font-mono text-[var(--text-secondary)]">
                    {fmtNum(item.days_of_coverage, 1)}d
                  </td>
                  <td className="px-4 py-2.5">
                    <UrgencyBadge tier={item.urgency_tier} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-4 py-3 text-[12px] text-[var(--text-secondary)]">
        <span className="tabular-nums">
          Reference weekly spend baseline (simulated):{" "}
          <strong className="font-mono font-medium text-[var(--text-primary)]">
            {fmtNum(k.reference_weekly_budget, 0)}
          </strong>{" "}
          · At 65% budget, LightGBM+MILP reaches{" "}
          <strong className="font-medium text-[var(--text-primary)]">
            {fmtPct(k.sim_milp_fill_rate_65pct, 1)}
          </strong>{" "}
          fill rate vs. {fmtPct(k.sim_hist_fill_rate_65pct, 1)} for Hist. Avg heuristic.
        </span>
        <Link
          href="/methodology"
          className="font-medium text-[var(--accent-primary)] hover:underline"
        >
          Data provenance & limits →
        </Link>
      </div>
    </div>
  );
}
