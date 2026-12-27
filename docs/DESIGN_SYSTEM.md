# Design System — StockMind AI ("Ledger & Signal")

**Selected Direction:** **Direction B — Ledger & Signal (Warm Editorial Financial-Operations Workbench)**  
**Status:** Active Redesign Specification (`v2.0`)

---

## 1. Three Original Directions Evaluated

| Criterion | Direction A: *Carbon Terminal* (Dark Precision) | **Direction B: *Ledger & Signal* (Warm Light Editorial)** | Direction C: *Swiss Field Sheet* (Ultra-High-Density Monochrome Grid) |
|---|---|---|---|
| **Visual Character** | Deep charcoal `#0D0F12`, crisp hairlines, emerald/amber ticks (TradingView/Linear inspired) | Warm stone-paper `#F7F6F2`, white panels `#FFFFFF`, charcoal ink `#182028`, deep forest-teal `#124E4A` | Pure white `#FFFFFF`, stark black `#000000`, dense spreadsheet gridlines |
| **Differentiation vs. Baseline & AI Clichés** | Medium — still dark-mode adjacent to generic AI dashboards and baseline `#090d16` | **High** — immediately breaks away from purple/sky dark-mode SaaS clichés; reads like a serious financial/operations publication (Stripe/Mercury/Anaplan lineage) | High, though visually harsh and exhausting during longer analytical sessions |
| **Readability in Recruiter Screenshots & Projectors** | Good in dark rooms; weaker print/slide contrast | **Exceptional** — high contrast, prints/exports cleanly, trustworthy in hiring-manager reviews | Strong contrast, but monotonous hierarchy |
| **Chart & Multi-Tier Risk Clarity** | High glow risk for badges/bands | **Optimal** — soft translucent CQR fan bands + brick/ochre/steel/forest signals read crisply without glare | Limited warmth for distinguishing observed vs. simulated vs. estimated layers |

**Autonomous Selection:** **Direction B — *Ledger & Signal***. It delivers the highest credibility for a supply-chain/operations-research product, eliminates every cliché of the baseline dark gradient UI, maximizes WCAG 2.2 AA readability across desktop/laptop/mobile viewports, and showcases the **Purchase Optimizer** and **Forecast Fan Charts** with genuine editorial craft.

---

## 2. Color Tokens (Semantic CSS Variables)

All values verified for WCAG 2.2 AA contrast (`≥ 4.5:1` for text, `≥ 3:1` for UI/chart strokes).

### Neutrals & Surfaces
| Token | Hex | Role |
|---|---|---|
| `--bg-canvas` | `#F6F5F0` | Warm stone-paper application background |
| `--bg-surface` | `#FFFFFF` | Primary cards, charts, tables, interactive panels |
| `--bg-subtle` | `#EFECE4` | Table headers, secondary bands, inactive pill tracks |
| `--bg-hover` | `#F3F1EB` | Table row / nav hover tint |
| `--border-hairline` | `#E0DDD4` | Primary 1px structural dividers |
| `--border-strong` | `#C8C3B8` | Input borders, emphasized table dividers |
| `--text-primary` | `#161B22` | Headings, KPI figures, table primary text (~16:1 on white) |
| `--text-secondary` | `#4C5561` | Labels, descriptions, secondary values (~7.4:1 on white) |
| `--text-muted` | `#636C76` | Metadata, helper text, axis ticks (~5.2:1 on white) |

### Brand & Action
| Token | Hex | Role |
|---|---|---|
| `--accent-primary` | `#124E4A` | Deep Forest Teal — active nav indicator, optimal MILP series, brand mark |
| `--accent-primary-soft` | `#E6F1EF` | Active nav surface tint, selected controls |
| `--accent-ink` | `#182028` | Solid primary CTA buttons (no gradients, no neon shadows) |
| `--accent-ink-hover` | `#27323E` | Hover state for primary CTA |
| `--focus-ring` | `#124E4A` | 2px solid keyboard `:focus-visible` outline with 2px offset |

### Semantic Status & Risk (Always Paired with Text / Symbol)
| Tier / Meaning | Foreground | Surface Tint | Border | Symbol Cue |
|---|---|---|---|---|
| **Critical / High Risk / Worse Delta** | `#9B1C1C` | `#FEF2F2` | `#F3CACA` | Solid triangle / `▲` |
| **High / Warning / Simulated** | `#8A4B08` | `#FEF7E6` | `#EDD3A3` | Diamond / `◆` |
| **Medium / Estimated / Forecast** | `#1B4F72` | `#EFF5FA` | `#C4D9EA` | Circle / `●` |
| **Low / Observed / Favorable Delta** | `#14532D` | `#EEF7F1` | `#BFDDC9` | Check / `✓` |
| **User Input / Parameter** | `#4A3468` | `#F4F0F8` | `#D7CCE5` | Slider / `◇` |

### Data Visualization Palette (Colorblind-Conscious)
- **Actual / Observed:** `#161B22` (deep ink, crisp line)
- **MILP / Primary Model:** `#124E4A` (deep forest teal)
- **Forecast Band (CQR 80%):** `#2C6E8F` (fill opacity `0.14`, stroke `#2C6E8F`)
- **Statistical Baseline (MA-28d):** `#B45309` (dashed ochre)
- **Heuristic Baseline (`hist_avg`):** `#9B1C1C` (muted brick)
- **Point ML (`point_lgbm` / `rf`):** `#5B6B7C` / `#3B6E8C`

---

## 3. Typography & Numeric Discipline

Loaded locally via `next/font/google` in `layout.tsx` (zero layout shift, reliable rendering):
- **Display & UI Sans:** `IBM Plex Sans` (`400`, `500`, `600`, `700`) — engineered by IBM specifically for analytical legibility, sharp tabular digits, and high-trust technical interfaces.
- **Technical Mono:** `IBM Plex Mono` (`400`, `500`, `600`) — reserved for SKU IDs (`S3·#108786`), run IDs, equations, solver timings, and provenance codes.

### Type Scale
- Page title (`h1`): `26px / 1.2`, weight `600`, tracking `-0.025em`
- Section heading (`h2`): `15px / 1.35`, weight `600`, tracking `-0.01em`
- Hero KPI figure: `30px–32px / 1.1`, weight `600`, tracking `-0.03em`, `tabular-nums`
- Table / body data: `13px / 1.45`, `tabular-nums`, numeric columns **strictly right-aligned**
- Micro label / axis / provenance tag: `11px / 1.3`, uppercase tracking `+0.04em`

---

## 4. Layout Grid, Spacing & Responsive Strategy

- **Base spacing unit:** `4px` (surface padding `20px–24px`, grid gaps `16px–20px`).
- **Border radius:** `8px` (`rounded-lg`) for panels/inputs, `6px` (`rounded-md`) for buttons/controls, `4px` (`rounded`) for subtle tags — crisp architectural geometry rather than bubbly `rounded-2xl` cards.
- **Shadows:** Flat hairline-first architecture; subtle elevation only on slide-over drawers/modals/tooltips (`0 8px 24px rgba(22, 27, 34, 0.08)`).
- **Breakpoints:**
  - `≥ 1024px` (`lg`): Fixed `236px` refined left rail + generous fluid main workspace (`max-w-[1440px]`).
  - `768px–1023px` (`md`): Collapsible top-bar + slide-out navigation drawer.
  - `< 768px` (`sm` / `390px` mobile): Sticky compact mobile header with drawer toggle, single-column stacked KPIs, horizontally scrollable focusable tables (`tabindex="0"`).

---

## 5. Motion & Microinteraction Rules

- Respect `@media (prefers-reduced-motion: reduce)` globally (`animation: none; transition: none`).
- Transitions strictly purposeful (`140ms–200ms cubic-bezier(0.2, 0.8, 0.2, 1)`): hover state shifts, active tab indicator, drawer slide-in, subtle opacity reveal after live solver/simulation returns. Zero decorative pulsing, floating blobs, or idle bouncing.

---

## 6. Component Inventory

1. `AppShell` — Responsive left rail (desktop) + collapsible mobile drawer + discreet provenance footer + API status indicator.
2. `PageHeader` — Editorial header with optional concise provenance strip and primary contextual action slot.
3. `MetricCell` / `MetricStrip` — Unified hairline-divided KPI band (eliminating repetitive bordered neon cards!).
4. `ProvenanceTag` — Quiet, accessible typographic tag (`OBSERVED`, `ESTIMATED`, `USER_INPUT`, `SIMULATED`) with distinct shape cue.
5. `UrgencyBadge` — Non-color-only severity chip (`▲ Critical`, `◆ High`, `● Medium`, `✓ Low`).
6. `BudgetMeter` — Open-to-Buy horizontal progress bar comparing spent budget vs. cap $B$ and unconstrained demand requirement.
7. `Drawer` — Accessible slide-over detail panel with Escape-to-close and backdrop for SKU deep dives and methodology notes.
8. `EmptyState`, `LoadingSkeleton`, `ErrorBanner` — Purposeful non-blocking states with retry actions.
