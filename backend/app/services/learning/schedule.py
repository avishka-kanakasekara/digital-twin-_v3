"""Learning Schedule & Shared Weekly Hours Budget (synced with Career Coach)."""
from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Any

from app.database import Client


def _ensure_sqlite_schedule_table(sb: Client) -> None:
    if getattr(sb.db, "dialect", None) != "sqlite":
        return
    try:
        sb.db.execute(
            """CREATE TABLE IF NOT EXISTS schedule_blocks (
                id TEXT PRIMARY KEY,
                employee_id TEXT NOT NULL,
                day_of_week TEXT NOT NULL,
                hours REAL NOT NULL DEFAULT 1.5,
                title TEXT NOT NULL,
                plan_item_id TEXT,
                created_at TEXT NOT NULL
            )"""
        )
    except Exception:
        pass


def get_weekly_hours_budget(sb: Client, employee_id: str) -> int:
    """Shared weekly hours budget from career_plan_settings (defaults to 5h)."""
    try:
        goals = (
            sb.table("career_goals")
            .select("id")
            .eq("employee_id", employee_id)
            .eq("is_active", True)
            .limit(1)
            .execute()
            .data
            or []
        )
        if goals:
            settings = (
                sb.table("career_plan_settings")
                .select("hours_per_week")
                .eq("id", goals[0]["id"])
                .limit(1)
                .execute()
                .data
                or []
            )
            if settings:
                return max(1, min(20, int(settings[0].get("hours_per_week") or 5)))
    except Exception:
        pass
    return 5


def update_weekly_hours_budget(sb: Client, employee_id: str, hours_per_week: int) -> int:
    hours = max(1, min(20, int(hours_per_week)))
    try:
        from app.services import career_plan

        if career_plan.active_goal(sb, employee_id):
            career_plan.update_settings(sb, employee_id, hours_per_week=hours, target_months=None)
    except Exception:
        pass
    return hours


def list_schedule(sb: Client, employee_id: str) -> dict[str, Any]:
    _ensure_sqlite_schedule_table(sb)
    budget = get_weekly_hours_budget(sb, employee_id)
    blocks = (
        sb.table("schedule_blocks")
        .select("*")
        .eq("employee_id", employee_id)
        .execute()
        .data
        or []
    )
    planned_hours = round(sum(float(b.get("hours") or 0) for b in blocks), 1)
    return {
        "weekly_budget_hours": budget,
        "planned_hours": planned_hours,
        "blocks": blocks,
    }


def add_schedule_block(
    sb: Client,
    employee_id: str,
    day_of_week: str,
    hours: float,
    title: str,
    plan_item_id: str | None = None,
) -> dict[str, Any]:
    _ensure_sqlite_schedule_table(sb)
    row = {
        "id": str(uuid.uuid4()),
        "employee_id": employee_id,
        "day_of_week": day_of_week,
        "hours": max(0.5, min(8.0, float(hours))),
        "title": title.strip()[:160],
        "plan_item_id": plan_item_id,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    sb.table("schedule_blocks").insert(row).execute()
    return row


def delete_schedule_block(sb: Client, employee_id: str, block_id: str) -> bool:
    _ensure_sqlite_schedule_table(sb)
    rows = (
        sb.table("schedule_blocks")
        .select("id")
        .eq("id", block_id)
        .eq("employee_id", employee_id)
        .limit(1)
        .execute()
        .data
        or []
    )
    if not rows:
        return False
    sb.table("schedule_blocks").delete().eq("id", block_id).execute()
    return True
