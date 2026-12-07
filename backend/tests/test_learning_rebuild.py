"""Rebuild verification tests for Learning Hub: state machine, XP caps, skills_service sync,
3-attempt limit, force_fail removal, middleware routing, and manager/HR role checks."""

import uuid

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

from app.database import get_db
from app.main import app
from app.services import events as event_bus, gamification_engine
from app.services.learning.manager import approve_paid_plan
from app.services.learning_recommendation import (
    ensure_schema,
    generate_plan,
    list_skill_gaps,
    submit_assessment,
    sync_assessment,
    transition_item,
)


def _seed_employee(
    *,
    skill_name: str = "MLOps",
    proficiency: int = 2,
    target: int = 7,
    access_role: str = "employee",
    manager_id: str | None = None,
):
    db = get_db()
    ensure_schema(db)
    emp_id = str(uuid.uuid4())
    db.table("employees").insert({
        "id": emp_id,
        "employee_code": "E-" + emp_id[:8],
        "full_name": f"Learner {emp_id[:4]}",
        "email": f"{emp_id[:8]}@example.com",
        "role": "Engineer",
        "department": "Data",
        "access_role": access_role,
        "manager_id": manager_id,
    }).execute()
    db.table("skills").insert({
        "id": str(uuid.uuid4()),
        "employee_id": emp_id,
        "name": skill_name,
        "proficiency": proficiency,
        "target_level": target,
    }).execute()
    return db, emp_id


def _create_item(db, employee_id: str):
    gap = list_skill_gaps(db, employee_id)[0]
    plan = generate_plan(db, employee_id, gap["source_gap_reference"])
    return plan, plan["items"][0]


def test_item_state_machine_transitions_and_invalid_rejected():
    db, emp_id = _seed_employee()
    _, item = _create_item(db, emp_id)
    assert item["status"] == "Recommended"

    # Cannot jump directly from Recommended to Completed
    with pytest.raises(HTTPException) as exc:
        transition_item(db, item["id"], "Completed")
    assert exc.value.status_code == 400

    enrolled_plan = transition_item(db, item["id"], "Enrolled")
    enrolled = next(i for i in enrolled_plan["items"] if i["id"] == item["id"])
    assert enrolled["status"] == "Enrolled"

    in_prog_plan = transition_item(db, item["id"], "In Progress")
    in_prog = next(i for i in in_prog_plan["items"] if i["id"] == item["id"])
    assert in_prog["status"] == "In Progress"

    completed_plan = transition_item(db, item["id"], "Completed")
    completed = next(i for i in completed_plan["items"] if i["id"] == item["id"])
    assert completed["status"] == "Completed"


def test_xp_award_idempotent_and_daily_capped():
    db, emp_id = _seed_employee()

    # First 3 enrolled events pay XP; 4th on the same day is capped; duplicate idempotency_key does not double-pay
    for i in range(4):
        event_bus.publish(
            db,
            "plan_item.enrolled",
            employee_id=emp_id,
            payload={"source_id": f"item-{i}", "title": f"Course {i}"},
            idempotency_key=f"enroll:item-{i}",
        )
    # Re-publish duplicate
    event_bus.publish(
        db,
        "plan_item.enrolled",
        employee_id=emp_id,
        payload={"source_id": "item-0", "title": "Course 0"},
        idempotency_key="enroll:item-0",
    )

    txs = (
        db.table("xp_transactions")
        .select("*")
        .eq("employee_id", emp_id)
        .eq("category", "learning_enroll")
        .execute()
        .data
        or []
    )
    assert len(txs) == 3
    assert sum(int(t["amount"]) for t in txs) == 30


def test_assessment_sync_uses_skills_service_1_to_10_scale():
    db, emp_id = _seed_employee(skill_name="MLOps", proficiency=2, target=7)
    _, item = _create_item(db, emp_id)
    transition_item(db, item["id"], "Enrolled")
    transition_item(db, item["id"], "In Progress")
    transition_item(db, item["id"], "Completed")

    assessment = submit_assessment(db, item["id"], 90)
    assert assessment["passed"] is True

    synced = sync_assessment(db, assessment["id"])
    assert synced["sfa_sync_status"] == "Synced"

    skills = (
        db.table("skills")
        .select("*")
        .eq("employee_id", emp_id)
        .eq("name", "MLOps")
        .execute()
        .data
        or []
    )
    assert len(skills) == 1
    assert 1 <= skills[0]["proficiency"] <= 10
    assert skills[0]["proficiency"] > 2


def test_assessment_three_attempt_limit():
    db, emp_id = _seed_employee()
    _, item = _create_item(db, emp_id)
    transition_item(db, item["id"], "Enrolled")
    transition_item(db, item["id"], "In Progress")
    transition_item(db, item["id"], "Completed")

    for _ in range(3):
        submit_assessment(db, item["id"], 40)

    with pytest.raises(HTTPException) as exc:
        submit_assessment(db, item["id"], 95)
    assert exc.value.status_code in (400, 429)


def test_force_fail_ignored_on_sync_endpoint():
    db, emp_id = _seed_employee()
    _, item = _create_item(db, emp_id)
    transition_item(db, item["id"], "Enrolled")
    transition_item(db, item["id"], "In Progress")
    transition_item(db, item["id"], "Completed")

    assessment = submit_assessment(db, item["id"], 90)
    client = TestClient(app)
    resp = client.post(
        f"/api/learning/recommendation/assessments/{assessment['id']}/sync",
        json={"force_fail": True},
    )
    assert resp.status_code == 200
    assert resp.json()["sfa_sync_status"] == "Synced"


def test_middleware_and_role_checks_when_auth_enforced(monkeypatch):
    import app.main as main_mod
    from app.utils.auth import create_access_token

    db, mgr_id = _seed_employee(access_role="manager")
    _, direct_emp_id = _seed_employee(access_role="employee", manager_id=mgr_id)
    _, other_emp_id = _seed_employee(access_role="employee", manager_id="someone-else")
    _, hr_id = _seed_employee(access_role="hr")

    other_plan, _ = _create_item(db, other_emp_id)
    other_plan_id = other_plan["id"]

    # Manager cannot approve a plan for a non-direct-report
    with pytest.raises(HTTPException) as exc:
        approve_paid_plan(db, other_plan_id, mgr_id, approved=True)
    assert exc.value.status_code == 403

    # Enforce auth middleware for HTTP checks
    from app.config import settings

    monkeypatch.setattr(settings, "AUTH_ENFORCE", True)
    client = TestClient(app)

    emp_token = create_access_token({"sub": direct_emp_id, "role": "employee"})
    hr_token = create_access_token({"sub": hr_id, "role": "hr"})

    # Employee cannot access another employee's learning gaps
    r_forbidden = client.get(
        f"/api/learning/recommendation/{other_emp_id}/skill-gaps",
        headers={"Authorization": f"Bearer {emp_token}"},
    )
    assert r_forbidden.status_code == 403

    # Employee can access own learning gaps (middleware must extract employee_id, not "recommendation")
    r_own = client.get(
        f"/api/learning/recommendation/{direct_emp_id}/skill-gaps",
        headers={"Authorization": f"Bearer {emp_token}"},
    )
    assert r_own.status_code == 200

    # Employee cannot access employer overview; HR can
    r_emp_org = client.get(
        "/api/learning/recommendation/employer/overview",
        headers={"Authorization": f"Bearer {emp_token}"},
    )
    assert r_emp_org.status_code == 403

    r_hr_org = client.get(
        "/api/learning/recommendation/employer/overview",
        headers={"Authorization": f"Bearer {hr_token}"},
    )
    assert r_hr_org.status_code == 200
    body = r_hr_org.json()
    # Aggregate-only: no individual employee skill rows
    assert "verified_skill_gains" in body
    assert "employees" not in body
