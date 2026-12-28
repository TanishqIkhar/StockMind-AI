"""FastAPI application for StockMind AI."""

from __future__ import annotations

import os
from functools import lru_cache
from typing import Any

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware

from stockmind.api.schemas import HealthResponse, OptimizeRequest, SimulateRequest
from stockmind.api.service import StockMindService

app = FastAPI(
    title="StockMind AI API",
    version="0.2.0",
    description="Probabilistic Demand Forecasting & Budget-Constrained Inventory Optimization API",
)

_default_origins = "http://localhost:3000,http://127.0.0.1:3000"
_cors_origins = [
    o.strip()
    for o in os.getenv("CORS_ORIGINS", _default_origins).split(",")
    if o.strip() and o.strip() != "*"
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "Accept"],
)


@lru_cache(maxsize=1)
def get_service() -> StockMindService:
    return StockMindService()


@app.api_route("/", methods=["GET", "HEAD"])
def root() -> dict[str, str]:
    return {"service": "StockMind AI API", "status": "ok"}


@app.get("/api/health", response_model=HealthResponse)
def health() -> dict[str, Any]:
    return get_service().health()


@app.get("/api/overview")
def overview() -> dict[str, Any]:
    return get_service().get_overview()


@app.get("/api/stores")
def stores() -> dict[str, Any]:
    svc = get_service()
    return {
        "stores": svc.list_stores(),
        "origin_dates_7d": svc.get_origin_dates(7)[-30:],
        "reference_weekly_budget": round(svc.ref_weekly_spend, 2),
    }


@app.get("/api/skus")
def skus(store_nbr: int | None = Query(default=None)) -> dict[str, Any]:
    return {"items": get_service().list_skus(store_nbr=store_nbr)}


@app.get("/api/forecast")
def forecast(
    store_nbr: int = Query(...),
    item_nbr: int = Query(...),
    horizon_days: int = Query(default=7, ge=7, le=14),
    tail_days: int = Query(default=120, ge=30, le=500),
) -> dict[str, Any]:
    if horizon_days not in (7, 14):
        raise HTTPException(status_code=400, detail="horizon_days must be 7 or 14")
    try:
        return get_service().get_forecast_detail(
            store_nbr=store_nbr,
            item_nbr=item_nbr,
            horizon_days=horizon_days,
            tail_days=tail_days,
        )
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.get("/api/risk")
def risk(
    store_nbr: int | None = Query(default=None),
    horizon_days: int = Query(default=7),
    origin_date: str | None = Query(default=None),
    min_stockout_prob: float = Query(default=0.0, ge=0.0, le=1.0),
) -> dict[str, Any]:
    if horizon_days not in (7, 14):
        raise HTTPException(status_code=400, detail="horizon_days must be 7 or 14")
    return get_service().get_risk_table(
        store_nbr=store_nbr,
        horizon_days=horizon_days,
        origin_date=origin_date,
        min_stockout_prob=min_stockout_prob,
    )


@app.post("/api/optimize")
def optimize(req: OptimizeRequest) -> dict[str, Any]:
    if req.horizon_days not in (7, 14):
        raise HTTPException(status_code=400, detail="horizon_days must be 7 or 14")
    return get_service().run_optimization(req)


@app.get("/api/optimize/history")
def optimize_history(limit: int = Query(default=15, ge=1, le=100)) -> dict[str, Any]:
    return {"runs": get_service().store.list_optimizations(limit=limit)}


@app.post("/api/simulate")
def simulate(req: SimulateRequest) -> dict[str, Any]:
    return get_service().run_what_if_simulation(req)


@app.get("/api/monitoring")
def monitoring() -> dict[str, Any]:
    return get_service().get_monitoring_and_experiments()


@app.get("/api/methodology")
def methodology() -> dict[str, Any]:
    return get_service().get_methodology_summary()
