"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  BookOpen,
  Calculator,
  LayoutDashboard,
  LineChart,
  Menu,
  Sliders,
  X,
} from "lucide-react";
import { api } from "@/lib/api";

const OPERATIONS_NAV = [
  { href: "/", label: "Overview", icon: LayoutDashboard },
  { href: "/forecast", label: "Demand Forecast", icon: LineChart },
  { href: "/risk", label: "Stockout Risk", icon: AlertTriangle },
  { href: "/optimize", label: "Purchase Optimizer", icon: Calculator },
  { href: "/simulator", label: "What-If Simulator", icon: Sliders },
];

const RESEARCH_NAV = [
  { href: "/monitoring", label: "Monitoring & Evals", icon: Activity },
  { href: "/methodology", label: "Methodology & Limits", icon: BookOpen },
];

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const renderGroup = (label: string, items: typeof OPERATIONS_NAV) => (
    <div>
      <p className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-[0.07em] text-[var(--text-muted)]">
        {label}
      </p>
      <div className="flex flex-col gap-0.5">
        {items.map(({ href, label: name, icon: Icon }) => {
          const active = pathname === href;
          return (
            <Link
              key={href}
              href={href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={`flex min-h-[36px] items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors ${
                active
                  ? "bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]"
                  : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" strokeWidth={active ? 2.1 : 1.75} />
              <span>{name}</span>
            </Link>
          );
        })}
      </div>
    </div>
  );

  return (
    <nav aria-label="Main navigation" className="flex flex-1 flex-col gap-6">
      {renderGroup("Operations", OPERATIONS_NAV)}
      {renderGroup("Research", RESEARCH_NAV)}
    </nav>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [apiOk, setApiOk] = useState<boolean | null>(null);

  useEffect(() => {
    api
      .health()
      .then((r) => setApiOk(r?.status === "ok"))
      .catch(() => setApiOk(false));
  }, []);

  const brand = (
    <Link href="/" className="flex items-center gap-2.5 rounded-md px-1 py-1">
      <div
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[var(--accent-primary)] font-mono text-[11px] font-bold tracking-tight text-white"
        aria-hidden="true"
      >
        SM
      </div>
      <div className="min-w-0 leading-tight">
        <p className="text-[14px] font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
          StockMind AI
        </p>
        <p className="text-[10.5px] text-[var(--text-muted)]">Inventory Decision System</p>
      </div>
    </Link>
  );

  const footer = (
    <div className="mt-6 border-t border-[var(--border-hairline)] pt-4">
      <div className="mb-2 flex items-center gap-2 px-1 text-[11px] text-[var(--text-secondary)]">
        <span
          className={`h-2 w-2 rounded-full ${
            apiOk === true
              ? "bg-[#0f6b54]"
              : apiOk === false
              ? "bg-[#dc2626]"
              : "bg-[var(--border-strong)]"
          }`}
          aria-hidden="true"
        />
        <span>
          {apiOk === true
            ? "Solver API connected"
            : apiOk === false
            ? "API offline"
            : "Checking API…"}
        </span>
      </div>
      <p className="px-1 text-[11px] leading-relaxed text-[var(--text-muted)]">
        Sales history from Corporación Favorita (real). Costs, budgets, stock & lead times are{" "}
        <strong className="font-medium text-[var(--high-fg)]">simulated</strong>.
      </p>
    </div>
  );

  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      {/* Desktop persistent left rail */}
      <aside className="sticky top-0 hidden h-screen w-[228px] shrink-0 flex-col border-r border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-5 lg:flex">
        <div className="mb-7">{brand}</div>
        <NavLinks />
        {footer}
      </aside>

      {/* Mobile / tablet sticky top header */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3 lg:hidden">
        {brand}
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          aria-label="Open navigation menu"
          aria-expanded={mobileOpen}
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border-strong)] text-[var(--text-primary)]"
        >
          <Menu className="h-4 w-4" />
        </button>
      </header>

      {/* Mobile slide-out drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
          <button
            type="button"
            aria-label="Close navigation menu"
            className="absolute inset-0 bg-slate-900/25"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 flex h-full w-64 flex-col border-r border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-5 shadow-xl">
            <div className="mb-6 flex items-center justify-between">
              {brand}
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation menu"
                className="flex h-8 w-8 items-center justify-center rounded text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <NavLinks onNavigate={() => setMobileOpen(false)} />
            {footer}
          </aside>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Clean global top context bar matching reference aesthetic */}
        <div className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2.5 sm:px-6 lg:px-8">
          <div className="mx-auto flex max-w-[1320px] flex-wrap items-center justify-between gap-2 text-[12px]">
            <p className="text-[var(--text-muted)]">
              Probabilistic demand forecasting · budget-constrained replenishment
            </p>
            <div className="flex items-center gap-2">
              <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-0.5 font-mono text-[11px] font-medium text-[var(--text-secondary)]">
                Decision date · 2017-08-08
              </span>
              <span className="rounded-full border border-[var(--high-bd)] bg-[var(--high-bg)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--high-fg)]">
                Simulated ops
              </span>
            </div>
          </div>
        </div>

        <main className="min-w-0 flex-1 overflow-x-hidden px-4 py-6 sm:px-6 lg:px-8 lg:py-7">
          <div className="mx-auto max-w-[1320px]">{children}</div>
        </main>
      </div>
    </div>
  );
}
