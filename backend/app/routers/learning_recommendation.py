from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.database import get_db
from app.services.authorization import can_access_employee, settings_enforce
from app.services.learning import (
    audit as learning_audit,
    manager as learning_manager,
    recommender as learning_recommender,
    schedule as learning_schedule,
)
from app.utils.auth import get_optional_employee
from app.services.learning_recommendation import (
    abandon_plan,
    compliance,
    employer_overview,
    ensure_schema,
    generate_plan,
    get_assessment,
    get_plan,
    known_skill_names,
    list_assessments,
    list_closures,
    list_plans,
    list_skill_gaps,
    manager_overview,
    match_courses,
    next_learning_answer,
    submit_assessment,
    sync_assessment,
    transition_item,
    add_course_to_plan,
    course_questions,
    create_course,
    _courses,
)

router = APIRouter(prefix="/api/learning/recommendation", tags=["Learning Recommendation"])


class PlanCreate(BaseModel):
    source_gap_reference: str = Field(min_length=1)
    course_ids: list[str] = []


class AbandonBody(BaseModel):
    reason: str = Field(min_length=1)


class StatusBody(BaseModel):
    status: str


class AssessmentBody(BaseModel):
    learning_plan_item_id: str
    assessment_score_pct: int | None = Field(default=None, ge=0, le=100)
    answers: list[int] | None = None


class SkillMap(BaseModel):
    skill_name: str = Field(min_length=1)
    level_delivered: int = Field(ge=1, le=5)


class CourseCreate(BaseModel):
    course_title: str = Field(min_length=3)
    provider: str = "Internal Academy"
    modality: str
    duration_hours: float
    cost_lkr: float = 0
    difficulty_level: str
    is_mandatory: bool = False
    mandatory_for_role_ids: list[str] = []
    strategic_priority_flag: bool = False
    has_assessment: bool = True
    skill_maps: list[SkillMap] = Field(min_length=1)


class PlanCourseBody(BaseModel):
    course_id: str = Field(min_length=1)


def _allow(employee_id: str, viewer: dict | None = None) -> None:
    if not settings_enforce():
        return
    if not viewer:
        raise HTTPException(status_code=403, detail="FORBIDDEN")
    if not can_access_employee(viewer, employee_id):
        raise HTTPException(status_code=403, detail="FORBIDDEN")


def _require_role(viewer: dict | None, allowed: set[str]) -> None:
    if not viewer:
        if settings_enforce():
            raise HTTPException(status_code=401, detail="Not authenticated")
        return
    role = str(viewer.get("access_role") or "employee").lower()
    if role not in allowed:
        raise HTTPException(status_code=403, detail="FORBIDDEN")


def _employee(db, employee_id: str) -> dict:
    rows = db.table("employees").select("id, full_name, role, department, manager_id").eq("id", employee_id).limit(1).execute().data or []
    if not rows:
        raise HTTPException(status_code=404, detail="Employee not found")
    return rows[0]


@router.get("/courses")
def courses(skill: str | None = None, difficulty: str | None = None, modality: str | None = None, mandatory: bool | None = None, strategic: bool | None = None, assessment: bool | None = None, status: str | None = None):
    db = get_db()
    ensure_schema(db)
    rows = _courses(db)
    if skill:
        needle = skill.casefold()
        rows = [row for row in rows if any(str(item["skill_name"]).casefold() == needle for item in row["skills"])]
    if difficulty:
        rows = [row for row in rows if row["difficulty_level"] == difficulty]
    if modality:
        rows = [row for row in rows if row["modality"] == modality]
    if mandatory is not None:
        rows = [row for row in rows if row["is_mandatory"] is mandatory]
    if strategic is not None:
        rows = [row for row in rows if row["strategic_priority_flag"] is strategic]
    if assessment is not None:
        rows = [row for row in rows if row["has_assessment"] is assessment]
    if status:
        rows = [row for row in rows if row["catalogue_status"] == status]
    return {"courses": rows}


@router.get("/skill-names")
def skill_names():
    return {"skills": known_skill_names(get_db())}


@router.post("/courses")
def add_course(body: CourseCreate):
    return create_course(get_db(), body.model_dump(), [skill.model_dump() for skill in body.skill_maps])


@router.get("/courses/{course_id}/questions")
def questions(course_id: str):
    return {"questions": course_questions(get_db(), course_id)}


@router.get("/courses/{course_id}")
def course_detail(course_id: str):
    db = get_db()
    ensure_schema(db)
    row = next((item for item in _courses(db) if item["id"] == course_id), None)
    if not row:
        raise HTTPException(status_code=404, detail="Course not found")
    return row


@router.get("/{employee_id}/skill-gaps")
def skill_gaps(employee_id: str, viewer: dict | None = Depends(get_optional_employee)):
    db = get_db()
    _allow(employee_id, viewer)
    _employee(db, employee_id)
    return {"gaps": list_skill_gaps(db, employee_id)}


@router.post("/{employee_id}/plans")
def create_plan(employee_id: str, body: PlanCreate, viewer: dict | None = Depends(get_optional_employee)):
    db = get_db()
    _allow(employee_id, viewer)
    _employee(db, employee_id)
    return generate_plan(db, employee_id, body.source_gap_reference, body.course_ids or None)


@router.get("/{employee_id}/plans")
def plans(employee_id: str, viewer: dict | None = Depends(get_optional_employee)):
    db = get_db()
    _allow(employee_id, viewer)
    _employee(db, employee_id)
    return {"plans": list_plans(db, employee_id)}


@router.get("/plans/{plan_id}")
def plan_detail(plan_id: str, viewer: dict | None = Depends(get_optional_employee)):
    db = get_db()
    plan = get_plan(db, plan_id)
    _allow(plan["employee_id"], viewer)
    return plan


@router.post("/plans/{plan_id}/abandon")
def abandon(plan_id: str, body: AbandonBody, viewer: dict | None = Depends(get_optional_employee)):
    db = get_db()
    plan = get_plan(db, plan_id)
    _allow(plan["employee_id"], viewer)
    return abandon_plan(db, plan_id, body.reason, plan["employee_id"] if settings_enforce() else None)


@router.post("/plans/{plan_id}/items")
def add_plan_course(plan_id: str, body: PlanCourseBody, viewer: dict | None = Depends(get_optional_employee)):
    db = get_db()
    plan = get_plan(db, plan_id)
    _allow(plan["employee_id"], viewer)
    return add_course_to_plan(db, plan_id, body.course_id)


@router.post("/items/{item_id}/enroll")
def enroll(item_id: str):
    db = get_db()
    return transition_item(db, item_id, "Enrolled")


@router.patch("/items/{item_id}/status")
def item_status(item_id: str, body: StatusBody):
    db = get_db()
    return transition_item(db, item_id, body.status)


@router.post("/assessments")
def create_assessment(body: AssessmentBody):
    if body.answers is None and body.assessment_score_pct is None:
        raise HTTPException(status_code=400, detail="Submit the assessment answers.")
    db = get_db()
    return submit_assessment(db, body.learning_plan_item_id, body.assessment_score_pct, answers=body.answers)


@router.get("/assessments/{assessment_id}")
def assessment(assessment_id: str, viewer: dict | None = Depends(get_optional_employee)):
    db = get_db()
    row = get_assessment(db, assessment_id)
    _allow(row["employee_id"], viewer)
    return row


@router.get("/{employee_id}/assessments")
def assessments(employee_id: str, viewer: dict | None = Depends(get_optional_employee)):
    db = get_db()
    _allow(employee_id, viewer)
    return {"assessments": list_assessments(db, employee_id)}


@router.post("/assessments/{assessment_id}/sync")
def sync(assessment_id: str, viewer: dict | None = Depends(get_optional_employee)):
    db = get_db()
    row = get_assessment(db, assessment_id)
    _allow(row["employee_id"], viewer)
    res = sync_assessment(db, assessment_id)
    learning_audit.log_learning_audit(db, row["employee_id"], "assessment.synced", f"{assessment_id} -> {res.get('sfa_sync_status')}")
    return res


@router.post("/assessments/{assessment_id}/retry-sync")
def retry_sync(assessment_id: str, viewer: dict | None = Depends(get_optional_employee)):
    db = get_db()
    row = get_assessment(db, assessment_id)
    _allow(row["employee_id"], viewer)
    if row["sfa_sync_status"] != "Failed":
        raise HTTPException(status_code=400, detail="Only a failed synchronization can be retried.")
    return sync_assessment(db, assessment_id)


@router.get("/compliance/mandatory")
def mandatory(employee_id: str | None = None):
    return compliance(get_db(), "mandatory", employee_id)


@router.get("/compliance/strategic")
def strategic(employee_id: str | None = None):
    return compliance(get_db(), "strategic", employee_id)


@router.get("/gap-closure")
def gap_closure(employee_id: str | None = None, viewer: dict | None = Depends(get_optional_employee)):
    if employee_id:
        _allow(employee_id, viewer)
    return {"closures": list_closures(get_db(), employee_id)}


@router.get("/manager/{manager_id}/overview")
def manager(manager_id: str, viewer: dict | None = Depends(get_optional_employee)):
    _require_role(viewer, {"manager", "admin", "hr", "organization"})
    _allow(manager_id, viewer)
    return manager_overview(get_db(), manager_id)


@router.get("/manager/{manager_id}/approvals")
def manager_approvals(manager_id: str, viewer: dict | None = Depends(get_optional_employee)):
    _require_role(viewer, {"manager", "admin", "hr", "organization"})
    _allow(manager_id, viewer)
    return {"approvals": learning_manager.list_pending_approvals(get_db(), manager_id)}


class ApprovalBody(BaseModel):
    approved: bool
    comment: str | None = None


@router.post("/plans/{plan_id}/approve")
def approve_plan(plan_id: str, body: ApprovalBody, viewer: dict | None = Depends(get_optional_employee)):
    _require_role(viewer, {"manager", "admin", "hr", "organization"})
    mgr_id = viewer["id"] if viewer else "manager"
    return learning_manager.approve_paid_plan(
        get_db(), plan_id, mgr_id, approved=body.approved, comment=body.comment
    )


@router.get("/employer/overview")
def employer(viewer: dict | None = Depends(get_optional_employee)):
    _require_role(viewer, {"hr", "admin", "manager", "organization"})
    return employer_overview(get_db())


@router.get("/{employee_id}/next")
def next_step(employee_id: str, viewer: dict | None = Depends(get_optional_employee)):
    db = get_db()
    _allow(employee_id, viewer)
    _employee(db, employee_id)
    return next_learning_answer(db, employee_id)


@router.get("/{employee_id}/matches")
def matches(employee_id: str, skill: str, current: int, required: int, viewer: dict | None = Depends(get_optional_employee)):
    db = get_db()
    _allow(employee_id, viewer)
    _employee(db, employee_id)
    return {"courses": match_courses(db, skill, current, required)}


@router.get("/{employee_id}/feed")
def feed(employee_id: str, viewer: dict | None = Depends(get_optional_employee)):
    db = get_db()
    _allow(employee_id, viewer)
    _employee(db, employee_id)
    return learning_recommender.get_learning_feed(db, employee_id, list_skill_gaps(db, employee_id))


class FeedFeedbackBody(BaseModel):
    resource_id: str = Field(min_length=1)
    relevant: bool


@router.post("/{employee_id}/feed/feedback")
def feed_feedback(employee_id: str, body: FeedFeedbackBody, viewer: dict | None = Depends(get_optional_employee)):
    db = get_db()
    _allow(employee_id, viewer)
    return learning_recommender.record_feed_feedback(db, employee_id, body.resource_id, body.relevant)


class AssistantBody(BaseModel):
    message: str = Field(min_length=1, max_length=1000)


@router.post("/{employee_id}/assistant")
def assistant(employee_id: str, body: AssistantBody, viewer: dict | None = Depends(get_optional_employee)):
    db = get_db()
    _allow(employee_id, viewer)
    _employee(db, employee_id)
    return learning_recommender.learning_assistant_chat(
        db, employee_id, body.message, list_skill_gaps(db, employee_id), list_plans(db, employee_id), _courses(db)
    )


@router.get("/{employee_id}/schedule")
def schedule(employee_id: str, viewer: dict | None = Depends(get_optional_employee)):
    db = get_db()
    _allow(employee_id, viewer)
    return learning_schedule.list_schedule(db, employee_id)


class ScheduleBlockBody(BaseModel):
    day_of_week: str = Field(min_length=2, max_length=20)
    hours: float = Field(gt=0, le=8)
    title: str = Field(min_length=2, max_length=160)
    plan_item_id: str | None = None


@router.post("/{employee_id}/schedule")
def add_schedule(employee_id: str, body: ScheduleBlockBody, viewer: dict | None = Depends(get_optional_employee)):
    db = get_db()
    _allow(employee_id, viewer)
    return learning_schedule.add_schedule_block(db, employee_id, body.day_of_week, body.hours, body.title, body.plan_item_id)


@router.delete("/{employee_id}/schedule/{block_id}")
def delete_schedule(employee_id: str, block_id: str, viewer: dict | None = Depends(get_optional_employee)):
    db = get_db()
    _allow(employee_id, viewer)
    if not learning_schedule.delete_schedule_block(db, employee_id, block_id):
        raise HTTPException(status_code=404, detail="Schedule block not found")
    return {"deleted": True}


class BudgetBody(BaseModel):
    hours_per_week: int = Field(ge=1, le=20)


@router.patch("/{employee_id}/schedule/budget")
def update_budget(employee_id: str, body: BudgetBody, viewer: dict | None = Depends(get_optional_employee)):
    db = get_db()
    _allow(employee_id, viewer)
    return {"weekly_budget_hours": learning_schedule.update_weekly_hours_budget(db, employee_id, body.hours_per_week)}


@router.get("/{employee_id}/audit")
def audit(employee_id: str, viewer: dict | None = Depends(get_optional_employee)):
    db = get_db()
    _allow(employee_id, viewer)
    return {"audit": learning_audit.list_learning_audit(db, employee_id)}
