"""Central XP & Spendable Points Ledger — single writer for all XP changes."""
from __future__ import annotations

import json
import threading
import uuid
from datetime import datetime, timezone
from typing import Any

from app.database import Client

_LEDGER_LOCK = threading.Lock()


def xp_for_level(level: int) -> int:
    """Cumulative XP threshold to reach `level` (1-indexed)."""
    if level <= 1:
        return 0
    return int(1000 * (1.15 ** (level - 1)))


def title_for_level(level: int) -> str:
    if level >= 20:
        return "Legend"
    if level >= 15:
        return "AI Pioneer"
    if level >= 10:
        return "Expert"
    if level >= 5:
        return "Rising Star"
    return "Newcomer"


def level_for_total_xp(total_xp: int) -> tuple[int, int]:
    """Return (level, next_level_xp_threshold) for a given lifetime XP."""
    level = 1
    while total_xp >= xp_for_level(level + 1):
        level += 1
    return level, xp_for_level(level + 1)


def ensure_sqlite_ledger_schema(sb: Client) -> None:
    if getattr(sb.db, "dialect", None) != "sqlite":
        return
    stmts = [
        """CREATE TABLE IF NOT EXISTS xp_ledger (
            id TEXT PRIMARY KEY,
            employee_id TEXT NOT NULL,
            amount INTEGER NOT NULL,
            reason TEXT NOT NULL,
            category TEXT NOT NULL DEFAULT 'general',
            source_module TEXT NOT NULL DEFAULT 'gamification',
            source_type TEXT NOT NULL DEFAULT 'legacy',
            source_id TEXT NOT NULL,
            actor_id TEXT,
            emoji TEXT DEFAULT '⚡',
            metadata TEXT DEFAULT '{}',
            created_at TEXT NOT NULL
        )""",
        """CREATE UNIQUE INDEX IF NOT EXISTS ux_xp_ledger_idempotency
            ON xp_ledger (employee_id, source_type, source_id)""",
        """CREATE TABLE IF NOT EXISTS points_ledger (
            id TEXT PRIMARY KEY,
            employee_id TEXT NOT NULL,
            amount INTEGER NOT NULL,
            reason TEXT NOT NULL,
            source_type TEXT NOT NULL,
            source_id TEXT NOT NULL,
            created_at TEXT NOT NULL
        )""",
        """CREATE UNIQUE INDEX IF NOT EXISTS ux_points_ledger_idempotency
            ON points_ledger (employee_id, source_type, source_id)""",
        """CREATE TABLE IF NOT EXISTS gamification_audit_log (
            id TEXT PRIMARY KEY,
            employee_id TEXT,
            actor_id TEXT,
            action TEXT NOT NULL,
            detail TEXT NOT NULL,
            created_at TEXT NOT NULL
        )""",
        """CREATE TABLE IF NOT EXISTS gamification_suspicious_flags (
            id TEXT PRIMARY KEY,
            employee_id TEXT NOT NULL,
            rule_code TEXT NOT NULL,
            severity TEXT NOT NULL DEFAULT 'medium',
            detail TEXT NOT NULL,
            resolved INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL
        )""",
        """CREATE TABLE IF NOT EXISTS gamification_privacy (
            id TEXT,
            employee_id TEXT PRIMARY KEY,
            leaderboard_opt_in INTEGER NOT NULL DEFAULT 1,
            anonymous_display INTEGER NOT NULL DEFAULT 0,
            hide_my_rank INTEGER NOT NULL DEFAULT 0,
            mute_celebrations INTEGER NOT NULL DEFAULT 0,
            weekly_summary_enabled INTEGER NOT NULL DEFAULT 1,
            updated_at TEXT NOT NULL
        )""",
        """CREATE TABLE IF NOT EXISTS mission_instances (
            id TEXT PRIMARY KEY,
            employee_id TEXT NOT NULL,
            mission_key TEXT NOT NULL,
            cadence TEXT NOT NULL DEFAULT 'daily',
            title TEXT NOT NULL,
            description TEXT NOT NULL,
            category TEXT NOT NULL,
            xp_reward INTEGER NOT NULL DEFAULT 25,
            points_reward INTEGER NOT NULL DEFAULT 25,
            deep_link TEXT NOT NULL,
            trigger_event TEXT NOT NULL,
            target_count INTEGER NOT NULL DEFAULT 1,
            current_count INTEGER NOT NULL DEFAULT 0,
            status TEXT NOT NULL DEFAULT 'active',
            expires_at TEXT NOT NULL,
            completed_at TEXT,
            created_at TEXT NOT NULL
        )""",
        """CREATE UNIQUE INDEX IF NOT EXISTS ux_mission_instances_emp_key
            ON mission_instances (employee_id, mission_key)""",
        """CREATE TABLE IF NOT EXISTS challenge_hint_uses (
            id TEXT PRIMARY KEY,
            employee_id TEXT NOT NULL,
            challenge_id TEXT NOT NULL,
            step_id TEXT NOT NULL,
            hint_level INTEGER NOT NULL,
            xp_penalty INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL
        )""",
        """CREATE TABLE IF NOT EXISTS leaderboard_snapshots (
            id TEXT PRIMARY KEY,
            scope TEXT NOT NULL,
            scope_key TEXT NOT NULL DEFAULT 'company',
            period TEXT NOT NULL,
            entries TEXT NOT NULL DEFAULT '[]',
            computed_at TEXT NOT NULL
        )""",
    ]
    for sql in stmts:
        try:
            sb.db.execute(sql)
        except Exception:
            pass

    # Add optional columns on existing SQLite tables if missing
    alter_checks = [
        ("xp_transactions", "idempotency_key", "ALTER TABLE xp_transactions ADD COLUMN idempotency_key TEXT"),
        ("gamification_profiles", "points_balance", "ALTER TABLE gamification_profiles ADD COLUMN points_balance INTEGER NOT NULL DEFAULT 0"),
        ("gamification_profiles", "streak_freezes", "ALTER TABLE gamification_profiles ADD COLUMN streak_freezes INTEGER NOT NULL DEFAULT 0"),
        ("gamification_profiles", "grace_used_at", "ALTER TABLE gamification_profiles ADD COLUMN grace_used_at TEXT"),
        ("reward_items", "stock_remaining", "ALTER TABLE reward_items ADD COLUMN stock_remaining INTEGER"),
        ("reward_claims", "status", "ALTER TABLE reward_claims ADD COLUMN status TEXT NOT NULL DEFAULT 'pending'"),
        ("reward_claims", "idempotency_key", "ALTER TABLE reward_claims ADD COLUMN idempotency_key TEXT"),
        ("reward_claims", "fulfilled_at", "ALTER TABLE reward_claims ADD COLUMN fulfilled_at TEXT"),
        ("reward_claims", "admin_note", "ALTER TABLE reward_claims ADD COLUMN admin_note TEXT"),
        ("gamification_privacy", "id", "ALTER TABLE gamification_privacy ADD COLUMN id TEXT"),
    ]
    for table, col, alter_sql in alter_checks:
        try:
            cols = sb.db.execute(f"PRAGMA table_info({table})") or []
            if col not in {c.get("name") for c in cols}:
                sb.db.execute(alter_sql)
        except Exception:
            pass


def backfill_xp_transactions_to_ledger(sb: Client) -> int:
    """Backfill legacy xp_transactions rows into xp_ledger idempotently."""
    ensure_sqlite_ledger_schema(sb)
    rows = sb.table("xp_transactions").select("*").execute().data or []
    inserted = 0
    for r in rows:
        idem = str(r.get("idempotency_key") or "")
        if ":" in idem:
            s_type, s_id = idem.split(":", 1)
        else:
            s_type = str(r.get("category") or "legacy")
            s_id = str(r.get("id"))
        cat = str(r.get("category") or "general")
        mod = (
            "learning" if cat in {"learning", "learning_enroll", "assessment", "gap_closure"}
            else "career" if cat in {"career", "career_checkin", "milestone"}
            else "personal" if cat in {"recognition", "recognition_given", "profile", "document", "skill"}
            else "gamification"
        )
        existing = (
            sb.table("xp_ledger")
            .select("id")
            .eq("employee_id", r["employee_id"])
            .eq("source_type", s_type)
            .eq("source_id", s_id)
            .limit(1)
            .execute()
            .data
            or []
        )
        if existing:
            continue
        try:
            sb.table("xp_ledger").insert({
                "id": str(r["id"]),
                "employee_id": r["employee_id"],
                "amount": int(r.get("amount") or 0),
                "reason": r.get("reason") or "XP awarded",
                "category": cat,
                "source_module": mod,
                "source_type": s_type,
                "source_id": s_id,
                "emoji": r.get("emoji") or "⚡",
                "metadata": "{}",
                "created_at": r.get("created_at") or datetime.now(timezone.utc).isoformat(),
            }).execute()
            inserted += 1
        except Exception:
            pass
    return inserted


def _ensure_profile(sb: Client, employee_id: str) -> dict[str, Any]:
    rows = sb.table("gamification_profiles").select("*").eq("employee_id", employee_id).limit(1).execute().data or []
    if rows:
        return rows[0]
    emp = sb.table("employees").select("id").eq("id", employee_id).limit(1).execute().data or []
    if not emp:
        return {}
    now = datetime.now(timezone.utc).isoformat()
    row = {
        "id": str(uuid.uuid4()),
        "employee_id": employee_id,
        "level": 1,
        "xp": 0,
        "next_level_xp": xp_for_level(2),
        "total_xp_earned": 0,
        "points_balance": 0,
        "streak_days": 0,
        "longest_streak": 0,
        "streak_freezes": 0,
        "title": title_for_level(1),
        "updated_at": now,
    }
    sb.table("gamification_profiles").insert(row).execute()
    return row


def award(
    sb: Client,
    employee_id: str,
    amount: int,
    reason: str,
    category: str,
    source_module: str,
    source_type: str,
    source_id: str,
    *,
    actor_id: str | None = None,
    emoji: str = "⚡",
    metadata: dict[str, Any] | None = None,
    points_delta: int | None = None,
    _skip_achievement_check: bool = False,
    _skip_rank_recalc: bool = False,
) -> dict[str, Any]:
    """
    Single authoritative XP writer.
    - Idempotent on (employee_id, source_type, source_id): returns existing ledger + profile if already recorded.
    - Never allows total XP or current XP to become negative.
    - Atomically updates gamification_profiles (xp, total_xp_earned, points_balance, level, next_level_xp, title, streak).
    """
    ensure_sqlite_ledger_schema(sb)
    s_type = (source_type or category or "general").strip()
    s_id = (source_id or str(uuid.uuid4())).strip()
    now_dt = datetime.now(timezone.utc)
    now_iso = now_dt.isoformat()

    with _LEDGER_LOCK:
        existing = (
            sb.table("xp_ledger")
            .select("*")
            .eq("employee_id", employee_id)
            .eq("source_type", s_type)
            .eq("source_id", s_id)
            .limit(1)
            .execute()
            .data
            or []
        )
        if existing:
            profile = _ensure_profile(sb, employee_id)
            return {
                "deduplicated": True,
                "ledger_entry": existing[0],
                "profile": profile,
            }

        profile = _ensure_profile(sb, employee_id)
        if not profile:
            return {"deduplicated": False, "ledger_entry": None, "profile": {}}

        cur_xp = int(profile.get("xp") or 0)
        cur_total = int(profile.get("total_xp_earned") or 0)
        cur_points = int(profile.get("points_balance") or 0)

        # Clamp negative adjustments so total/current XP never drops below 0
        applied_amount = int(amount)
        if cur_xp + applied_amount < 0:
            applied_amount = -cur_xp
        new_xp = max(0, cur_xp + applied_amount)
        new_total = max(0, cur_total + applied_amount) if applied_amount < 0 else cur_total + applied_amount

        pts_change = int(points_delta) if points_delta is not None else max(0, applied_amount)
        new_points = max(0, cur_points + pts_change)

        new_level, next_lvl_xp = level_for_total_xp(new_total)
        old_level = int(profile.get("level") or 1)

        entry_id = str(uuid.uuid4())
        ledger_row = {
            "id": entry_id,
            "employee_id": employee_id,
            "amount": applied_amount,
            "reason": reason,
            "category": category,
            "source_module": source_module,
            "source_type": s_type,
            "source_id": s_id,
            "actor_id": actor_id,
            "emoji": emoji,
            "metadata": json.dumps(metadata or {}) if getattr(sb.db, "dialect", None) == "sqlite" else (metadata or {}),
            "created_at": now_iso,
        }
        sb.table("xp_ledger").insert(ledger_row).execute()

        # Mirror to legacy xp_transactions for read-only consumers (e.g. twin-memory)
        try:
            sb.table("xp_transactions").insert({
                "id": entry_id,
                "employee_id": employee_id,
                "amount": applied_amount,
                "reason": reason,
                "category": category,
                "emoji": emoji,
                "idempotency_key": f"{s_type}:{s_id}",
                "created_at": now_iso,
            }).execute()
        except Exception:
            pass

        if pts_change != 0:
            try:
                sb.table("points_ledger").insert({
                    "id": str(uuid.uuid4()),
                    "employee_id": employee_id,
                    "amount": pts_change,
                    "reason": reason,
                    "source_type": s_type,
                    "source_id": s_id,
                    "created_at": now_iso,
                }).execute()
            except Exception:
                pass

        # Update streak with 1-day grace period
        streak_days = int(profile.get("streak_days") or 0)
        longest_streak = int(profile.get("longest_streak") or 0)
        last_str = profile.get("last_activity")
        if last_str:
            try:
                last_dt = datetime.fromisoformat(str(last_str).replace("Z", "+00:00"))
                days_diff = (now_dt.date() - last_dt.date()).days
                if days_diff == 0:
                    pass
                elif days_diff == 1:
                    streak_days += 1
                elif days_diff == 2 and not profile.get("grace_used_at"):
                    # 1-day grace period
                    streak_days += 1
                else:
                    streak_days = 1
            except Exception:
                streak_days = 1
        else:
            streak_days = 1
        longest_streak = max(longest_streak, streak_days)

        update_payload = {
            "xp": new_xp,
            "total_xp_earned": new_total,
            "points_balance": new_points,
            "level": new_level,
            "next_level_xp": next_lvl_xp,
            "title": title_for_level(new_level),
            "streak_days": streak_days,
            "longest_streak": longest_streak,
            "last_activity": now_iso,
            "updated_at": now_iso,
        }
        sb.table("gamification_profiles").update(update_payload).eq("id", profile["id"]).execute()
        profile.update(update_payload)

    # Side effects outside lock
    if not _skip_rank_recalc:
        try:
            from app.services.gamification_engine import _recalculate_ranks
            _recalculate_ranks(sb)
        except Exception:
            pass

    if not _skip_achievement_check:
        try:
            from app.services.gamification_engine import check_achievement_unlocks
            check_achievement_unlocks(sb, employee_id)
        except Exception:
            pass

    if new_level > old_level:
        try:
            from app.services import events as event_bus
            event_bus.publish(
                sb,
                "level.up",
                employee_id=employee_id,
                payload={"old_level": old_level, "new_level": new_level, "title": title_for_level(new_level)},
                idempotency_key=f"level_up:{employee_id}:{new_level}",
            )
        except Exception:
            pass

    return {
        "deduplicated": False,
        "ledger_entry": ledger_row,
        "profile": profile,
    }


def adjust_points(
    sb: Client,
    employee_id: str,
    delta: int,
    reason: str,
    source_type: str,
    source_id: str,
) -> dict[str, Any]:
    """Spend or award spendable points without touching lifetime XP or level."""
    ensure_sqlite_ledger_schema(sb)
    now_iso = datetime.now(timezone.utc).isoformat()
    with _LEDGER_LOCK:
        existing = (
            sb.table("points_ledger")
            .select("*")
            .eq("employee_id", employee_id)
            .eq("source_type", source_type)
            .eq("source_id", source_id)
            .limit(1)
            .execute()
            .data
            or []
        )
        profile = _ensure_profile(sb, employee_id)
        if existing:
            return {"deduplicated": True, "profile": profile, "entry": existing[0]}

        bal = int(profile.get("points_balance") or 0)
        if bal + delta < 0:
            raise ValueError(f"Insufficient points. You have {bal} pts but need {abs(delta)} pts.")

        new_bal = bal + delta
        entry = {
            "id": str(uuid.uuid4()),
            "employee_id": employee_id,
            "amount": int(delta),
            "reason": reason,
            "source_type": source_type,
            "source_id": source_id,
            "created_at": now_iso,
        }
        sb.table("points_ledger").insert(entry).execute()
        sb.table("gamification_profiles").update({
            "points_balance": new_bal,
            "updated_at": now_iso,
        }).eq("id", profile["id"]).execute()
        profile["points_balance"] = new_bal
        return {"deduplicated": False, "profile": profile, "entry": entry}
