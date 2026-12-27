export const API_BASE =
  process.env.NEXT_PUBLIC_API_URL !== undefined
    ? process.env.NEXT_PUBLIC_API_URL
    : "";

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${url}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
    cache: "no-store",
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`API ${res.status}: ${text || res.statusText}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  health: () => fetchJson<any>("/api/health"),
  overview: () => fetchJson<any>("/api/overview"),
  stores: () => fetchJson<any>("/api/stores"),
  skus: (storeNbr?: number) =>
    fetchJson<any>(storeNbr ? `/api/skus?store_nbr=${storeNbr}` : "/api/skus"),
  forecast: (storeNbr: number, itemNbr: number, horizonDays = 7) =>
    fetchJson<any>(
      `/api/forecast?store_nbr=${storeNbr}&item_nbr=${itemNbr}&horizon_days=${horizonDays}`
    ),
  risk: (params: { store_nbr?: number; horizon_days?: number; min_stockout_prob?: number } = {}) => {
    const q = new URLSearchParams();
    if (params.store_nbr) q.set("store_nbr", String(params.store_nbr));
    if (params.horizon_days) q.set("horizon_days", String(params.horizon_days));
    if (params.min_stockout_prob) q.set("min_stockout_prob", String(params.min_stockout_prob));
    const qs = q.toString();
    return fetchJson<any>(qs ? `/api/risk?${qs}` : "/api/risk");
  },
  optimize: (payload: any) =>
    fetchJson<any>("/api/optimize", { method: "POST", body: JSON.stringify(payload) }),
  optimizeHistory: () => fetchJson<any>("/api/optimize/history"),
  simulate: (payload: any) =>
    fetchJson<any>("/api/simulate", { method: "POST", body: JSON.stringify(payload) }),
  monitoring: () => fetchJson<any>("/api/monitoring"),
  methodology: () => fetchJson<any>("/api/methodology"),
};

export const POLICY_LABELS: Record<string, string> = {
  hist_avg: "Hist. Avg Heuristic",
  point_ma28: "MA-28d Baseline",
  point_rf: "Random Forest Point",
  point_lgbm: "LightGBM Point",
  prob_unconstrained_rep: "Newsvendor (Repaired)",
  emp_milp: "Empirical + MILP",
  prob_milp: "LightGBM Quant. + MILP",
};

export const MODEL_LABELS: Record<string, string> = {
  historical_mean: "Hist. Mean",
  seasonal_naive: "Seasonal Naive",
  moving_avg_28d: "MA-28d",
  ridge_linear: "Ridge Linear",
  random_forest: "Random Forest",
  lightgbm_point: "LightGBM Point",
};

export const CHART_TOOLTIP_STYLE: React.CSSProperties = {
  backgroundColor: "#ffffff",
  border: "1px solid #c8c3b8",
  borderRadius: "6px",
  color: "#161b22",
  fontSize: "12px",
  boxShadow: "0 4px 16px rgba(22, 27, 34, 0.08)",
};

export function fmtNum(v: number | null | undefined, digits = 0): string {
  if (v === null || v === undefined || Number.isNaN(v)) return "—";
  return v.toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function fmtCompact(v: number | null | undefined): string {
  if (v === null || v === undefined || Number.isNaN(v)) return "—";
  const abs = Math.abs(v);
  const sign = v < 0 ? "−" : "";
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(2)}M`;
  if (abs >= 1_000) return `${sign}${(abs / 1_000).toFixed(abs >= 100_000 ? 0 : 1)}K`;
  return `${sign}${abs.toFixed(0)}`;
}

export function fmtPct(v: number | null | undefined, digits = 1): string {
  if (v === null || v === undefined || Number.isNaN(v)) return "—";
  return `${(v * 100).toFixed(digits)}%`;
}

export function downloadCsv(filename: string, rows: Record<string, any>[], columns: { key: string; label: string }[]) {
  const esc = (val: any) => {
    const s = val === null || val === undefined ? "" : String(val);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const header = columns.map((c) => esc(c.label)).join(",");
  const body = rows.map((r) => columns.map((c) => esc(r[c.key])).join(",")).join("\n");
  const blob = new Blob([`${header}\n${body}`], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
