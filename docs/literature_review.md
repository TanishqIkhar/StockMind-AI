# Literature Review & Reading Log — StockMind AI

> **Evidence Policy:** Every paper tracks whether findings were verified from the **Full Text** or **Abstract / Metadata Only**. Never cite numerical results from paywalled papers without checking the full text first.

## Reading Checklist (Week 1 Action Items)

- [ ] **Huber et al. (2019)** — Check RBU institutional access / author page ([DOI](https://doi.org/10.1016/j.ejor.2019.04.043))
- [ ] **Punia et al. (2020)** — Check RBU institutional access ([DOI](https://doi.org/10.1016/j.dss.2020.113340))
- [ ] **Spiliotis et al. (2021)** — Check RBU institutional access / RePEc ([DOI](https://doi.org/10.1016/j.ijpe.2021.108237))
- [ ] **Makridakis et al. (2022)** — Check RBU institutional access ([DOI](https://doi.org/10.1016/j.ijforecast.2021.10.009))
- [ ] **Theodorou et al. (2025)** — Check RBU institutional access / RePEc ([RePEc](https://ideas.repec.org/a/eee/ejores/v322y2025i2p414-426.html))
- [ ] **Elmachtoub & Grigas (2022)** — Open preprint ([arXiv:1710.08005](https://arxiv.org/abs/1710.08005))
- [ ] **Cao (2024/2025)** — Open preprint ([arXiv:2412.13159](https://arxiv.org/abs/2412.13159))
- [ ] **Mandi et al. (2024)** — Open access survey (`JAIR` 81, 1623–1701)

## Verified Core Papers Summary

| # | Citation | Evidence Basis | Dataset | Core Method | Key Relevance to StockMind AI |
|---|---|---|---|---|---|
| 1 | Huber, Müller, Fleischmann, & Stuckenschmidt (2019). *EJOR*. [10.1016/j.ejor.2019.04.043](https://doi.org/10.1016/j.ejor.2019.04.043) | Abstract / summary only | German bakery POS | ML + quantile regression newsvendor | Motivates quantile regression; notes forecast quality drives much of the gain (test via RQ5 ablations). |
| 2 | Punia, Singh, & Madaan (2020). *DSS*, 113340. [10.1016/j.dss.2020.113340](https://doi.org/10.1016/j.dss.2020.113340) | Abstract / metadata only | Real-world retail (confirm in full text) | ERM + ML/DL + hierarchy capacity heuristic | Direct multi-item precursor; we swap capacity heuristic for exact MILP + dual prices + rolling simulation. |
| 3 | Spiliotis, Makridakis, Kaltsounis, & Assimakopoulos (2021). *IJPE*, 240, 108237. [10.1016/j.ijpe.2021.108237](https://doi.org/10.1016/j.ijpe.2021.108237) | Abstract / RePEc only | M5 (Walmart) | Empirical vs. ML probabilistic quantiles | Keep simple empirical residual intervals as a mandatory benchmark! |
| 4 | Makridakis et al. (2022). *IJF*, 38(4), 1365–1385. [10.1016/j.ijforecast.2021.10.009](https://doi.org/10.1016/j.ijforecast.2021.10.009) | Abstract / summaries only | M5 Uncertainty (42,840 series) | Cross-learning LightGBM, ensembles, 9 quantiles | Justifies global LightGBM trained explicitly on pinball loss. |
| 5 | Theodorou, Spiliotis, & Assimakopoulos (2025). *EJOR*, 322(2), 414–426. [RePEc](https://ideas.repec.org/a/eee/ejores/v322y2025i2p414-426.html) | Abstract / RePEc only | M5 (Walmart) | Quantiles + order-up-to simulations | Core backbone for RQ4/RQ5: accuracy-vs-cost diverges when `p >> h`, short lead times, and intermittent SKUs. |

## Supporting & Recent Works (2005–2026)

| # | Citation | Evidence Basis | Role in StockMind AI |
|---|---|---|---|
| 6 | Syntetos, Boylan, & Croston (2005) — SBC classification (`ADI=1.32`, `CV²=0.49`) | Standard textbook/literature thresholds | Stratifying SKUs into Smooth, Erratic, Intermittent, and Lumpy. |
| 7 | Ban & Rudin (2019). *Operations Research*. [10.1287/opre.2018.1757](https://doi.org/10.1287/opre.2018.1757) | Bibliographic verification | Big Data Newsvendor foundation. |
| 8 | Bertsimas & Kallus (2020). *Management Science*. [10.1287/mnsc.2018.3253](https://doi.org/10.1287/mnsc.2018.3253) | Bibliographic verification | Conditional stochastic optimization from ML predictions. |
| 9 | Elmachtoub & Grigas (2022). *Management Science*, 68(1), 9–26. [10.1287/mnsc.2020.3922](https://doi.org/10.1287/mnsc.2020.3922) / [arXiv:1710.08005](https://arxiv.org/abs/1710.08005) | Abstract / arXiv summary | Context contrasting 2-stage PTO vs. SPO+ decision-focused learning. |
| 10 | Qi et al. (2023). *Management Science*, 69(2), 759–773. [10.1287/mnsc.2022.4564](https://doi.org/10.1287/mnsc.2022.4564) | Abstract / summary | Industrial E2E DL (JD.com); trade-off vs. modular constraint transparency. |
| 11 | Mandi et al. (2024). *JAIR*, 81, 1623–1701. | Abstract / benchmark summary | DFL survey (11 methods, 7 problems); motivates modular calibrated MILP for MVP. |
| 12 | Cao (2024/2025). [arXiv:2412.13159](https://arxiv.org/abs/2412.13159) | arXiv abstract summary | Optional CQR/conformal critical-quantile calibration extension. |
| 13 | [arXiv:2612.25839](https://arxiv.org/abs/2612.25839) (2026) | arXiv abstract summary | Reuse optimization insights for conformal inventory loops (optional scaling). |

## Defensible Contribution Statement

- **Not claiming mathematical novelty** for combining ML forecasting with newsvendor/stochastic optimization or testing accuracy vs. cost.
- **Empirical & practical contribution:** Reproducible open-source benchmark and decision-support system integrating **direct cumulative multi-day quantile forecasting**, **hard shared procurement budget MILP**, **shadow-price explainability**, **intermittency-stratified evaluation**, and **strict observed-vs-simulated provenance** on Corporación Favorita grocery sales.

## Notes From Full-Text Reading (Fill In During Week 1)

*(Add exact formulas, dataset splits, baseline lists, and limitations once you access PDFs.)*
