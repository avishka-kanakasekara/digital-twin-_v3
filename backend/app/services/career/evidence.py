"""Career Evidence & Idempotent XP helpers."""
from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Any

from app.database import Client
from app.services import events, gamification_engine, skills_service


def award_career_xp(
    sb: Client,
    employee_id: str,
    amount: int,
    reason: str,
    reference_type: str | None = None,
    reference_id: str | None = None,
) -> dict[str, Any]:
    """Award career XP strictly through gamification_engine.award_xp with idempotency_key."""
    key = f"{reference_type}:{reference_id}" if (reference_type and reference_id) else None
    return gamification_engine.award_xp(
        sb,
        employee_id,
        amount,
        reason,
        category="career",
        emoji="🚀",
        idempotency_key=key,
    )


def attach_milestone_evidence_to_skill(
    sb: Client,
    employee_id: str,
    skill_name: str,
    evidence_id: str,
    note: str,
) -> None:
    """Update skill evidence via skills_service (never writes skills table directly)."""
    existing = [
        s for s in skills_service.list_skills(sb, employee_id)
        if s["name"].lower() == skill_name.lower()
    ]
    if existing:
        skills_service.upsert_skill(
            sb,
            employee_id,
            skill_name,
            proficiency=existing[0]["proficiency"],
            source="milestone_evidence",
            evidence_id=evidence_id,
            actor_id=employee_id,
            verified=True,
            note=note,
        )


def log_career_audit(
    sb: Client,
    employee_id: str,
    actor_id: str | None,
    action: str,
    detail: str | None = None,
) -> None:
    if getattr(sb.db, "dialect", None) == "sqlite":
        try:
            sb.db.execute(
                """CREATE TABLE IF NOT EXISTS career_audit_log (
                    id TEXT PRIMARY KEY,
                    employee_id TEXT NOT NULL,
                    actor_id TEXT,
                    action TEXT NOT NULL,
                    detail TEXT,
                    created_at TEXT NOT NULL
                )"""
            )
        except Exception:
            pass
    try:
        sb.table("career_audit_log").insert({
            "id": str(uuid.uuid4()),
            "employee_id": employee_id,
            "actor_id": actor_id or employee_id,
            "action": action,
            "detail": detail,
            "created_at": datetime.now(timezone.utc).isoformat(),
        }).execute()
    except Exception:
        pass
