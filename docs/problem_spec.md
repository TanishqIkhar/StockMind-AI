# Problem Specification & Mathematical Formulation

## 1. Problem Statement

Retailers managing hundreds or thousands of store-product SKUs repeatedly make replenishment decisions under finite working capital, uncertain demand, supplier lead times, and asymmetric costs (lost sales vs. holding/spoilage). Conventional ML pipelines optimize symmetric point-forecast error (`MAE`/`RMSE`) independently per SKU, ignoring both **calibrated demand uncertainty** and **cross-SKU competition for a shared procurement budget**.

StockMind AI builds a reproducible decision-support framework connecting historical sales → calibrated cumulative demand distributions → risk estimation → exact budget-constrained integer purchase optimization → chronological policy simulation → explainable web dashboard.

## 2. Research Questions

- **RQ1:** How accurately can statistical and ML models forecast product-level retail demand across 7-day and 14-day horizons?
- **RQ2:** Can probabilistic forecasting provide useful and adequately calibrated estimates of cumulative lead-time demand uncertainty?
- **RQ3:** Can budget-constrained optimization improve simulated inventory outcomes compared with conventional replenishment policies?
- **RQ4:** How do budgets, lead times, demand variability, and stockout penalties influence optimal purchasing decisions?
- **RQ5:** Does higher statistical forecasting accuracy consistently translate into better inventory performance?
- **RQ6:** Can the system provide explainable, feasible, and reproducible purchasing recommendations?

## 3. Cumulative Demand Uncertainty Formulation

To avoid the invalid sum-of-daily-quantiles assumption, we directly forecast cumulative demand over the protection window $K_i = L_i + R$:

$$Y_{i,t}^{(K)} = \sum_{h=1}^{K} d_{i,t+h}$$

LightGBM quantile regressors minimize **pinball loss** for $\tau \in \{0.10, 0.25, 0.50, 0.75, 0.90\}$:

$$\mathcal{L}_{\tau}(y, \hat{y}) = \max\big(\tau(y - \hat{y}),\; (\tau - 1)(y - \hat{y})\big)$$

Post-processing applies monotonicity sorting (quantile crossing correction), compares against empirical residual intervals (and optional conformal calibration), and produces $S$ non-negative scenarios $\{D_i^{(s)}\}_{s=1}^S$.

## 4. Exact Budget-Constrained SAA MILP

**Sets & Parameters:**
- $i \in \{1,\dots,N\}$: store-product SKUs
- $s \in \{1,\dots,S\}$: equally weighted cumulative demand scenarios $D_i^{(s)} \ge 0$
- $I_i$: on-hand stock (`SIMULATED`); $O_i$: arriving pipeline stock (`SIMULATED`)
- $c_i > 0$: unit purchase cost; $h_i \ge 0$: cycle holding/spoilage cost; $p_i > 0$: stockout penalty
- $B \ge 0$: shared procurement budget (`USER_INPUT` / `SIMULATED`)

**Decision Variables:**
- $q_i \in \mathbb{Z}_{\ge 0}$: integer order quantity
- $u_i^{(s)} \ge 0$: overage units in scenario $s$
- $w_i^{(s)} \ge 0$: underage (unmet) units in scenario $s$

**Objective:**

$$\min_{q,u,w} \sum_{i=1}^{N} \frac{1}{S} \sum_{s=1}^{S} \left(h_i u_i^{(s)} + p_i w_i^{(s)}\right) + \sum_{i=1}^{N} \alpha c_i q_i$$

Default $\alpha = 0$ (minimize expected operational overage/underage cost subject to hard budget cap $B$).

**Constraints:**
1. $u_i^{(s)} \ge I_i + O_i + q_i - D_i^{(s)} \quad \forall i, s$
2. $w_i^{(s)} \ge D_i^{(s)} - (I_i + O_i + q_i) \quad \forall i, s$
3. $\sum_{i=1}^{N} c_i q_i \le B$
4. $q_i \in \mathbb{Z}_{\ge 0},\; u_i^{(s)} \ge 0,\; w_i^{(s)} \ge 0$

**Optional operational extensions (post-MVP):** warehouse capacity $\sum_i v_i(I_i + O_i + q_i) \le V_{\max}$ and MOQ binaries $m_i z_i \le q_i \le Q_i^{\max} z_i,\; z_i \in \{0,1\}$.

**Deterministic Explainability:** Because integer/binary MILPs do not have exact dual prices, the reported `lp_relaxation_shadow_price_approx` (alias `budget_shadow_price` in legacy JSON fields) estimates budget sensitivity via **finite-difference perturbation of the continuous LP relaxation** around constraint (3) (`δ = max(1.0, 0.01 * B)`). SKU explanations trace back to expected demand vs. `IP_i`, uncertainty buffer, lead time, cost ratio $p_i/h_i$, and marginal cost-saved-per-budget-unit ($\Delta\text{Cost}_i / c_i$). Native LightGBM TreeSHAP explains *forecast inputs only*, never optimizer logic.

## 5. Fair Policy Comparison Rule

When benchmark policies (Historical-Average fixed reorder; Point-Forecast order-up-to) produce orders exceeding budget $B$, they are repaired via a documented deterministic budget-feasibility rule (proportional scaling with rounding down / greedy residual pass) so all policies face the exact same budget cap $B$.
