"""Learning Audit Log — records plan changes, approvals, and assessment syncs."""
from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Any

from app.database import Client


def _ensure_sqlite_audit_table(sb: Client) -> None:
    if getattr(sb.db, "dialect", None) != "sqlite":
        return
    try:
        sb.db.execute(
            """CREATE TABLE IF NOT EXISTS learning_audit_log (
                id TEXT PRIMARY KEY,
                employee_id TEXT,
                actor_id TEXT,
                action TEXT NOT NULL,
                detail TEXT,
                created_at TEXT NOT NULL
            )"""
        )
    except Exception:
        pass


def log_learning_audit(
    sb: Client,
    employee_id: str | None,
    action: str,
    detail: str | None = None,
    *,
    actor_id: str | None = None,
) -> None:
    _ensure_sqlite_audit_table(sb)
    try:
        sb.table("learning_audit_log").insert({
            "id": str(uuid.uuid4()),
            "employee_id": employee_id,
            "actor_id": actor_id or employee_id,
            "action": action,
            "detail": (detail or "")[:500] or None,
            "created_at": datetime.now(timezone.utc).isoformat(),
        }).execute()
    except Exception:
        pass


def list_learning_audit(sb: Client, employee_id: str) -> list[dict[str, Any]]:
    _ensure_sqlite_audit_table(sb)
    try:
        return (
            sb.table("learning_audit_log")
            .select("*")
            .eq("employee_id", employee_id)
            .order("created_at", desc=True)
            .limit(40)
            .execute()
            .data
            or []
        )
    except Exception:
        return []
