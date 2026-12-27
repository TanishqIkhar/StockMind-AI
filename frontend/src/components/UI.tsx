"use client";

import React, { useEffect } from "react";
import { X } from "lucide-react";

export type ProvenanceTier = "OBSERVED" | "ESTIMATED" | "USER_INPUT" | "SIMULATED";

const PROV_META: Record<
  ProvenanceTier,
  { fg: string; bg: string; bd: string; symbol: string; text: string }
> = {
  OBSERVED: {
    fg: "var(--low-fg)",
    bg: "var(--low-bg)",
    bd: "var(--low-bd)",
    symbol: "●",
    text: "Observed",
  },
  ESTIMATED: {
    fg: "var(--medium-fg)",
    bg: "var(--medium-bg)",
    bd: "var(--medium-bd)",
    symbol: "◐",
    text: "Estimated",
  },
  USER_INPUT: {
    fg: "var(--input-fg)",
    bg: "var(--input-bg)",
    bd: "var(--input-bd)",
    symbol: "◇",
    text: "User Input",
  },
  SIMULATED: {
    fg: "var(--high-fg)",
    bg: "var(--high-bg)",
    bd: "var(--high-bd)",
    symbol: "◆",
    text: "Simulated",
  },
};

export function ProvenanceTag({
  tier,
  label,
}: {
  tier: ProvenanceTier;
  label?: string;
}) {
  const m = PROV_META[tier] || PROV_META.SIMULATED;
  return (
    <span
      className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded border px-1.5 py-0.5 text-[10px] font-medium tracking-wide uppercase"
      style={{ color: m.fg, backgroundColor: m.bg, borderColor: m.bd }}
    >
      <span aria-hidden="true" className="text-[9px] leading-none">
        {m.symbol}
      </span>
      {label || m.text}
    </span>
  );
}

const URGENCY_META: Record<
  string,
  { fg: string; bg: string; bd: string; symbol: string }
> = {
  Critical: { fg: "var(--critical-fg)", bg: "var(--critical-bg)", bd: "var(--critical-bd)", symbol: "▲" },
  High: { fg: "var(--high-fg)", bg: "var(--high-bg)", bd: "var(--high-bd)", symbol: "◆" },
  Medium: { fg: "var(--medium-fg)", bg: "var(--medium-bg)", bd: "var(--medium-bd)", symbol: "●" },
  Low: { fg: "var(--low-fg)", bg: "var(--low-bg)", bd: "var(--low-bd)", symbol: "✓" },
};

export function UrgencyBadge({ tier }: { tier: string }) {
  const m = URGENCY_META[tier] || URGENCY_META.Medium;
  return (
    <span
      className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded border px-1.5 py-0.5 text-[11px] font-medium"
      style={{ color: m.fg, backgroundColor: m.bg, borderColor: m.bd }}
    >
      <span aria-hidden="true" className="text-[9px] leading-none">
        {m.symbol}
      </span>
      {tier}
    </span>
  );
}

export function PageHeader({
  title,
  subtitle,
  badges,
  actions,
}: {
  title: string;
  subtitle: string;
  badges?: ProvenanceTier[];
  actions?: React.ReactNode;
}) {
  return (
    <header className="mb-6 border-b border-[var(--border-hairline)] pb-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 max-w-3xl">
          <h1 className="text-[24px] font-semibold leading-tight tracking-[-0.025em] text-[var(--text-primary)]">
            {title}
          </h1>
          <p className="mt-1 text-[13px] leading-relaxed text-[var(--text-secondary)]">
            {subtitle}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {badges && badges.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5">
              {badges.map((b) => (
                <ProvenanceTag key={b} tier={b} />
              ))}
            </div>
          ) : null}
          {actions}
        </div>
      </div>
    </header>
  );
}

export interface MetricItem {
  label: string;
  value: string;
  detail?: string;
  provenance?: ProvenanceTier;
  tone?: "default" | "critical" | "teal" | "muted";
}

export function MetricStrip({ items }: { items: MetricItem[] }) {
  const colsClass =
    items.length <= 3
      ? "md:grid-cols-3"
      : items.length === 4
      ? "sm:grid-cols-2 xl:grid-cols-4"
      : "sm:grid-cols-2 lg:grid-cols-5";

  return (
    <section
      aria-label="Key metrics"
      className={`surface grid grid-cols-1 divide-y divide-[var(--border-hairline)] ${colsClass} sm:divide-y-0`}
    >
      {items.map((item, idx) => {
        const valueColor =
          item.tone === "critical"
            ? "text-[var(--critical-fg)]"
            : item.tone === "teal"
            ? "text-[var(--accent-primary)]"
            : "text-[var(--text-primary)]";
        return (
          <div
            key={item.label}
            className={`flex flex-col justify-between p-4 sm:p-5 ${
              idx > 0 ? "sm:border-l sm:border-[var(--border-hairline)]" : ""
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <p className="text-[11px] font-medium uppercase tracking-[0.04em] text-[var(--text-muted)]">
                {item.label}
              </p>
              {item.provenance ? <ProvenanceTag tier={item.provenance} /> : null}
            </div>
            <p
              className={`tabular-nums mt-2.5 text-[28px] font-semibold leading-none tracking-[-0.03em] ${valueColor}`}
            >
              {item.value}
            </p>
            <p className="mt-2 min-h-[16px] text-[12px] text-[var(--text-secondary)]">
              {item.detail || "\u00a0"}
            </p>
          </div>
        );
      })}
    </section>
  );
}

export function ChartCard({
  title,
  subtitle,
  provenance,
  rightSlot,
  children,
  className = "",
}: {
  title: string;
  subtitle?: string;
  provenance?: ProvenanceTier;
  rightSlot?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`surface p-5 ${className}`}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
            {title}
          </h2>
          {subtitle ? (
            <p className="mt-0.5 text-[12px] text-[var(--text-secondary)]">{subtitle}</p>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-2 pt-0.5">
          {rightSlot}
          {provenance ? <ProvenanceTag tier={provenance} /> : null}
        </div>
      </div>
      {children}
    </section>
  );
}

export function BudgetMeter({
  spent,
  budget,
  unconstrained,
}: {
  spent: number;
  budget: number;
  unconstrained?: number;
}) {
  const pct = budget > 0 ? Math.min(100, (spent / budget) * 100) : 0;
  const covOfUncon =
    unconstrained && unconstrained > 0 ? Math.min(100, (budget / unconstrained) * 100) : null;
  return (
    <div className="surface p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2 text-[12px]">
        <span className="font-medium text-[var(--text-primary)]">
          Open-to-Buy Budget Utilization
        </span>
        <span className="tabular-nums font-mono text-[var(--text-secondary)]">
          {spent.toLocaleString("en-US", { maximumFractionDigits: 0 })} /{" "}
          {budget.toLocaleString("en-US", { maximumFractionDigits: 0 })} ({pct.toFixed(1)}%)
        </span>
      </div>
      <div
        className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]"
        role="progressbar"
        aria-valuenow={Math.round(pct)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Procurement budget utilization"
      >
        <div
          className="h-full rounded-full transition-all duration-300"
          style={{
            width: `${pct}%`,
            backgroundColor: pct > 99.5 ? "var(--accent-primary)" : "#2c6e8f",
          }}
        />
      </div>
      <div className="mt-2 flex flex-wrap justify-between gap-2 text-[11px] text-[var(--text-muted)]">
        <span className="tabular-nums">
          Remaining slack: {Math.max(0, budget - spent).toLocaleString("en-US", { maximumFractionDigits: 0 })}
        </span>
        {unconstrained && covOfUncon !== null ? (
          <span className="tabular-nums">
            Unconstrained demand needs{" "}
            <strong className="font-medium text-[var(--text-primary)]">
              {unconstrained.toLocaleString("en-US", { maximumFractionDigits: 0 })}
            </strong>{" "}
            ({covOfUncon.toFixed(0)}% funded)
          </span>
        ) : null}
      </div>
    </div>
  );
}

export function Drawer({
  open,
  onClose,
  title,
  subtitle,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label={title}>
      <button
        type="button"
        aria-label="Close panel"
        className="absolute inset-0 bg-[#161b22]/30 backdrop-blur-[1px]"
        onClick={onClose}
      />
      <div className="relative z-10 flex h-full w-full max-w-lg flex-col border-l border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-xl">
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border-hairline)] px-5 py-4">
          <div>
            <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">{title}</h2>
            {subtitle ? (
              <p className="mt-0.5 text-[12px] text-[var(--text-secondary)]">{subtitle}</p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="flex h-8 w-8 items-center justify-center rounded border border-transparent text-[var(--text-secondary)] hover:border-[var(--border-hairline)] hover:bg-[var(--bg-hover)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  );
}

export function LoadingState({ label = "Loading data…" }: { label?: string }) {
  return (
    <div className="surface flex items-center justify-center gap-2.5 p-12 text-[13px] text-[var(--text-secondary)]">
      <span
        className="h-4 w-4 animate-spin rounded-full border-2 border-[var(--border-strong)] border-t-[var(--accent-primary)]"
        aria-hidden="true"
      />
      {label}
    </div>
  );
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--critical-bd)] bg-[var(--critical-bg)] px-4 py-3 text-[13px] text-[var(--critical-fg)]"
    >
      <div>
        <strong className="font-semibold">Unable to load data:</strong> {message}
      </div>
      {onRetry ? (
        <button type="button" onClick={onRetry} className="btn-secondary">
          Retry
        </button>
      ) : null}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="surface flex flex-col items-center justify-center px-6 py-12 text-center">
      <p className="text-[14px] font-semibold text-[var(--text-primary)]">{title}</p>
      <p className="mt-1 max-w-md text-[12px] text-[var(--text-secondary)]">{description}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
