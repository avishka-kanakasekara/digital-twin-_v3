"""Challenge lifecycle, hint penalty enforcement, upload ownership validation, and post-approval skill evidence."""
from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Any

from fastapi import HTTPException

from app.database import Client
from app.services.gamification import audit, ledger
from app.services.gamification.ledger import ensure_sqlite_ledger_schema


def validate_submission_storage_path(employee_id: str, storage_path: str | None) -> None:
    """Prevent forging another employee's storage path on step submission."""
    if not storage_path:
        return
    normalized = storage_path.strip().lstrip("/")
    expected_prefix = f"challenges/{employee_id}/"
    if not normalized.startswith(expected_prefix) or ".." in normalized:
        raise HTTPException(status_code=403, detail="Invalid or unauthorized submission file path.")


def record_hint_use(
    sb: Client,
    employee_id: str,
    challenge_id: str,
    step_id: str,
    hint_level: int,
    xp_penalty: int,
) -> dict[str, Any]:
    ensure_sqlite_ledger_schema(sb)
    row = {
        "id": str(uuid.uuid4()),
        "employee_id": employee_id,
        "challenge_id": challenge_id,
        "step_id": step_id,
        "hint_level": int(hint_level),
        "xp_penalty": max(0, int(xp_penalty)),
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    try:
        sb.table("challenge_hint_uses").insert(row).execute()
    except Exception:
        pass
    return row


def total_hint_penalty(sb: Client, employee_id: str, step_id: str) -> int:
    ensure_sqlite_ledger_schema(sb)
    rows = (
        sb.table("challenge_hint_uses")
        .select("xp_penalty")
        .eq("employee_id", employee_id)
        .eq("step_id", step_id)
        .execute()
        .data
        or []
    )
    return sum(max(0, int(r.get("xp_penalty") or 0)) for r in rows)


def award_linked_skill_evidence(
    sb: Client,
    employee_id: str,
    challenge_id: str,
    evidence_id: str,
) -> None:
    """
    Only after a challenge is approved, add verified skill evidence via skills_service
    (source='challenge', evidence_id=evidence_id) on the canonical 1-10 scale.
    """
    ch_rows = sb.table("challenges").select("id, title, skill_name, category").eq("id", challenge_id).limit(1).execute().data or []
    if not ch_rows:
        return
    ch = ch_rows[0]
    skill_name = str(ch.get("skill_name") or "").strip()
    if not skill_name:
        return
    try:
        from app.services import skills_service
        existing = (
            sb.table("skills")
            .select("proficiency")
            .eq("employee_id", employee_id)
            .eq("name", skill_name)
            .limit(1)
            .execute()
            .data
            or []
        )
        cur_level = int(existing[0].get("proficiency") or 1) if existing else 1
        new_level = min(10, cur_level + 1)
        skills_service.upsert_skill(
            sb,
            employee_id,
            skill_name,
            proficiency=new_level,
            source="challenge",
            evidence_id=evidence_id,
            actor_id=employee_id,
            verified=True,
        )
    except Exception:
        pass
