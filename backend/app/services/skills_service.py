"""Single-writer Skills Service — 1–10 scale, provenance, history & events."""
from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Any

from app.database import Client
from app.services import events

ALLOWED_SOURCES = (
    "document",
    "assessment",
    "manager",
    "milestone_evidence",
    "challenge",
    "peer",
    "manual",
)


def normalize_proficiency(value: int | float | str | None, default: int = 5) -> int:
    """Normalize any legacy 0-100 or 1-10 proficiency to canonical 1-10 integer scale."""
    if value is None:
        return default
    if isinstance(value, str):
        mapping = {
            "beginner": 3,
            "basic": 3,
            "intermediate": 6,
            "advanced": 8,
            "expert": 9,
            "master": 10,
        }
        low = value.strip().lower()
        if low in mapping:
            return mapping[low]
        try:
            num = float(low.rstrip("%"))
        except ValueError:
            return default
    else:
        num = float(value)

    if num <= 0:
        return 1
    if num > 10:
        # Legacy 0-100 scale -> 1-10
        return max(1, min(10, round(num / 10)))
    return max(1, min(10, int(round(num))))


def normalize_source(source: str | None) -> str:
    low = (source or "manual").strip().lower()
    if low in ALLOWED_SOURCES:
        return low
    aliases = {
        "ai": "document",
        "ai_extracted": "document",
        "cv": "document",
        "knowledge": "document",
        "learning": "assessment",
        "sfa": "assessment",
        "endorsement": "peer",
        "milestone": "milestone_evidence",
    }
    return aliases.get(low, "manual")


def _ensure_sqlite_skill_tables(sb: Client) -> None:
    if getattr(sb.db, "dialect", None) != "sqlite":
        return
    try:
        sb.db.execute(
            """CREATE TABLE IF NOT EXISTS skill_history (
                id TEXT PRIMARY KEY,
                skill_id TEXT,
                employee_id TEXT NOT NULL,
                skill_name TEXT NOT NULL,
                previous_proficiency INTEGER,
                new_proficiency INTEGER NOT NULL,
                source TEXT NOT NULL DEFAULT 'manual',
                evidence_id TEXT,
                actor_id TEXT,
                actor_name TEXT,
                note TEXT,
                created_at TEXT NOT NULL
            )"""
        )
        cols = sb.db.execute("PRAGMA table_info(skills)") or []
        names = {c.get("name") for c in cols}
        if "evidence_id" not in names:
            sb.db.execute("ALTER TABLE skills ADD COLUMN evidence_id TEXT")
        if "last_validated_at" not in names:
            sb.db.execute("ALTER TABLE skills ADD COLUMN last_validated_at TEXT")
        if "manager_validated" not in names:
            sb.db.execute("ALTER TABLE skills ADD COLUMN manager_validated INTEGER DEFAULT 0")
    except Exception:
        pass


def _record_history(
    sb: Client,
    *,
    skill_id: str | None,
    employee_id: str,
    skill_name: str,
    previous_proficiency: int | None,
    new_proficiency: int,
    source: str,
    evidence_id: str | None,
    actor_id: str | None,
    actor_name: str | None,
    note: str | None,
) -> None:
    _ensure_sqlite_skill_tables(sb)
    try:
        sb.table("skill_history").insert(
            {
                "id": str(uuid.uuid4()),
                "skill_id": skill_id,
                "employee_id": employee_id,
                "skill_name": skill_name,
                "previous_proficiency": previous_proficiency,
                "new_proficiency": new_proficiency,
                "source": source,
                "evidence_id": evidence_id,
                "actor_id": actor_id or employee_id,
                "actor_name": actor_name,
                "note": note,
                "created_at": datetime.now(timezone.utc).isoformat(),
            }
        ).execute()
    except Exception as exc:
        print(f"[skills_service] history insert skipped: {exc}")


def list_skills(sb: Client, employee_id: str) -> list[dict[str, Any]]:
    rows = sb.table("skills").select("*").eq("employee_id", employee_id).execute().data or []
    out = []
    for r in rows:
        item = dict(r)
        item["proficiency"] = normalize_proficiency(r.get("proficiency"))
        if item.get("target_level") is not None:
            item["target_level"] = normalize_proficiency(r.get("target_level"))
        out.append(item)
    return out


def upsert_skill(
    sb: Client,
    employee_id: str,
    name: str,
    *,
    category: str = "Technical",
    proficiency: int | float | str = 5,
    source: str = "manual",
    evidence_id: str | None = None,
    actor_id: str | None = None,
    actor_name: str | None = None,
    verified: bool | None = None,
    confidence: int | None = None,
    target_level: int | None = None,
    note: str | None = None,
) -> dict[str, Any]:
    """Single writer for creating or updating a skill on 1-10 scale."""
    _ensure_sqlite_skill_tables(sb)
    clean_name = " ".join((name or "").split())
    if not clean_name:
        raise ValueError("Skill name is required")

    norm_source = normalize_source(source)
    norm_prof = normalize_proficiency(proficiency)
    now = datetime.now(timezone.utc).isoformat()

    # AI-extracted skills require confirmation or evidence before counting as verified
    if verified is None:
        is_verified = norm_source != "document" or bool(evidence_id)
    else:
        is_verified = bool(verified)

    existing_rows = (
        sb.table("skills")
        .select("*")
        .eq("employee_id", employee_id)
        .execute()
        .data
        or []
    )
    existing = next(
        (r for r in existing_rows if str(r.get("name") or "").strip().lower() == clean_name.lower()),
        None,
    )

    if existing:
        prev_prof = normalize_proficiency(existing.get("proficiency"))
        update_payload: dict[str, Any] = {
            "proficiency": norm_prof,
            "source": norm_source,
            "verified": is_verified,
            "last_updated": now,
        }
        if category:
            update_payload["category"] = category
        if evidence_id:
            update_payload["evidence_id"] = evidence_id
        if confidence is not None:
            update_payload["ai_confidence"] = confidence
        if target_level is not None:
            update_payload["target_level"] = normalize_proficiency(target_level)
        if is_verified:
            update_payload["last_validated_at"] = now
        if norm_source == "manager":
            update_payload["manager_validated"] = True
        if norm_prof > prev_prof:
            update_payload["trend"] = "up"
        elif norm_prof < prev_prof:
            update_payload["trend"] = "down"

        try:
            sb.table("skills").update(update_payload).eq("id", existing["id"]).execute()
        except Exception:
            for optional_col in ("evidence_id", "last_validated_at", "manager_validated"):
                update_payload.pop(optional_col, None)
            sb.table("skills").update(update_payload).eq("id", existing["id"]).execute()

        updated = {**existing, **update_payload, "proficiency": norm_prof}
        _record_history(
            sb,
            skill_id=existing["id"],
            employee_id=employee_id,
            skill_name=clean_name,
            previous_proficiency=prev_prof,
            new_proficiency=norm_prof,
            source=norm_source,
            evidence_id=evidence_id,
            actor_id=actor_id,
            actor_name=actor_name,
            note=note,
        )
        events.publish(
            sb,
            "skill.updated",
            employee_id,
            {"skill_id": existing["id"], "skill_name": clean_name, "proficiency": norm_prof, "source": norm_source, "title": f"Updated {clean_name} to {norm_prof}/10", "module": "skills"},
            actor_id=actor_id,
        )
        return updated

    skill_id = str(uuid.uuid4())
    insert_row: dict[str, Any] = {
        "id": skill_id,
        "employee_id": employee_id,
        "name": clean_name,
        "category": category or "Technical",
        "proficiency": norm_prof,
        "target_level": normalize_proficiency(target_level) if target_level is not None else min(10, norm_prof + 2),
        "trend": "stable",
        "ai_confidence": confidence if confidence is not None else (85 if is_verified else 70),
        "verified": is_verified,
        "source": norm_source,
        "last_updated": now,
        "evidence_id": evidence_id,
        "last_validated_at": now if is_verified else None,
        "manager_validated": norm_source == "manager",
    }
    try:
        sb.table("skills").insert(insert_row).execute()
    except Exception:
        for optional_col in ("evidence_id", "last_validated_at", "manager_validated"):
            insert_row.pop(optional_col, None)
        sb.table("skills").insert(insert_row).execute()

    _record_history(
        sb,
        skill_id=skill_id,
        employee_id=employee_id,
        skill_name=clean_name,
        previous_proficiency=None,
        new_proficiency=norm_prof,
        source=norm_source,
        evidence_id=evidence_id,
        actor_id=actor_id,
        actor_name=actor_name,
        note=note or "Added skill",
    )
    events.publish(
        sb,
        "skill.updated",
        employee_id,
        {"skill_id": skill_id, "skill_name": clean_name, "proficiency": norm_prof, "source": norm_source, "title": f"Added {clean_name} ({norm_prof}/10)", "module": "skills"},
        actor_id=actor_id,
    )
    return insert_row


def update_skill_by_id(
    sb: Client,
    employee_id: str,
    skill_id: str,
    updates: dict[str, Any],
    *,
    source: str = "manual",
    evidence_id: str | None = None,
    actor_id: str | None = None,
    actor_name: str | None = None,
    note: str | None = None,
) -> dict[str, Any] | None:
    rows = (
        sb.table("skills")
        .select("*")
        .eq("id", skill_id)
        .eq("employee_id", employee_id)
        .limit(1)
        .execute()
        .data
        or []
    )
    if not rows:
        return None
    existing = rows[0]
    prev_prof = normalize_proficiency(existing.get("proficiency"))
    new_prof = normalize_proficiency(updates["proficiency"]) if "proficiency" in updates else prev_prof
    norm_source = normalize_source(updates.get("source") or source)
    now = datetime.now(timezone.utc).isoformat()

    payload: dict[str, Any] = {"last_updated": now, "proficiency": new_prof, "source": norm_source}
    for field in ("name", "category", "sub_category", "years_experience", "trend"):
        if field in updates and updates[field] is not None:
            payload[field] = updates[field]
    if "target_level" in updates and updates["target_level"] is not None:
        payload["target_level"] = normalize_proficiency(updates["target_level"])
    if "verified" in updates:
        payload["verified"] = bool(updates["verified"])
        if payload["verified"]:
            payload["last_validated_at"] = now
    if evidence_id:
        payload["evidence_id"] = evidence_id
    if norm_source == "manager":
        payload["manager_validated"] = True
        payload["verified"] = True
        payload["last_validated_at"] = now

    try:
        sb.table("skills").update(payload).eq("id", skill_id).eq("employee_id", employee_id).execute()
    except Exception:
        for optional_col in ("evidence_id", "last_validated_at", "manager_validated"):
            payload.pop(optional_col, None)
        sb.table("skills").update(payload).eq("id", skill_id).eq("employee_id", employee_id).execute()

    _record_history(
        sb,
        skill_id=skill_id,
        employee_id=employee_id,
        skill_name=payload.get("name") or existing.get("name") or "",
        previous_proficiency=prev_prof,
        new_proficiency=new_prof,
        source=norm_source,
        evidence_id=evidence_id,
        actor_id=actor_id,
        actor_name=actor_name,
        note=note,
    )
    events.publish(
        sb,
        "skill.updated",
        employee_id,
        {"skill_id": skill_id, "skill_name": existing.get("name"), "proficiency": new_prof, "source": norm_source, "title": f"Updated {existing.get('name')} to {new_prof}/10", "module": "skills"},
        actor_id=actor_id,
    )
    return {**existing, **payload}


def delete_skill_by_id(
    sb: Client,
    employee_id: str,
    skill_id: str,
    *,
    actor_id: str | None = None,
    note: str | None = None,
) -> bool:
    rows = (
        sb.table("skills")
        .select("*")
        .eq("id", skill_id)
        .eq("employee_id", employee_id)
        .limit(1)
        .execute()
        .data
        or []
    )
    if not rows:
        return False
    existing = rows[0]
    prev_prof = normalize_proficiency(existing.get("proficiency"))
    sb.table("skills").delete().eq("id", skill_id).eq("employee_id", employee_id).execute()
    _record_history(
        sb,
        skill_id=skill_id,
        employee_id=employee_id,
        skill_name=existing.get("name") or "",
        previous_proficiency=prev_prof,
        new_proficiency=0,
        source="manual",
        evidence_id=None,
        actor_id=actor_id,
        actor_name=None,
        note=note or "Skill deleted",
    )
    events.publish(
        sb,
        "skill.updated",
        employee_id,
        {"skill_id": skill_id, "skill_name": existing.get("name"), "deleted": True, "title": f"Removed {existing.get('name')}", "module": "skills"},
        actor_id=actor_id,
    )
    return True


def endorse_skill(
    sb: Client,
    employee_id: str,
    skill_id: str,
    *,
    actor_id: str,
    actor_name: str | None = None,
    note: str | None = None,
) -> dict[str, Any] | None:
    rows = (
        sb.table("skills")
        .select("*")
        .eq("id", skill_id)
        .eq("employee_id", employee_id)
        .limit(1)
        .execute()
        .data
        or []
    )
    if not rows:
        return None
    existing = rows[0]
    prof = normalize_proficiency(existing.get("proficiency"))
    now = datetime.now(timezone.utc).isoformat()
    endorsements = int(existing.get("endorsements") or 0) + 1
    payload = {
        "verified": True,
        "last_validated_at": now,
        "last_updated": now,
    }
    if "endorsements" in existing:
        payload["endorsements"] = endorsements
    try:
        sb.table("skills").update(payload).eq("id", skill_id).execute()
    except Exception:
        payload.pop("last_validated_at", None)
        sb.table("skills").update(payload).eq("id", skill_id).execute()

    _record_history(
        sb,
        skill_id=skill_id,
        employee_id=employee_id,
        skill_name=existing.get("name") or "",
        previous_proficiency=prof,
        new_proficiency=prof,
        source="peer",
        evidence_id=f"endorsement:{actor_id}:{now}",
        actor_id=actor_id,
        actor_name=actor_name,
        note=note or "Peer endorsement",
    )
    events.publish(
        sb,
        "skill.updated",
        employee_id,
        {"skill_id": skill_id, "skill_name": existing.get("name"), "source": "peer", "title": f"Peer endorsed {existing.get('name')}", "module": "peers"},
        actor_id=actor_id,
    )
    return {**existing, **payload, "proficiency": prof}


def get_skill_history(sb: Client, employee_id: str, skill_id: str | None = None) -> list[dict[str, Any]]:
    _ensure_sqlite_skill_tables(sb)
    try:
        q = sb.table("skill_history").select("*").eq("employee_id", employee_id)
        if skill_id:
            q = q.eq("skill_id", skill_id)
        return q.order("created_at", desc=True).limit(100).execute().data or []
    except Exception:
        return []

