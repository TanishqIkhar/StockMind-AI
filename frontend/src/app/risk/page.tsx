"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Download } from "lucide-react";
import { api, downloadCsv, fmtNum, fmtPct } from "@/lib/api";
import {
  Drawer,
  EmptyState,
  ErrorState,
  LoadingState,
  MetricStrip,
  PageHeader,
  ProvenanceTag,
  UrgencyBadge,
} from "@/components/UI";

const TIER_BAR: Record<string, string> = {
  Critical: "#9b1c1c",
  High: "#b45309",
  Medium: "#1b4f72",
  Low: "#166534",
};

export default function RiskPage() {
  const [stores, setStores] = useState<any[]>([]);
  const [storeFilter, setStoreFilter] = useState<string>("");
  const [tierFilter, setTierFilter] = useState<string>("All");
  const [horizon, setHorizon] = useState<number>(7);
  const [minProb, setMinProb] = useState<number>(0);
  const [search, setSearch] = useState<string>("");
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedSku, setSelectedSku] = useState<any>(null);

  useEffect(() => {
    api.stores().then((r) => setStores(r.stores || [])).catch(() => {});
  }, []);

  const load = () => {
    setError(null);
    api
      .risk({
        store_nbr: storeFilter ? Number(storeFilter) : undefined,
        horizon_days: horizon,
        min_stockout_prob: minProb / 100,
      })
      .then(setData)
      .catch((e) => setError(e.message));
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeFilter, horizon, minProb]);

  const filtered = useMemo(() => {
    const rows = data?.items || [];
    const q = search.trim().toLowerCase();
    return rows.filter((it: any) => {
      if (tierFilter !== "All" && it.urgency_tier !== tierFilter) return false;
      if (!q) return true;
      return (
        `${it.store_nbr}`.includes(q) ||
        `${it.item_nbr}`.includes(q) ||
        String(it.family).toLowerCase().includes(q) ||
        String(it.sbc_class).toLowerCase().includes(q)
      );
    });
  }, [data, tierFilter, search]);

  const exportCsv = () => {
    downloadCsv(`stockmind_risk_${horizon}d.csv`, filtered, [
      { key: "store_nbr", label: "store_nbr" },
      { key: "item_nbr", label: "item_nbr" },
      { key: "family", label: "family" },
      { key: "sbc_class", label: "sbc_class" },
      { key: "on_hand", label: "on_hand_simulated" },
      { key: "on_order", label: "on_order_simulated" },
      { key: "inventory_position", label: "inventory_position" },
      { key: "expected_demand_horizon", label: "expected_demand" },
      { key: "stockout_probability", label: "stockout_prob" },
      { key: "days_of_coverage", label: "days_of_coverage" },
      { key: "urgency_tier", label: "urgency_tier" },
      { key: "risk_explanation", label: "explanation" },
    ]);
  };

  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!data) return <LoadingState label="Computing scenario-based stockout risk…" />;

  const s = data.summary;
  const tiers = [
    { key: "All", label: `All (${s.total_skus})` },
    { key: "Critical", label: `▲ Critical (${s.critical})` },
    { key: "High", label: `◆ High (${s.high})` },
    { key: "Medium", label: `● Medium (${s.medium})` },
    { key: "Low", label: `✓ Low (${s.low})` },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Stockout Risk Monitor"
        subtitle={`Scenario-based shortage probabilities P(D > IP) at origin ${data.origin_date} · Inventory position & costs are simulated deterministically per SKU`}
        badges={["ESTIMATED", "SIMULATED"]}
        actions={
          <button type="button" onClick={exportCsv} className="btn-secondary inline-flex items-center gap-1.5">
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Export CSV
          </button>
        }
      />

      <MetricStrip
        items={[
          {
            label: "Critical SKUs",
            value: fmtNum(s.critical),
            detail: "P(stockout) ≥ 60% or cover ≤ lead time",
            provenance: "ESTIMATED",
            tone: "critical",
          },
          {
            label: "High Risk SKUs",
            value: fmtNum(s.high),
            detail: "P(stockout) ≥ 35% or cover ≤ lead+2d",
            provenance: "ESTIMATED",
          },
          {
            label: "Avg Stockout Prob.",
            value: fmtPct(s.avg_stockout_prob, 1),
            detail: `Across ${s.total_skus} filtered SKUs`,
            provenance: "ESTIMATED",
          },
          {
            label: "Est. Unmet Units",
            value: fmtNum(s.total_expected_unmet, 0),
            detail: `${horizon}-day cumulative window`,
            provenance: "ESTIMATED",
          },
        ]}
      />

      <section className="surface space-y-4 p-4">
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filter by urgency tier">
          {tiers.map((t) => {
            const active = tierFilter === t.key;
            return (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTierFilter(t.key)}
                className={`rounded-md border px-2.5 py-1.5 text-[12px] font-medium transition-colors ${
                  active
                    ? "border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]"
                    : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:items-end">
          <div>
            <label htmlFor="risk-search" className="mb-1 block text-[11px] font-medium uppercase tracking-[0.04em] text-[var(--text-muted)]">
              Search SKU / Family
            </label>
            <input
              id="risk-search"
              type="search"
              className="field-input w-full"
              placeholder="e.g. GROCERY, Smooth, 155621"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div>
            <label htmlFor="risk-store" className="mb-1 block text-[11px] font-medium uppercase tracking-[0.04em] text-[var(--text-muted)]">
              Store Scope
            </label>
            <select
              id="risk-store"
              className="field-input w-full"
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
            <label htmlFor="risk-horizon" className="mb-1 block text-[11px] font-medium uppercase tracking-[0.04em] text-[var(--text-muted)]">
              Horizon Window
            </label>
            <select
              id="risk-horizon"
              className="field-input w-full"
              value={horizon}
              onChange={(e) => setHorizon(Number(e.target.value))}
            >
              <option value={7}>7 Days</option>
              <option value={14}>14 Days</option>
            </select>
          </div>

          <div>
            <label htmlFor="risk-min-prob" className="mb-1 block text-[11px] font-medium uppercase tracking-[0.04em] text-[var(--text-muted)]">
              Min Stockout Prob.: <strong className="font-mono text-[var(--text-primary)]">{minProb}%</strong>
            </label>
            <input
              id="risk-min-prob"
              type="range"
              min={0}
              max={90}
              step={5}
              value={minProb}
              onChange={(e) => setMinProb(Number(e.target.value))}
              className="range-teal mt-1.5 w-full"
            />
          </div>
        </div>
      </section>

      {filtered.length === 0 ? (
        <EmptyState
          title="No SKUs match these filters"
          description="Try widening the urgency tier, clearing the search term, or lowering the minimum stockout probability."
          action={
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                setTierFilter("All");
                setSearch("");
                setMinProb(0);
              }}
            >
              Reset Filters
            </button>
          }
        />
      ) : (
        <section className="surface overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] px-4 py-3 text-[12px] text-[var(--text-secondary)]">
            <span className="tabular-nums">
              Showing <strong className="font-medium text-[var(--text-primary)]">{Math.min(120, filtered.length)}</strong> of{" "}
              <strong className="font-medium text-[var(--text-primary)]">{filtered.length}</strong> matched SKUs
              {filtered.length > 120 ? " (export CSV for full list)" : ""}
            </span>
            <span className="text-[11px] text-[var(--text-muted)]">Click any row for SKU detail drawer</span>
          </div>

          <div className="overflow-x-auto" tabIndex={0} aria-label="Stockout risk table">
            <table className="w-full text-left text-[12.5px]">
              <thead className="border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[11px] uppercase tracking-[0.04em] text-[var(--text-secondary)]">
                <tr>
                  <th scope="col" className="px-3.5 py-2.5 font-medium">SKU</th>
                  <th scope="col" className="px-3.5 py-2.5 font-medium">Family / SBC</th>
                  <th scope="col" className="px-3.5 py-2.5 text-right font-medium">On-Hand</th>
                  <th scope="col" className="px-3.5 py-2.5 text-right font-medium">Pipeline</th>
                  <th scope="col" className="px-3.5 py-2.5 text-right font-medium">Lead</th>
                  <th scope="col" className="px-3.5 py-2.5 text-right font-medium">Exp. Dem.</th>
                  <th scope="col" className="px-3.5 py-2.5 text-right font-medium">Stockout %</th>
                  <th scope="col" className="px-3.5 py-2.5 text-right font-medium">Cover</th>
                  <th scope="col" className="px-3.5 py-2.5 font-medium">Urgency</th>
                  <th scope="col" className="px-3.5 py-2.5 font-medium">Reason Trace</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {filtered.slice(0, 120).map((it: any) => (
                  <tr
                    key={`${it.store_nbr}-${it.item_nbr}`}
                    onClick={() => setSelectedSku(it)}
                    className="cursor-pointer transition-colors hover:bg-[var(--bg-hover)]"
                  >
                    <td className="whitespace-nowrap px-3.5 py-2.5 font-mono text-[12px] font-medium text-[var(--accent-primary)]">
                      S{it.store_nbr} · #{it.item_nbr}
                    </td>
                    <td className="px-3.5 py-2.5">
                      <span className="text-[var(--text-primary)]">{it.family}</span>
                      <span className="ml-1.5 text-[11px] text-[var(--text-muted)]">({it.sbc_class})</span>
                    </td>
                    <td className="tabular-nums px-3.5 py-2.5 text-right font-mono">{it.on_hand}</td>
                    <td className="tabular-nums px-3.5 py-2.5 text-right font-mono text-[var(--medium-fg)]">
                      {it.on_order}
                    </td>
                    <td className="tabular-nums px-3.5 py-2.5 text-right font-mono">{it.lead_time_days}d</td>
                    <td className="tabular-nums px-3.5 py-2.5 text-right font-mono">
                      {fmtNum(it.expected_demand_horizon, 1)}
                    </td>
                    <td className="px-3.5 py-2.5 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <div className="hidden h-1.5 w-12 overflow-hidden rounded-full bg-[var(--bg-subtle)] sm:block">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${Math.min(100, it.stockout_probability * 100)}%`,
                              backgroundColor: TIER_BAR[it.urgency_tier] || "#1b4f72",
                            }}
                          />
                        </div>
                        <span className="tabular-nums w-9 font-mono font-medium">
                          {fmtPct(it.stockout_probability, 0)}
                        </span>
                      </div>
                    </td>
                    <td className="tabular-nums px-3.5 py-2.5 text-right font-mono">
                      {fmtNum(it.days_of_coverage, 1)}d
                    </td>
                    <td className="px-3.5 py-2.5">
                      <UrgencyBadge tier={it.urgency_tier} />
                    </td>
                    <td className="max-w-xs px-3.5 py-2.5 text-[11.5px] leading-snug text-[var(--text-secondary)]">
                      {it.risk_explanation}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <Drawer
        open={Boolean(selectedSku)}
        onClose={() => setSelectedSku(null)}
        title={selectedSku ? `Store ${selectedSku.store_nbr} · Item #${selectedSku.item_nbr}` : ""}
        subtitle={selectedSku ? `${selectedSku.family} · ${selectedSku.sbc_class} · ${selectedSku.city}` : ""}
      >
        {selectedSku ? (
          <div className="space-y-5 text-[13px]">
            <div className="flex flex-wrap items-center gap-2">
              <UrgencyBadge tier={selectedSku.urgency_tier} />
              <ProvenanceTag tier="ESTIMATED" label="Risk" />
              <ProvenanceTag tier="SIMULATED" label="Stock & Cost" />
            </div>

            <div className="surface-subtle grid grid-cols-2 gap-3 p-4">
              <div>
                <p className="text-[11px] text-[var(--text-muted)]">Stockout Probability</p>
                <p className="tabular-nums mt-0.5 font-mono text-[20px] font-semibold text-[var(--critical-fg)]">
                  {fmtPct(selectedSku.stockout_probability, 1)}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-[var(--text-muted)]">Days of Coverage</p>
                <p className="tabular-nums mt-0.5 font-mono text-[20px] font-semibold">
                  {fmtNum(selectedSku.days_of_coverage, 1)}d
                </p>
              </div>
              <div>
                <p className="text-[11px] text-[var(--text-muted)]">On-Hand + Pipeline</p>
                <p className="tabular-nums mt-0.5 font-mono font-medium">
                  {selectedSku.on_hand} + {selectedSku.on_order} = {fmtNum(selectedSku.inventory_position, 0)}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-[var(--text-muted)]">Est. Unmet ({horizon}d)</p>
                <p className="tabular-nums mt-0.5 font-mono font-medium">
                  {fmtNum(selectedSku.expected_unmet_demand, 1)} units
                </p>
              </div>
            </div>

            <div>
              <h3 className="mb-2 text-[12px] font-semibold uppercase tracking-[0.04em] text-[var(--text-muted)]">
                Forecast Demand Quantiles ({horizon}d)
              </h3>
              <div className="grid grid-cols-5 gap-2 text-center font-mono text-[12px]">
                {["p10", "p25", "p50", "p75", "p90"].map((q) => (
                  <div key={q} className="surface p-2">
                    <p className="text-[10px] uppercase text-[var(--text-muted)]">{q}</p>
                    <p className="tabular-nums mt-0.5 font-medium">{fmtNum(selectedSku[`pred_${q}`], 1)}</p>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h3 className="mb-1.5 text-[12px] font-semibold uppercase tracking-[0.04em] text-[var(--text-muted)]">
                Deterministic Explanation
              </h3>
              <p className="rounded border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-3 text-[12.5px] leading-relaxed text-[var(--text-primary)]">
                {selectedSku.risk_explanation}
              </p>
            </div>

            <div className="flex flex-wrap gap-2 pt-2">
              <Link
                href={`/forecast?store=${selectedSku.store_nbr}&item=${selectedSku.item_nbr}`}
                className="btn-primary"
              >
                Open Forecast & TreeSHAP →
              </Link>
              <Link href="/optimize" className="btn-secondary">
                Optimize Budget Allocation
              </Link>
            </div>
          </div>
        ) : null}
      </Drawer>
    </div>
  );
}
