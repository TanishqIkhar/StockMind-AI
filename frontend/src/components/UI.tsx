"use client";

import React from "react";

const STYLES: Record<string, string> = {
  OBSERVED: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  ESTIMATED: "bg-sky-500/15 text-sky-300 border-sky-500/30",
  USER_INPUT: "bg-violet-500/15 text-violet-300 border-violet-500/30",
  SIMULATED: "bg-amber-500/15 text-amber-300 border-amber-500/30",
};

export function ProvenanceBadge({
  tier,
  label,
}: {
  tier: "OBSERVED" | "ESTIMATED" | "USER_INPUT" | "SIMULATED";
  label?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold tracking-wider uppercase ${STYLES[tier] || STYLES.SIMULATED}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-80" />
      {label || tier.replace("_", " ")}
    </span>
  );
}

export function KpiCard({
  title,
  value,
  subtitle,
  provenance,
  accent = "sky",
}: {
  title: string;
  value: string;
  subtitle?: string;
  provenance?: "OBSERVED" | "ESTIMATED" | "USER_INPUT" | "SIMULATED";
  accent?: "sky" | "emerald" | "amber" | "rose" | "violet";
}) {
  const accentBar: Record<string, string> = {
    sky: "bg-sky-400",
    emerald: "bg-emerald-400",
    amber: "bg-amber-400",
    rose: "bg-rose-400",
    violet: "bg-violet-400",
  };
  return (
    <div className="card relative overflow-hidden p-4">
      <div className={`absolute top-0 left-0 h-0.5 w-full ${accentBar[accent]} opacity-70`} />
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-medium uppercase tracking-wide text-slate-400">{title}</p>
        {provenance ? <ProvenanceBadge tier={provenance} /> : null}
      </div>
      <p className="mt-2 text-2xl font-bold tracking-tight text-slate-50">{value}</p>
      {subtitle ? <p className="mt-1 text-xs text-slate-400">{subtitle}</p> : null}
    </div>
  );
}

export function PageHeader({
  title,
  subtitle,
  badges,
}: {
  title: string;
  subtitle: string;
  badges?: Array<"OBSERVED" | "ESTIMATED" | "USER_INPUT" | "SIMULATED">;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-slate-800/80 pb-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white">{title}</h1>
        <p className="mt-1 text-sm text-slate-400">{subtitle}</p>
      </div>
      {badges && badges.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {badges.map((b) => (
            <ProvenanceBadge key={b} tier={b} />
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function LoadingState({ label = "Loading live data..." }: { label?: string }) {
  return (
    <div className="card flex items-center justify-center gap-3 p-12 text-sm text-slate-400">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-600 border-t-sky-400" />
      {label}
    </div>
  );
}

export function ErrorState({ message }: { message: string }) {
  return (
    <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200">
      <strong className="font-semibold">Error loading data:</strong> {message}
    </div>
  );
}
