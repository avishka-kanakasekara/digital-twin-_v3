"""Streaks service with 1-day grace period and earned streak freezes (never bought)."""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from app.database import Client
from app.services.gamification.ledger import _ensure_profile, ensure_sqlite_ledger_schema


def get_streak_status(sb: Client, employee_id: str) -> dict[str, Any]:
    ensure_sqlite_ledger_schema(sb)
    profile = _ensure_profile(sb, employee_id)
    if not profile:
        return {
            "streak_days": 0,
            "longest_streak": 0,
            "streak_freezes": 0,
            "grace_active": False,
            "active_today": False,
            "last_activity": None,
        }

    now = datetime.now(timezone.utc)
    last_str = profile.get("last_activity")
    active_today = False
    grace_active = False
    if last_str:
        try:
            last_dt = datetime.fromisoformat(str(last_str).replace("Z", "+00:00"))
            diff = (now.date() - last_dt.date()).days
            active_today = diff == 0
            grace_active = diff == 1  # missed 1 day still covered by grace
        except Exception:
            pass

    return {
        "streak_days": int(profile.get("streak_days") or 0),
        "longest_streak": int(profile.get("longest_streak") or 0),
        "streak_freezes": int(profile.get("streak_freezes") or 0),
        "grace_active": grace_active,
        "active_today": active_today,
        "last_activity": last_str,
    }


def grant_earned_streak_freeze(sb: Client, employee_id: str, *, max_freezes: int = 2) -> dict[str, Any]:
    """Award a streak freeze when reaching a 7-day streak milestone (earned, never bought)."""
    ensure_sqlite_ledger_schema(sb)
    profile = _ensure_profile(sb, employee_id)
    if not profile:
        return {}
    current = int(profile.get("streak_freezes") or 0)
    if current >= max_freezes:
        return profile
    new_val = current + 1
    sb.table("gamification_profiles").update({"streak_freezes": new_val}).eq("id", profile["id"]).execute()
    profile["streak_freezes"] = new_val
    return profile
