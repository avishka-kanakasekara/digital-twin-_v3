"""Audit trail for Gamification actions (admin adjustments, reviews, verifications, flags)."""
from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Any

from app.database import Client
from app.services.gamification.ledger import ensure_sqlite_ledger_schema


def log_audit(
    sb: Client,
    action: str,
    detail: str,
    *,
    employee_id: str | None = None,
    actor_id: str | None = None,
) -> dict[str, Any]:
    ensure_sqlite_ledger_schema(sb)
    row = {
        "id": str(uuid.uuid4()),
        "employee_id": employee_id,
        "actor_id": actor_id,
        "action": action,
        "detail": detail[:1000],
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    try:
        sb.table("gamification_audit_log").insert(row).execute()
    except Exception:
        pass
    return row


def list_audit_logs(sb: Client, limit: int = 100, employee_id: str | None = None) -> list[dict[str, Any]]:
    ensure_sqlite_ledger_schema(sb)
    q = sb.table("gamification_audit_log").select("*").order("created_at", desc=True).limit(limit)
    if employee_id:
        q = q.eq("employee_id", employee_id)
    return q.execute().data or []
