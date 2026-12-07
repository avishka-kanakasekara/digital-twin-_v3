"""Career Goals lifecycle — create, history, abandon, and backend-enforced visibility."""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from fastapi import HTTPException

from app.database import Client
from app.services import events
from app.services.career.evidence import log_career_audit


def list_goal_history(sb: Client, employee_id: str) -> list[dict[str, Any]]:
    rows = (
        sb.table("career_goals")
        .select("*")
        .eq("employee_id", employee_id)
        .order("updated_at", desc=True)
        .execute()
        .data
        or []
    )
    return [
        {
            "id": r.get("id"),
            "target_role": r.get("target_role"),
            "timeline": r.get("timeline"),
            "focus_area": r.get("focus_area"),
            "readiness_score": int(r.get("readiness_score") or 0),
            "is_active": bool(r.get("is_active")),
            "visible_to_manager": bool(r.get("visible_to_manager")),
            "motivation": r.get("motivation"),
            "goal_status": r.get("goal_status") or ("active" if r.get("is_active") else "archived"),
            "created_at": r.get("created_at"),
            "updated_at": r.get("updated_at"),
        }
        for r in rows
    ]


def abandon_active_goal(sb: Client, employee_id: str, reason: str | None = None) -> None:
    now = datetime.now(timezone.utc).isoformat()
    active = (
        sb.table("career_goals")
        .select("id, target_role")
        .eq("employee_id", employee_id)
        .eq("is_active", True)
        .execute()
        .data
        or []
    )
    if not active:
        raise HTTPException(status_code=404, detail="No active career goal to abandon.")
    for row in active:
        payload: dict[str, Any] = {"is_active": False, "updated_at": now}
        try:
            sb.table("career_goals").update({**payload, "goal_status": "abandoned"}).eq("id", row["id"]).execute()
        except Exception:
            sb.table("career_goals").update(payload).eq("id", row["id"]).execute()
        log_career_audit(
            sb,
            employee_id,
            employee_id,
            "goal.abandoned",
            f"Abandoned goal '{row.get('target_role')}'" + (f": {reason}" if reason else ""),
        )


def set_goal_visibility(sb: Client, employee_id: str, visible: bool, actor_id: str | None = None) -> None:
    active = (
        sb.table("career_goals")
        .select("id, target_role")
        .eq("employee_id", employee_id)
        .eq("is_active", True)
        .limit(1)
        .execute()
        .data
        or []
    )
    if not active:
        raise HTTPException(status_code=404, detail="Set a career goal first.")
    gid = active[0]["id"]
    now = datetime.now(timezone.utc).isoformat()
    sb.table("career_goals").update({"visible_to_manager": bool(visible), "updated_at": now}).eq("id", gid).execute()
    log_career_audit(
        sb,
        employee_id,
        actor_id or employee_id,
        "goal.visibility_changed",
        f"Goal '{active[0].get('target_role')}' set to {'visible_to_manager' if visible else 'private'}",
    )
    events.publish(
        sb,
        "goal.visibility_changed",
        employee_id,
        {"source_id": gid, "visible_to_manager": bool(visible), "title": f"Goal visibility updated", "module": "career"},
        actor_id=actor_id or employee_id,
    )
