# Design Research Matrix — StockMind AI

**Research Date:** 2026-12-27  
**Scope:** 18 real commercial products across Finance/Fintech, Modern SaaS, Retail/Inventory/Supply Chain, and Data/Analytics, plus 5 foundational design & accessibility standards.  
**Evidence Policy:** All entries are grounded in **publicly accessible documentation, official design-system specs, and web research summaries**. Authenticated product interiors behind paywalls or logins are *not* claimed to have been directly inspected.

---

## 1. Benchmark Matrix (18 Products)

| # | Product | Category | Reference URL | Evidence Type | Layout & Density | Typography & Numbers | Color & Surface Strategy | Key Takeaway for StockMind AI |
|---|---|---|---|---|---|---|---|---|
| 1 | **Stripe Dashboard** | Fintech | https://stripe.com/docs / https://stripe.com | Public docs & design-system writeups | Work-queue hierarchy; crisp hairline dividers over heavy cards | Tight neo-grotesque (Söhne-style), strict `tabular-nums`, negative tracking on display KPIs | Light canvas `#FFFFFF` / `#F6F9FC`, `#E3E8EE` borders, single electric indigo accent | Adopt hairline-framed workspaces, calm off-white canvas, and disciplined tabular figures for all monetary/unit columns. |
| 2 | **Ramp** | Fintech | https://ramp.com | Public product docs & design analyses | Exception-first approval queues, dense compact tables | Clean sans-serif, weight-driven hierarchy over oversized headings | Neutral editorial canvas; restrained semantic state pills | Keep procurement tables dense and scannable with embedded priority ranking & reason traces rather than bloated cards. |
| 3 | **Mercury** | Fintech | https://mercury.com | Public product showcase & design analyses | Calm editorial framing; generous breathing room around top metrics | Restrained scale; muted secondary opacities | Warm neutral grays & off-whites communicating institutional trust | Avoid loud startup gradients; let calm surfaces + precise numbers establish analytical credibility. |
| 4 | **TradingView** | Finance / Analytics | https://www.tradingview.com | Public UI specs & charting docs | Resizable/dockable chart-centric panes; synchronized crosshair | Compact sans-serif with strict right-aligned tabular figures | High-contrast neutral chrome; semantic green/red strictly for delta signals | Use clean horizontal gridlines, synchronized hover crosshairs, and timeframe toggles (`7d` / `14d`) on forecast fan charts. |
| 5 | **Koyfin** | Finance / Analytics | https://www.koyfin.com | Public product overview & docs | Multi-panel terminal density; command-style quick lookup | High x-height sans-serif readable down to 11–12px | Neutral analytical chrome, restrained categorical series colors | Support rapid SKU switching/filtering and structured comparison tables without visual clutter. |
| 6 | **Zerodha Kite** | Fintech | https://kite.zerodha.com | Public product documentation | Persistent left watchlist + focused execution stage | Compact tabular numbers with explicit sign/direction cues | Clinical high-contrast light canvas; minimal decorative chrome | Reserve semantic red/amber/green strictly for urgency/cost-delta signals, paired with text labels. |
| 7 | **Linear** | Modern SaaS | https://linear.app | Public brand/design-system references | Ultra-clean hairline separation; keyboard-first compact rows | Inter Variable (`cv01`, `ss03`) + monospace for IDs/metadata | Subtle surface ladder; single restrained accent; near-zero drop shadows | Prefer `1px` crisp borders and subtle hover tints over stacked glowing shadows; monospace strictly for SKU IDs, run IDs, and formulas. |
| 8 | **Vercel** | Modern SaaS | https://vercel.com/design | Public Geist design system | Minimal chrome, strict spacing rhythm, sharp data summaries | Geist Sans & Geist Mono, tight heading tracking | High-contrast monochrome primary actions | Eliminate sky-blue gradient buttons in favor of decisive solid high-contrast primary actions (e.g., solid ink / slate). |
| 9 | **Notion** | Modern SaaS | https://www.notion.so | Public UI documentation | Paper-like document/canvas clarity; calm sidebar navigation | Clean neo-grotesque with restrained bold weights | Warm white `#FFFFFF` / `#FBFBFA`, deep charcoal `#37352F` text | Warm paper-neutral background reduces eye strain vs. blinding `#000`/`#090d16` and reads effortlessly in portfolio screenshots. |
| 10 | **Figma** | Modern SaaS | https://www.figma.com | Public docs & design-token specs | Structured inspector panels adjacent to main interactive canvas | Tight UI chrome (12–13px) paired with clear numeric inputs | Neutral gray canvas framing colorful user content | Separate parameter controls into a structured left/top rail directly beside the Optimizer/Simulator output canvas. |
| 11 | **Resend** | Modern SaaS | https://resend.com | Public design showcase | High-clarity minimal layout; strong typographic rhythm | Sans + crisp monospace technical readouts | Stark disciplined monochrome with subtle semantic status dots | Show solver status, constraints, and API provenance as clean understated metadata chips, not loud glowing pills. |
| 12 | **Supabase** | Modern SaaS | https://supabase.com | Public UI / Studio docs | Table-centric developer workbench; structured SQL/metric logs | Clean sans + JetBrains Mono for technical identifiers | Neutral layers + one restrained emerald status accent | Present the SQLite optimization run log as a tight, clickable audit trail beside solver outputs. |
| 13 | **Netstock** | Retail / Inventory | https://www.netstock.com | Public product docs & blog | Inverted-pyramid exception triage; ABC/XYZ matrices | Tabular SKU counts, days-of-stock, policy thresholds | Traffic-light severity *paired with text labels* | Surface `Critical / High / Medium / Low` urgency counts first with click-to-filter linkage into the Risk table. |
| 14 | **Inventory Planner** | Retail / Inventory | https://www.inventory-planner.com | Public feature docs | OTB (Open-to-Buy) budget progress bar + reorder queue | Prominent "days of stock left" and spend totals | Neutral white workspace; budget bar emphasizes utilization | Add a visual Open-to-Buy **Budget Utilization Meter** & spend-vs-cap bar inside the Purchase Optimizer workspace. |
| 15 | **RELEX Solutions** | Supply Chain | https://www.relexsolutions.com | Public product pages & case studies | Interactive scenario-planning sliders driving instant impact views | Clear unit vs. financial trade-off framing | Restrained enterprise blues/neutrals; clean chart backgrounds | Frame the What-If Simulator with clean side-by-side baseline vs. shock comparison and explicit delta indicators. |
| 16 | **o9 Solutions** | Supply Chain | https://o9solutions.com | Public product overview | Root-cause drill-down tracing upstream constraints to downstream impact | Structured KPIs with explanatory context drawers | Calm enterprise neutral surfaces | Add expandable/slide-over SKU detail drawer showing forecast quantiles, TreeSHAP feature drivers, and constraint impact. |
| 17 | **Blue Yonder** | Supply Chain | https://blueyonder.com | Public control-tower documentation | Exception triage control tower with scenario sandboxes | Tabular density; status badges clearly distinguish Baseline vs. Scenario | High-contrast operational palette | Clearly label simulated vs. baseline vs. observed data layers at every chart and table header. |
| 18 | **Anaplan** | Supply Chain / FP&A | https://www.anaplan.com | Public UX & modeling docs | Synchronized multidimensional grids + delta formatting | Right-aligned numeric columns; cell-level metadata tags | High-contrast light sheets; conditional delta styling | Tag `USER_INPUT`, `ESTIMATED`, `OBSERVED`, `SIMULATED` cleanly as calm typographic micro-badges rather than rainbow pills. |

*(Additional Data/Analytics benchmarks also consulted: **Datadog** [3-question monitoring rule: healthy? what's broken? how bad?], **Grafana** [RED/USE technical clarity], **PostHog** [contextual pivoting], **Observable** [bespoke interactive statistical storytelling], **Tableau** [clean shelf/filter exploration].)*

---

## 2. Foundational Standards & Guidelines

| Standard | Reference URL | Core Requirements Applied in StockMind AI |
|---|---|---|
| **IBM Carbon Design System** | https://carbondesignsystem.com | F-shaped KPI hierarchy, whitespace comprehension, accessible categorical chart ramps, consistent 4px/8px spacing grid. |
| **W3C WCAG 2.2 Level AA** | https://www.w3.org/TR/WCAG22/ | Text contrast ≥ 4.5:1; UI/chart strokes & focus rings ≥ 3:1; target size ≥ 24×24px (aim 32–44px on primary controls); non-color-only risk encoding (1.4.1); visible keyboard focus (`:focus-visible`). |
| **Nielsen Norman Group (NN/g)** | https://www.nngroup.com | Separate operational monitoring from deep analytical views; right-align numeric columns with `tabular-nums`; avoid decorative area charts when length/position encodes better. |
| **Google Material Design 3** | https://m3.material.io | Role-based typography scale (`Display`, `Title`, `Body`, `Label`); multisensory chart clarity and accessible touch targets. |
| **Apple Human Interface Guidelines** | https://developer.apple.com/design/human-interface-guidelines/ | Clear chart anatomy (axes, marks, gridlines), readable dynamic sizing, reduced-motion respect (`prefers-reduced-motion`). |

---

## 3. Synthesis: Anti-Patterns to Eliminate vs. Patterns to Adopt

### Eliminate (Found in Baseline StockMind AI)
- Dark `#090d16` generic "AI SaaS" canvas with sky-to-blue gradient CTAs and glowing logo shadow.
- Repetitive identical `KpiCard` grids with colored top neon bars (`sky`, `emerald`, `amber`, `rose`, `violet` all competing at once).
- Rainbow full-saturation translucent provenance badges competing with urgency risk tiers.
- Fixed `w-64` non-responsive sidebar that clips/overflows on tablet & mobile viewports.
- Color-only risk bar indicators without distinct text/icon hierarchy or interactive click-to-drill-down workflows.

### Adopt (For Our Original Redesign)
- **Editorial Precision Light Theme ("Ledger & Signal"):** Warm paper-stone canvas (`#F7F6F2`), crisp pure-white analytical surfaces (`#FFFFFF`), ink-slate typography (`#14191F` primary, `#525C68` secondary), fine `1px` warm-gray hairlines (`#E2DFD7`).
- **One Signature Brand Color + Disciplined Semantics:** Deep Forest Slate (`#124E4A`) for active nav & optimizer focal series, Charcoal Ink (`#182028`) for primary CTAs, and muted accessible semantic tones (Brick `#B42318`, Ochre `#A15C07`, Steel `#1D5B8A`, Forest `#166534`) reserved strictly for risk/delta meaning and ALWAYS paired with text/shape cues.
- **Typographic Precision:** `Plus Jakarta Sans` (or `IBM Plex Sans`) via `next/font/google` for editorial clarity + `IBM Plex Mono` for SKU keys, solver metrics, and formulas + global `tabular-nums` on every KPI and table column.
- **Decision-First IA & Workflows:** Inverted-pyramid Overview (4 crisp hero figures + 2 focused charts + clickable risk action queue), **Purchase Optimizer as the signature interactive workspace** (Open-to-Buy budget meter, allocation chart, baseline trade-off, expandable mathematical spec with honest LP-relaxation shadow price label), **What-If Simulator with side-by-side baseline comparison & deltas**, **native TreeSHAP per-SKU forecast driver chart**, and a discreet **Research & Methodology** section documenting real results, limits, and literature.
