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
  Legend,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api, CHART_TOOLTIP_STYLE, fmtNum } from "@/lib/api";
import {
  ChartCard,
  ErrorState,
  LoadingState,
  PageHeader,
} from "@/components/UI";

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

  return (
    <div className="space-y-6">
      <PageHeader
        title="Demand Forecasting"
        subtitle="Direct cumulative multi-day predictions with Split CQR-SBC 80% uncertainty bands and per-SKU LightGBM TreeSHAP drivers"
        badges={["OBSERVED", "ESTIMATED"]}
      />

      <section className="surface grid grid-cols-1 gap-4 p-4 md:grid-cols-12 md:items-end">
        <div className="md:col-span-3">
          <label
            htmlFor="sku-search"
            className="mb-1 block text-[11px] font-medium uppercase tracking-[0.04em] text-[var(--text-muted)]"
          >
            Search SKUs ({filteredSkus.length})
          </label>
          <input
            id="sku-search"
            type="search"
            placeholder="Filter by ID, family, SBC, city…"
            className="field-input w-full"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="md:col-span-6">
          <label
            htmlFor="sku-select"
            className="mb-1 block text-[11px] font-medium uppercase tracking-[0.04em] text-[var(--text-muted)]"
          >
            Select Store · Item
          </label>
          <select
            id="sku-select"
            className="field-input w-full font-mono text-[12px]"
            value={selectedKey}
            onChange={(e) => setSelectedKey(e.target.value)}
          >
            {filteredSkus.map((s) => (
              <option key={`${s.store_nbr}:${s.item_nbr}`} value={`${s.store_nbr}:${s.item_nbr}`}>
                S{s.store_nbr} · #{s.item_nbr} — {s.family} ({s.sbc_class}
                {s.perishable ? ", Perishable" : ""})
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-3">
          <span className="mb-1 block text-[11px] font-medium uppercase tracking-[0.04em] text-[var(--text-muted)]">
            Cumulative Horizon
          </span>
          <div className="flex rounded-md border border-[var(--border-strong)] bg-[var(--bg-subtle)] p-0.5">
            {[7, 14].map((h) => (
              <button
                key={h}
                type="button"
                onClick={() => setHorizon(h)}
                aria-pressed={horizon === h}
                className={`flex-1 rounded px-3 py-1.5 text-[12px] font-medium transition-colors ${
                  horizon === h
                    ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {h}-Day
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
          <div className="surface-subtle flex flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 text-[12.5px]">
            <span>
              <span className="text-[var(--text-muted)]">Store:</span>{" "}
              <strong className="font-medium text-[var(--text-primary)]">
                #{detail.sku.store_nbr} ({detail.sku.city}, Type {detail.sku.store_type})
              </strong>
            </span>
            <span>
              <span className="text-[var(--text-muted)]">Item:</span>{" "}
              <strong className="font-mono font-medium text-[var(--text-primary)]">
                #{detail.sku.item_nbr}
              </strong>{" "}
              · {detail.sku.family}
            </span>
            <span>
              <span className="text-[var(--text-muted)]">SBC Class:</span>{" "}
              <strong className="font-medium text-[var(--accent-primary)]">
                {detail.sku.sbc_class}
              </strong>
            </span>
            <span>
              <span className="text-[var(--text-muted)]">Perishable:</span>{" "}
              <strong className="font-medium text-[var(--text-primary)]">
                {detail.sku.perishable ? "Yes (1d lead)" : "No (3d lead)"}
              </strong>
            </span>
          </div>

          <ChartCard
            title={`Cumulative ${horizon}-Day Test Forecast vs. Realized Demand`}
            subtitle="Shaded band = Split CQR-SBC calibrated 80% interval ([P10, P90]) across chronological test origins"
            provenance="ESTIMATED"
          >
            <div className="h-[320px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={fanData}
                  margin={{ top: 10, right: 16, left: 0, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="2 3" stroke="#e0ddd4" vertical={false} />
                  <XAxis
                    dataKey="origin_date"
                    tick={{ fontSize: 11, fill: "#5d6773" }}
                    minTickGap={28}
                    axisLine={{ stroke: "#c8c3b8" }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: "#5d6773" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                  <Legend
                    wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }}
                    formatter={(value) =>
                      value === "band_base" ? null : (
                        <span className="text-[var(--text-secondary)]">{value}</span>
                      )
                    }
                  />
                  <Area
                    type="monotone"
                    dataKey="band_base"
                    stackId="band"
                    stroke="none"
                    fill="transparent"
                    legendType="none"
                    isAnimationActive={false}
                  />
                  <Area
                    type="monotone"
                    dataKey="band_width"
                    stackId="band"
                    stroke="#2c6e8f"
                    strokeOpacity={0.5}
                    fill="#2c6e8f"
                    fillOpacity={0.14}
                    name="CQR-SBC 80% Band"
                    isAnimationActive={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="actual_cum"
                    stroke="#161b22"
                    strokeWidth={2}
                    dot={false}
                    name={`Actual ${horizon}d Sum`}
                    isAnimationActive={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="p50"
                    stroke="#124e4a"
                    strokeWidth={1.9}
                    dot={false}
                    name="LightGBM P50"
                    isAnimationActive={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="ma28_point"
                    stroke="#b45309"
                    strokeDasharray="4 4"
                    strokeWidth={1.5}
                    dot={false}
                    name="MA-28d Baseline"
                    isAnimationActive={false}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </ChartCard>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <ChartCard
              title="Recent Daily Sales History (Last 120 Days)"
              subtitle="Observed unit sales (negative returns clipped to 0)"
              provenance="OBSERVED"
            >
              <div className="h-[268px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={detail.history_daily}
                    margin={{ top: 8, right: 12, left: 0, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="2 3" stroke="#e0ddd4" vertical={false} />
                    <XAxis
                      dataKey="date"
                      tick={{ fontSize: 10.5, fill: "#5d6773" }}
                      minTickGap={26}
                      axisLine={{ stroke: "#c8c3b8" }}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: "#5d6773" }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={CHART_TOOLTIP_STYLE}
                      formatter={(v: any) => [fmtNum(Number(v), 1), "Units Sold"]}
                    />
                    <Bar
                      dataKey="unit_sales"
                      fill="#124e4a"
                      radius={[2, 2, 0, 0]}
                      name="Daily Units"
                      isAnimationActive={false}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>

            <ChartCard
              title={
                driverTab === "shap"
                  ? "Per-SKU Forecast Drivers (Native TreeSHAP)"
                  : "Global LightGBM Gain Importance (%)"
              }
              subtitle={
                driverTab === "shap" && detail.shap_drivers
                  ? `Origin ${detail.shap_drivers.origin_date} · Base ${fmtNum(detail.shap_drivers.base_value, 1)} → Pred ${fmtNum(detail.shap_drivers.predicted_value, 1)} (forecast inputs only)`
                  : "Global gain contribution across training set (separate from optimizer logic)"
              }
              provenance="ESTIMATED"
              rightSlot={
                <div className="flex rounded border border-[var(--border-strong)] bg-[var(--bg-subtle)] p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setDriverTab("shap")}
                    className={`rounded px-2 py-0.5 font-medium ${
                      driverTab === "shap"
                        ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm"
                        : "text-[var(--text-secondary)]"
                    }`}
                  >
                    TreeSHAP
                  </button>
                  <button
                    type="button"
                    onClick={() => setDriverTab("gain")}
                    className={`rounded px-2 py-0.5 font-medium ${
                      driverTab === "gain"
                        ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm"
                        : "text-[var(--text-secondary)]"
                    }`}
                  >
                    Global Gain
                  </button>
                </div>
              }
            >
              <div className="h-[268px] w-full">
                {driverTab === "shap" && shapDrivers.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={shapDrivers}
                      layout="vertical"
                      margin={{ top: 4, right: 20, left: 10, bottom: 4 }}
                    >
                      <CartesianGrid strokeDasharray="2 3" stroke="#e0ddd4" horizontal={false} />
                      <XAxis
                        type="number"
                        tick={{ fontSize: 10.5, fill: "#5d6773" }}
                        axisLine={{ stroke: "#c8c3b8" }}
                        tickLine={false}
                      />
                      <YAxis
                        type="category"
                        dataKey="feature"
                        width={132}
                        tick={{ fontSize: 10.5, fill: "#4c5561" }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <ReferenceLine x={0} stroke="#161b22" strokeWidth={1} />
                      <Tooltip
                        contentStyle={CHART_TOOLTIP_STYLE}
                        formatter={(v: any, _n: any, props: any) => [
                          `${Number(v) >= 0 ? "+" : ""}${Number(v).toFixed(2)} units (val: ${props.payload.feature_value ?? "—"})`,
                          "SHAP Impact",
                        ]}
                      />
                      <Bar dataKey="shap_value" radius={[0, 3, 3, 0]} isAnimationActive={false}>
                        {shapDrivers.map((d: any) => (
                          <Cell
                            key={d.feature}
                            fill={d.shap_value >= 0 ? "#124e4a" : "#9b1c1c"}
                          />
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
                      <CartesianGrid strokeDasharray="2 3" stroke="#e0ddd4" horizontal={false} />
                      <XAxis
                        type="number"
                        domain={[0, Math.ceil(gainMax * 1.15)]}
                        tickFormatter={(v) => `${v}%`}
                        tick={{ fontSize: 10.5, fill: "#5d6773" }}
                        axisLine={{ stroke: "#c8c3b8" }}
                        tickLine={false}
                      />
                      <YAxis
                        type="category"
                        dataKey="feature"
                        width={132}
                        tick={{ fontSize: 10.5, fill: "#4c5561" }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        contentStyle={CHART_TOOLTIP_STYLE}
                        formatter={(v: any) => [`${v}%`, "Gain Share"]}
                      />
                      <Bar
                        dataKey="gain_pct"
                        fill="#2c6e8f"
                        radius={[0, 3, 3, 0]}
                        name="Gain %"
                        isAnimationActive={false}
                      />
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
