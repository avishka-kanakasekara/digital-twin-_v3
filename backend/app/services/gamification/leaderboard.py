"""Opt-in Leaderboard & Privacy Settings (company, department, team; weekly, monthly, all-time)."""
from __future__ import annotations

import json
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

from app.database import Client
from app.services.gamification.ledger import ensure_sqlite_ledger_schema


def get_privacy_preferences(sb: Client, employee_id: str) -> dict[str, Any]:
    ensure_sqlite_ledger_schema(sb)
    rows = sb.table("gamification_privacy").select("*").eq("employee_id", employee_id).limit(1).execute().data or []
    if rows:
        r = rows[0]
        return {
            "employee_id": employee_id,
            "leaderboard_opt_in": bool(r.get("leaderboard_opt_in", True)),
            "anonymous_display": bool(r.get("anonymous_display", False)),
            "hide_my_rank": bool(r.get("hide_my_rank", False)),
            "mute_celebrations": bool(r.get("mute_celebrations", False)),
            "weekly_summary_enabled": bool(r.get("weekly_summary_enabled", True)),
            "updated_at": r.get("updated_at"),
        }
    return {
        "employee_id": employee_id,
        "leaderboard_opt_in": True,
        "anonymous_display": False,
        "hide_my_rank": False,
        "mute_celebrations": False,
        "weekly_summary_enabled": True,
        "updated_at": None,
    }


def update_privacy_preferences(sb: Client, employee_id: str, patch: dict[str, Any]) -> dict[str, Any]:
    ensure_sqlite_ledger_schema(sb)
    current = get_privacy_preferences(sb, employee_id)
    now_iso = datetime.now(timezone.utc).isoformat()
    merged = {
        "employee_id": employee_id,
        "leaderboard_opt_in": bool(patch.get("leaderboard_opt_in", current["leaderboard_opt_in"])),
        "anonymous_display": bool(patch.get("anonymous_display", current["anonymous_display"])),
        "hide_my_rank": bool(patch.get("hide_my_rank", current["hide_my_rank"])),
        "mute_celebrations": bool(patch.get("mute_celebrations", current["mute_celebrations"])),
        "weekly_summary_enabled": bool(patch.get("weekly_summary_enabled", current["weekly_summary_enabled"])),
        "updated_at": now_iso,
    }
    is_sqlite = getattr(sb.db, "dialect", None) == "sqlite"
    db_row = {
        **merged,
        "leaderboard_opt_in": int(merged["leaderboard_opt_in"]) if is_sqlite else merged["leaderboard_opt_in"],
        "anonymous_display": int(merged["anonymous_display"]) if is_sqlite else merged["anonymous_display"],
        "hide_my_rank": int(merged["hide_my_rank"]) if is_sqlite else merged["hide_my_rank"],
        "mute_celebrations": int(merged["mute_celebrations"]) if is_sqlite else merged["mute_celebrations"],
        "weekly_summary_enabled": int(merged["weekly_summary_enabled"]) if is_sqlite else merged["weekly_summary_enabled"],
    }
    existing = sb.table("gamification_privacy").select("employee_id").eq("employee_id", employee_id).limit(1).execute().data or []
    if existing:
        sb.table("gamification_privacy").update(db_row).eq("employee_id", employee_id).execute()
    else:
        sb.table("gamification_privacy").insert(db_row).execute()
    return merged


def get_scoped_leaderboard(
    sb: Client,
    *,
    scope: str = "company",
    period: str = "all_time",
    department: str | None = None,
    manager_id: str | None = None,
    viewer_id: str | None = None,
    limit: int = 20,
) -> list[dict[str, Any]]:
    """
    Build opt-in leaderboard for company / department / team and weekly / monthly / all_time.
    Opted-out employees NEVER appear in any leaderboard.
    """
    ensure_sqlite_ledger_schema(sb)
    profiles = sb.table("gamification_profiles").select("*").execute().data or []
    emps = sb.table("employees").select("id, full_name, initials, department, manager_id").execute().data or []
    privs = sb.table("gamification_privacy").select("*").execute().data or []

    emp_map = {str(e["id"]): e for e in emps}
    priv_map = {str(p["employee_id"]): p for p in privs}

    # Period XP lookup
    period_xp: dict[str, int] = {}
    if period in {"weekly", "monthly"}:
        days = 7 if period == "weekly" else 30
        since = (datetime.now(timezone.utc) - timedelta(days=days)).isoformat()
        txs = sb.table("xp_ledger").select("employee_id, amount").gte("created_at", since).execute().data or []
        for t in txs:
            eid = str(t["employee_id"])
            period_xp[eid] = period_xp.get(eid, 0) + max(0, int(t.get("amount") or 0))

    # Viewer's team filter if scope == "team"
    viewer_mgr = manager_id
    if scope == "team" and not viewer_mgr and viewer_id and viewer_id in emp_map:
        viewer_mgr = emp_map[viewer_id].get("manager_id")

    candidates: list[dict[str, Any]] = []
    for prof in profiles:
        eid = str(prof["employee_id"])
        emp = emp_map.get(eid)
        if not emp:
            continue
        priv = priv_map.get(eid, {})
        if not bool(priv.get("leaderboard_opt_in", True)):
            continue
        if scope == "department" and department and emp.get("department") != department:
            continue
        if scope == "team" and viewer_mgr and emp.get("manager_id") != viewer_mgr and eid != viewer_mgr:
            continue

        xp_val = period_xp.get(eid, 0) if period in {"weekly", "monthly"} else int(prof.get("total_xp_earned") or 0)
        anon = bool(priv.get("anonymous_display", False)) and eid != viewer_id
        candidates.append({
            "employee_id": eid,
            "full_name": "Twin Explorer" if anon else (emp.get("full_name") or "Employee"),
            "initials": "TE" if anon else (emp.get("initials") or "EM"),
            "department": emp.get("department") or "General",
            "level": int(prof.get("level") or 1),
            "xp": xp_val,
            "streak_days": int(prof.get("streak_days") or 0),
            "is_current_user": eid == viewer_id,
            "anonymous": anon,
        })

    candidates.sort(key=lambda r: (-r["xp"], -r["level"]))
    out: list[dict[str, Any]] = []
    for idx, row in enumerate(candidates[:limit], start=1):
        badge = "🥇" if idx == 1 else "🥈" if idx == 2 else "🥉" if idx == 3 else "⭐"
        out.append({
            "rank": idx,
            "badge": badge,
            "trend": "stable",
            **row,
        })

    # Cache snapshot best-effort
    try:
        sb.table("leaderboard_snapshots").insert({
            "id": str(uuid.uuid4()),
            "scope": scope,
            "scope_key": department or viewer_mgr or "company",
            "period": period,
            "entries": json.dumps(out) if getattr(sb.db, "dialect", None) == "sqlite" else out,
            "computed_at": datetime.now(timezone.utc).isoformat(),
        }).execute()
    except Exception:
        pass
    return out
