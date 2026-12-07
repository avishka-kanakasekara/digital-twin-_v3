"""Generated daily, weekly, and personal missions from real Twin state + event auto-completion."""
from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

from app.database import Client
from app.services.gamification import ledger
from app.services.gamification.ledger import ensure_sqlite_ledger_schema


def _iso_end_of_day(now: datetime) -> str:
    return (now.replace(hour=23, minute=59, second=59, microsecond=0)).isoformat()


def _iso_end_of_week(now: datetime) -> str:
    days_ahead = 6 - now.weekday()
    return (now + timedelta(days=days_ahead)).replace(hour=23, minute=59, second=59, microsecond=0).isoformat()


def generate_missions_for_employee(sb: Client, employee_id: str) -> list[dict[str, Any]]:
    """
    Ensure daily, weekly, and personal missions exist for `employee_id` based on real state
    (daily check-in, next learning item, open career roadmap step, peer recognition, profile completeness).
    """
    ensure_sqlite_ledger_schema(sb)
    now = datetime.now(timezone.utc)
    today_key = now.strftime("%Y-%m-%d")
    week_key = now.strftime("%Y-W%W")
    eod = _iso_end_of_day(now)
    eow = _iso_end_of_week(now)

    candidates: list[dict[str, Any]] = [
        {
            "mission_key": f"daily:checkin:{today_key}",
            "cadence": "daily",
            "title": "Daily Twin Check-in",
            "description": "Complete today's quick momentum check-in.",
            "category": "daily_login",
            "xp_reward": 25,
            "points_reward": 25,
            "deep_link": "/employee-twin",
            "trigger_event": "checkin.done",
            "target_count": 1,
            "expires_at": eod,
        },
        {
            "mission_key": f"weekly:recognize_peer:{week_key}",
            "cadence": "weekly",
            "title": "Recognize a Teammate",
            "description": "Send appreciation to a peer for collaboration or mentoring.",
            "category": "recognition",
            "xp_reward": 30,
            "points_reward": 30,
            "deep_link": "/gamification-hub?tab=leaderboard",
            "trigger_event": "recognition.given",
            "target_count": 1,
            "expires_at": eow,
        },
    ]

    # Check if employee has active learning plan items
    try:
        plans = sb.table("lr_plans").select("id, title").eq("employee_id", employee_id).eq("plan_status", "Active").limit(1).execute().data or []
        if plans:
            candidates.append({
                "mission_key": f"daily:learning_item:{today_key}",
                "cadence": "daily",
                "title": "Advance Your Learning Plan",
                "description": f"Complete a course item in '{plans[0].get('title') or 'your active plan'}'.",
                "category": "learning",
                "xp_reward": 40,
                "points_reward": 40,
                "deep_link": "/learning-hub?tab=plans",
                "trigger_event": "plan_item.completed",
                "target_count": 1,
                "expires_at": eod,
            })
    except Exception:
        pass

    # Check if employee has open career roadmap steps
    try:
        steps = sb.table("career_roadmap_steps").select("id, title").eq("employee_id", employee_id).neq("status", "completed").limit(1).execute().data or []
        if steps:
            candidates.append({
                "mission_key": f"weekly:career_step:{week_key}",
                "cadence": "weekly",
                "title": "Complete a Career Milestone",
                "description": f"Finish '{steps[0].get('title') or 'an open roadmap step'}' with evidence.",
                "category": "career",
                "xp_reward": 60,
                "points_reward": 60,
                "deep_link": "/career-coach?tab=roadmap",
                "trigger_event": "milestone.completed",
                "target_count": 1,
                "expires_at": eow,
            })
    except Exception:
        pass

    # Personal mission: upload a knowledge document or confirm skills
    try:
        docs = sb.table("knowledge_sources").select("id").eq("employee_id", employee_id).limit(1).execute().data or []
        if not docs:
            candidates.append({
                "mission_key": "personal:first_document",
                "cadence": "personal",
                "title": "Upload Twin Evidence",
                "description": "Upload a CV, project brief, or certificate to enrich your Twin.",
                "category": "document",
                "xp_reward": 50,
                "points_reward": 50,
                "deep_link": "/employee-twin?tab=knowledge",
                "trigger_event": "document.processed",
                "target_count": 1,
                "expires_at": (now + timedelta(days=30)).isoformat(),
            })
    except Exception:
        pass

    for c in candidates:
        existing = (
            sb.table("mission_instances")
            .select("id")
            .eq("employee_id", employee_id)
            .eq("mission_key", c["mission_key"])
            .limit(1)
            .execute()
            .data
            or []
        )
        if existing:
            continue
        try:
            sb.table("mission_instances").insert({
                "id": str(uuid.uuid4()),
                "employee_id": employee_id,
                **c,
                "current_count": 0,
                "status": "active",
                "created_at": now.isoformat(),
            }).execute()
        except Exception:
            pass

    return list_missions(sb, employee_id)


def list_missions(sb: Client, employee_id: str) -> list[dict[str, Any]]:
    ensure_sqlite_ledger_schema(sb)
    now_iso = datetime.now(timezone.utc).isoformat()
    rows = (
        sb.table("mission_instances")
        .select("*")
        .eq("employee_id", employee_id)
        .order("created_at", desc=True)
        .limit(20)
        .execute()
        .data
        or []
    )
    out = []
    for r in rows:
        if r.get("status") == "active" and str(r.get("expires_at") or "") < now_iso:
            try:
                sb.table("mission_instances").update({"status": "expired"}).eq("id", r["id"]).execute()
                r["status"] = "expired"
            except Exception:
                pass
        out.append(r)
    return out


def advance_missions_for_event(sb: Client, employee_id: str, event_type: str) -> list[dict[str, Any]]:
    """Auto-complete matching active missions when a real domain event fires."""
    ensure_sqlite_ledger_schema(sb)
    now_iso = datetime.now(timezone.utc).isoformat()
    active = (
        sb.table("mission_instances")
        .select("*")
        .eq("employee_id", employee_id)
        .eq("status", "active")
        .eq("trigger_event", event_type)
        .execute()
        .data
        or []
    )
    completed: list[dict[str, Any]] = []
    for m in active:
        if str(m.get("expires_at") or "") < now_iso:
            continue
        new_count = int(m.get("current_count") or 0) + 1
        target = max(1, int(m.get("target_count") or 1))
        done = new_count >= target
        update_payload: dict[str, Any] = {"current_count": new_count}
        if done:
            update_payload["status"] = "completed"
            update_payload["completed_at"] = now_iso
        sb.table("mission_instances").update(update_payload).eq("id", m["id"]).execute()
        m.update(update_payload)
        if done:
            ledger.award(
                sb,
                employee_id,
                int(m.get("xp_reward") or 25),
                f"Mission Completed: {m['title']}",
                "mission",
                "gamification",
                "mission_completed",
                m["id"],
                emoji="🎯",
                points_delta=int(m.get("points_reward") or m.get("xp_reward") or 25),
                _skip_rank_recalc=True,
            )
            try:
                from app.services import events as event_bus
                event_bus.publish(
                    sb,
                    "mission.completed",
                    employee_id=employee_id,
                    payload={"mission_id": m["id"], "title": m["title"], "xp_reward": m.get("xp_reward")},
                    idempotency_key=f"mission_event:{m['id']}",
                )
            except Exception:
                pass
            completed.append(m)
    return completed
