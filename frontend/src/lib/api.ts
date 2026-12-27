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
};

export const POLICY_LABELS: Record<string, string> = {
  hist_avg: "Hist. Avg Heuristic",
  point_ma28: "Point MA-28d",
  point_rf: "Point Random Forest",
  point_lgbm: "Point LightGBM",
  prob_unconstrained_rep: "Prob. Newsvendor (Repaired)",
  emp_milp: "Empirical Res. + MILP",
  prob_milp: "LightGBM Quant. + MILP",
};

export function fmtNum(v: number | null | undefined, digits = 0): string {
  if (v === null || v === undefined || Number.isNaN(v)) return "—";
  return v.toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function fmtPct(v: number | null | undefined, digits = 1): string {
  if (v === null || v === undefined || Number.isNaN(v)) return "—";
  return `${(v * 100).toFixed(digits)}%`;
}
