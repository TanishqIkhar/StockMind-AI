"""Regression tests verifying audit fixes & Part H engineering upgrades."""

from __future__ import annotations

from pathlib import Path

import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient

from stockmind.api.main import app
from stockmind.optimization.milp import solve_budget_milp

_ROOT = Path(__file__).resolve().parents[1]
_HAS_ARTIFACTS = (
    (_ROOT / "data" / "processed" / "favorita_subset.parquet").exists()
    and (_ROOT / "models" / "lgbm_point_7d.txt").exists()
)
_SKIP_NO_ARTIFACTS = pytest.mark.skipif(
    not _HAS_ARTIFACTS,
    reason="Requires locally generated Favorita data/processed and models artifacts",
)


def test_storage_capacity_infeasibility_is_explicit():
    df = pd.DataFrame(
        {
            "store_nbr": [1, 1],
            "item_nbr": [101, 102],
            "on_hand": [50, 50],
            "on_order": [0, 0],
            "unit_cost": [5.0, 5.0],
            "overage_cost_cycle": [0.2, 0.2],
            "stockout_penalty": [10.0, 10.0],
            "unit_volume": [2.0, 2.0],
            "moq": [4, 4],
        }
    )
    scenarios = np.array([[60.0, 70.0], [60.0, 80.0]])
    # Current used volume = 50*2 + 50*2 = 200 > storage_capacity=100
    res = solve_budget_milp(df, scenarios=scenarios, budget=500.0, storage_capacity=100.0)
    assert not res.feasible
    assert "infeasible_storage" in res.status
    assert res.total_spend == 0.0


def test_lp_relaxation_shadow_price_computed_when_binding():
    df = pd.DataFrame(
        {
            "store_nbr": [1, 1, 1],
            "item_nbr": [1, 2, 3],
            "on_hand": [0, 0, 0],
            "on_order": [0, 0, 0],
            "unit_cost": [10.0, 10.0, 10.0],
            "overage_cost_cycle": [0.1, 0.1, 0.1],
            "stockout_penalty": [30.0, 25.0, 20.0],
        }
    )
    scenarios = np.array([[10.0, 12.0], [10.0, 12.0], [10.0, 12.0]])
    # Budget 105 leaves $5 slack (cannot buy another $10 unit), yet LP relaxation binds!
    res = solve_budget_milp(df, scenarios=scenarios, budget=105.0, compute_shadow_price=True)
    assert res.feasible
    assert res.budget_shadow_price > 0.0
    assert "lp_relaxation_finite_diff_approx" in res.shadow_price_method
    assert res.unconstrained_budget_needed > res.budget
    assert res.baseline_repaired_cost >= res.expected_total_cost - 1e-6


@_SKIP_NO_ARTIFACTS
def test_api_store_filter_keeps_identical_sku_inventory():
    client = TestClient(app)
    r_all = client.get("/api/risk?horizon_days=7")
    assert r_all.status_code == 200
    items_all = r_all.json()["items"]
    assert len(items_all) > 0
    sample = items_all[0]
    st = sample["store_nbr"]
    it = sample["item_nbr"]

    r_store = client.get(f"/api/risk?store_nbr={st}&horizon_days=7")
    assert r_store.status_code == 200
    match = [x for x in r_store.json()["items"] if x["item_nbr"] == it]
    assert len(match) == 1
    assert match[0]["on_hand"] == sample["on_hand"]
    assert match[0]["on_order"] == sample["on_order"]


@_SKIP_NO_ARTIFACTS
def test_api_forecast_has_shap_and_no_nan():
    client = TestClient(app)
    skus = client.get("/api/skus").json()["items"]
    s0 = skus[0]
    res = client.get(
        f"/api/forecast?store_nbr={s0['store_nbr']}&item_nbr={s0['item_nbr']}&horizon_days=7"
    )
    assert res.status_code == 200
    payload = res.json()
    assert payload["cumulative_forecasts_test"]
    assert payload["shap_drivers"] is not None
    assert len(payload["shap_drivers"]["top_drivers"]) > 0
    assert "TreeSHAP" in payload["shap_drivers"]["method"]


@_SKIP_NO_ARTIFACTS
def test_api_optimize_exposes_honest_shadow_price_and_allocations():
    client = TestClient(app)
    res = client.post(
        "/api/optimize",
        json={"budget": 100000, "horizon_days": 7, "num_scenarios": 15},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["feasible"] is True
    assert data["lp_relaxation_shadow_price_approx"] > 0.0
    assert "lp_relaxation_finite_diff_approx" in data["shadow_price_method"]
    assert data["quantile_source"] == "lgbm_quantile_raw"
    assert len(data["allocation_by_family"]) > 0
    assert len(data["policy_comparison"]) == 4
    assert any(p["is_best"] for p in data["policy_comparison"])
    assert data["unconstrained_budget_needed"] > data["budget"]

    # Slack budget should yield ~0 shadow price sensitivity
    res_slack = client.post(
        "/api/optimize",
        json={"budget": 250000, "horizon_days": 7, "num_scenarios": 15},
    )
    assert res_slack.status_code == 200
    assert res_slack.json()["lp_relaxation_shadow_price_approx"] == 0.0


def test_api_methodology_and_cors():
    client = TestClient(app)
    m = client.get("/api/methodology")
    assert m.status_code == 200
    body = m.json()
    assert len(body["provenance_contract"]) == 4
    assert len(body["limitations"]) >= 4
    # CORS should allow localhost:3000 explicitly and not wildcard with credentials
    r_ok = client.get("/api/health", headers={"Origin": "http://localhost:3000"})
    assert r_ok.headers.get("access-control-allow-origin") == "http://localhost:3000"
    r_bad = client.get("/api/health", headers={"Origin": "https://evil.example"})
    assert r_bad.headers.get("access-control-allow-origin") is None


def test_bootstrap_extracts_artifacts_zip(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    import zipfile

    from stockmind.api.bootstrap import ensure_artifacts

    zip_path = tmp_path / "bundle.zip"
    with zipfile.ZipFile(zip_path, "w") as zf:
        zf.writestr("data/processed/favorita_subset.parquet", b"parquet-stub")
        zf.writestr("models/lgbm_point_7d.txt", b"model-stub")

    target_root = tmp_path / "app"
    target_root.mkdir()
    monkeypatch.setenv("ARTIFACTS_URL", zip_path.resolve().as_uri())
    assert ensure_artifacts(project_root=target_root) is True
    assert (target_root / "data" / "processed" / "favorita_subset.parquet").exists()
    assert (target_root / "models" / "lgbm_point_7d.txt").exists()
