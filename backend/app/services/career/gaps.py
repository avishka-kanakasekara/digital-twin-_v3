"""Shared Skill Gap Engine — single source of truth for Career Coach and Learning Hub."""
from __future__ import annotations

import uuid
from typing import Any

from app.database import Client
from app.services import events
from app.services.career.roles import (
    _match_requirement_level,
    _normalize_skill_level,
    _requirements_for_goal,
)

_SKILL_GAP_DB_KEYS = {
    "id", "goal_id", "skill", "current_level", "target_level", "gap",
    "recommended_path", "estimated_hours", "status", "path_type", "priority", "category",
}


def _matched_level(req: dict[str, Any], skills: list[dict[str, Any]]) -> tuple[int, str | None]:
    by_name = {str(skill.get("name") or "").strip().casefold(): skill for skill in skills if skill.get("name")}
    best, best_name = 0, None
    for name in req.get("matches") or []:
        skill = by_name.get(str(name).strip().casefold())
        if skill:
            level = _normalize_skill_level(skill.get("proficiency"))
            if best_name is None or level > best:
                best, best_name = level, str(skill["name"])
    if best_name is not None:
        return best, best_name
    return _match_requirement_level(str(req.get("skill") or ""), skills)


def goal_requirement_rows(
    goal_id: str,
    target_role: str,
    skills: list[dict[str, Any]],
    requirements: list[dict[str, Any]] | None = None,
) -> list[dict[str, Any]]:
    """Every requirement of the goal, measured against the employee's recorded skills (1-10 scale)."""
    rows: list[dict[str, Any]] = []
    reqs = requirements if requirements is not None else _requirements_for_goal(target_role, None, [])
    for req in reqs:
        name = str(req.get("skill") or "").strip()
        if len(name) < 2:
            continue
        required = _normalize_skill_level(req.get("level"))
        if required <= 0:
            continue
        current, matched = _matched_level(req, skills)
        researched = "matches" in req
        shown = name if researched else (matched or name)
        gap = max(0, required - current)
        gap_id = str(uuid.uuid5(uuid.NAMESPACE_URL, f"{goal_id}:gap:{shown}"))
        hours = int(req.get("hours_to_close") or 0)
        estimated = min(max(hours, gap * 8), gap * 40) if hours and gap else max(gap, 1) * 20
        rows.append({
            "requirement": name,
            "skill": shown,
            "recorded_as": matched,
            "current": current,
            "required": required,
            "gap": gap,
            "category": req.get("category") or "General",
            "why": str(req.get("why") or f"Required for {target_role}."),
            "market_signal": req.get("market_signal"),
            "related": req.get("related") or [],
            "practice_task": req.get("practice_task"),
            "proof": req.get("proof"),
            "resources": req.get("resources") or [],
            "hours_to_close": estimated,
            "gap_id": gap_id,
            "gap_row": {
                "id": gap_id,
                "goal_id": goal_id,
                "skill": shown,
                "current_level": current,
                "target_level": required,
                "gap": gap,
                "recommended_path": f"Practice {shown} from {current}/10 to {required}/10, then attach a work sample at that level.",
                "estimated_hours": estimated,
                "status": "not_started",
                "path_type": "project",
                "priority": "High" if gap >= 3 else "Medium" if gap == 2 else "Low",
                "category": "Measured",
            },
        })
    return rows


def sync_goal_gaps(sb: Client, goal_id: str, needed: list[dict[str, Any]], employee_id: str | None = None) -> None:
    stored = sb.table("skill_gaps").select("id, skill, current_level").eq("goal_id", goal_id).execute().data or []
    stored_keys = {(str(row.get("id")), str(row.get("skill")), int(row.get("current_level") or 0)) for row in stored}
    wanted = {(row["id"], row["skill"], int(row["current_level"])) for row in needed}
    if stored_keys != wanted:
        sb.table("skill_gaps").delete().eq("goal_id", goal_id).execute()
        if needed:
            payload = [{k: v for k, v in row.items() if k in _SKILL_GAP_DB_KEYS} for row in needed]
            sb.table("skill_gaps").insert(payload).execute()
            if employee_id:
                new_ids = {row["id"] for row in needed} - {row[0] for row in stored_keys}
                for row in needed:
                    if row["id"] in new_ids:
                        events.publish(
                            sb,
                            "gap.created",
                            employee_id,
                            {"source_id": row["id"], "skill": row["skill"], "title": f"Identified gap: {row['skill']}", "module": "career"},
                            actor_id=employee_id,
                            idempotency_key=f"gap:{row['id']}",
                        )


def requirement_gaps_for_employee(sb: Client, employee_id: str) -> list[dict[str, Any]] | None:
    """Unmet skills for the active goal, shared by Career Coach and Learning Hub."""
    goals = sb.table("career_goals").select("id, target_role").eq("employee_id", employee_id).eq("is_active", True).limit(1).execute().data or []
    if not goals:
        return None
    goal = goals[0]
    from app.services.career_market import role_profile

    skills = sb.table("skills").select("*").eq("employee_id", employee_id).execute().data or []
    target_role = str(goal.get("target_role") or "")
    profile = role_profile(sb, employee_id, target_role, skills)
    rows = goal_requirement_rows(str(goal["id"]), target_role, skills, profile["requirements"])
    needed = [row["gap_row"] for row in rows if row["gap"] > 0]
    sync_goal_gaps(sb, str(goal["id"]), needed, employee_id=employee_id)
    return needed
