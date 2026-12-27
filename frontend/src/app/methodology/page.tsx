"use client";

import React, { useEffect, useState } from "react";
import { api, fmtNum } from "@/lib/api";
import {
  ErrorState,
  LoadingState,
  PageHeader,
  ProvenanceTag,
  type ProvenanceTier,
} from "@/components/UI";

const REFERENCES = [
  {
    cite: "Huber, Müller, Fleischmann, & Stuckenschmidt (2019). EJOR.",
    basis: "Abstract / summary only",
    role: "Motivates ML quantile regression for newsvendor replenishment.",
  },
  {
    cite: "Punia, Singh, & Madaan (2020). Decision Support Systems, 113340.",
    basis: "Abstract / metadata only",
    role: "Multi-item capacity-constrained precursor; StockMind substitutes exact HiGHS MILP.",
  },
  {
    cite: "Spiliotis, Makridakis, Kaltsounis, & Assimakopoulos (2021). IJPE, 240.",
    basis: "Abstract / RePEc only",
    role: "Benchmark empirical residual uncertainty intervals alongside ML quantiles.",
  },
  {
    cite: "Makridakis et al. (2022). IJF, 38(4), 1365–1385.",
    basis: "Abstract / summaries only",
    role: "Cross-learning global LightGBM quantile models trained on pinball loss.",
  },
  {
    cite: "Theodorou, Spiliotis, & Assimakopoulos (2025). EJOR, 322(2).",
    basis: "Abstract / RePEc only",
    role: "Frames accuracy-vs-inventory-cost divergence under skewed/intermittent demand.",
  },
  {
    cite: "Syntetos, Boylan, & Croston (2005).",
    basis: "Standard textbook thresholds",
    role: "SBC classification (ADI = 1.32, CV² = 0.49) for SKU stratification.",
  },
  {
    cite: "Elmachtoub & Grigas (2022). Management Science (arXiv:1710.08005).",
    basis: "Abstract / preprint summary",
    role: "Contextualizes two-stage Predict-then-Optimize vs. SPO+ decision-focused learning.",
  },
];

export default function MethodologyPage() {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .methodology()
      .then(setData)
      .catch((e) => setError(e.message));
  }, []);

  if (error) return <ErrorState message={error} />;
  if (!data) return <LoadingState label="Loading methodology & provenance details…" />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Methodology, Provenance & Limitations"
        subtitle={data.academic_title}
        badges={["OBSERVED", "ESTIMATED", "USER_INPUT", "SIMULATED"]}
      />

      <section className="surface p-5">
        <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
          Four-Tier Data Provenance Contract
        </h2>
        <p className="mt-1 text-[12.5px] text-[var(--text-secondary)]">
          Every figure, chart, and table in StockMind AI separates observed retail history from model estimates, user parameters, and synthetic operational assumptions.
        </p>
        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
          {(data.provenance_contract || []).map((row: any) => (
            <div key={row.tier} className="surface-subtle p-3.5">
              <ProvenanceTag tier={row.tier as ProvenanceTier} />
              <p className="mt-2 text-[12.5px] leading-relaxed text-[var(--text-secondary)]">
                {row.description}
              </p>
            </div>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section className="surface p-5">
          <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
            Dataset Scope & Active SKU Count
          </h2>
          <dl className="mt-3 space-y-2.5 text-[12.5px]">
            <div className="flex justify-between gap-4 border-b border-[var(--border-hairline)] pb-2">
              <dt className="text-[var(--text-muted)]">Source Dataset</dt>
              <dd className="text-right font-medium text-[var(--text-primary)]">
                {data.dataset.name}
              </dd>
            </div>
            <div className="flex justify-between gap-4 border-b border-[var(--border-hairline)] pb-2">
              <dt className="text-[var(--text-muted)]">Audited Raw Train Rows</dt>
              <dd className="tabular-nums font-mono font-medium">
                {fmtNum(data.dataset.raw_train_rows)}
              </dd>
            </div>
            <div className="flex justify-between gap-4 border-b border-[var(--border-hairline)] pb-2">
              <dt className="text-[var(--text-muted)]">Modeling Window</dt>
              <dd className="font-mono">{data.dataset.modeling_window}</dd>
            </div>
            <div className="flex justify-between gap-4 pb-1">
              <dt className="text-[var(--text-muted)]">Chronological Splits</dt>
              <dd className="text-right font-mono text-[11.5px]">
                Train ≤ 2016-10-31 · Val Nov16–Mar17 · Test Apr–Aug17
              </dd>
            </div>
          </dl>
          <p className="mt-3 rounded border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-3 text-[12px] leading-relaxed text-[var(--text-secondary)]">
            {data.dataset.active_pairs_note}
          </p>
        </section>

        <section className="surface p-5">
          <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
            Known Limitations & Epistemic Caveats
          </h2>
          <ul className="mt-3 list-disc space-y-2 pl-4 text-[12.5px] leading-relaxed text-[var(--text-secondary)]">
            {(data.limitations || []).map((item: string) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>
      </div>

      <section className="surface overflow-hidden">
        <div className="border-b border-[var(--border-hairline)] px-5 py-4">
          <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
            Core Literature Matrix & Verification Basis
          </h2>
          <p className="mt-0.5 text-[12px] text-[var(--text-secondary)]">
            Paywalled references are explicitly labeled as reviewed from abstracts/metadata only; no unverified numerical claims are quoted.
          </p>
        </div>
        <div className="overflow-x-auto" tabIndex={0} aria-label="Literature matrix table">
          <table className="w-full text-left text-[12.5px]">
            <thead className="border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[11px] uppercase tracking-[0.04em] text-[var(--text-secondary)]">
              <tr>
                <th scope="col" className="px-4 py-2.5 font-medium">Reference</th>
                <th scope="col" className="px-4 py-2.5 font-medium">Evidence Basis</th>
                <th scope="col" className="px-4 py-2.5 font-medium">Role in StockMind AI</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)]">
              {REFERENCES.map((r) => (
                <tr key={r.cite} className="hover:bg-[var(--bg-hover)]">
                  <td className="px-4 py-2.5 font-medium text-[var(--text-primary)]">{r.cite}</td>
                  <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[11px] text-[var(--high-fg)]">
                    {r.basis}
                  </td>
                  <td className="px-4 py-2.5 text-[var(--text-secondary)]">{r.role}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
