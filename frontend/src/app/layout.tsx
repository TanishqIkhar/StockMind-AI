import type { Metadata } from "next";
import "./globals.css";
import { AppShell } from "@/components/AppShell";

export const metadata: Metadata = {
  title: "StockMind AI — Probabilistic Forecasting & Inventory Optimization",
  description:
    "Decision-oriented retail inventory optimization powered by calibrated probabilistic ML forecasts and exact budget-constrained MILP.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
