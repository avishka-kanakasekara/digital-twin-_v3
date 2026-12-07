"""Privacy & role-based visibility enforcement for Employee Twin."""
from __future__ import annotations

import json
import uuid
from datetime import datetime, timezone
from typing import Any

from app.database import Client

PRIVACY_FIELDS = (
    "phone",
    "location",
    "biography",
    "education",
    "languages",
    "skills",
    "projects",
    "knowledge_sources",
    "career_goals",
    "learning_plans",
    "peer_recommendations",
    "analytics",
)

DEFAULT_PRIVACY: dict[str, str] = {
    "phone": "private",
    "location": "organization",
    "biography": "organization",
    "education": "manager",
    "languages": "organization",
    "skills": "organization",
    "projects": "manager",
    "knowledge_sources": "private",
    "career_goals": "manager",
    "learning_plans": "manager",
    "peer_recommendations": "organization",
    "analytics": "private",
}

VALID_VISIBILITY = {"private", "manager", "organization"}


def _ensure_sqlite_privacy_tables(sb: Client) -> None:
    if getattr(sb.db, "dialect", None) != "sqlite":
        return
    try:
        sb.db.execute(
            """CREATE TABLE IF NOT EXISTS privacy_settings (
                id TEXT PRIMARY KEY,
                employee_id TEXT UNIQUE NOT NULL,
                settings TEXT NOT NULL DEFAULT '{}',
                updated_at TEXT NOT NULL
            )"""
        )
        sb.db.execute(
            """CREATE TABLE IF NOT EXISTS deletion_requests (
                id TEXT PRIMARY KEY,
                employee_id TEXT NOT NULL,
                reason TEXT,
                status TEXT NOT NULL DEFAULT 'pending',
                created_at TEXT NOT NULL
            )"""
        )
    except Exception:
        pass


def get_privacy_settings(sb: Client, employee_id: str) -> dict[str, str]:
    _ensure_sqlite_privacy_tables(sb)
    merged = dict(DEFAULT_PRIVACY)
    try:
        rows = (
            sb.table("privacy_settings")
            .select("settings")
            .eq("employee_id", employee_id)
            .limit(1)
            .execute()
            .data
            or []
        )
        if rows:
            raw = rows[0].get("settings")
            if isinstance(raw, str):
                raw = json.loads(raw)
            if isinstance(raw, dict):
                for k, v in raw.items():
                    if k in merged and v in VALID_VISIBILITY:
                        merged[k] = v
    except Exception:
        pass
    return merged


def update_privacy_settings(
    sb: Client, employee_id: str, updates: dict[str, str]
) -> dict[str, str]:
    _ensure_sqlite_privacy_tables(sb)
    current = get_privacy_settings(sb, employee_id)
    for k, v in (updates or {}).items():
        if k in current and v in VALID_VISIBILITY:
            current[k] = v

    now = datetime.now(timezone.utc).isoformat()
    payload_settings: Any = (
        json.dumps(current) if getattr(sb.db, "dialect", None) == "sqlite" else current
    )
    existing = (
        sb.table("privacy_settings")
        .select("employee_id")
        .eq("employee_id", employee_id)
        .limit(1)
        .execute()
        .data
        or []
    )
    if existing:
        sb.table("privacy_settings").update(
            {"settings": payload_settings, "updated_at": now}
        ).eq("employee_id", employee_id).execute()
    else:
        sb.table("privacy_settings").insert(
            {"id": employee_id, "employee_id": employee_id, "settings": payload_settings, "updated_at": now}
        ).execute()
    return current


def can_view_field(field: str, settings: dict[str, str], viewer_role: str) -> bool:
    if viewer_role in ("self", "admin"):
        return True
    vis = settings.get(field, DEFAULT_PRIVACY.get(field, "private"))
    if viewer_role == "manager":
        return vis in ("manager", "organization")
    if viewer_role == "hr":
        # HR sees aggregates only; individual private/narrative fields are redacted
        return field in ("skills", "location") and vis == "organization"
    # colleague / peer
    return vis == "organization"


def filter_employee_profile(
    emp: dict[str, Any], settings: dict[str, str], viewer_role: str
) -> tuple[dict[str, Any], list[str]]:
    if viewer_role in ("self", "admin"):
        return dict(emp), []

    filtered = dict(emp)
    redacted: list[str] = []
    # Always hide password_hash
    filtered.pop("password_hash", None)

    for field in ("phone", "location", "biography", "education", "languages"):
        if not can_view_field(field, settings, viewer_role):
            filtered[field] = None
            redacted.append(field)

    if viewer_role == "hr":
        for sensitive in ("email", "phone", "biography", "education"):
            filtered[sensitive] = None
            if sensitive not in redacted:
                redacted.append(sensitive)

    return filtered, redacted


def export_employee_data(sb: Client, employee_id: str) -> dict[str, Any]:
    emp = (
        sb.table("employees").select("*").eq("id", employee_id).limit(1).execute().data
        or [{}]
    )[0]
    emp_safe = {k: v for k, v in emp.items() if k != "password_hash"}
    skills = sb.table("skills").select("*").eq("employee_id", employee_id).execute().data or []
    projects = sb.table("projects").select("*").eq("employee_id", employee_id).execute().data or []
    sources = (
        sb.table("knowledge_sources").select("*").eq("employee_id", employee_id).execute().data
        or []
    )
    recs = (
        sb.table("recognitions").select("*").eq("employee_id", employee_id).execute().data
        or []
    )
    privacy = get_privacy_settings(sb, employee_id)
    return {
        "exported_at": datetime.now(timezone.utc).isoformat(),
        "employee": emp_safe,
        "skills": skills,
        "projects": projects,
        "knowledge_sources": sources,
        "recognitions": recs,
        "privacy_settings": privacy,
    }


def request_data_deletion(sb: Client, employee_id: str, reason: str) -> dict[str, Any]:
    _ensure_sqlite_privacy_tables(sb)
    req_id = str(uuid.uuid4())
    row = {
        "id": req_id,
        "employee_id": employee_id,
        "reason": (reason or "").strip()[:500] or "User requested data deletion",
        "status": "pending",
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    sb.table("deletion_requests").insert(row).execute()
    return {"status": "pending", "request_id": req_id}

