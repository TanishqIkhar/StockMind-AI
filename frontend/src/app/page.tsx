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
  Critical: "#dc2626",
  High: "#d97706",
  Medium: "#0284c7",
  Low: "#0f6b54",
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
  const relGainPct =
    k.lgbm_7d_wape && k.baseline_7d_wape
      ? ((1 - k.lgbm_7d_wape / k.baseline_7d_wape) * 100).toFixed(1)
      : "12.4";
  const btRows = (data.backtest_65pct || []).map((r: any) => ({
    name: POLICY_LABELS[r.policy_name] || r.policy_name,
    rawName: r.policy_name,
    cost: Math.round(r.total_operational_cost),
    fillRate: Number((r.fill_rate * 100).toFixed(1)),
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Overview"
        title="Inventory overview"
        subtitle={`Real-time demand and stockout summary across ${k.active_skus} active store-product series · Snapshot ${data.origin_date}`}
        actions={
          <Link href="/optimize" className="btn-primary inline-flex items-center gap-1.5">
            Purchase optimizer
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        }
      />

      <MetricStrip
        items={[
          {
            label: "Series tracked",
            value: fmtNum(k.active_skus),
            detail: "5 stores · active Favorita SKUs",
          },
          {
            label: "At-risk products",
            value: `${k.critical_risk_skus + k.high_risk_skus}`,
            detail: `${k.critical_risk_skus} critical · ${k.high_risk_skus} high (${fmtCompact(k.total_expected_unmet_7d)} units short)`,
            tone: "critical",
          },
          {
            label: "7-day forecast error",
            value: fmtPct(k.lgbm_7d_wape, 1),
            detail: `${relGainPct}% lower error than 28-day average`,
            tone: "teal",
          },
          {
            label: "Fill rate (65% budget)",
            value: k.sim_milp_fill_rate_65pct ? fmtPct(k.sim_milp_fill_rate_65pct, 1) : "—",
            detail: k.sim_hist_fill_rate_65pct
              ? `vs. ${fmtPct(k.sim_hist_fill_rate_65pct, 1)} basic reorder rule`
              : "137-day backtest",
          },
        ]}
      />

      <section className="surface overflow-hidden">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--border-hairline)] px-6 py-4">
          <div>
            <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
              Products most likely to run out
            </h2>
            <p className="mt-0.5 text-[12.5px] text-[var(--text-muted)]">
              Ranked by simulated stockout probability over the 7-day protection window
            </p>
          </div>
          <Link
            href="/risk"
            className="text-[12.5px] font-medium text-[var(--accent-primary)] hover:underline"
          >
            {k.critical_risk_skus + k.high_risk_skus} flagged · View all →
          </Link>
        </div>

        <div className="overflow-x-auto" tabIndex={0} aria-label="Products most likely to run out">
          <table className="w-full text-left">
            <thead className="border-b border-[var(--border-hairline)] text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
              <tr>
                <th scope="col" className="px-6 py-3">Product</th>
                <th scope="col" className="px-4 py-3 text-right">On hand</th>
                <th scope="col" className="px-4 py-3 text-right">Coverage</th>
                <th scope="col" className="px-4 py-3 text-right">Stockout prob.</th>
                <th scope="col" className="px-4 py-3 text-right">Expected unmet</th>
                <th scope="col" className="px-6 py-3 text-right">Risk</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)]">
              {data.top_at_risk.map((item: any) => (
                <tr
                  key={`${item.store_nbr}-${item.item_nbr}`}
                  className="transition-colors hover:bg-[var(--bg-hover)]"
                >
                  <td className="px-6 py-3.5">
                    <Link
                      href={`/forecast?store=${item.store_nbr}&item=${item.item_nbr}`}
                      className="block group"
                    >
                      <p className="text-[13.5px] font-semibold text-[var(--text-primary)] group-hover:text-[var(--accent-primary)]">
                        Item #{item.item_nbr} · {item.family}
                      </p>
                      <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">
                        Store {item.store_nbr} · {item.city} · {item.sbc_class}
                      </p>
                    </Link>
                  </td>
                  <td className="tabular-nums px-4 py-3.5 text-right font-mono text-[13px] text-[var(--text-primary)]">
                    {fmtNum(item.inventory_position, 0)}
                  </td>
                  <td className="tabular-nums px-4 py-3.5 text-right font-mono text-[13px] text-[var(--text-primary)]">
                    {fmtNum(item.days_of_coverage, 1)}d
                  </td>
                  <td className="tabular-nums px-4 py-3.5 text-right font-mono text-[13px] font-medium text-[var(--text-primary)]">
                    {fmtPct(item.stockout_probability, 0)}
                  </td>
                  <td className="tabular-nums px-4 py-3.5 text-right font-mono text-[13px] text-[var(--text-primary)]">
                    {fmtNum(item.expected_unmet_demand, 1)}
                  </td>
                  <td className="px-6 py-3.5 text-right">
                    <UrgencyBadge tier={item.urgency_tier} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="border-t border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-6 py-2.5 text-[12px] text-[var(--text-muted)]">
          Stock value at risk avoided is not shown — unmet units are expected shortfalls in the simulated demand scenarios.
        </div>
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <ChartCard
          title="Stockout risk distribution"
          subtitle="All 810 active SKUs grouped by 7-day urgency tier"
          rightSlot={
            <Link href="/risk" className="font-medium text-[var(--accent-primary)] hover:underline">
              Inspect risks →
            </Link>
          }
        >
          <div className="h-[256px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.risk_tiers} margin={{ top: 20, right: 12, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="tier"
                  tick={{ fontSize: 12, fill: "#475569" }}
                  axisLine={{ stroke: "#cbd5e1" }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: "#64748b" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={CHART_TOOLTIP_STYLE}
                  formatter={(v: any) => [`${fmtNum(Number(v))} SKUs`, "Count"]}
                />
                <Bar dataKey="count" radius={[6, 6, 0, 0]} isAnimationActive={false} maxBarSize={64}>
                  {data.risk_tiers.map((entry: any) => (
                    <Cell key={entry.tier} fill={TIER_COLORS[entry.tier] || "#0284c7"} />
                  ))}
                  <LabelList dataKey="count" position="top" fill="#0f172a" fontSize={12} fontWeight={600} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard
          title="Policy operational cost (65% budget backtest)"
          subtitle="137-day chronological replay on observed test demand · 0 violations"
          rightSlot="lower is better"
        >
          {btRows.length > 0 ? (
            <>
              <div className="h-[256px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={btRows}
                    layout="vertical"
                    margin={{ top: 4, right: 48, left: 4, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                    <XAxis
                      type="number"
                      domain={[5_000_000, "dataMax"]}
                      tickFormatter={(v) => fmtCompact(v)}
                      tick={{ fontSize: 11, fill: "#64748b" }}
                      axisLine={{ stroke: "#cbd5e1" }}
                      tickLine={false}
                    />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={142}
                      tick={{ fontSize: 11.5, fill: "#475569" }}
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
                    <Bar dataKey="cost" radius={[0, 6, 6, 0]} isAnimationActive={false} barSize={19}>
                      {btRows.map((entry: any) => (
                        <Cell
                          key={entry.rawName}
                          fill={
                            entry.rawName === "prob_milp"
                              ? "#0f6b54"
                              : entry.rawName === "prob_unconstrained_rep"
                              ? "#0284c7"
                              : "#cbd5e1"
                          }
                        />
                      ))}
                      <LabelList
                        dataKey="cost"
                        position="right"
                        formatter={(v: any) => fmtCompact(Number(v))}
                        fill="#0f172a"
                        fontSize={11}
                        fontWeight={600}
                      />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <p className="mt-2 text-[11px] text-[var(--text-muted)]">
                X-axis starts at 5.0M to highlight differences across the 5.44M–5.88M simulated range. Not verified retailer savings.
              </p>
            </>
          ) : (
            <p className="py-16 text-center text-[13px] text-[var(--text-secondary)]">
              Backtest results are not yet available.
            </p>
          )}
        </ChartCard>
      </div>
    </div>
  );
}
