"""Pydantic v2 API schemas with explicit 4-tier provenance contract."""

from __future__ import annotations

from typing import Any

from pydantic import BaseModel, Field

from stockmind.config import DataProvenance


class HealthResponse(BaseModel):
    status: str
    version: str
    data_ready: bool
    models_ready: bool
    experiments_ready: bool
    sku_count: int
    provenance_tiers: list[str] = Field(
        default_factory=lambda: [p.value for p in DataProvenance]
    )


class OptimizeRequest(BaseModel):
    budget: float = Field(..., gt=0, description="Shared procurement budget cap B")
    horizon_days: int = Field(default=7, ge=7, le=14)
    origin_date: str | None = Field(
        default=None, description="Decision origin date (defaults to latest test origin)"
    )
    store_nbr: int | None = Field(default=None, description="Optional single-store filter")
    stockout_penalty_multiplier: float = Field(default=2.0, ge=0.25, le=10.0)
    annual_holding_rate: float = Field(default=0.25, ge=0.01, le=1.5)
    lead_time_offset_days: int = Field(default=0, ge=0, le=7)
    num_scenarios: int = Field(default=15, ge=5, le=50)
    integer_orders: bool = True
    enforce_moq: bool = False
    storage_capacity: float | None = Field(default=None, gt=0)
    use_empirical_quantiles: bool = False
    use_cqr_calibrated_tails: bool = False
    persist: bool = True
    notes: str = Field(default="", max_length=200)


class SimulateRequest(BaseModel):
    budget_per_cycle: float = Field(..., gt=0)
    review_period_days: int = Field(default=7, ge=3, le=14)
    stockout_penalty_multiplier: float = Field(default=2.0, ge=0.25, le=10.0)
    holding_rate_multiplier: float = Field(default=1.0, ge=0.2, le=5.0)
    delivery_delay_days: int = Field(default=0, ge=0, le=5)
    demand_multiplier: float = Field(default=1.0, ge=0.5, le=2.0)
    policies: list[str] = Field(
        default_factory=lambda: ["hist_avg", "point_lgbm", "prob_unconstrained_rep", "prob_milp"]
    )
    num_scenarios: int = Field(default=15, ge=5, le=40)


class GenericProvenanceResponse(BaseModel):
    provenance: dict[str, Any]
    data: Any
