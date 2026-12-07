"""Mentor matching, introduction requests, and mentoring ratings."""
from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Any

from app.database import Client


def _ensure_sqlite_mentor_ratings(sb: Client) -> None:
    if getattr(sb.db, "dialect", None) != "sqlite":
        return
    try:
        sb.db.execute(
            """CREATE TABLE IF NOT EXISTS career_mentor_ratings (
                id TEXT PRIMARY KEY,
                employee_id TEXT NOT NULL,
                mentor_employee_id TEXT NOT NULL,
                rating INTEGER NOT NULL,
                feedback TEXT,
                created_at TEXT NOT NULL
            )"""
        )
    except Exception:
        pass


def rate_mentor(
    sb: Client,
    employee_id: str,
    mentor_employee_id: str,
    rating: int,
    feedback: str | None = None,
) -> dict[str, Any]:
    _ensure_sqlite_mentor_ratings(sb)
    clamped = max(1, min(5, int(rating)))
    row = {
        "id": str(uuid.uuid4()),
        "employee_id": employee_id,
        "mentor_employee_id": mentor_employee_id,
        "rating": clamped,
        "feedback": (feedback or "").strip()[:500] or None,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    sb.table("career_mentor_ratings").insert(row).execute()
    return row


def list_mentor_ratings(sb: Client, employee_id: str) -> dict[str, dict[str, Any]]:
    _ensure_sqlite_mentor_ratings(sb)
    try:
        rows = (
            sb.table("career_mentor_ratings")
            .select("*")
            .eq("employee_id", employee_id)
            .order("created_at", desc=True)
            .execute()
            .data
            or []
        )
        out: dict[str, dict[str, Any]] = {}
        for r in rows:
            mid = str(r.get("mentor_employee_id") or "")
            if mid and mid not in out:
                out[mid] = r
        return out
    except Exception:
        return {}
