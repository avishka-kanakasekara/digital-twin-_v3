"""Employee Twin unified bundle, skills history/endorsement/proposals,
privacy centre, export, deletion request, and grounded Ask My Twin chat."""
from __future__ import annotations

import json
import uuid
from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field

from app.config import settings
from app.database import get_db
from app.services import command_center, events, privacy_service, skills_service
from app.utils.auth import get_optional_employee

router = APIRouter(prefix="/api/employees", tags=["Employee Twin"])


def _resolve_role(
    viewer: dict | None,
    target_employee_id: str,
    requested_role: str | None = None,
) -> str:
    if viewer is None:
        if settings.AUTH_ENFORCE:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Not authenticated")
        return requested_role if requested_role in ("self", "manager", "hr", "colleague", "admin") else "self"

    if viewer["id"] == target_employee_id:
        # Allow owner to preview what manager/colleague sees
        if requested_role in ("manager", "colleague", "hr"):
            return requested_role
        return "self"

    access = str(viewer.get("access_role") or "employee").lower()
    if access == "admin":
        return requested_role if requested_role in ("self", "manager", "hr", "colleague", "admin") else "admin"
    if access == "hr":
        return "hr"
    if access in ("manager", "organization"):
        return "manager"
    return "colleague"


@router.get("/{employee_id}/twin")
def get_twin_bundle(
    employee_id: str,
    viewer_role: str | None = Query(default=None),
    viewer: dict | None = Depends(get_optional_employee),
):
    sb = get_db()
    role = _resolve_role(viewer, employee_id, viewer_role)
    bundle = command_center.build_twin_bundle(sb, employee_id, viewer_role=role)
    if bundle.get("ok") is False:
        raise HTTPException(status_code=404, detail=bundle.get("detail") or "Employee not found")
    return bundle


# ── Skills History, Endorsement & AI Proposal Review ──────────


@router.get("/{employee_id}/skills/history")
def get_skill_history(
    employee_id: str,
    skill_id: str | None = Query(default=None),
):
    sb = get_db()
    return skills_service.get_skill_history(sb, employee_id, skill_id=skill_id)


class EndorseSkillRequest(BaseModel):
    note: str | None = None


@router.post("/{employee_id}/skills/{skill_id}/endorse")
def endorse_employee_skill(
    employee_id: str,
    skill_id: str,
    body: EndorseSkillRequest,
    viewer: dict | None = Depends(get_optional_employee),
):
    sb = get_db()
    actor_id = viewer["id"] if viewer else employee_id
    actor_name = viewer.get("full_name") if viewer else "Peer"
    updated = skills_service.endorse_skill(
        sb,
        employee_id,
        skill_id,
        actor_id=actor_id,
        actor_name=actor_name,
        note=body.note,
    )
    if not updated:
        raise HTTPException(status_code=404, detail="Skill not found")
    return updated


class ApproveProposalRequest(BaseModel):
    proficiency: int | None = Field(default=None, ge=1, le=10)


@router.post("/{employee_id}/skills/proposals/{proposal_id}/approve")
def approve_skill_proposal(
    employee_id: str,
    proposal_id: str,
    body: ApproveProposalRequest | None = None,
    viewer: dict | None = Depends(get_optional_employee),
):
    sb = get_db()
    # Look up either pending skill row or knowledge change event
    skill_rows = (
        sb.table("skills")
        .select("*")
        .eq("id", proposal_id)
        .eq("employee_id", employee_id)
        .limit(1)
        .execute()
        .data
        or []
    )
    if skill_rows:
        row = skill_rows[0]
        prof = body.proficiency if (body and body.proficiency is not None) else row.get("proficiency")
        updated = skills_service.update_skill_by_id(
            sb,
            employee_id,
            proposal_id,
            {"proficiency": prof, "verified": True, "source": row.get("source") or "document"},
            source=str(row.get("source") or "document"),
            evidence_id=row.get("evidence_id") or row.get("source_id"),
            actor_id=viewer["id"] if viewer else employee_id,
            actor_name=viewer.get("full_name") if viewer else None,
            note="Employee approved AI-proposed skill",
        )
        return {"status": "approved", "skill": updated}

    # Fallback: knowledge_change_events proposal
    ev_rows = (
        sb.table("knowledge_change_events")
        .select("*")
        .eq("id", proposal_id)
        .eq("employee_id", employee_id)
        .limit(1)
        .execute()
        .data
        or []
    )
    if not ev_rows:
        raise HTTPException(status_code=404, detail="Proposal not found")
    ev = ev_rows[0]
    new_val = ev.get("new_value")
    if isinstance(new_val, str):
        try:
            new_val = json.loads(new_val)
        except Exception:
            new_val = {}
    new_val = new_val if isinstance(new_val, dict) else {}
    skill_name = new_val.get("name") or ev.get("entity_name") or ""
    prof = (body.proficiency if (body and body.proficiency is not None) else new_val.get("proficiency") or 5)
    skill = skills_service.upsert_skill(
        sb,
        employee_id,
        skill_name,
        category=new_val.get("category") or "Technical",
        proficiency=prof,
        source="document",
        evidence_id=ev.get("source_id"),
        actor_id=viewer["id"] if viewer else employee_id,
        verified=True,
        note="Approved from knowledge proposal",
    )
    try:
        sb.table("knowledge_change_events").update({"applied": True}).eq("id", proposal_id).execute()
    except Exception:
        pass
    return {"status": "approved", "skill": skill}


@router.post("/{employee_id}/skills/proposals/{proposal_id}/reject")
def reject_skill_proposal(
    employee_id: str,
    proposal_id: str,
    viewer: dict | None = Depends(get_optional_employee),
):
    sb = get_db()
    deleted = skills_service.delete_skill_by_id(
        sb,
        employee_id,
        proposal_id,
        actor_id=viewer["id"] if viewer else employee_id,
        note="Rejected AI-proposed skill",
    )
    if deleted:
        return {"status": "rejected"}
    try:
        sb.table("knowledge_change_events").update({"applied": False}).eq("id", proposal_id).eq("employee_id", employee_id).execute()
    except Exception:
        pass
    return {"status": "rejected"}


# ── Privacy Centre, Export & Deletion ─────────────────────────


@router.get("/{employee_id}/privacy")
def get_privacy(employee_id: str):
    sb = get_db()
    return {
        "employee_id": employee_id,
        "settings": privacy_service.get_privacy_settings(sb, employee_id),
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }


class PrivacyUpdateRequest(BaseModel):
    settings: dict[str, str]


@router.put("/{employee_id}/privacy")
def put_privacy(
    employee_id: str,
    body: PrivacyUpdateRequest,
    viewer: dict | None = Depends(get_optional_employee),
):
    if viewer and viewer["id"] != employee_id and str(viewer.get("access_role") or "").lower() != "admin":
        raise HTTPException(status_code=403, detail="Only the twin owner can change privacy settings")
    sb = get_db()
    updated = privacy_service.update_privacy_settings(sb, employee_id, body.settings)
    command_center.invalidate_command_center_cache(employee_id)
    return {
        "employee_id": employee_id,
        "settings": updated,
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }


@router.get("/{employee_id}/export")
def export_twin_data(
    employee_id: str,
    viewer: dict | None = Depends(get_optional_employee),
):
    if viewer and viewer["id"] != employee_id and str(viewer.get("access_role") or "").lower() != "admin":
        raise HTTPException(status_code=403, detail="Forbidden")
    sb = get_db()
    return privacy_service.export_employee_data(sb, employee_id)


class DeleteDataRequest(BaseModel):
    reason: str | None = None


@router.post("/{employee_id}/delete-request")
def post_delete_request(
    employee_id: str,
    body: DeleteDataRequest,
    viewer: dict | None = Depends(get_optional_employee),
):
    if viewer and viewer["id"] != employee_id and str(viewer.get("access_role") or "").lower() != "admin":
        raise HTTPException(status_code=403, detail="Forbidden")
    sb = get_db()
    return privacy_service.request_data_deletion(sb, employee_id, body.reason or "")


# ── Grounded Ask My Twin Chat ─────────────────────────────────


class TwinChatRequest(BaseModel):
    message: str
    conversation_history: list[dict[str, str]] = []
    mode: str = "self"  # 'self' | 'colleague'


def _ensure_sqlite_questions_log(sb) -> None:
    if getattr(sb.db, "dialect", None) != "sqlite":
        return
    try:
        sb.db.execute(
            """CREATE TABLE IF NOT EXISTS twin_questions_log (
                id TEXT PRIMARY KEY,
                employee_id TEXT NOT NULL,
                viewer_id TEXT,
                mode TEXT NOT NULL DEFAULT 'self',
                question TEXT NOT NULL,
                answer TEXT NOT NULL,
                citations TEXT NOT NULL DEFAULT '[]',
                redacted_fields TEXT NOT NULL DEFAULT '[]',
                created_at TEXT NOT NULL
            )"""
        )
    except Exception:
        pass


@router.post("/{employee_id}/twin-chat")
def ask_my_twin(
    employee_id: str,
    body: TwinChatRequest,
    viewer: dict | None = Depends(get_optional_employee),
):
    sb = get_db()
    mode = "colleague" if body.mode == "colleague" else "self"
    viewer_role = "colleague" if mode == "colleague" else _resolve_role(viewer, employee_id)
    settings_map = privacy_service.get_privacy_settings(sb, employee_id)
    bundle = command_center.build_twin_bundle(sb, employee_id, viewer_role=viewer_role)
    if bundle.get("ok") is False:
        raise HTTPException(status_code=404, detail="Employee not found")

    emp = bundle["profile"]["data"] or {}
    _, redacted_fields = privacy_service.filter_employee_profile(emp, settings_map, viewer_role)
    for field in ("skills", "projects", "knowledge_sources", "career_goals", "learning_plans", "analytics"):
        if not privacy_service.can_view_field(field, settings_map, viewer_role):
            redacted_fields.append(field)

    q_lower = (body.message or "").lower()
    # Refuse exposing private fields explicitly requested in colleague mode
    private_asks = [f for f in redacted_fields if f.replace("_", " ") in q_lower or f in q_lower]

    citations: list[dict[str, Any]] = []
    sources_used: list[str] = []

    skills = skills_service.list_skills(sb, employee_id) if privacy_service.can_view_field("skills", settings_map, viewer_role) else []
    projects = (
        sb.table("projects").select("*").eq("employee_id", employee_id).execute().data or []
        if privacy_service.can_view_field("projects", settings_map, viewer_role)
        else []
    )
    docs = (
        sb.table("knowledge_sources").select("*").eq("employee_id", employee_id).execute().data or []
        if privacy_service.can_view_field("knowledge_sources", settings_map, viewer_role)
        else []
    )

    if skills:
        sources_used.append("Skills")
        for s in sorted(skills, key=lambda x: x["proficiency"], reverse=True)[:4]:
            citations.append({
                "type": "skill",
                "id": s.get("id"),
                "label": s.get("name"),
                "detail": f"{s.get('proficiency')}/10 ({'verified' if s.get('verified') else 'unverified'})",
            })
    if projects:
        sources_used.append("Projects")
        for p in projects[:3]:
            citations.append({
                "type": "project",
                "id": p.get("id"),
                "label": p.get("name"),
                "detail": f"{p.get('status') or 'Active'} · {p.get('progress') or 0}%",
            })
    if docs:
        sources_used.append("Documents")
        for d in docs[:3]:
            citations.append({
                "type": "document",
                "id": d.get("id"),
                "label": d.get("name") or d.get("filename") or "Document",
                "detail": d.get("source_type") or d.get("type") or "source",
            })

    if private_asks and mode == "colleague":
        answer = (
            f"I cannot share {', '.join(private_asks)} because those fields are marked private by "
            f"{emp.get('full_name') or 'this employee'}. I can answer questions about public skills, "
            f"role, and shared work instead."
        )
    else:
        # Build grounded response (try Gemini with fast fallback to deterministic grounded summary)
        skill_line = ", ".join(f"{s['name']} ({s['proficiency']}/10)" for s in skills[:6]) or "no public skills listed"
        proj_line = ", ".join(f"{p.get('name')} ({p.get('status')})" for p in projects[:4]) or "no shared projects"
        doc_line = ", ".join((d.get("name") or d.get("filename") or "document") for d in docs[:3]) or "no shared documents"
        career = bundle["career"]["data"] or {}
        career_line = (
            f"Targeting {career.get('target_role')} ({career.get('readiness_score')}% readiness)."
            if career.get("has_goal")
            else "No active career goal set."
        )

        answer = ""
        try:
            from app.services.gemini_safe import ask_gemini_timed

            prompt = (
                f"You are answering as {emp.get('full_name')}'s Digital Twin in {mode} mode.\n"
                f"ONLY use these facts. Never invent data or reveal private fields ({', '.join(redacted_fields) or 'none'}).\n"
                f"Role: {emp.get('role')} in {emp.get('department')}.\n"
                f"Skills (1-10): {skill_line}.\n"
                f"Projects: {proj_line}.\n"
                f"Documents: {doc_line}.\n"
                f"Career: {career_line}\n"
                f"Question: {body.message}\n"
                f"Answer concisely and cite specific skills, projects, or documents."
            )
            answer = (ask_gemini_timed(prompt, timeout=6, fallback="") or "").strip()
        except Exception:
            answer = ""

        if not answer:
            answer = (
                f"Based on {emp.get('full_name') or 'this'} twin ({emp.get('role') or 'Employee'} · "
                f"{emp.get('department') or 'Org'}): top skills are {skill_line}; "
                f"projects include {proj_line}; documents: {doc_line}. {career_line}"
            )

    _ensure_sqlite_questions_log(sb)
    try:
        log_row: dict[str, Any] = {
            "id": str(uuid.uuid4()),
            "employee_id": employee_id,
            "viewer_id": viewer["id"] if viewer else None,
            "mode": mode,
            "question": body.message[:1000],
            "answer": answer[:4000],
            "citations": json.dumps(citations) if getattr(sb.db, "dialect", None) == "sqlite" else citations,
            "redacted_fields": json.dumps(redacted_fields) if getattr(sb.db, "dialect", None) == "sqlite" else redacted_fields,
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        sb.table("twin_questions_log").insert(log_row).execute()
    except Exception:
        pass

    return {
        "response": answer,
        "citations": citations,
        "sources_used": sources_used,
        "redacted_fields": sorted(set(redacted_fields)),
        "mode": mode,
    }

