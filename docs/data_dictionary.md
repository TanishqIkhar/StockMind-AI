# Data Dictionary — Corporación Favorita Grocery Sales Forecasting

**Official Source:** https://www.kaggle.com/c/favorita-grocery-sales-forecasting  
**Status:** Preliminary schema based on public Kaggle documentation — **re-verify exact row counts, types, nulls, and date ranges in Week 2 on downloaded CSVs.**

## Files & Expected Columns

| File | Expected Columns | Provenance Tier | Notes / Hazards to Verify in Week 2 |
|---|---|---|---|
| `train.csv` | `id`, `date`, `store_nbr`, `item_nbr`, `unit_sales`, `onpromotion` | `OBSERVED` | Public docs report `125,497,040` rows spanning `2013-01-01` to `2017-08-15`. Negative `unit_sales` = returns. Implicit zeros (missing active store-item-date rows). ~16% missing `onpromotion` (mostly pre-April 2014). |
| `test.csv` | `id`, `date`, `store_nbr`, `item_nbr`, `onpromotion` | `OBSERVED` | `2017-08-16` to `2017-08-31` (16 days, no targets). Contains cold-start items not in `train.csv`. |
| `items.csv` | `item_nbr`, `family`, `class`, `perishable` | `OBSERVED` | Verify exact unique count (`~4,036` in train vs. `~4,100` in items vs. initial `~4,400` estimate). `perishable` ∈ `{0, 1}` is relevant to holding/spoilage simulation. |
| `stores.csv` | `store_nbr`, `city`, `state`, `type`, `cluster` | `OBSERVED` | 54 stores across Ecuador. |
| `holidays_events.csv` | `date`, `type`, `locale`, `locale_name`, `description`, `transferred` | `OBSERVED` | **Critical:** `transferred == True` means the holiday was moved; treat original date as workday and `Transfer` row as effective holiday. |
| `oil.csv` | `date`, `dcoilwtico` | `OBSERVED` | Missing weekends/holidays — forward-fill chronologically only (never backward-fill across forecast origin). |
| `transactions.csv` | `date`, `store_nbr`, `transactions` | `OBSERVED` | **Training window only** — must lag safely by ≥ forecast horizon `H` (or exclude) to prevent leakage. |

## Temporal Availability & Leakage Matrix

| Feature | Available at Decision Time `t`? | Handling Rule |
|---|---|---|
| `unit_sales` at `t' <= t` | Yes | Lags & rolling stats computed strictly from `<= t`. |
| `unit_sales` at `t' > t` | **NO** | Target only — never leak into features or subset selection. |
| `onpromotion` at `t' > t` | Yes (planned promo) | Document explicitly as known-in-advance promotional schedule (matches Kaggle `test.csv`). |
| `holidays_events` | Yes | Pre-known calendar (apply `transferred` logic). |
| `oil` at `t' <= t` | Yes | Forward-fill using past values only; lag >= `0` from `t`. |
| `transactions` at `t' <= t` | Yes | Lag >= horizon or use strictly `<= t` (never future). |
| Item/store static metadata | Yes | Safe to join; verify launch/active dates for subset selection. |
| Earthquake shock (`2016-04-16`) | Retrospectively known | Evaluate both normal and shock windows; do not silently delete anomalies from test metrics. |

## Observed-vs-Simulated Boundary

Favorita does **not** contain:
- Actual stock on hand (`I_i`) or pipeline orders (`O_i`)
- Unmet demand / stockout flags (sales are **right-censored** when stockouts occurred)
- Unit procurement costs (`c_i`), holding costs (`h_i`), or stockout penalties (`p_i`)
- Supplier lead times (`L_i`) or delivery delays
- Procurement budgets (`B`)

All missing operational values must be generated transparently in `simulation/` and tagged `SIMULATED` or `USER_INPUT`.

## Week 2 Verification Log (VERIFIED on Local `data/raw/*.csv`, 2026-12-27)

Verified via DuckDB streaming audit (`python -m stockmind.data.cli audit`):

| Table | Exact Verified Rows | Date Range | Key Findings |
|---|---|---|---|
| `train.csv` | `125,497,040` (4.997 GB) | `2013-01-01` to `2017-08-15` | `54` stores, `4,036` unique items, `0` null `unit_sales`, `0` explicit zeros (all zero days are implicit!), `0` duplicate `(date, store_nbr, item_nbr)` keys, `7,795` negative returns (`0.0062%`). |
| `train.onpromotion` | `21,657,651` nulls (`17.2575%`) | Rollout starts `2014-04-01` | Last null date is **exactly `2014-03-31`**; first non-null date is **exactly `2014-04-01`**! Confirms clean modeling cutoff `start_date = 2014-04-01`. |
| `test.csv` | `3,370,464` | `2017-08-16` to `2017-08-31` | `54` stores, `3,901` unique items, `0` null `onpromotion`, `60` cold-start items not present in `train.csv`. |
| `items.csv` | `4,100` | — | `33` families, `337` classes, `986` perishable (`24.0%`). *(Resolves earlier `~4,400` estimate: `4,036` in train + `60` cold-start in test = `4,096`; `4` items appear in neither.)* |
| `stores.csv` | `54` | — | `22` cities, `16` states, `5` types, `17` clusters. |
| `holidays_events.csv` | `350` | `2012-03-02` to `2017-12-26` | Exactly `12` rows with `transferred = True` and `12` rows with `type = 'Transfer'`. |
| `oil.csv` | `1,218` | `2013-01-01` to `2017-08-31` | `43` null oil prices (plus missing weekend/holiday calendar rows). |
| `transactions.csv` | `83,488` | `2013-01-01` to `2017-08-15` | `54` stores; training window only (must be lagged safely in Week 3). |

*Note:* Because `onpromotion` is 100% null across early 2013, DuckDB's `read_csv_auto(..., sample_size=200000)` infers `onpromotion` as `VARCHAR`. ETL now uses `TRY_CAST(onpromotion AS BOOLEAN)` for safe handling.
