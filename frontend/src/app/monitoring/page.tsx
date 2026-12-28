"use client";

import React, { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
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
  MODEL_LABELS,
  POLICY_LABELS,
} from "@/lib/api";
import {
  ChartCard,
  ErrorState,
  LoadingState,
  MetricStrip,
  PageHeader,
  ProvenanceTag,
} from "@/components/UI";

const SBC_SEGMENTS = ["All", "Erratic", "Intermittent", "Lumpy", "Smooth"] as const;
const REGIMES = [
  { key: "tight_45pct", label: "45% Tight" },
  { key: "constrained_65pct", label: "65% Constrained" },
  { key: "moderate_85pct", label: "85% Moderate" },
  { key: "comfortable_110pct", label: "110% Comfortable" },
] as const;

export default function MonitoringPage() {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [horizon, setHorizon] = useState<"7d" | "14d">("7d");
  const [split, setSplit] = useState<"test" | "val">("test");
  const [sbcFilter, setSbcFilter] = useState<string>("All");
  const [pointMetric, setPointMetric] = useState<"wape" | "mase" | "mae">("wape");
  const [regime, setRegime] = useState<string>("comfortable_110pct");

  const load = () => {
    setError(null);
    api
      .monitoring()
      .then(setData)
      .catch((e) => setError(e.message));
  };

  useEffect(() => {
    load();
  }, []);

  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!data) return <LoadingState label="Loading evaluation & monitoring metrics…" />;

  const splitMetrics = data.point_ml?.horizons?.[horizon]?.[split] || {};
  const modelBar = Object.keys(splitMetrics).map((name) => {
    const base = splitMetrics[name];
    const src =
      sbcFilter !== "All" && base?.by_sbc_class?.[sbcFilter]
        ? base.by_sbc_class[sbcFilter]
        : base;
    const wapePct = Number(((src?.wape || 0) * 100).toFixed(2));
    const maseVal = Number((src?.mase || 0).toFixed(3));
    const maeVal = Number((src?.mae || 0).toFixed(2));
    const metricVal = pointMetric === "wape" ? wapePct : pointMetric === "mase" ? maseVal : maeVal;
    return {
      model: MODEL_LABELS[name] || name,
      raw: name,
      value: metricVal,
      valueLabel:
        pointMetric === "wape"
          ? `${wapePct.toFixed(2)}%`
          : pointMetric === "mase"
          ? maseVal.toFixed(3)
          : maeVal.toFixed(1),
      mase: maseVal,
      bias: Number((src?.mean_bias || 0).toFixed(2)),
    };
  });

  const probH = data.probabilistic?.horizons?.[horizon];
  const calData = probH
    ? Object.entries(probH.test_lightgbm_quantile.empirical_cdf_at_quantile).map(
        ([k, v]: any) => ({
          quantile: k.toUpperCase(),
          nominal: Number((Number(k.slice(1)) / 100).toFixed(2)),
          empirical: Number(Number(v).toFixed(3)),
        })
      )
    : [];

  const sbcPicp = probH
    ? Object.keys(probH.test_lightgbm_quantile.by_sbc_class).map((sbc) => ({
        sbc,
        lgbm: Number((probH.test_lightgbm_quantile.by_sbc_class[sbc].picp_80 * 100).toFixed(1)),
        empirical: Number(
          (probH.test_empirical_residual.by_sbc_class[sbc].picp_80 * 100).toFixed(1)
        ),
        cqr_sbc: Number((probH.test_cqr_sbc_80.by_sbc_class[sbc].picp * 100).toFixed(1)),
        cqr_width: Number((probH.test_cqr_sbc_80.by_sbc_class[sbc].mpiw || 0).toFixed(1)),
      }))
    : [];

  const rawDrift =
    horizon === "7d" ? data.monthly_test_drift_7d || [] : data.monthly_test_drift_14d || [];
  const driftData = rawDrift.map((r: any) => ({
    ...r,
    wape_pct: Number((r.wape * 100).toFixed(2)),
  }));

  const auditTrain = data.audit?.tables?.train;

  // Interactive cross-budget comparison for RQ5 regime reversal
  const regimeRows = data.backtest?.scenarios?.[regime] || [];
  const test7 = data.point_ml?.horizons?.["7d"]?.test || {};
  const pointPolicyKeys = [
    { policy: "point_ma28", model: "moving_avg_28d" },
    { policy: "point_rf", model: "random_forest" },
    { policy: "point_lgbm", model: "lightgbm_point" },
  ];
  const regimeCompare = pointPolicyKeys
    .map(({ policy, model }) => {
      const btRow = regimeRows.find((r: any) => r.policy_name === policy);
      const mRow = test7[model];
      if (!btRow || !mRow) return null;
      return {
        policy,
        label: POLICY_LABELS[policy] || policy,
        wape: mRow.wape,
        bias: mRow.mean_bias,
        cost: btRow.total_operational_cost,
        fillRate: btRow.fill_rate,
      };
    })
    .filter(Boolean) as Array<{
    policy: string;
    label: string;
    wape: number;
    bias: number;
    cost: number;
    fillRate: number;
  }>;
  const bestRegimeCost = regimeCompare.length
    ? Math.min(...regimeCompare.map((r) => r.cost))
    : 0;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Evaluation & Calibration"
        title="Model performance, calibration & drift"
        subtitle="Interactive benchmark diagnostics across horizons, splits, demand segments, and budget regimes"
      />

      {/* Interactive Filter Toolbar */}
      <section className="surface flex flex-wrap items-center justify-between gap-4 p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <span className="mb-1 block text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
              Horizon
            </span>
            <div className="inline-flex rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-0.5 text-[12px]">
              {(["7d", "14d"] as const).map((h) => (
                <button
                  key={h}
                  type="button"
                  onClick={() => setHorizon(h)}
                  className={`rounded-md px-3 py-1 font-medium transition-colors ${
                    horizon === h
                      ? "bg-[var(--accent-primary)] text-white"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {h === "7d" ? "7-Day" : "14-Day"}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="mb-1 block text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
              Chronological split
            </span>
            <div className="inline-flex rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-0.5 text-[12px]">
              {(
                [
                  { k: "test", label: "Test (Apr–Aug 17)" },
                  { k: "val", label: "Val (Nov 16–Mar 17)" },
                ] as const
              ).map((s) => (
                <button
                  key={s.k}
                  type="button"
                  onClick={() => setSplit(s.k)}
                  className={`rounded-md px-3 py-1 font-medium transition-colors ${
                    split === s.k
                      ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div>
          <span className="mb-1 block text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
            Demand segment (SBC)
          </span>
          <div className="flex flex-wrap gap-1">
            {SBC_SEGMENTS.map((seg) => (
              <button
                key={seg}
                type="button"
                onClick={() => setSbcFilter(seg)}
                className={`rounded-md border px-2.5 py-1 text-[12px] font-medium transition-colors ${
                  sbcFilter === seg
                    ? "border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]"
                    : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                }`}
              >
                {seg}
              </button>
            ))}
          </div>
        </div>
      </section>

      {auditTrain ? (
        <MetricStrip
          items={[
            {
              label: "Train rows audited",
              value: fmtCompact(auditTrain.row_count),
              detail: `${auditTrain.min_date} → ${auditTrain.max_date}`,
              provenance: "OBSERVED",
            },
            {
              label: "Unique train items",
              value: fmtNum(auditTrain.unique_items),
              detail: `${auditTrain.unique_stores} stores · 0 dup keys`,
              provenance: "OBSERVED",
            },
            {
              label: `${horizon} quantile pinball`,
              value: probH ? probH.test_lightgbm_quantile.mean_pinball_loss.toFixed(3) : "—",
              detail: probH
                ? `vs. Emp. ${probH.test_empirical_residual.mean_pinball_loss.toFixed(3)}`
                : "",
              provenance: "ESTIMATED",
              tone: "teal",
            },
            {
              label: `${horizon} raw crossing (pre-fix)`,
              value: probH ? fmtPct(probH.crossing_rate_before_fix.test, 1) : "—",
              detail: "Monotonicity-sorted post-hoc",
              provenance: "ESTIMATED",
            },
          ]}
        />
      ) : null}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <ChartCard
          title={`${horizon === "7d" ? "7-Day" : "14-Day"} ${split === "test" ? "Test" : "Validation"} ${pointMetric.toUpperCase()} (${sbcFilter} SKUs)`}
          subtitle="Lower is better · Click metric buttons to switch error scale"
          rightSlot={
            <div className="inline-flex rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-0.5 text-[11px]">
              {(["wape", "mase", "mae"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setPointMetric(m)}
                  className={`rounded px-2 py-0.5 font-medium uppercase ${
                    pointMetric === m
                      ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                      : "text-[var(--text-secondary)]"
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          }
        >
          <div className="h-[272px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={modelBar} margin={{ top: 22, right: 12, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="model"
                  tick={{ fontSize: 10.5, fill: "#475569" }}
                  axisLine={{ stroke: "#cbd5e1" }}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, (max: number) => Math.ceil(max * 1.18)]}
                  tickFormatter={(v) => (pointMetric === "wape" ? `${v}%` : `${v}`)}
                  tick={{ fontSize: 11, fill: "#64748b" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={CHART_TOOLTIP_STYLE}
                  formatter={(v: any, _n: any, props: any) => [
                    `${props.payload.valueLabel} (MASE ${props.payload.mase}, bias ${props.payload.bias})`,
                    pointMetric.toUpperCase(),
                  ]}
                />
                <Bar dataKey="value" radius={[5, 5, 0, 0]} maxBarSize={52} isAnimationActive={false}>
                  {modelBar.map((m) => (
                    <Cell
                      key={m.raw}
                      fill={m.raw === "lightgbm_point" ? "#0f6b54" : "#cbd5e1"}
                    />
                  ))}
                  <LabelList
                    dataKey="valueLabel"
                    position="top"
                    fill="#0f172a"
                    fontSize={10.5}
                    fontWeight={600}
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard
          title={`LightGBM quantile calibration (${horizon} test)`}
          subtitle="Empirical P(y ≤ q) vs. nominal τ · Gap at P10 reflects discrete zero-sales mass"
          rightSlot={<ProvenanceTag tier="ESTIMATED" />}
        >
          <div className="h-[272px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={calData} margin={{ top: 12, right: 16, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="quantile"
                  tick={{ fontSize: 11.5, fill: "#475569" }}
                  axisLine={{ stroke: "#cbd5e1" }}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 1]}
                  ticks={[0, 0.25, 0.5, 0.75, 1.0]}
                  tick={{ fontSize: 11, fill: "#64748b" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "6px" }} />
                <Line
                  type="monotone"
                  dataKey="nominal"
                  name="Ideal Nominal τ"
                  stroke="#64748b"
                  strokeDasharray="4 4"
                  strokeWidth={1.8}
                  dot={{ r: 3 }}
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="empirical"
                  name="Empirical P(y ≤ q)"
                  stroke="#0f6b54"
                  strokeWidth={2.2}
                  dot={{ r: 4, fill: "#0f6b54" }}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard
          title={`80% interval coverage (PICP) by segment (${horizon} test)`}
          subtitle="Dashed line = 80% target · Click any segment bar to filter the WAPE chart above"
          rightSlot={<ProvenanceTag tier="ESTIMATED" />}
        >
          <div className="h-[272px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={sbcPicp}
                margin={{ top: 14, right: 16, left: 0, bottom: 8 }}
                onClick={(state: any) => {
                  const clicked = state?.activeLabel;
                  if (clicked && SBC_SEGMENTS.includes(clicked)) {
                    setSbcFilter((prev) => (prev === clicked ? "All" : clicked));
                  }
                }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="sbc"
                  tick={{ fontSize: 11.5, fill: "#475569" }}
                  axisLine={{ stroke: "#cbd5e1" }}
                  tickLine={false}
                />
                <YAxis
                  domain={[65, 92]}
                  ticks={[65, 70, 75, 80, 85, 90]}
                  tickFormatter={(v) => `${v}%`}
                  tick={{ fontSize: 11, fill: "#64748b" }}
                  axisLine={false}
                  tickLine={false}
                />
                <ReferenceLine y={80} stroke="#0f172a" strokeDasharray="4 4" />
                <Tooltip
                  contentStyle={CHART_TOOLTIP_STYLE}
                  formatter={(v: any, name: any, props: any) => [
                    `${v}% (CQR width: ${props.payload.cqr_width})`,
                    name,
                  ]}
                />
                <Legend wrapperStyle={{ fontSize: "11.5px", paddingTop: "6px" }} />
                <Bar dataKey="lgbm" name="Raw LGBM" fill="#cbd5e1" radius={[4, 4, 0, 0]} cursor="pointer" isAnimationActive={false} />
                <Bar dataKey="empirical" name="Empirical Res." fill="#d97706" radius={[4, 4, 0, 0]} cursor="pointer" isAnimationActive={false} />
                <Bar dataKey="cqr_sbc" name="CQR-SBC Calibrated" fill="#0f6b54" radius={[4, 4, 0, 0]} cursor="pointer" isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard
          title={`Monthly test error drift (LightGBM ${horizon} WAPE %)`}
          subtitle="Tracks stability across chronological test window months"
          rightSlot={<ProvenanceTag tier="ESTIMATED" />}
        >
          <div className="h-[272px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={driftData} margin={{ top: 14, right: 16, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="month"
                  tick={{ fontSize: 11.5, fill: "#475569" }}
                  axisLine={{ stroke: "#cbd5e1" }}
                  tickLine={false}
                />
                <YAxis
                  domain={["dataMin - 2", "dataMax + 2"]}
                  tickFormatter={(v) => `${v}%`}
                  tick={{ fontSize: 11, fill: "#64748b" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={CHART_TOOLTIP_STYLE}
                  formatter={(v: any, _n: any, props: any) => [
                    `${v}% (bias ${props.payload.mean_bias}, n=${fmtNum(props.payload.n_rows)})`,
                    "WAPE",
                  ]}
                />
                <Line
                  type="monotone"
                  dataKey="wape_pct"
                  name="WAPE %"
                  stroke="#dc2626"
                  strokeWidth={2.2}
                  dot={{ r: 4, fill: "#dc2626" }}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>
      </div>

      {/* Interactive RQ5 Regime-Reversal Explorer */}
      {regimeCompare.length > 0 ? (
        <section className="surface p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                Accuracy vs. operational cost across budget regimes
              </h2>
              <p className="mt-0.5 text-[12.5px] text-[var(--text-muted)]">
                Switch budget tightness to observe why better WAPE does not always guarantee lower inventory cost (Spearman n=3 at 65% is illustrative only).
              </p>
            </div>
            <div className="flex flex-wrap gap-1">
              {REGIMES.map((r) => (
                <button
                  key={r.key}
                  type="button"
                  onClick={() => setRegime(r.key)}
                  className={`rounded-md border px-2.5 py-1 text-[12px] font-medium transition-colors ${
                    regime === r.key
                      ? "border-[var(--accent-primary)] bg-[var(--accent-primary)] text-white"
                      : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
            {regimeCompare.map((row) => {
              const isWinner = row.cost <= bestRegimeCost + 1;
              return (
                <div
                  key={row.policy}
                  className={`rounded-xl border p-4 text-[12.5px] ${
                    isWinner
                      ? "border-[var(--accent-primary)] bg-[var(--accent-primary-soft)]"
                      : "border-[var(--border-hairline)] bg-[var(--bg-subtle)]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold text-[var(--text-primary)]">{row.label}</p>
                    {isWinner ? (
                      <span className="rounded-full bg-[var(--accent-primary)] px-2 py-0.5 text-[10px] font-semibold text-white">
                        lowest cost
                      </span>
                    ) : null}
                  </div>
                  <div className="mt-2.5 space-y-1">
                    <div className="flex justify-between">
                      <span className="text-[var(--text-muted)]">7d Test WAPE (bias)</span>
                      <span className="tabular-nums font-mono font-medium">
                        {fmtPct(row.wape, 2)} ({row.bias > 0 ? "+" : ""}
                        {row.bias.toFixed(2)})
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[var(--text-muted)]">137d Op. Cost</span>
                      <span className="tabular-nums font-mono font-semibold text-[var(--text-primary)]">
                        {fmtCompact(row.cost)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[var(--text-muted)]">Fill Rate</span>
                      <span className="tabular-nums font-mono font-semibold text-[var(--accent-primary)]">
                        {fmtPct(row.fillRate, 1)}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {(regime === "moderate_85pct" || regime === "comfortable_110pct") ? (
            <p className="mt-4 rounded-lg border border-[var(--high-bd)] bg-[var(--high-bg)] px-4 py-2.5 text-[12px] text-[var(--high-fg)]">
              <strong>Regime-reversal insight:</strong> At this budget level, <strong>Random Forest</strong> (worse WAPE <code>24.60%</code>, bias <code>+1.05</code>) beats <strong>LightGBM Point</strong> (better WAPE <code>23.18%</code>, bias <code>−2.08</code>) in both operational cost and fill rate because L1-loss LightGBM systematically under-forecasts right-skewed demand.
            </p>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
