"""Internal roles, stretch projects & marketplace opportunities matching."""
from __future__ import annotations

import json
import uuid
from datetime import datetime, timezone
from typing import Any

from app.database import Client
from app.services.career.roles import _match_requirement_level


def _ensure_sqlite_opportunity_table(sb: Client) -> None:
    if getattr(sb.db, "dialect", None) != "sqlite":
        return
    try:
        sb.db.execute(
            """CREATE TABLE IF NOT EXISTS opportunity_matches (
                id TEXT PRIMARY KEY,
                employee_id TEXT NOT NULL,
                opportunity_type TEXT NOT NULL,
                reference_id TEXT NOT NULL,
                title TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'interested',
                created_at TEXT NOT NULL
            )"""
        )
    except Exception:
        pass


def _build_internal_role_matches(
    employee_id: str,
    target_role: str,
    skills: list[dict[str, Any]],
    roles: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    del employee_id, target_role
    matches: list[dict[str, Any]] = []
    for role in roles:
        raw = role.get("required_skills") or []
        if isinstance(raw, str):
            try:
                raw = json.loads(raw)
            except Exception:
                raw = []
        if not raw:
            continue
        total_required = 0
        total_have = 0
        missing: list[str] = []
        matched: list[str] = []
        for req in raw:
            level = int(req.get("level") or req.get("target_level") or 7)
            total_required += level
            current, matched_name = _match_requirement_level(
                str(req.get("skill") or req.get("name") or ""), skills
            )
            total_have += min(level, current)
            if current < level:
                missing.append(f"{req.get('skill') or req.get('name')} ({current}/{level})")
            else:
                matched.append(str(matched_name or req.get("skill") or req.get("name")))
        fit = round((total_have / max(total_required, 1)) * 100)
        summary = (
            "Eligible now"
            if not missing
            else f"Missing {len(missing)} requirement{'s' if len(missing) != 1 else ''}"
        )
        matches.append({
            "role_id": role["role_id"],
            "title": role["title"],
            "department": role.get("department"),
            "is_open": bool(role.get("is_open", True)),
            "overall_fit_pct": fit,
            "missing_requirements": missing,
            "matched_skills": matched,
            "eligibility_summary": summary,
        })
    matches.sort(key=lambda x: (-x["overall_fit_pct"], len(x["missing_requirements"]), x["title"]))
    return matches[:6]


def express_interest(
    sb: Client,
    employee_id: str,
    opportunity_type: str,
    reference_id: str,
    title: str,
) -> dict[str, Any]:
    _ensure_sqlite_opportunity_table(sb)
    existing = (
        sb.table("opportunity_matches")
        .select("*")
        .eq("employee_id", employee_id)
        .eq("reference_id", reference_id)
        .limit(1)
        .execute()
        .data
        or []
    )
    if existing:
        return existing[0]
    row = {
        "id": str(uuid.uuid4()),
        "employee_id": employee_id,
        "opportunity_type": opportunity_type,
        "reference_id": reference_id,
        "title": title,
        "status": "interested",
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    sb.table("opportunity_matches").insert(row).execute()
    return row


def list_expressed_interests(sb: Client, employee_id: str) -> dict[str, str]:
    _ensure_sqlite_opportunity_table(sb)
    try:
        rows = (
            sb.table("opportunity_matches")
            .select("reference_id, status")
            .eq("employee_id", employee_id)
            .execute()
            .data
            or []
        )
        return {str(r["reference_id"]): str(r.get("status") or "interested") for r in rows}
    except Exception:
        return {}
