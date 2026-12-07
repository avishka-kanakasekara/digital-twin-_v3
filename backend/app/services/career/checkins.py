"""Weekly Career Check-ins — streak, missed-week prompt, and idempotent weekly XP."""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from app.database import Client
from app.services import events
from app.services.career.evidence import award_career_xp


def compute_checkin_streak(checkins: list[dict[str, Any]]) -> dict[str, Any]:
    """Compute consecutive weekly check-in streak and whether this week was missed."""
    now = datetime.now(timezone.utc)
    current_year_week = now.isocalendar()[:2]
    weeks: set[tuple[int, int]] = set()
    for c in checkins:
        ts = c.get("created_at")
        if not ts:
            continue
        try:
            dt = datetime.fromisoformat(str(ts).replace("Z", "+00:00"))
            weeks.add(dt.isocalendar()[:2])
        except Exception:
            pass

    checked_in_this_week = current_year_week in weeks
    streak = 0
    cursor = now
    if not checked_in_this_week:
        # Check previous week so streak doesn't break mid-week
        cursor = now.fromordinal(now.toordinal() - 7)
    while cursor.isocalendar()[:2] in weeks:
        streak += 1
        cursor = cursor.fromordinal(cursor.toordinal() - 7)

    return {
        "streak_weeks": streak,
        "checked_in_this_week": checked_in_this_week,
        "missed_week_prompt": not checked_in_this_week,
        "total_checkins": len(checkins),
    }


def reward_weekly_checkin(
    sb: Client,
    employee_id: str,
    checkin_id: str,
    hours: float,
    skill: str | None,
) -> dict[str, Any]:
    """Award XP once per ISO week for check-ins via idempotency_key."""
    iso_year, iso_week, _ = datetime.now(timezone.utc).isocalendar()
    week_key = f"{iso_year}-W{iso_week:02d}"
    award_career_xp(
        sb,
        employee_id,
        15,
        f"Weekly career check-in ({hours:g}h)",
        reference_type="checkin_week",
        reference_id=week_key,
    )
    events.publish(
        sb,
        "checkin.done",
        employee_id,
        {
            "source_id": checkin_id,
            "hours": hours,
            "skill": skill,
            "title": f"Logged {hours:g}h career check-in" + (f" on {skill}" if skill else ""),
            "module": "career",
        },
        actor_id=employee_id,
        idempotency_key=f"checkin:{checkin_id}",
    )
    return {"week_key": week_key}
