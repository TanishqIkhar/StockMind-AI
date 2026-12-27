"""Lightweight SQLite metadata & decision run-history store."""

from __future__ import annotations

import json
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


class RunHistoryStore:
    """Persists optimization and what-if simulation runs for auditability."""

    def __init__(self, db_path: Path | str) -> None:
        self.db_path = Path(db_path)
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._init_schema()

    def _connect(self) -> sqlite3.Connection:
        con = sqlite3.connect(str(self.db_path))
        con.row_factory = sqlite3.Row
        return con

    def _init_schema(self) -> None:
        with self._connect() as con:
            con.execute(
                """
                CREATE TABLE IF NOT EXISTS optimization_runs (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    created_at TEXT NOT NULL,
                    origin_date TEXT NOT NULL,
                    store_nbr INTEGER,
                    budget REAL NOT NULL,
                    total_spend REAL NOT NULL,
                    budget_utilization REAL NOT NULL,
                    expected_total_cost REAL NOT NULL,
                    shadow_price REAL NOT NULL,
                    solve_time_ms REAL NOT NULL,
                    status TEXT NOT NULL,
                    params_json TEXT NOT NULL
                )
                """
            )
            con.execute(
                """
                CREATE TABLE IF NOT EXISTS simulation_runs (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    created_at TEXT NOT NULL,
                    budget_per_cycle REAL NOT NULL,
                    params_json TEXT NOT NULL,
                    summary_json TEXT NOT NULL
                )
                """
            )
            con.commit()

    def log_optimization(
        self,
        origin_date: str,
        store_nbr: int | None,
        budget: float,
        total_spend: float,
        budget_utilization: float,
        expected_total_cost: float,
        shadow_price: float,
        solve_time_ms: float,
        status: str,
        params: dict[str, Any],
    ) -> int:
        now = datetime.now(timezone.utc).isoformat()
        with self._connect() as con:
            cur = con.execute(
                """
                INSERT INTO optimization_runs (
                    created_at, origin_date, store_nbr, budget, total_spend,
                    budget_utilization, expected_total_cost, shadow_price,
                    solve_time_ms, status, params_json
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    now,
                    origin_date,
                    store_nbr,
                    budget,
                    total_spend,
                    budget_utilization,
                    expected_total_cost,
                    shadow_price,
                    solve_time_ms,
                    status,
                    json.dumps(params),
                ),
            )
            con.commit()
            return int(cur.lastrowid or 0)

    def list_optimizations(self, limit: int = 20) -> list[dict[str, Any]]:
        with self._connect() as con:
            rows = con.execute(
                "SELECT * FROM optimization_runs ORDER BY id DESC LIMIT ?", (limit,)
            ).fetchall()
        return [
            {
                **dict(r),
                "params": json.loads(r["params_json"]),
            }
            for r in rows
        ]

    def log_simulation(
        self,
        budget_per_cycle: float,
        params: dict[str, Any],
        summary: list[dict[str, Any]],
    ) -> int:
        now = datetime.now(timezone.utc).isoformat()
        with self._connect() as con:
            cur = con.execute(
                """
                INSERT INTO simulation_runs (created_at, budget_per_cycle, params_json, summary_json)
                VALUES (?, ?, ?, ?)
                """,
                (now, budget_per_cycle, json.dumps(params), json.dumps(summary)),
            )
            con.commit()
            return int(cur.lastrowid or 0)
