"""Consent-based Manager View, Comments, Endorsements & Audit Log."""
from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Any

from fastapi import HTTPException

from app.database import Client
from app.services.career.evidence import log_career_audit


def _ensure_sqlite_manager_comments(sb: Client) -> None:
    if getattr(sb.db, "dialect", None) != "sqlite":
        return
    try:
        sb.db.execute(
            """CREATE TABLE IF NOT EXISTS career_manager_comments (
                id TEXT PRIMARY KEY,
                employee_id TEXT NOT NULL,
                goal_id TEXT NOT NULL,
                manager_id TEXT,
                manager_name TEXT,
                comment TEXT NOT NULL,
                endorsed INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL
            )"""
        )
    except Exception:
        pass


def get_manager_visible_goals(
    sb: Client,
    *,
    manager_id: str | None = None,
    employee_id: str | None = None,
    viewer_role: str = "manager",
) -> list[dict[str, Any]]:
    """Backend-enforced consent: only returns goals where visible_to_manager is true.
    HR receives aggregates via bias_check instead of individual private goals."""
    if viewer_role == "hr":
        raise HTTPException(status_code=403, detail="HR role accesses aggregated readiness views only.")

    q = sb.table("career_goals").select("*").eq("is_active", True).eq("visible_to_manager", True)
    if employee_id:
        q = q.eq("employee_id", employee_id)
    goals = q.execute().data or []
    if not goals:
        return []

    emp_ids = list({g["employee_id"] for g in goals})
    emps = sb.table("employees").select("id, full_name, role, department").in_("id", emp_ids).execute().data or []
    emp_map = {e["id"]: e for e in emps}

    out: list[dict[str, Any]] = []
    for g in goals:
        eid = g["employee_id"]
        gid = g["id"]
        gaps = sb.table("skill_gaps").select("skill, current_level, target_level, gap, priority").eq("goal_id", gid).execute().data or []
        steps = sb.table("career_roadmap_steps").select("id, title, status").eq("career_goal_id", gid).execute().data or []
        checkins = sb.table("career_checkins").select("hours_logged, note, created_at").eq("career_goal_id", gid).order("created_at", desc=True).limit(3).execute().data or []
        comments = list_manager_comments(sb, eid, gid)
        emp = emp_map.get(eid, {})
        log_career_audit(sb, eid, manager_id or "manager", "manager_view.accessed", f"Viewed visible goal '{g.get('target_role')}'")
        out.append({
            "employee_id": eid,
            "employee_name": emp.get("full_name") or "Employee",
            "current_role": emp.get("role"),
            "department": emp.get("department"),
            "goal_id": gid,
            "target_role": g.get("target_role"),
            "timeline": g.get("timeline"),
            "readiness_score": int(g.get("readiness_score") or 0),
            "gaps_count": len(gaps),
            "top_gaps": gaps[:4],
            "steps_total": len(steps),
            "steps_done": sum(1 for s in steps if s.get("status") == "achieved"),
            "recent_checkins": checkins,
            "comments": comments,
        })
    return out


def add_manager_comment(
    sb: Client,
    employee_id: str,
    comment: str,
    *,
    manager_id: str | None = None,
    manager_name: str | None = None,
    endorsed: bool = False,
) -> dict[str, Any]:
    _ensure_sqlite_manager_comments(sb)
    goals = (
        sb.table("career_goals")
        .select("*")
        .eq("employee_id", employee_id)
        .eq("is_active", True)
        .limit(1)
        .execute()
        .data
        or []
    )
    if not goals or not bool(goals[0].get("visible_to_manager")):
        raise HTTPException(
            status_code=403,
            detail="Cannot comment on a private career goal.",
        )
    gid = goals[0]["id"]
    row = {
        "id": str(uuid.uuid4()),
        "employee_id": employee_id,
        "goal_id": gid,
        "manager_id": manager_id or "manager",
        "manager_name": manager_name or "Manager",
        "comment": comment.strip()[:1000],
        "endorsed": bool(endorsed),
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    sb.table("career_manager_comments").insert(row).execute()
    log_career_audit(
        sb,
        employee_id,
        manager_id or "manager",
        "manager.endorsed" if endorsed else "manager.commented",
        comment.strip()[:200],
    )
    return row


def list_manager_comments(sb: Client, employee_id: str, goal_id: str | None = None) -> list[dict[str, Any]]:
    _ensure_sqlite_manager_comments(sb)
    try:
        q = sb.table("career_manager_comments").select("*").eq("employee_id", employee_id)
        if goal_id:
            q = q.eq("goal_id", goal_id)
        return q.order("created_at", desc=True).limit(20).execute().data or []
    except Exception:
        return []


def list_audit_log(sb: Client, employee_id: str) -> list[dict[str, Any]]:
    try:
        return (
            sb.table("career_audit_log")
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
