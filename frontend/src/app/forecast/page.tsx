"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api, CHART_TOOLTIP_STYLE, fmtNum, fmtPct } from "@/lib/api";
import { ChartCard, ErrorState, LoadingState, PageHeader } from "@/components/UI";

function ForecastInner() {
  const searchParams = useSearchParams();
  const [skus, setSkus] = useState<any[]>([]);
  const [search, setSearch] = useState<string>("");
  const [selectedKey, setSelectedKey] = useState<string>("");
  const [horizon, setHorizon] = useState<number>(7);
  const [driverTab, setDriverTab] = useState<"shap" | "gain">("shap");
  const [detail, setDetail] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(false);

  useEffect(() => {
    api
      .skus()
      .then((res) => {
        const list = res.items || [];
        setSkus(list);
        const qStore = searchParams.get("store");
        const qItem = searchParams.get("item");
        if (qStore && qItem) {
          const candidate = `${qStore}:${qItem}`;
          if (list.some((s: any) => `${s.store_nbr}:${s.item_nbr}` === candidate)) {
            setSelectedKey(candidate);
            return;
          }
        }
        if (list.length > 0) {
          setSelectedKey(`${list[0].store_nbr}:${list[0].item_nbr}`);
        }
      })
      .catch((e) => setError(e.message));
  }, [searchParams]);

  const filteredSkus = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return skus;
    return skus.filter(
      (s) =>
        `${s.store_nbr}`.includes(q) ||
        `${s.item_nbr}`.includes(q) ||
        String(s.family).toLowerCase().includes(q) ||
        String(s.sbc_class).toLowerCase().includes(q) ||
        String(s.city).toLowerCase().includes(q)
    );
  }, [skus, search]);

  useEffect(() => {
    if (!selectedKey) return;
    const [st, it] = selectedKey.split(":").map(Number);
    setLoading(true);
    setError(null);
    api
      .forecast(st, it, horizon)
      .then(setDetail)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [selectedKey, horizon]);

  const fanData = (detail?.cumulative_forecasts_test || []).map((r: any) => ({
    ...r,
    band_base: r.cqr_p10,
    band_width: Math.max(0, Number((r.cqr_p90 - r.cqr_p10).toFixed(2))),
  }));

  const shapDrivers = detail?.shap_drivers?.top_drivers || [];
  const gainFeatures = (detail?.lgbm_top_features_gain || []).slice(0, 10);
  const gainMax = gainFeatures.length
    ? Math.max(...gainFeatures.map((f: any) => Number(f.gain_pct) || 0))
    : 10;

  const qSum = detail?.latest_quantile_summary;
  const skuAcc = detail?.sku_test_accuracy;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Demand Forecasting"
        title="Demand forecasting"
        subtitle="Multi-day demand projections with a calibrated 80% uncertainty range and per-product forecast drivers"
      />

      {/* Clean two-part selector bar matching reference screenshot 2 */}
      <section className="surface flex flex-col gap-4 p-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-end">
          <div className="sm:w-56">
            <label
              htmlFor="sku-search"
              className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]"
            >
              Filter series ({filteredSkus.length})
            </label>
            <input
              id="sku-search"
              type="search"
              placeholder="ID, family, city, SBC…"
              className="field-input w-full"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="flex-1 min-w-[260px]">
            <label
              htmlFor="sku-select"
              className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]"
            >
              Store–product series
            </label>
            <select
              id="sku-select"
              className="field-input w-full text-[13px] font-medium"
              value={selectedKey}
              onChange={(e) => setSelectedKey(e.target.value)}
            >
              {filteredSkus.map((s) => (
                <option key={`${s.store_nbr}:${s.item_nbr}`} value={`${s.store_nbr}:${s.item_nbr}`}>
                  Item #{s.item_nbr} ({s.family}) — Store {s.store_nbr} · {s.city} · {s.sbc_class}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
            Horizon
          </span>
          <div className="inline-flex rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-1">
            {[7, 14].map((h) => (
              <button
                key={h}
                type="button"
                onClick={() => setHorizon(h)}
                aria-pressed={horizon === h}
                className={`rounded-md px-3.5 py-1.5 text-[12.5px] font-medium transition-colors ${
                  horizon === h
                    ? "bg-[var(--accent-primary)] text-white shadow-xs"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {h} days
              </button>
            ))}
          </div>
        </div>
      </section>

      {error ? <ErrorState message={error} /> : null}

      {loading || !detail ? (
        <LoadingState label="Loading SKU history, quantiles & TreeSHAP drivers…" />
      ) : (
        <div className="space-y-5">
          {/* Primary Fan Chart matching reference screenshot 2 */}
          <ChartCard
            title={`Item #${detail.sku.item_nbr} · ${detail.sku.family} · Store ${detail.sku.store_nbr} (${detail.sku.city})`}
            subtitle={`${horizon}-day demand forecast vs. actual sales · ${detail.sku.sbc_class} demand pattern · ${
              detail.sku.perishable ? "Perishable (1d lead)" : "Non-perishable (3d lead)"
            }`}
            rightSlot={
              <div className="flex flex-wrap items-center gap-4 text-[12px] text-[var(--text-secondary)]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-[2px] w-4 bg-[#0f172a]" />
                  actual
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-0 w-4 border-t-2 border-dashed border-[#0f6b54]" />
                  median
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-3 w-4 rounded-xs bg-[#0f6b54]/20" />
                  80% range
                </span>
              </div>
            }
          >
            <div className="h-[320px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={fanData} margin={{ top: 10, right: 16, left: 0, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis
                    dataKey="origin_date"
                    tick={{ fontSize: 11, fill: "#64748b" }}
                    minTickGap={28}
                    axisLine={{ stroke: "#cbd5e1" }}
                    tickLine={false}
                  />
                  <YAxis tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                  <Area
                    type="monotone"
                    dataKey="band_base"
                    stackId="band"
                    stroke="none"
                    fill="transparent"
                    isAnimationActive={false}
                  />
                  <Area
                    type="monotone"
                    dataKey="band_width"
                    stackId="band"
                    stroke="none"
                    fill="#0f6b54"
                    fillOpacity={0.14}
                    name="CQR-SBC 80% Band"
                    isAnimationActive={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="actual_cum"
                    stroke="#0f172a"
                    strokeWidth={2}
                    dot={false}
                    name={`Actual ${horizon}d Sum`}
                    isAnimationActive={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="p50"
                    stroke="#0f6b54"
                    strokeDasharray="4 4"
                    strokeWidth={2}
                    dot={false}
                    name="LightGBM P50"
                    isAnimationActive={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="ma28_point"
                    stroke="#d97706"
                    strokeWidth={1.3}
                    strokeOpacity={0.7}
                    dot={false}
                    name="MA-28d Baseline"
                    isAnimationActive={false}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </ChartCard>

          {/* Dual hairline key-value summary cards matching reference screenshot 4 */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {qSum ? (
              <section className="surface p-6">
                <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                  Cumulative demand over {horizon} days
                </h2>
                <p className="mt-0.5 text-[12.5px] text-[var(--text-muted)]">
                  Latest forecast window ({qSum.origin_date} → {qSum.target_end_date})
                </p>
                <dl className="mt-4 divide-y divide-[var(--border-hairline)] text-[13px]">
                  <div className="flex items-center justify-between py-2.5">
                    <dt className="text-[var(--text-secondary)]">Low estimate (P10)</dt>
                    <dd className="tabular-nums font-mono font-semibold text-[var(--text-primary)]">
                      {fmtNum(qSum.cqr_p10, 1)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-2.5">
                    <dt className="text-[var(--text-secondary)]">Median forecast (P50)</dt>
                    <dd className="tabular-nums font-mono font-semibold text-[var(--text-primary)]">
                      {fmtNum(qSum.p50, 1)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-2.5">
                    <dt className="text-[var(--text-secondary)]">High estimate (P90)</dt>
                    <dd className="tabular-nums font-mono font-semibold text-[var(--text-primary)]">
                      {fmtNum(qSum.cqr_p90, 1)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-2.5">
                    <dt className="text-[var(--text-secondary)]">Actual realized sales</dt>
                    <dd className="tabular-nums font-mono font-semibold text-[var(--text-primary)]">
                      {fmtNum(qSum.actual_cum, 1)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-2.5">
                    <dt className="text-[var(--text-secondary)]">Uncertainty spread (P90 − P10)</dt>
                    <dd className="tabular-nums font-mono font-semibold text-[var(--text-primary)]">
                      {fmtNum(qSum.spread_p90_p10, 1)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between pt-2.5">
                    <dt className="text-[var(--text-secondary)]">Demand variability (approx. CV)</dt>
                    <dd className="tabular-nums font-mono font-semibold text-[var(--text-primary)]">
                      {fmtPct(qSum.cv_approx, 0)}
                    </dd>
                  </div>
                </dl>
              </section>
            ) : null}

            {skuAcc ? (
              <section className="surface p-6">
                <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                  Holdout forecast accuracy
                </h2>
                <p className="mt-0.5 text-[12.5px] text-[var(--text-muted)]">
                  {skuAcc.n_origins} origins over the holdout window, {horizon}-day horizon
                </p>
                <dl className="mt-4 divide-y divide-[var(--border-hairline)] text-[13px]">
                  <div className="flex items-center justify-between py-2.5">
                    <dt className="text-[var(--text-secondary)]">Forecast error — median model</dt>
                    <dd className="tabular-nums font-mono font-semibold text-[var(--text-primary)]">
                      {fmtPct(skuAcc.wape_p50, 1)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-2.5">
                    <dt className="text-[var(--text-secondary)]">Forecast error — 28-day average</dt>
                    <dd className="tabular-nums font-mono font-semibold text-[var(--text-primary)]">
                      {fmtPct(skuAcc.wape_ma28, 1)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-2.5">
                    <dt className="text-[var(--text-secondary)]">Forecast error — seasonal naive</dt>
                    <dd className="tabular-nums font-mono font-semibold text-[var(--text-primary)]">
                      {fmtPct(skuAcc.wape_seasonal_naive, 1)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-2.5">
                    <dt className="text-[var(--text-secondary)]">Improvement over seasonal naive</dt>
                    <dd
                      className={`tabular-nums font-mono font-semibold ${
                        skuAcc.improvement_vs_naive >= 0
                          ? "text-[var(--accent-primary)]"
                          : "text-[var(--critical-fg)]"
                      }`}
                    >
                      {skuAcc.improvement_vs_naive >= 0 ? "+" : ""}
                      {fmtPct(skuAcc.improvement_vs_naive, 1)}
                    </dd>
                  </div>
                </dl>
                <p className="mt-3 text-[12px] leading-relaxed text-[var(--text-muted)]">
                  Negative improvement on an individual intermittent or lumpy series is an honest empirical outcome, not an error — Monitoring &amp; Evals reports aggregate performance across all 810 SKUs.
                </p>
              </section>
            ) : null}
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <ChartCard
              title="Recent daily sales history (last 120 days)"
              subtitle="Observed unit sales (negative returns clipped to 0)"
            >
              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={detail.history_daily} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis
                      dataKey="date"
                      tick={{ fontSize: 10.5, fill: "#64748b" }}
                      minTickGap={26}
                      axisLine={{ stroke: "#cbd5e1" }}
                      tickLine={false}
                    />
                    <YAxis tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={CHART_TOOLTIP_STYLE}
                      formatter={(v: any) => [fmtNum(Number(v), 1), "Units Sold"]}
                    />
                    <Bar dataKey="unit_sales" fill="#0f6b54" radius={[2, 2, 0, 0]} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>

            <ChartCard
              title={
                driverTab === "shap"
                  ? "What drove this forecast"
                  : "Top drivers across all products"
              }
              subtitle={
                driverTab === "shap" && detail.shap_drivers
                  ? `Origin ${detail.shap_drivers.origin_date} · Native TreeSHAP (${fmtNum(detail.shap_drivers.base_value, 1)} base → ${fmtNum(detail.shap_drivers.predicted_value, 1)})`
                  : "Global LightGBM gain share (forecast inputs only)"
              }
              rightSlot={
                <div className="inline-flex rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setDriverTab("shap")}
                    className={`rounded-md px-2.5 py-1 font-medium ${
                      driverTab === "shap"
                        ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                        : "text-[var(--text-secondary)]"
                    }`}
                  >
                    This product
                  </button>
                  <button
                    type="button"
                    onClick={() => setDriverTab("gain")}
                    className={`rounded-md px-2.5 py-1 font-medium ${
                      driverTab === "gain"
                        ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                        : "text-[var(--text-secondary)]"
                    }`}
                  >
                    All products
                  </button>
                </div>
              }
            >
              <div className="h-[260px] w-full">
                {driverTab === "shap" && shapDrivers.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={shapDrivers}
                      layout="vertical"
                      margin={{ top: 4, right: 20, left: 10, bottom: 4 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                      <XAxis
                        type="number"
                        tick={{ fontSize: 10.5, fill: "#64748b" }}
                        axisLine={{ stroke: "#cbd5e1" }}
                        tickLine={false}
                      />
                      <YAxis
                        type="category"
                        dataKey="feature"
                        width={132}
                        tick={{ fontSize: 10.5, fill: "#475569" }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <ReferenceLine x={0} stroke="#0f172a" strokeWidth={1} />
                      <Tooltip
                        contentStyle={CHART_TOOLTIP_STYLE}
                        formatter={(v: any, _n: any, props: any) => [
                          `${Number(v) >= 0 ? "+" : ""}${Number(v).toFixed(2)} units (val: ${props.payload.feature_value ?? "—"})`,
                          "SHAP Impact",
                        ]}
                      />
                      <Bar dataKey="shap_value" radius={[0, 4, 4, 0]} isAnimationActive={false}>
                        {shapDrivers.map((d: any) => (
                          <Cell key={d.feature} fill={d.shap_value >= 0 ? "#0f6b54" : "#dc2626"} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={gainFeatures}
                      layout="vertical"
                      margin={{ top: 4, right: 24, left: 10, bottom: 4 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                      <XAxis
                        type="number"
                        domain={[0, Math.ceil(gainMax * 1.15)]}
                        tickFormatter={(v) => `${v}%`}
                        tick={{ fontSize: 10.5, fill: "#64748b" }}
                        axisLine={{ stroke: "#cbd5e1" }}
                        tickLine={false}
                      />
                      <YAxis
                        type="category"
                        dataKey="feature"
                        width={132}
                        tick={{ fontSize: 10.5, fill: "#475569" }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        contentStyle={CHART_TOOLTIP_STYLE}
                        formatter={(v: any) => [`${v}%`, "Gain Share"]}
                      />
                      <Bar dataKey="gain_pct" fill="#0284c7" radius={[0, 4, 4, 0]} isAnimationActive={false} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </ChartCard>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ForecastPage() {
  return (
    <Suspense fallback={<LoadingState label="Loading Demand Forecasting…" />}>
      <ForecastInner />
    </Suspense>
  );
}
