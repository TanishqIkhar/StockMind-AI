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

export default function MonitoringPage() {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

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

  const h7 = data.point_ml?.horizons?.["7d"]?.test || {};
  const modelBar = Object.keys(h7).map((name) => ({
    model: MODEL_LABELS[name] || name,
    raw: name,
    wape: Number((h7[name].wape * 100).toFixed(2)),
    mase: h7[name].mase,
    bias: h7[name].mean_bias,
  }));

  const prob7 = data.probabilistic?.horizons?.["7d"];
  const calData = prob7
    ? Object.entries(prob7.test_lightgbm_quantile.empirical_cdf_at_quantile).map(
        ([k, v]: any) => ({
          quantile: k.toUpperCase(),
          nominal: Number((Number(k.slice(1)) / 100).toFixed(2)),
          empirical: Number(Number(v).toFixed(3)),
        })
      )
    : [];

  const sbcPicp = prob7
    ? Object.keys(prob7.test_lightgbm_quantile.by_sbc_class).map((sbc) => ({
        sbc,
        lgbm: Number((prob7.test_lightgbm_quantile.by_sbc_class[sbc].picp_80 * 100).toFixed(1)),
        empirical: Number(
          (prob7.test_empirical_residual.by_sbc_class[sbc].picp_80 * 100).toFixed(1)
        ),
        cqr_sbc: Number((prob7.test_cqr_sbc_80.by_sbc_class[sbc].picp * 100).toFixed(1)),
      }))
    : [];

  const driftData = (data.monthly_test_drift_7d || []).map((r: any) => ({
    ...r,
    wape_pct: Number((r.wape * 100).toFixed(2)),
  }));

  const auditTrain = data.audit?.tables?.train;

  // Cross-budget comparison illustrating regime reversal (point_rf vs point_lgbm)
  const bt110 = data.backtest?.scenarios?.comfortable_110pct || [];
  const rf110 = bt110.find((r: any) => r.policy_name === "point_rf");
  const lgbm110 = bt110.find((r: any) => r.policy_name === "point_lgbm");

  return (
    <div className="space-y-6">
      <PageHeader
        title="Model Performance, Calibration & Drift"
        subtitle="Measured test-split evaluation diagnostics, CQR-SBC interval reliability, monthly error drift, and Favorita data audit"
        badges={["OBSERVED", "ESTIMATED", "SIMULATED"]}
      />

      {auditTrain ? (
        <MetricStrip
          items={[
            {
              label: "Train Rows Audited",
              value: fmtCompact(auditTrain.row_count),
              detail: `${auditTrain.min_date} → ${auditTrain.max_date}`,
              provenance: "OBSERVED",
            },
            {
              label: "Unique Train Items",
              value: fmtNum(auditTrain.unique_items),
              detail: `${auditTrain.unique_stores} stores · 0 dup keys`,
              provenance: "OBSERVED",
            },
            {
              label: "7d Quantile Pinball",
              value: prob7 ? prob7.test_lightgbm_quantile.mean_pinball_loss.toFixed(3) : "—",
              detail: prob7
                ? `vs. Emp. ${prob7.test_empirical_residual.mean_pinball_loss.toFixed(3)}`
                : "",
              provenance: "ESTIMATED",
              tone: "teal",
            },
            {
              label: "Raw Crossing (Pre-Fix)",
              value: prob7 ? fmtPct(prob7.crossing_rate_before_fix.test, 1) : "—",
              detail: "Monotonicity-sorted post-hoc",
              provenance: "ESTIMATED",
            },
          ]}
        />
      ) : null}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <ChartCard
          title="7-Day Test WAPE % (Baselines vs. ML)"
          subtitle="Lower WAPE indicates tighter cumulative point-forecast error"
          provenance="ESTIMATED"
        >
          <div className="h-[272px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={modelBar} margin={{ top: 20, right: 12, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="2 3" stroke="#e0ddd4" vertical={false} />
                <XAxis
                  dataKey="model"
                  tick={{ fontSize: 10.5, fill: "#4c5561" }}
                  axisLine={{ stroke: "#c8c3b8" }}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 32]}
                  tickFormatter={(v) => `${v}%`}
                  tick={{ fontSize: 11, fill: "#5d6773" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={CHART_TOOLTIP_STYLE}
                  formatter={(v: any, _n: any, props: any) => [
                    `${v}% (MASE ${props.payload.mase.toFixed(3)}, bias ${props.payload.bias.toFixed(2)})`,
                    "WAPE",
                  ]}
                />
                <Bar
                  dataKey="wape"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={52}
                  isAnimationActive={false}
                >
                  {modelBar.map((m) => (
                    <Cell
                      key={m.raw}
                      fill={m.raw === "lightgbm_point" ? "#124e4a" : "#7c8b99"}
                    />
                  ))}
                  <LabelList
                    dataKey="wape"
                    position="top"
                    formatter={(v: any) => `${v}%`}
                    fill="#161b22"
                    fontSize={10.5}
                    fontWeight={500}
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard
          title="LightGBM Quantile Calibration (7d Test)"
          subtitle="Empirical P(y ≤ q) vs. nominal τ · Gap at P10 reflects discrete zero mass"
          provenance="ESTIMATED"
        >
          <div className="h-[272px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={calData} margin={{ top: 12, right: 16, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="2 3" stroke="#e0ddd4" vertical={false} />
                <XAxis
                  dataKey="quantile"
                  tick={{ fontSize: 11.5, fill: "#4c5561" }}
                  axisLine={{ stroke: "#c8c3b8" }}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 1]}
                  ticks={[0, 0.25, 0.5, 0.75, 1.0]}
                  tick={{ fontSize: 11, fill: "#5d6773" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "6px" }} />
                <Line
                  type="monotone"
                  dataKey="nominal"
                  name="Ideal Nominal τ"
                  stroke="#636c76"
                  strokeDasharray="4 4"
                  strokeWidth={1.8}
                  dot={{ r: 3 }}
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="empirical"
                  name="Empirical P(y ≤ q)"
                  stroke="#124e4a"
                  strokeWidth={2.2}
                  dot={{ r: 4, fill: "#124e4a" }}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard
          title="80% Interval Coverage (PICP) by SBC Class"
          subtitle="Dashed line marks nominal 80% target — CQR-SBC restores coverage across segments"
          provenance="ESTIMATED"
        >
          <div className="h-[272px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={sbcPicp} margin={{ top: 12, right: 16, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="2 3" stroke="#e0ddd4" vertical={false} />
                <XAxis
                  dataKey="sbc"
                  tick={{ fontSize: 11.5, fill: "#4c5561" }}
                  axisLine={{ stroke: "#c8c3b8" }}
                  tickLine={false}
                />
                <YAxis
                  domain={[65, 92]}
                  ticks={[65, 70, 75, 80, 85, 90]}
                  tickFormatter={(v) => `${v}%`}
                  tick={{ fontSize: 11, fill: "#5d6773" }}
                  axisLine={false}
                  tickLine={false}
                />
                <ReferenceLine
                  y={80}
                  stroke="#161b22"
                  strokeDasharray="3 3"
                  label={{ value: "80% target", position: "insideTopRight", fontSize: 10, fill: "#4c5561" }}
                />
                <Tooltip
                  contentStyle={CHART_TOOLTIP_STYLE}
                  formatter={(v: any) => `${v}%`}
                />
                <Legend wrapperStyle={{ fontSize: "11.5px", paddingTop: "6px" }} />
                <Bar dataKey="lgbm" name="Raw LGBM" fill="#98a2ad" radius={[3, 3, 0, 0]} isAnimationActive={false} />
                <Bar dataKey="empirical" name="Empirical Res." fill="#b45309" radius={[3, 3, 0, 0]} isAnimationActive={false} />
                <Bar dataKey="cqr_sbc" name="CQR-SBC Calibrated" fill="#124e4a" radius={[3, 3, 0, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard
          title="Monthly Test Error Drift (LightGBM 7d WAPE %)"
          subtitle="Tracking error stability across chronological test window months"
          provenance="ESTIMATED"
        >
          <div className="h-[272px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={driftData} margin={{ top: 14, right: 16, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="2 3" stroke="#e0ddd4" vertical={false} />
                <XAxis
                  dataKey="month"
                  tick={{ fontSize: 11.5, fill: "#4c5561" }}
                  axisLine={{ stroke: "#c8c3b8" }}
                  tickLine={false}
                />
                <YAxis
                  domain={[18, 28]}
                  tickFormatter={(v) => `${v}%`}
                  tick={{ fontSize: 11, fill: "#5d6773" }}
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
                  stroke="#9b1c1c"
                  strokeWidth={2.2}
                  dot={{ r: 4, fill: "#9b1c1c" }}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>
      </div>

      {data.sensitivity?.rq5_point_accuracy_vs_cost ? (
        <section className="surface p-5">
          <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
                Accuracy vs. Operational Cost (Illustrative Cross-Budget Check)
              </h2>
              <p className="mt-0.5 text-[12px] text-[var(--text-secondary)]">
                Statistical rank correlation across only <strong>n = 3</strong> point models (Spearman ρ ={" "}
                <strong className="font-mono text-[var(--text-primary)]">
                  {data.sensitivity.rq5_point_accuracy_vs_cost.spearman_rho}
                </strong>
                , p = {data.sensitivity.rq5_point_accuracy_vs_cost.spearman_pvalue}) is{" "}
                <strong>underpowered / illustrative only</strong> — not generalizable proof.
              </p>
            </div>
            <ProvenanceTag tier="SIMULATED" />
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {Object.keys(data.sensitivity.rq5_point_accuracy_vs_cost.wape_7d_test).map((pol) => (
              <div key={pol} className="surface-subtle p-3.5 text-[12.5px]">
                <p className="font-medium text-[var(--text-primary)]">
                  {POLICY_LABELS[pol] || pol}
                </p>
                <div className="mt-2 flex items-baseline justify-between">
                  <span className="text-[var(--text-muted)]">7d Test WAPE</span>
                  <span className="tabular-nums font-mono font-semibold">
                    {fmtPct(data.sensitivity.rq5_point_accuracy_vs_cost.wape_7d_test[pol], 2)}
                  </span>
                </div>
                <div className="mt-1 flex items-baseline justify-between">
                  <span className="text-[var(--text-muted)]">65% Budget Op. Cost</span>
                  <span className="tabular-nums font-mono font-semibold text-[var(--accent-primary)]">
                    {fmtNum(data.sensitivity.rq5_point_accuracy_vs_cost.operational_cost_65pct[pol], 0)}
                  </span>
                </div>
              </div>
            ))}
          </div>

          {rf110 && lgbm110 ? (
            <p className="mt-4 rounded border border-[var(--high-bd)] bg-[var(--high-bg)] px-3.5 py-2.5 text-[12px] text-[var(--high-fg)]">
              <strong>Key Regime-Reversal Finding (110% Comfortable Budget):</strong> Random Forest (worse WAPE{" "}
              <span className="font-mono">24.60%</span>) achieved <strong>lower operational cost</strong> (
              <span className="font-mono">{fmtCompact(rf110.total_operational_cost)}</span>,{" "}
              <span className="font-mono">{fmtPct(rf110.fill_rate, 1)}</span> fill rate) than LightGBM Point (better WAPE{" "}
              <span className="font-mono">23.18%</span>, cost{" "}
              <span className="font-mono">{fmtCompact(lgbm110.total_operational_cost)}</span>,{" "}
              <span className="font-mono">{fmtPct(lgbm110.fill_rate, 1)}</span> fill rate) because L1-loss LightGBM systematically under-forecasts right-skewed demand (bias −2.08).
            </p>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
