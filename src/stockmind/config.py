"""Configuration and data provenance helpers for StockMind AI."""

import os
from enum import Enum
from pathlib import Path
from typing import Any

import yaml


class DataProvenance(str, Enum):
    """Explicit 4-tier provenance contract required across API, UI, and reports."""

    OBSERVED = "OBSERVED"      # Real historical Favorita observations
    ESTIMATED = "ESTIMATED"    # Model forecasts, SBC classes, risk estimates
    USER_INPUT = "USER_INPUT"  # User-specified budgets, lead times, cost overrides
    SIMULATED = "SIMULATED"    # Synthetic inventory/cost/delay parameters


def resolve_project_root(anchor_file: str | Path | None = None, parents_up: int = 2) -> Path:
    """Resolve repository root cleanly for both editable and site-packages installs."""
    env_root = os.getenv("STOCKMIND_ROOT", "").strip()
    if env_root:
        return Path(env_root).resolve()

    if anchor_file is not None:
        candidate = Path(anchor_file).resolve().parents[parents_up]
        if (candidate / "configs" / "default.yaml").exists():
            return candidate

    pkg_candidate = Path(__file__).resolve().parents[2]
    if (pkg_candidate / "configs" / "default.yaml").exists():
        return pkg_candidate

    return Path.cwd().resolve()


DEFAULT_CONFIG_PATH = resolve_project_root(__file__, parents_up=2) / "configs" / "default.yaml"


def load_config(path: Path | str | None = None) -> dict[str, Any]:
    """Load a YAML configuration file and validate required top-level sections."""
    cfg_path = Path(path) if path is not None else DEFAULT_CONFIG_PATH
    with cfg_path.open("r", encoding="utf-8") as fh:
        cfg = yaml.safe_load(fh)

    required_sections = {"project", "data", "splits", "forecasting", "simulation", "optimization"}
    missing = required_sections - set(cfg.keys())
    if missing:
        raise ValueError(f"Config missing required sections: {sorted(missing)}")
    return cfg
