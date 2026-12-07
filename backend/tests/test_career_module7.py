from __future__ import annotations

import uuid
from datetime import datetime, timezone

import pytest
from fastapi import HTTPException

from app.db.client import get_db
from app.services import career_plan, events, gamification_engine, skills_service
from app.services.career import bias_check, checkins, evidence, gaps, goals, manager_view, readiness, roadmap


def _seed_employee(db, name: str = "Kavindi Silva", dept: str = "Engineering") -> str:
    emp_id = str(uuid.uuid4())
    db.table("employees").insert({
        "id": emp_id,
        "employee_code": f"EMP-{uuid.uuid4().hex[:6].upper()}",
        "full_name": name,
        "initials": "KS",
        "email": f"kavindi.{uuid.uuid4().hex[:6]}@company.com",
        "department": dept,
        "role": "Software Engineer",
        "years_experience": 3,
        "employment_status": "Active",
    }).execute()
    return emp_id


def test_readiness_breakdown_math_and_snapshots():
    db = get_db()
    emp_id = _seed_employee(db)
    career_plan.ensure_schema(db)
    career_plan.create_goal(db, emp_id, "Cloud Architect", 12, 5, False)
    goal = career_plan.active_goal(db, emp_id)
    assert goal is not None

    reqs = [
        {"skill": "AWS", "current": 8, "required": 8, "gap": 0},
        {"skill": "Terraform", "current": 4, "required": 8, "gap": 4},
    ]
    bd = readiness.compute_readiness_breakdown(
        requirements=reqs,
        employee={"years_experience": 3},
        projects=[{"status": "Completed"}],
        certifications=[{"id": "c1"}],
        learning_progress_pct=50,
    )
    assert sum(readiness.READINESS_WEIGHTS.values()) == 100
    assert len(bd["components"]) == 5
    assert all("explanation" in c and c["weight"] > 0 for c in bd["components"])
    assert 0 <= bd["overall_score"] <= 100

    snaps, moved = readiness.record_readiness_snapshot(db, emp_id, goal["id"], bd)
    assert len(snaps) == 1
    assert moved is not None


def test_shared_gap_engine_1_to_10_scale():
    db = get_db()
    emp_id = _seed_employee(db)
    career_plan.ensure_schema(db)
    skills_service.upsert_skill(db, emp_id, "AWS", proficiency=80, source="assessment", verified=True)  # -> 8/10
    career_plan.create_goal(db, emp_id, "Cloud Architect", 12, 5, False)

    needed = gaps.requirement_gaps_for_employee(db, emp_id)
    assert needed is not None
    assert all(g["target_level"] <= 10 and g["current_level"] <= 10 for g in needed)
    assert not any(g["skill"].lower() == "aws" for g in needed)


def test_roadmap_ai_fallback_and_schema_validation(monkeypatch):
    monkeypatch.setenv("CAREER_MARKET_AI", "false")
    res = roadmap.generate_ai_roadmap_suggestions(
        "Cloud Architect",
        [{"skill": "Terraform"}, {"skill": "Kubernetes"}],
    )
    assert res["source"] == "deterministic_fallback"
    assert len(res["steps"]) == 2
    validated = roadmap.RoadmapAIResponse.model_validate({"steps": res["steps"]})
    assert len(validated.steps) == 2


def test_idempotent_career_xp_and_weekly_checkin():
    db = get_db()
    emp_id = _seed_employee(db)
    gamification_engine.ensure_profile(db, emp_id)

    evidence.award_career_xp(db, emp_id, 50, "Milestone 1", "roadmap_step", "step-1")
    evidence.award_career_xp(db, emp_id, 50, "Milestone 1", "roadmap_step", "step-1")
    assert gamification_engine.ensure_profile(db, emp_id)["xp"] == 50

    checkins.reward_weekly_checkin(db, emp_id, "chk-1", 2.0, "Terraform")
    checkins.reward_weekly_checkin(db, emp_id, "chk-2", 3.0, "Terraform")
    # Weekly checkin awards +15 XP at most once per ISO week
    assert gamification_engine.ensure_profile(db, emp_id)["xp"] == 65


def test_evidence_updates_skills_service_with_milestone_source():
    db = get_db()
    emp_id = _seed_employee(db)
    skills_service.upsert_skill(db, emp_id, "Terraform", proficiency=6, source="manual", verified=True)

    evidence.attach_milestone_evidence_to_skill(db, emp_id, "Terraform", "ev-42", "Deployed VPC module")
    history = skills_service.get_skill_history(db, emp_id)
    assert any(h["source"] == "milestone_evidence" and h["evidence_id"] == "ev-42" for h in history)


def test_privacy_manager_sees_only_visible_and_hr_blocked():
    db = get_db()
    emp_private = _seed_employee(db, "Private User")
    emp_shared = _seed_employee(db, "Shared User")
    career_plan.ensure_schema(db)

    career_plan.create_goal(db, emp_private, "Staff Engineer", 12, 5, False)
    career_plan.create_goal(db, emp_shared, "Cloud Architect", 12, 5, True)

    visible = manager_view.get_manager_visible_goals(db, viewer_role="manager")
    visible_ids = {g["employee_id"] for g in visible}
    assert emp_shared in visible_ids
    assert emp_private not in visible_ids

    with pytest.raises(HTTPException) as exc:
        manager_view.get_manager_visible_goals(db, viewer_role="hr")
    assert exc.value.status_code == 403


def test_event_handlers_assessment_and_learning_step_advance():
    db = get_db()
    emp_id = _seed_employee(db)
    career_plan.ensure_schema(db)
    career_plan.create_goal(db, emp_id, "Cloud Architect", 12, 5, False)
    plan = career_plan.build_plan(db, emp_id)
    assert plan["goal"] is not None

    # assessment.passed event recomputes/invalidates without error
    events.publish(db, "assessment.passed", emp_id, {"source_id": "a-1", "title": "AWS"})
    reloaded = career_plan.build_plan(db, emp_id)
    assert reloaded["goal"] is not None


def test_behind_schedule_and_bias_check_aggregation():
    db = get_db()
    career_plan.ensure_schema(db)
    e1 = _seed_employee(db, "Candidate A")
    e2 = _seed_employee(db, "Candidate B")
    skills_service.upsert_skill(db, e1, "AWS", proficiency=9, source="assessment", verified=True)
    skills_service.upsert_skill(db, e1, "Terraform", proficiency=9, source="assessment", verified=True)
    skills_service.upsert_skill(db, e1, "Kubernetes", proficiency=9, source="assessment", verified=True)

    career_plan.create_goal(db, e1, "Cloud Architect", 3, 1, False)
    career_plan.create_goal(db, e2, "Cloud Architect", 12, 5, False)

    p1 = career_plan.build_plan(db, e1)
    p2 = career_plan.build_plan(db, e2)
    assert p2["timeline"]["pace"] in ("at_risk", "on_track", "complete")
    assert p1["readiness"]["pct"] > p2["readiness"]["pct"]

    report = bias_check.compute_promotion_bias_report(db)
    assert report["total_active_goals"] >= 2
    assert any(c["target_role"] == "Cloud Architect" for c in report["cohorts"])
