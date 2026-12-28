"use client";

import React, { useEffect } from "react";
import { X } from "lucide-react";

export type ProvenanceTier = "OBSERVED" | "ESTIMATED" | "USER_INPUT" | "SIMULATED";

const PROV_META: Record<
  ProvenanceTier,
  { fg: string; bg: string; bd: string; text: string }
> = {
  OBSERVED: {
    fg: "var(--low-fg)",
    bg: "var(--low-bg)",
    bd: "var(--low-bd)",
    text: "Observed",
  },
  ESTIMATED: {
    fg: "var(--medium-fg)",
    bg: "var(--medium-bg)",
    bd: "var(--medium-bd)",
    text: "Estimated",
  },
  USER_INPUT: {
    fg: "var(--input-fg)",
    bg: "var(--input-bg)",
    bd: "var(--input-bd)",
    text: "User Input",
  },
  SIMULATED: {
    fg: "var(--high-fg)",
    bg: "var(--high-bg)",
    bd: "var(--high-bd)",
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
      className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-medium"
      style={{ color: m.fg, backgroundColor: m.bg, borderColor: m.bd }}
    >
      {label || m.text}
    </span>
  );
}

const URGENCY_META: Record<
  string,
  { fg: string; bg: string; bd: string; label: string }
> = {
  Critical: { fg: "var(--critical-fg)", bg: "var(--critical-bg)", bd: "var(--critical-bd)", label: "critical" },
  High: { fg: "var(--high-fg)", bg: "var(--high-bg)", bd: "var(--high-bd)", label: "high" },
  Medium: { fg: "var(--medium-fg)", bg: "var(--medium-bg)", bd: "var(--medium-bd)", label: "medium" },
  Low: { fg: "var(--low-fg)", bg: "var(--low-bg)", bd: "var(--low-bd)", label: "low" },
};

export function UrgencyBadge({ tier }: { tier: string }) {
  const m = URGENCY_META[tier] || URGENCY_META.Medium;
  return (
    <span
      className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-medium lowercase"
      style={{ color: m.fg, backgroundColor: m.bg, borderColor: m.bd }}
    >
      {m.label}
    </span>
  );
}

export function PageHeader({
  eyebrow,
  title,
  subtitle,
  badges,
  actions,
}: {
  eyebrow?: string;
  title: string;
  subtitle: string;
  badges?: ProvenanceTier[];
  actions?: React.ReactNode;
}) {
  return (
    <header className="mb-6 border-b border-[var(--border-hairline)] pb-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 max-w-2xl">
          {eyebrow ? (
            <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.07em] text-[var(--accent-primary)]">
              {eyebrow}
            </p>
          ) : null}
          <h1 className="text-[24px] font-semibold leading-tight tracking-[-0.025em] text-[var(--text-primary)]">
            {title}
          </h1>
          <p className="mt-1.5 text-[13px] leading-relaxed text-[var(--text-secondary)]">
            {subtitle}
          </p>
        </div>
        {(badges && badges.length > 0) || actions ? (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {badges?.map((b) => (
              <ProvenanceTag key={b} tier={b} />
            ))}
            {actions}
          </div>
        ) : null}
      </div>
    </header>
  );
}

export interface MetricItem {
  label: string;
  value: string;
  detail?: string;
  provenance?: ProvenanceTier;
  tone?: "default" | "critical" | "teal" | "amber";
}

export function MetricStrip({ items }: { items: MetricItem[] }) {
  const colsClass =
    items.length <= 3
      ? "md:grid-cols-3"
      : items.length === 4
      ? "sm:grid-cols-2 xl:grid-cols-4"
      : "sm:grid-cols-2 lg:grid-cols-5";

  return (
    <section aria-label="Key metrics" className={`grid grid-cols-1 gap-4 ${colsClass}`}>
      {items.map((item) => {
        const valueColor =
          item.tone === "critical"
            ? "text-[var(--critical-fg)]"
            : item.tone === "teal"
            ? "text-[var(--accent-primary)]"
            : item.tone === "amber"
            ? "text-[#d97706]"
            : "text-[var(--text-primary)]";
        return (
          <div key={item.label} className="surface flex flex-col justify-between p-5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
              {item.label}
            </p>
            <p
              className={`tabular-nums mt-2.5 text-[28px] font-semibold leading-none tracking-[-0.03em] ${valueColor}`}
            >
              {item.value}
            </p>
            <p className="mt-2.5 text-[12px] text-[var(--text-muted)]">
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
    <section className={`surface p-5 sm:p-6 ${className}`}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
            {title}
          </h2>
          {subtitle ? (
            <p className="mt-0.5 text-[12.5px] text-[var(--text-muted)]">{subtitle}</p>
          ) : null}
        </div>
        {rightSlot ? <div className="shrink-0 pt-0.5 text-[12px] text-[var(--text-muted)]">{rightSlot}</div> : null}
      </div>
      {children}
    </section>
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
        className="absolute inset-0 bg-slate-900/25 backdrop-blur-[1px]"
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
            className="flex h-8 w-8 items-center justify-center rounded-md border border-transparent text-[var(--text-secondary)] hover:border-[var(--border-hairline)] hover:bg-[var(--bg-hover)]"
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
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--critical-bd)] bg-[var(--critical-bg)] px-4 py-3 text-[13px] text-[var(--critical-fg)]"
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
