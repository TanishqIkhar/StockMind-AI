"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  Boxes,
  Calculator,
  LineChart,
  Sliders,
} from "lucide-react";

const NAV_ITEMS = [
  { href: "/", label: "Overview", icon: Boxes },
  { href: "/forecast", label: "Demand Forecast", icon: LineChart },
  { href: "/risk", label: "Stockout Risk", icon: AlertTriangle },
  { href: "/optimize", label: "Purchase Optimizer", icon: Calculator },
  { href: "/simulator", label: "What-If Simulator", icon: Sliders },
  { href: "/monitoring", label: "Monitoring & Evals", icon: Activity },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 flex h-screen w-64 shrink-0 flex-col border-r border-slate-800 bg-[#0b101d] px-4 py-5">
        <div className="mb-7 flex items-center gap-2.5 px-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-sky-500 to-blue-600 text-sm font-black text-white shadow-lg shadow-sky-500/20">
            SM
          </div>
          <div>
            <p className="text-sm font-bold tracking-tight text-white">StockMind AI</p>
            <p className="text-[11px] text-slate-400">Probabilistic Inventory OR</p>
          </div>
        </div>

        <nav className="flex flex-1 flex-col gap-1">
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const active = pathname === href;
            return (
              <Link
                key={href}
                href={href}
                className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                  active
                    ? "bg-sky-500/15 text-sky-300 ring-1 ring-sky-500/30"
                    : "text-slate-400 hover:bg-slate-800/60 hover:text-slate-100"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {label}
              </Link>
            );
          })}
        </nav>

        <div className="mt-4 rounded-lg border border-amber-500/25 bg-amber-500/5 p-3 text-[11px] leading-relaxed text-amber-200/90">
          <p className="font-semibold text-amber-300">Data Provenance Notice</p>
          <p className="mt-1">
            Sales history is real (Corporación Favorita). Costs, budgets, stock & lead times are{" "}
            <strong className="text-amber-200">SIMULATED</strong>.
          </p>
        </div>
      </aside>

      <main className="min-w-0 flex-1 overflow-x-hidden px-7 py-6">{children}</main>
    </div>
  );
}
