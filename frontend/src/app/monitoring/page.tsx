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
import { api, fmtNum, fmtPct } from "@/lib/api";
import { ErrorState, KpiCard, LoadingState, PageHeader, ProvenanceBadge } from "@/components/UI";

export default function MonitoringPage() {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .monitoring()
      .then(setData)
      .catch((e) => setError(e.message));
  }, []);

  if (error) return <ErrorState message={error} />;
  if (!data) return <LoadingState label="Loading evaluation & monitoring metrics..." />;

  const h7 = data.point_ml?.horizons?.["7d"]?.test || {};
  const modelBar = Object.keys(h7).map((name) => ({
    model: name,
    wape: Number((h7[name].wape * 100).toFixed(2)),
    mase: h7[name].mase,
  }));

  const prob7 = data.probabilistic?.horizons?.["7d"];
  const calData = prob7
    ? Object.entries(prob7.test_lightgbm_quantile.empirical_cdf_at_quantile).map(([k, v]: any) => ({
        quantile: k.toUpperCase(),
        nominal: Number((Number(k.slice(1)) / 100).toFixed(2)),
        empirical: v,
      }))
    : [];

  const sbcPicp = prob7
    ? Object.keys(prob7.test_lightgbm_quantile.by_sbc_class).map((sbc) => ({
        sbc,
        lgbm: Number((prob7.test_lightgbm_quantile.by_sbc_class[sbc].picp_80 * 100).toFixed(1)),
        empirical: Number((prob7.test_empirical_residual.by_sbc_class[sbc].picp_80 * 100).toFixed(1)),
        cqr_sbc: Number((prob7.test_cqr_sbc_80.by_sbc_class[sbc].picp * 100).toFixed(1)),
      }))
    : [];

  const auditTrain = data.audit?.tables?.train;

  return (
    <div>
      <PageHeader
        title="Model Performance, Calibration & Drift Monitoring"
        subtitle="Real test-set diagnostics, quantile calibration reliability, monthly error drift, and Favorita data-quality audit"
        badges={["OBSERVED", "ESTIMATED", "SIMULATED"]}
      />

      {auditTrain ? (
        <div className="mb-6 grid grid-cols-1 gap-4 md:grid-cols-4">
          <KpiCard
            title="Raw Train Rows Audited"
            value={fmtNum(auditTrain.row_count, 0)}
            subtitle={`${auditTrain.min_date} → ${auditTrain.max_date}`}
            provenance="OBSERVED"
            accent="emerald"
          />
          <KpiCard
            title="Unique Train Items"
            value={fmtNum(auditTrain.unique_items, 0)}
            subtitle={`${auditTrain.unique_stores} stores · 0 dup keys`}
            provenance="OBSERVED"
            accent="sky"
          />
          <KpiCard
            title="7d Quantile Pinball"
            value={prob7 ? prob7.test_lightgbm_quantile.mean_pinball_loss.toFixed(3) : "—"}
            subtitle={prob7 ? `vs. Emp. ${prob7.test_empirical_residual.mean_pinball_loss.toFixed(3)}` : ""}
            provenance="ESTIMATED"
            accent="violet"
          />
          <KpiCard
            title="Raw Crossing (Pre-Fix)"
            value={prob7 ? fmtPct(prob7.crossing_rate_before_fix.test, 1) : "—"}
            subtitle="Corrected via monotonic sort"
            provenance="ESTIMATED"
            accent="amber"
          />
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="card p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white">7-Day Test WAPE % (Baselines vs. ML)</h2>
            <ProvenanceBadge tier="ESTIMATED" />
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={modelBar}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e2a42" />
                <XAxis dataKey="model" stroke="#94a3b8" fontSize={10} />
                <YAxis stroke="#94a3b8" fontSize={11} />
                <Tooltip
                  formatter={(v: any) => `${v}%`}
                  contentStyle={{ background: "#0f172a", border: "1px solid #334155", borderRadius: "8px", fontSize: "12px" }}
                />
                <Bar dataKey="wape" fill="#0ea5e9" radius={[4, 4, 0, 0]} name="WAPE %" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white">
              LightGBM Quantile Calibration (7d Test)
            </h2>
            <ProvenanceBadge tier="ESTIMATED" />
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={calData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e2a42" />
                <XAxis dataKey="quantile" stroke="#94a3b8" fontSize={12} />
                <YAxis domain={[0, 1]} stroke="#94a3b8" fontSize={11} />
                <Tooltip
                  contentStyle={{ background: "#0f172a", border: "1px solid #334155", borderRadius: "8px", fontSize: "12px" }}
                />
                <Legend wrapperStyle={{ fontSize: "12px" }} />
                <Line type="monotone" dataKey="nominal" name="Ideal Nominal τ" stroke="#64748b" strokeDasharray="4 4" strokeWidth={2} />
                <Line type="monotone" dataKey="empirical" name="Empirical P(y ≤ q)" stroke="#38bdf8" strokeWidth={2.5} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white">
              80% Interval Coverage (PICP) by SBC Class
            </h2>
            <ProvenanceBadge tier="ESTIMATED" />
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={sbcPicp}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e2a42" />
                <XAxis dataKey="sbc" stroke="#94a3b8" fontSize={11} />
                <YAxis domain={[60, 95]} stroke="#94a3b8" fontSize={11} />
                <Tooltip
                  formatter={(v: any) => `${v}%`}
                  contentStyle={{ background: "#0f172a", border: "1px solid #334155", borderRadius: "8px", fontSize: "12px" }}
                />
                <Legend wrapperStyle={{ fontSize: "12px" }} />
                <Bar dataKey="lgbm" name="Raw LGBM" fill="#64748b" radius={[3, 3, 0, 0]} />
                <Bar dataKey="empirical" name="Empirical Res." fill="#fbbf24" radius={[3, 3, 0, 0]} />
                <Bar dataKey="cqr_sbc" name="CQR-SBC Calibrated" fill="#34d399" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white">
              Monthly Test Error Drift (LightGBM 7d WAPE %)
            </h2>
            <ProvenanceBadge tier="ESTIMATED" />
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={(data.monthly_test_drift_7d || []).map((r: any) => ({ ...r, wape_pct: Number((r.wape * 100).toFixed(2)) }))}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e2a42" />
                <XAxis dataKey="month" stroke="#94a3b8" fontSize={11} />
                <YAxis stroke="#94a3b8" fontSize={11} />
                <Tooltip
                  contentStyle={{ background: "#0f172a", border: "1px solid #334155", borderRadius: "8px", fontSize: "12px" }}
                />
                <Line type="monotone" dataKey="wape_pct" name="WAPE %" stroke="#fb7185" strokeWidth={2.5} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {data.sensitivity?.rq5_point_accuracy_vs_cost ? (
        <div className="card mt-6 p-5">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white">
              RQ5 Diagnostic: Point Forecast WAPE vs. Simulated Operational Cost (65% Budget)
            </h2>
            <ProvenanceBadge tier="SIMULATED" />
          </div>
          <p className="mb-3 text-xs text-slate-400">
            Spearman ρ ={" "}
            <strong className="text-sky-300">
              {data.sensitivity.rq5_point_accuracy_vs_cost.spearman_rho}
            </strong>{" "}
            (p = {data.sensitivity.rq5_point_accuracy_vs_cost.spearman_pvalue}) —{" "}
            {data.sensitivity.rq5_point_accuracy_vs_cost.note}
          </p>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3 text-xs">
            {Object.keys(data.sensitivity.rq5_point_accuracy_vs_cost.wape_7d_test).map((pol) => (
              <div key={pol} className="rounded-lg border border-slate-800 bg-slate-900/50 p-3">
                <p className="font-mono text-slate-300">{pol}</p>
                <p className="mt-1 text-slate-400">
                  WAPE:{" "}
                  <strong className="text-white">
                    {fmtPct(data.sensitivity.rq5_point_accuracy_vs_cost.wape_7d_test[pol], 2)}
                  </strong>
                </p>
                <p className="text-slate-400">
                  Op. Cost:{" "}
                  <strong className="text-emerald-300">
                    {fmtNum(data.sensitivity.rq5_point_accuracy_vs_cost.operational_cost_65pct[pol], 0)}
                  </strong>
                </p>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
