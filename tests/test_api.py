"""FastAPI integration tests against real processed StockMind AI artifacts."""

from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from stockmind.api.main import app

client = TestClient(app)

_ROOT = Path(__file__).resolve().parents[1]
_HAS_ARTIFACTS = (
    (_ROOT / "data" / "processed" / "favorita_subset.parquet").exists()
    and (_ROOT / "models" / "lgbm_point_7d.txt").exists()
)
_SKIP_NO_ARTIFACTS = pytest.mark.skipif(
    not _HAS_ARTIFACTS,
    reason="Requires locally generated Favorita data/processed and models artifacts",
)


def test_health_endpoint_always_ok() -> None:
    r = client.get("/api/health")
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "ok"
    assert isinstance(body["data_ready"], bool)
    assert isinstance(body["models_ready"], bool)


@_SKIP_NO_ARTIFACTS
def test_health_and_overview() -> None:
    r = client.get("/api/health")
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "ok"
    assert body["data_ready"] is True
    assert body["models_ready"] is True

    ov = client.get("/api/overview")
    assert ov.status_code == 200
    data = ov.json()
    assert data["kpis"]["active_skus"] > 0
    assert data["provenance"]["inventory_and_costs"] == "SIMULATED"


@_SKIP_NO_ARTIFACTS
def test_forecast_and_risk_endpoints() -> None:
    skus = client.get("/api/skus").json()["items"]
    assert len(skus) > 0
    first = skus[0]
    fc = client.get(
        f"/api/forecast?store_nbr={first['store_nbr']}&item_nbr={first['item_nbr']}&horizon_days=7"
    )
    assert fc.status_code == 200
    fc_body = fc.json()
    assert len(fc_body["history_daily"]) > 0
    assert fc_body["provenance"]["history"] == "OBSERVED"

    risk = client.get("/api/risk?horizon_days=7")
    assert risk.status_code == 200
    assert risk.json()["summary"]["total_skus"] > 0


@_SKIP_NO_ARTIFACTS
def test_live_optimize_respects_budget_constraint() -> None:
    stores = client.get("/api/stores").json()["stores"]
    store_id = stores[0]["store_nbr"]
    req = {
        "budget": 15000.0,
        "horizon_days": 7,
        "store_nbr": store_id,
        "stockout_penalty_multiplier": 2.0,
        "integer_orders": True,
        "num_scenarios": 10,
    }
    res = client.post("/api/optimize", json=req)
    assert res.status_code == 200
    body = res.json()
    assert body["feasible"] is True
    assert body["total_spend"] <= 15000.0 + 1e-6
    assert body["constraints_checked"]["budget_violation"] == 0.0
    assert body["constraints_checked"]["integer_violations"] == 0
    assert body["provenance"]["budget_and_overrides"] == "USER_INPUT"

    hist = client.get("/api/optimize/history")
    assert hist.status_code == 200
    assert len(hist.json()["runs"]) >= 1


@_SKIP_NO_ARTIFACTS
def test_monitoring_endpoint() -> None:
    r = client.get("/api/monitoring")
    assert r.status_code == 200
    data = r.json()
    assert data["audit"] is not None
    assert data["point_ml"] is not None
    assert data["probabilistic"] is not None
