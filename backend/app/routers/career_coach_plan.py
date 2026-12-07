from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from pydantic import BaseModel, Field

from app.database import get_db
from app.services import career_plan, learning_recommendation as lr
from app.services.career import (
    bias_check,
    goals,
    manager_view,
    mentors,
    opportunities,
    roadmap as career_roadmap,
    roles as career_roles,
)
from app.services.career_evidence_upload import save_career_evidence
from app.utils.auth import get_optional_employee

router = APIRouter(prefix="/api/career-coach", tags=["Career Coach Plan"])


class GoalBody(BaseModel):
    target_role: str = Field(min_length=3, max_length=120)
    target_months: int = Field(default=12, ge=3, le=36)
    hours_per_week: int = Field(default=5, ge=1, le=20)
    visible_to_manager: bool = False


class SettingsBody(BaseModel):
    hours_per_week: int | None = Field(default=None, ge=1, le=20)
    target_months: int | None = Field(default=None, ge=3, le=36)


class StepBody(BaseModel):
    action: str = Field(pattern="^(reopen)$")


class CheckinBody(BaseModel):
    hours: float = Field(gt=0, le=60)
    skill: str | None = None
    note: str | None = Field(default=None, max_length=1000)


class IntroBody(BaseModel):
    skill: str = Field(min_length=1)


class VisibilityBody(BaseModel):
    visible_to_manager: bool


class AskBody(BaseModel):
    message: str = Field(min_length=1, max_length=1000)
    history: list[dict[str, Any]] = []


def _db():
    db = get_db()
    career_plan.ensure_schema(db)
    return db


@router.get("/roles")
def roles(employee_id: str | None = None, role: str | None = None):
    db = _db()
    body: dict[str, Any] = {"roles": career_plan.role_options(db)}
    if employee_id and role:
        body["preview"] = career_plan.preview_role(db, employee_id, role)
    return body


@router.get("/roles/library")
def role_library():
    return {"roles": career_roles.list_role_library(_db())}


@router.get("/manager/visible")
def manager_visible(
    employee_id: str | None = Query(default=None),
    viewer_role: str = Query(default="manager"),
    viewer: dict | None = Depends(get_optional_employee),
):
    role = str(viewer.get("access_role") or viewer_role).lower() if viewer else viewer_role
    mgr_id = viewer["id"] if viewer else None
    return {"goals": manager_view.get_manager_visible_goals(_db(), manager_id=mgr_id, employee_id=employee_id, viewer_role=role)}


@router.get("/hr/bias-check")
def hr_bias_check(viewer: dict | None = Depends(get_optional_employee)):
    if viewer and str(viewer.get("access_role") or "employee").lower() not in ("hr", "admin", "manager", "organization"):
        raise HTTPException(status_code=403, detail="Only HR or managers can view promotion readiness cohorts.")
    return bias_check.compute_promotion_bias_report(_db())


@router.get("/{employee_id}")
def plan(employee_id: str):
    return career_plan.build_plan(_db(), employee_id)


@router.post("/{employee_id}/goal")
def set_goal(employee_id: str, body: GoalBody):
    db = _db()
    career_plan.create_goal(db, employee_id, body.target_role, body.target_months, body.hours_per_week, body.visible_to_manager)
    return career_plan.build_plan(db, employee_id)


@router.patch("/{employee_id}/settings")
def update_settings(employee_id: str, body: SettingsBody):
    db = _db()
    career_plan.update_settings(db, employee_id, body.hours_per_week, body.target_months)
    return career_plan.build_plan(db, employee_id)


@router.post("/{employee_id}/steps/{step_id}")
def update_step(employee_id: str, step_id: str, body: StepBody):
    db = _db()
    career_plan.reopen_step(db, employee_id, step_id)
    return career_plan.build_plan(db, employee_id)


@router.post("/{employee_id}/evidence")
async def add_evidence(
    employee_id: str,
    step_id: str = Form(...),
    description: str = Form(""),
    file: UploadFile | None = File(None),
):
    db = _db()
    file_ref = None
    text = description
    if file is not None and file.filename:
        try:
            uploaded = save_career_evidence(employee_id, file.filename, await file.read())
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        file_ref = uploaded["file_ref"]
        text = f"{description}\n{uploaded.get('content_preview') or ''}".strip()
    career_plan.record_evidence(db, employee_id, step_id, text, file_ref)
    return career_plan.build_plan(db, employee_id)


@router.post("/{employee_id}/checkins")
def add_checkin(employee_id: str, body: CheckinBody):
    db = _db()
    career_plan.add_checkin(db, employee_id, body.hours, body.skill, body.note)
    return career_plan.build_plan(db, employee_id)


@router.post("/{employee_id}/mentors/{mentor_id}/intro")
def intro(employee_id: str, mentor_id: str, body: IntroBody):
    db = _db()
    career_plan.request_intro(db, employee_id, mentor_id, body.skill)
    return career_plan.build_plan(db, employee_id)


@router.patch("/{employee_id}/visibility")
def visibility(employee_id: str, body: VisibilityBody):
    db = _db()
    career_plan.set_visibility(db, employee_id, body.visible_to_manager)
    return career_plan.build_plan(db, employee_id)


@router.post("/{employee_id}/market/refresh")
def refresh_market(employee_id: str):
    db = _db()
    career_plan.refresh_market(db, employee_id)
    return career_plan.build_plan(db, employee_id)


@router.post("/{employee_id}/ask")
def ask(employee_id: str, body: AskBody):
    return career_plan.coach_answer(_db(), employee_id, body.message, body.history)


class AbandonBody(BaseModel):
    reason: str | None = None


@router.post("/{employee_id}/goal/abandon")
def abandon_goal(employee_id: str, body: AbandonBody | None = None):
    db = _db()
    goals.abandon_active_goal(db, employee_id, body.reason if body else None)
    return career_plan.build_plan(db, employee_id)


class PlanGapBody(BaseModel):
    skill: str = Field(min_length=1)


@router.post("/{employee_id}/gaps/{gap_id}/plan")
def plan_gap(employee_id: str, gap_id: str, body: PlanGapBody):
    db = _db()
    lr.ensure_schema(db)
    courses = lr.list_courses(db, skill=body.skill)
    if not courses:
        courses = lr.list_courses(db)
    selected_ids = [c["id"] for c in courses[:2]]
    if not selected_ids:
        raise HTTPException(status_code=404, detail=f"No courses available for {body.skill}.")
    created = lr.create_plan(db, employee_id, gap_id, selected_ids)
    return {"learning_plan": created, "career_plan": career_plan.build_plan(db, employee_id)}


class RescheduleBody(BaseModel):
    due_window: str = Field(min_length=8, max_length=32)


@router.patch("/{employee_id}/steps/{step_id}/reschedule")
def reschedule_step(employee_id: str, step_id: str, body: RescheduleBody):
    db = _db()
    updated = career_roadmap.reschedule_step(db, employee_id, step_id, body.due_window)
    if not updated:
        raise HTTPException(status_code=404, detail="Step not found.")
    return career_plan.build_plan(db, employee_id)


class RateMentorBody(BaseModel):
    rating: int = Field(ge=1, le=5)
    feedback: str | None = None


@router.post("/{employee_id}/mentors/{mentor_id}/rate")
def rate_mentor(employee_id: str, mentor_id: str, body: RateMentorBody):
    db = _db()
    rating_row = mentors.rate_mentor(db, employee_id, mentor_id, body.rating, body.feedback)
    return {"rating": rating_row, "plan": career_plan.build_plan(db, employee_id)}


class InterestBody(BaseModel):
    opportunity_type: str = Field(default="internal_role")
    reference_id: str = Field(min_length=1)
    title: str = Field(min_length=1)


@router.post("/{employee_id}/opportunities/interest")
def express_interest(employee_id: str, body: InterestBody):
    db = _db()
    row = opportunities.express_interest(db, employee_id, body.opportunity_type, body.reference_id, body.title)
    return {"interest": row, "plan": career_plan.build_plan(db, employee_id)}


@router.post("/{employee_id}/roadmap/regenerate")
def regenerate_roadmap(employee_id: str):
    db = _db()
    p = career_plan.build_plan(db, employee_id)
    if not p.get("goal"):
        raise HTTPException(status_code=404, detail="Set a career goal first.")
    gaps = [r for r in (p.get("requirements") or []) if (r.get("gap") or 0) > 0]
    return career_roadmap.generate_ai_roadmap_suggestions(p["goal"]["target_role"], gaps)


class ManagerCommentBody(BaseModel):
    comment: str = Field(min_length=1, max_length=1000)
    endorsed: bool = False


@router.post("/{employee_id}/manager/comment")
def post_manager_comment(
    employee_id: str,
    body: ManagerCommentBody,
    viewer: dict | None = Depends(get_optional_employee),
):
    db = _db()
    row = manager_view.add_manager_comment(
        db,
        employee_id,
        body.comment,
        manager_id=viewer["id"] if viewer else None,
        manager_name=viewer.get("full_name") if viewer else "Manager",
        endorsed=body.endorsed,
    )
    return {"comment": row}
