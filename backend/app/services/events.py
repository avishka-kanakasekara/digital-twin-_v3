"""In-process domain event bus for Employee Twin cross-module side effects."""
from __future__ import annotations

import json
import uuid
from collections import defaultdict
from datetime import datetime, timezone
from typing import Any, Callable

from app.database import Client

EVENT_TYPES = (
    "document.processed",
    "skill.updated",
    "career.goal_set",
    "gap.created",
    "plan_item.completed",
    "assessment.passed",
    "milestone.completed",
    "challenge.approved",
    "project.completed",
    "recognition.received",
    "checkin.done",
    "xp.awarded",
    "level.up",
    "achievement.unlocked",
    "mission.completed",
    "reward.claimed",
)

EventHandler = Callable[[Client, str, dict[str, Any]], None]
_SUBSCRIBERS: dict[str, list[EventHandler]] = defaultdict(list)
_DEFAULTS_REGISTERED = False


def subscribe(event_type: str, handler: EventHandler) -> None:
    if handler not in _SUBSCRIBERS[event_type]:
        _SUBSCRIBERS[event_type].append(handler)


def _ensure_sqlite_events_table(sb: Client) -> None:
    if getattr(sb.db, "dialect", None) != "sqlite":
        return
    try:
        sb.db.execute(
            """CREATE TABLE IF NOT EXISTS twin_events (
                id TEXT PRIMARY KEY,
                event_type TEXT NOT NULL,
                employee_id TEXT NOT NULL,
                payload TEXT NOT NULL DEFAULT '{}',
                actor_id TEXT,
                idempotency_key TEXT,
                processed_at TEXT,
                created_at TEXT NOT NULL
            )"""
        )
    except Exception:
        pass


def publish(
    sb: Client,
    event_type: str,
    employee_id: str,
    payload: dict[str, Any] | None = None,
    actor_id: str | None = None,
    idempotency_key: str | None = None,
) -> dict[str, Any]:
    """Persist event (best-effort) and run registered in-process handlers."""
    register_default_handlers()
    data = payload or {}
    now = datetime.now(timezone.utc).isoformat()
    event_id = str(uuid.uuid4())

    _ensure_sqlite_events_table(sb)
    try:
        if idempotency_key:
            existing = (
                sb.table("twin_events")
                .select("id")
                .eq("employee_id", employee_id)
                .eq("idempotency_key", idempotency_key)
                .limit(1)
                .execute()
                .data
                or []
            )
            if existing:
                return {"id": existing[0]["id"], "deduplicated": True}

        row: dict[str, Any] = {
            "id": event_id,
            "event_type": event_type,
            "employee_id": employee_id,
            "payload": json.dumps(data) if getattr(sb.db, "dialect", None) == "sqlite" else data,
            "actor_id": actor_id,
            "idempotency_key": idempotency_key,
            "processed_at": now,
            "created_at": now,
        }
        sb.table("twin_events").insert(row).execute()
    except Exception as exc:
        print(f"[events] persist skipped ({event_type}): {exc}")

    for handler in _SUBSCRIBERS.get(event_type, []) + _SUBSCRIBERS.get("*", []):
        try:
            handler(sb, employee_id, {**data, "event_type": event_type, "actor_id": actor_id})
        except Exception as exc:
            print(f"[events] handler error ({event_type}): {exc}")

    return {"id": event_id, "deduplicated": False}


def _xp_handler_for(source_type: str, amount: int, reason_prefix: str, category: str, emoji: str) -> EventHandler:
    def _handle(sb: Client, employee_id: str, payload: dict[str, Any]) -> None:
        from app.services.gamification_engine import award_xp

        source_id = str(payload.get("source_id") or payload.get("id") or "")
        if not source_id:
            return
        label = payload.get("title") or payload.get("name") or source_id
        award_xp(
            sb,
            employee_id,
            amount,
            f"{reason_prefix}: {label}",
            category=category,
            emoji=emoji,
            idempotency_key=f"{source_type}:{source_id}",
            _skip_rank_recalc=True,
        )

    return _handle


def _recognition_xp_handler(sb: Client, employee_id: str, payload: dict[str, Any]) -> None:
    from app.services.gamification_engine import award_xp

    rec_id = str(payload.get("source_id") or payload.get("id") or "")
    actor_id = str(payload.get("actor_id") or "")
    if not rec_id:
        return
    today_start = datetime.combine(datetime.now(timezone.utc).date(), datetime.min.time()).replace(
        tzinfo=timezone.utc
    ).isoformat()

    # Daily cap of 3 recognition XP awards per day
    recent_recv = (
        sb.table("xp_transactions")
        .select("id")
        .eq("employee_id", employee_id)
        .eq("category", "recognition")
        .gte("created_at", today_start)
        .execute()
        .data
        or []
    )
    if len(recent_recv) < 3:
        award_xp(
            sb,
            employee_id,
            20,
            f"Peer recognition received",
            category="recognition",
            emoji="🤝",
            idempotency_key=f"recognition_recv:{rec_id}",
            _skip_rank_recalc=True,
        )

    if actor_id and actor_id != employee_id:
        recent_give = (
            sb.table("xp_transactions")
            .select("id")
            .eq("employee_id", actor_id)
            .eq("category", "recognition_given")
            .gte("created_at", today_start)
            .execute()
            .data
            or []
        )
        if len(recent_give) < 3:
            award_xp(
                sb,
                actor_id,
                10,
                f"Recognized a teammate",
                category="recognition_given",
                emoji="🌟",
                idempotency_key=f"recognition_give:{rec_id}",
                _skip_rank_recalc=True,
            )


def _invalidate_cache_handler(sb: Client, employee_id: str, payload: dict[str, Any]) -> None:
    from app.services.command_center import invalidate_command_center_cache

    invalidate_command_center_cache(employee_id)


def _recompute_gaps_handler(sb: Client, employee_id: str, payload: dict[str, Any]) -> None:
    try:
        from app.services.career_plan import invalidate_employee_career_cache

        invalidate_employee_career_cache(employee_id)
    except Exception:
        pass


def _advance_career_steps_handler(sb: Client, employee_id: str, payload: dict[str, Any]) -> None:
    try:
        from app.services.career.roadmap import advance_linked_steps_for_learning

        item_id = str(payload.get("source_id") or "")
        if item_id:
            advance_linked_steps_for_learning(sb, employee_id, item_id)
    except Exception:
        pass


def _capped_learning_xp(source_type: str, amount: int, reason_prefix: str, category: str, emoji: str, daily_cap: int = 3) -> EventHandler:
    def _handle(sb: Client, employee_id: str, payload: dict[str, Any]) -> None:
        from app.services.gamification_engine import award_xp

        source_id = str(payload.get("source_id") or payload.get("id") or "")
        if not source_id:
            return
        today_start = datetime.now(timezone.utc).strftime("%Y-%m-%d")
        recent = (
            sb.table("xp_transactions")
            .select("id")
            .eq("employee_id", employee_id)
            .eq("category", category)
            .gte("created_at", today_start)
            .execute()
            .data
            or []
        )
        if len(recent) >= daily_cap:
            return
        label = payload.get("title") or payload.get("name") or source_id
        award_xp(
            sb,
            employee_id,
            amount,
            f"{reason_prefix}: {label}",
            category=category,
            emoji=emoji,
            idempotency_key=f"{source_type}:{source_id}",
            _skip_rank_recalc=True,
        )

    return _handle


def _advance_missions_handler(event_type: str) -> EventHandler:
    def _handle(sb: Client, employee_id: str, payload: dict[str, Any]) -> None:
        try:
            from app.services.gamification.missions import advance_missions_for_event

            advance_missions_for_event(sb, employee_id, event_type)
            if event_type == "recognition.received" and payload.get("actor_id"):
                advance_missions_for_event(sb, str(payload["actor_id"]), "recognition.given")
        except Exception:
            pass

    return _handle


def register_default_handlers() -> None:
    global _DEFAULTS_REGISTERED
    if _DEFAULTS_REGISTERED:
        return
    _DEFAULTS_REGISTERED = True

    subscribe("plan_item.enrolled", _capped_learning_xp("plan_item_enroll", 10, "Enrolled in course", "learning_enroll", "📖", daily_cap=3))
    subscribe("plan_item.completed", _capped_learning_xp("plan_item", 30, "Completed learning item", "learning", "📚", daily_cap=3))
    subscribe("plan_item.completed", _advance_career_steps_handler)
    subscribe("assessment.passed", _xp_handler_for("assessment", 60, "Passed skill assessment", "learning", "🎓"))
    subscribe("gap.closed", _xp_handler_for("gap_closed", 50, "Closed skill gap", "learning", "✅"))
    subscribe("milestone.completed", _xp_handler_for("milestone", 50, "Completed career milestone", "career", "🎯"))
    subscribe("challenge.approved", _xp_handler_for("challenge", 75, "Challenge approved", "challenge", "🏆"))
    subscribe("project.completed", _xp_handler_for("project", 80, "Completed project", "project", "🚀"))
    subscribe("project.completed", _recompute_gaps_handler)
    subscribe("document.processed", _xp_handler_for("document", 25, "Enriched twin knowledge", "knowledge", "📄"))
    subscribe("recognition.received", _recognition_xp_handler)

    for ev in ("checkin.done", "plan_item.completed", "milestone.completed", "document.processed", "assessment.passed", "challenge.approved", "recognition.received"):
        subscribe(ev, _advance_missions_handler(ev))

    subscribe("skill.updated", _recompute_gaps_handler)
    subscribe("assessment.passed", _recompute_gaps_handler)
    subscribe("career.goal_set", _recompute_gaps_handler)

    subscribe("*", _invalidate_cache_handler)

