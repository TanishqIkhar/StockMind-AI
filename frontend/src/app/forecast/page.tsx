"use client";

import React, { useEffect, useState } from "react";
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api, fmtNum } from "@/lib/api";
import { ErrorState, LoadingState, PageHeader, ProvenanceBadge } from "@/components/UI";

export default function ForecastPage() {
  const [skus, setSkus] = useState<any[]>([]);
  const [selectedKey, setSelectedKey] = useState<string>("");
  const [horizon, setHorizon] = useState<number>(7);
  const [detail, setDetail] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(false);

  useEffect(() => {
    api
      .skus()
      .then((res) => {
        const list = res.items || [];
        setSkus(list);
        if (list.length > 0) {
          setSelectedKey(`${list[0].store_nbr}:${list[0].item_nbr}`);
        }
      })
      .catch((e) => setError(e.message));
  }, []);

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
    band_width: Math.max(0, r.cqr_p90 - r.cqr_p10),
  }));

  return (
    <div>
      <PageHeader
        title="Demand Forecasting"
        subtitle="Direct cumulative multi-day predictions (P10 / P50 / P90 + Conformalized CQR-SBC 80% bounds)"
        badges={["OBSERVED", "ESTIMATED"]}
      />

      <div className="card mb-6 flex flex-wrap items-end gap-4 p-4">
        <div className="min-w-[260px] flex-1">
          <label className="mb-1 block text-xs font-medium text-slate-400">
            Select Store · Item · Family (SBC Class)
          </label>
          <select
            className="input-dark w-full"
            value={selectedKey}
            onChange={(e) => setSelectedKey(e.target.value)}
          >
            {skus.map((s) => (
              <option key={`${s.store_nbr}:${s.item_nbr}`} value={`${s.store_nbr}:${s.item_nbr}`}>
                Store {s.store_nbr} · Item #{s.item_nbr} — {s.family} ({s.sbc_class}
                {s.perishable ? ", Perishable" : ""})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-400">
            Cumulative Horizon
          </label>
          <div className="flex gap-2">
            {[7, 14].map((h) => (
              <button
                key={h}
                onClick={() => setHorizon(h)}
                className={`rounded-lg px-4 py-2 text-xs font-semibold transition ${
                  horizon === h
                    ? "bg-sky-500 text-white"
                    : "border border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800"
                }`}
              >
                {h}-Day
              </button>
            ))}
          </div>
        </div>
      </div>

      {error ? <ErrorState message={error} /> : null}
      {loading || !detail ? (
        <LoadingState label="Loading SKU history and probabilistic intervals..." />
      ) : (
        <div className="space-y-6">
          <div className="card flex flex-wrap items-center gap-6 p-4 text-xs">
            <div>
              <span className="text-slate-400">Store:</span>{" "}
              <strong className="text-white">
                #{detail.sku.store_nbr} ({detail.sku.city}, Type {detail.sku.store_type})
              </strong>
            </div>
            <div>
              <span className="text-slate-400">Item:</span>{" "}
              <strong className="text-white">
                #{detail.sku.item_nbr} ({detail.sku.family})
              </strong>
            </div>
            <div>
              <span className="text-slate-400">SBC Class:</span>{" "}
              <strong className="text-sky-300">{detail.sku.sbc_class}</strong>
            </div>
            <div>
              <span className="text-slate-400">Perishable:</span>{" "}
              <strong className="text-white">{detail.sku.perishable ? "Yes" : "No"}</strong>
            </div>
          </div>

          <div className="card p-5">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-white">
                  Cumulative {horizon}-Day Test Forecast vs. Realized Demand
                </h2>
                <p className="text-xs text-slate-400">
                  Shaded band = CQR-SBC calibrated 80% interval ([P10, P90])
                </p>
              </div>
              <ProvenanceBadge tier="ESTIMATED" />
            </div>
            <div className="h-80">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={fanData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e2a42" />
                  <XAxis dataKey="origin_date" stroke="#94a3b8" fontSize={10} minTickGap={25} />
                  <YAxis stroke="#94a3b8" fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      background: "#0f172a",
                      border: "1px solid #334155",
                      borderRadius: "8px",
                      fontSize: "12px",
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="band_base"
                    stackId="band"
                    stroke="none"
                    fill="transparent"
                  />
                  <Area
                    type="monotone"
                    dataKey="band_width"
                    stackId="band"
                    stroke="#38bdf8"
                    strokeOpacity={0.35}
                    fill="#38bdf8"
                    fillOpacity={0.18}
                    name="CQR 80% Band"
                  />
                  <Line
                    type="monotone"
                    dataKey="actual_cum"
                    stroke="#34d399"
                    strokeWidth={2}
                    dot={false}
                    name={`Actual ${horizon}d Sum`}
                  />
                  <Line
                    type="monotone"
                    dataKey="p50"
                    stroke="#38bdf8"
                    strokeWidth={1.8}
                    dot={false}
                    name="LGBM P50"
                  />
                  <Line
                    type="monotone"
                    dataKey="ma28_point"
                    stroke="#fbbf24"
                    strokeDasharray="4 4"
                    strokeWidth={1.4}
                    dot={false}
                    name="MA-28d Baseline"
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="card p-5">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-white">
                    Recent Daily Sales History (Last 120 Days)
                  </h2>
                  <p className="text-xs text-slate-400">
                    Historical unit sales proxy (returns clipped to 0)
                  </p>
                </div>
                <ProvenanceBadge tier="OBSERVED" />
              </div>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={detail.history_daily}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e2a42" />
                    <XAxis dataKey="date" stroke="#94a3b8" fontSize={10} minTickGap={20} />
                    <YAxis stroke="#94a3b8" fontSize={11} />
                    <Tooltip
                      formatter={(v: any) => fmtNum(Number(v), 1)}
                      contentStyle={{
                        background: "#0f172a",
                        border: "1px solid #334155",
                        borderRadius: "8px",
                        fontSize: "12px",
                      }}
                    />
                    <Bar dataKey="unit_sales" fill="#6366f1" radius={[2, 2, 0, 0]} name="Units" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="card p-5">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-white">
                    Global LightGBM Feature Importance (Gain %)
                  </h2>
                  <p className="text-xs text-slate-400">
                    Forecast model drivers only (separate from optimizer logic)
                  </p>
                </div>
                <ProvenanceBadge tier="ESTIMATED" />
              </div>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={(detail.lgbm_top_features_gain || []).slice(0, 10)}
                    layout="vertical"
                    margin={{ left: 30, right: 16 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e2a42" />
                    <XAxis type="number" stroke="#94a3b8" fontSize={11} />
                    <YAxis
                      type="category"
                      dataKey="feature"
                      width={130}
                      stroke="#94a3b8"
                      fontSize={10}
                    />
                    <Tooltip
                      formatter={(v: any) => `${v}%`}
                      contentStyle={{
                        background: "#0f172a",
                        border: "1px solid #334155",
                        borderRadius: "8px",
                        fontSize: "12px",
                      }}
                    />
                    <Bar dataKey="gain_pct" fill="#0ea5e9" radius={[0, 4, 4, 0]} name="Gain %" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
