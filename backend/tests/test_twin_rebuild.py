from __future__ import annotations

import uuid
from datetime import datetime, timezone

import pytest
from fastapi.testclient import TestClient

from app.db.client import get_db
from app.main import app
from app.services import command_center, events, gamification_engine, privacy_service, skills_service
from app.services import learning_recommendation as lr


@pytest.fixture()
def client():
    with TestClient(app) as c:
        yield c


def _seed_employee(db, *, access_role: str = "employee") -> str:
    emp_id = str(uuid.uuid4())
    db.table("employees").insert({
        "id": emp_id,
        "employee_code": f"EMP-{uuid.uuid4().hex[:6].upper()}",
        "full_name": "Nadia Perera",
        "initials": "NP",
        "email": f"nadia.{uuid.uuid4().hex[:6]}@company.com",
        "department": "Engineering",
        "role": "Platform Engineer",
        "team": "Core Infra",
        "location": "Colombo",
        "phone": "+94-77-555-0199",
        "headline": "Cloud & Distributed Systems",
        "biography": "Builds resilient backend services.",
        "employment_status": "Active",
    }).execute()
    return emp_id


def test_skills_service_scale_history_and_endorsement():
    db = get_db()
    emp_id = _seed_employee(db)

    # 0-100 legacy input normalizes to 1-10; document source defaults to unverified
    doc_skill = skills_service.upsert_skill(
        db,
        emp_id,
        "Kubernetes",
        proficiency=80,
        source="document",
        evidence_id="doc-1",
    )
    assert doc_skill["proficiency"] == 8
    assert doc_skill["verified"] is False

    # Update via assessment -> verified True, history recorded
    updated = skills_service.upsert_skill(
        db,
        emp_id,
        "Kubernetes",
        proficiency=9,
        source="assessment",
        evidence_id="assess-1",
        note="Passed K8s assessment",
    )
    assert updated["proficiency"] == 9
    assert updated["verified"] is True

    # Endorse attaches peer evidence and logs history
    endorsed = skills_service.endorse_skill(
        db,
        emp_id,
        doc_skill["id"],
        actor_id=emp_id,
        actor_name="Peer Reviewer",
        note="Great cluster work",
    )
    assert endorsed is not None
    assert endorsed["verified"] is True

    history = skills_service.get_skill_history(db, emp_id)
    assert len(history) >= 3
    sources = [h["source"] for h in history]
    assert "document" in sources
    assert "assessment" in sources
    assert "peer" in sources


def test_events_and_award_xp_idempotency():
    db = get_db()
    emp_id = _seed_employee(db)
    gamification_engine.ensure_profile(db, emp_id)

    # Same idempotency_key must never pay twice
    gamification_engine.award_xp(
        db, emp_id, 50, "Test award", category="learning", idempotency_key="item:123"
    )
    p2 = gamification_engine.award_xp(
        db, emp_id, 50, "Test award", category="learning", idempotency_key="item:123"
    )
    assert p2["xp"] == 50

    # Event bus project.completed pays +80 XP once only
    events.publish(
        db,
        "project.completed",
        emp_id,
        {"source_id": "proj-99", "title": "Twin Migration", "module": "projects"},
        idempotency_key="project:proj-99",
    )
    events.publish(
        db,
        "project.completed",
        emp_id,
        {"source_id": "proj-99", "title": "Twin Migration", "module": "projects"},
        idempotency_key="project:proj-99",
    )
    prof = gamification_engine.ensure_profile(db, emp_id)
    assert prof["xp"] == 130  # 50 + 80 once


def test_twin_health_formula_and_breakdown():
    db = get_db()
    emp_id = _seed_employee(db)
    emp = db.table("employees").select("*").eq("id", emp_id).limit(1).execute().data[0]

    # Add 1 verified skill and 1 unverified document skill
    skills_service.upsert_skill(db, emp_id, "Python", proficiency=8, source="assessment", verified=True)
    skills_service.upsert_skill(db, emp_id, "Terraform", proficiency=6, source="document", verified=False)

    health = command_center.compute_twin_health(db, emp, emp_id)
    assert 0 <= health["score"] <= 100
    assert 0 <= health["coverage_score"] <= 40
    assert health["evidence_quality_score"] == 15.0  # 1/2 verified * 30
    assert health["freshness_score"] == 30.0  # both validated today -> 1.0 * 30
    assert health["verified_skills_count"] == 1
    assert health["total_skills_count"] == 2
    assert any("pending" in tip.lower() or "verify" in tip.lower() for tip in health["what_to_add_next"])


def test_twin_bundle_partial_failure_envelope(client, monkeypatch):
    db = get_db()
    emp_id = _seed_employee(db)

    def broken_learning(_sb, _emp_id):
        raise RuntimeError("lr_plans timeout")

    monkeypatch.setattr(command_center, "_learning_block_data", broken_learning)
    command_center.invalidate_command_center_cache(emp_id)

    res = client.get(f"/api/employees/{emp_id}/twin")
    assert res.status_code == 200
    body = res.json()
    assert body["profile"]["status"] == "ok"
    assert body["learning"]["status"] == "error"
    assert body["learning"]["data"] is None
    assert "lr_plans timeout" in body["learning"]["error"]
    assert body["data_quality"]["is_partial"] is True
    assert "learning" in body["data_quality"]["degraded_blocks"]


def test_privacy_filtering_and_grounded_twin_chat(client):
    db = get_db()
    emp_id = _seed_employee(db)
    skills_service.upsert_skill(db, emp_id, "FastAPI", proficiency=9, source="assessment", verified=True)

    privacy_service.update_privacy_settings(db, emp_id, {
        "phone": "private",
        "career_goals": "private",
        "skills": "organization",
    })

    # Manager view hides phone & career_goals, keeps skills
    mgr = client.get(f"/api/employees/{emp_id}/twin?viewer_role=manager")
    assert mgr.status_code == 200
    mgr_data = mgr.json()
    assert mgr_data["profile"]["data"]["phone"] is None
    assert mgr_data["career"]["data"] is None
    assert mgr_data["skills_summary"]["data"]["total"] >= 1

    # Self view sees phone
    self_res = client.get(f"/api/employees/{emp_id}/twin?viewer_role=self")
    assert self_res.status_code == 200
    assert self_res.json()["profile"]["data"]["phone"] == "+94-77-555-0199"

    # Colleague Ask My Twin refuses private phone field & returns citations
    chat = client.post(
        f"/api/employees/{emp_id}/twin-chat",
        json={"message": "What is their phone number?", "conversation_history": [], "mode": "colleague"},
    )
    assert chat.status_code == 200
    chat_body = chat.json()
    assert "+94-77-555-0199" not in chat_body["response"]
    assert "phone" in chat_body["redacted_fields"]
    assert any(c["label"] == "FastAPI" for c in chat_body["citations"])


def test_command_center_learning_block_reads_lr_tables():
    db = get_db()
    emp_id = _seed_employee(db)
    lr.ensure_schema(db)

    now = datetime.now(timezone.utc).isoformat()
    course_id = f"CRS-{uuid.uuid4().hex[:6]}"
    plan_id = f"PLAN-{uuid.uuid4().hex[:6]}"
    item1 = f"ITEM-{uuid.uuid4().hex[:6]}"
    item2 = f"ITEM-{uuid.uuid4().hex[:6]}"

    db.table("lr_courses").insert({
        "id": course_id,
        "course_title": "Distributed Tracing Mastery",
        "provider": "Internal",
        "modality": "Self-paced",
        "duration_hours": 6.0,
        "cost_lkr": 0.0,
        "difficulty_level": "Intermediate",
        "is_mandatory": 1,
        "mandatory_for_role_ids": "[]",
        "strategic_priority_flag": 1,
        "has_assessment": 1,
        "catalogue_status": "Active",
    }).execute()
    db.table("lr_plans").insert({
        "id": plan_id,
        "employee_id": emp_id,
        "source_gap_reference": "GAP-1",
        "title": "Observability Path",
        "target_skill_ids": '["Tracing"]',
        "plan_status": "Active",
        "created_at": now,
        "target_completion_date": now,
        "total_estimated_hours": 6.0,
        "priority_score": 80.0,
    }).execute()
    db.table("lr_plan_items").insert({
        "id": item1,
        "learning_plan_id": plan_id,
        "course_id": course_id,
        "sequence_order": 1,
        "skill_gap_score": 4.0,
        "expected_proficiency_gain": 1,
        "status": "Completed",
        "enrolled_at": now,
        "completed_at": now,
    }).execute()
    db.table("lr_plan_items").insert({
        "id": item2,
        "learning_plan_id": plan_id,
        "course_id": course_id,
        "sequence_order": 2,
        "skill_gap_score": 4.0,
        "expected_proficiency_gain": 1,
        "status": "Recommended",
    }).execute()

    block = command_center._learning_block_data(db, emp_id)
    assert block["active_plan"]["title"] == "Observability Path"
    assert block["active_plan"]["progress"] == 50
    assert block["courses_completed"] == 1
    assert block["mandatory_due"] == 1
    assert block["next_item"]["title"] == "Distributed Tracing Mastery"
