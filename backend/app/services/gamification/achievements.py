"""Achievement rule evaluation & unlock publishing."""
from __future__ import annotations

from typing import Any

from app.database import Client
from app.services.gamification_engine import check_achievement_unlocks


def evaluate_achievements(sb: Client, employee_id: str) -> list[dict[str, Any]]:
    """Run rule-based achievement evaluation and emit achievement.unlocked events."""
    before = {
        r["achievement_id"]
        for r in (sb.table("employee_achievements").select("achievement_id").eq("employee_id", employee_id).execute().data or [])
    }
    check_achievement_unlocks(sb, employee_id)
    after_rows = sb.table("employee_achievements").select("achievement_id, unlocked_at").eq("employee_id", employee_id).execute().data or []
    newly = [r for r in after_rows if r["achievement_id"] not in before]
    if newly:
        try:
            from app.services import events as event_bus
            for item in newly:
                event_bus.publish(
                    sb,
                    "achievement.unlocked",
                    employee_id=employee_id,
                    payload={"achievement_id": item["achievement_id"]},
                    idempotency_key=f"ach_unlock:{employee_id}:{item['achievement_id']}",
                )
        except Exception:
            pass
    return newly
