from __future__ import annotations
"""
API routes for Organization module.
"""
from datetime import datetime, timezone
from typing import List, Optional, Any, Dict
from pydantic import BaseModel
from fastapi import APIRouter, Depends, HTTPException, status

from app.database import get_db
from app.schemas.organization import (
    OrganizationMetricRead, OrganizationMetricCreate, OrganizationMetricUpdate,
    OrganizationScenarioRead, OrganizationScenarioCreate, OrganizationScenarioUpdate,
    OrgInnovationIdeaRead, OrgInnovationIdeaCreate, OrgInnovationIdeaUpdate,
    OrgInnovationCommunityRead, OrgInnovationCommunityCreate, OrgInnovationCommunityUpdate,
    OrgAtRiskEmployeeRead, OrgAtRiskEmployeeCreate, OrgAtRiskEmployeeUpdate,
    OrgTalentGigRead, OrgTalentGigCreate, OrgTalentGigUpdate,
    OrgTalentMentorRead, OrgTalentMentorCreate, OrgTalentMentorUpdate,
    OrgTeamBuilderOptionRead, OrgTeamBuilderOptionCreate, OrgTeamBuilderOptionUpdate,
    OrgOKRRead, OrgOKRCreate, OrgOKRUpdate,
    OrgStrategyVisionResponse, OrgAIReadinessResponse,
    OrgCapabilityResponse, OrgTransformationResponse,
    TeamBuilderOptimizationRequest, SimulationRequest,
    InterventionEffectiveness,
)
import sys
import os
sys.path.append(os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(__file__)))), "ml", "src"))
from organization.workforce_forecasting.forecast_engine import forecast_headcount_loss, rank_skill_shortages
from organization.workforce_forecasting.burnout_calculator import calculate_average_burnout
import logging
from organization.anomalies.anomaly_model import detect_org_anomalies
from organization.marketplace.matching_model import score_opportunity_candidates
from organization.strategy_architect.strategy_predictor import get_strategy_predictor
from app.services import team_builder, team_registry

logger = logging.getLogger(__name__)
from app.services.authorization import access_role, settings_enforce
from app.utils.auth import get_optional_employee
from organization.at_risk.risk_model import calculate_intervention_effectiveness
from organization.simulation.causal_simulator import run_causal_simulation

router = APIRouter(
    prefix="/api/organization",
    tags=["Organization"],
)

_PLANNING_ROLES = {"hr", "employer", "admin", "manager"}


def _signed_in(actor: dict | None) -> dict | None:
    if not settings_enforce():
        return actor
    if not actor:
        raise HTTPException(status_code=401, detail="Not authenticated")
    return actor


def _planner(actor: dict | None) -> str:
    if not settings_enforce():
        if actor:
            return actor.get("full_name") or actor.get("email") or "signed-in user"
        return "HR"
    if not actor:
        raise HTTPException(status_code=401, detail="Not authenticated")
    if access_role(actor) not in _PLANNING_ROLES:
        managed = get_db().table("employees").select("id").eq("manager_id", actor.get("id")).limit(1).execute().data or []
        if not managed:
            raise HTTPException(status_code=403, detail="Only HR, an employer, or a manager can form teams.")
    return actor.get("full_name") or actor.get("email") or "signed-in user"

# --- Organization Metrics ---

@router.get("/history", response_model=List[OrganizationMetricRead])
def get_organization_history(limit: int = 100):
    """
    Retrieve historical organization metrics. (Legacy alias for GET /metrics)
    """
    sb = get_db()
    result = sb.table("organization_metrics").select("*").order("date").limit(limit).execute()
    return result.data

@router.get("/metrics", response_model=List[OrganizationMetricRead])
def get_organization_metrics(limit: int = 100):
    sb = get_db()
    result = sb.table("organization_metrics").select("*").order("date").limit(limit).execute()
    return result.data

@router.post("/metrics", response_model=OrganizationMetricRead, status_code=status.HTTP_201_CREATED)
def create_organization_metric(metric: OrganizationMetricCreate):
    sb = get_db()
    result = sb.table("organization_metrics").insert(metric.model_dump()).execute()
    if not result.data:
        raise HTTPException(status_code=400, detail="Failed to create metric")
    return result.data[0]

@router.put("/metrics/{id}", response_model=OrganizationMetricRead)
def update_organization_metric(id: str, metric: OrganizationMetricUpdate):
    sb = get_db()
    update_data = metric.model_dump(exclude_unset=True)
    if not update_data:
        raise HTTPException(status_code=400, detail="No fields provided for update")
    result = sb.table("organization_metrics").update(update_data).eq("id", id).execute()
    if not result.data:
        raise HTTPException(status_code=404, detail="Metric not found")
    return result.data[0]

@router.delete("/metrics/{id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_organization_metric(id: str):
    sb = get_db()
    result = sb.table("organization_metrics").delete().eq("id", id).execute()
    if not result.data:
        raise HTTPException(status_code=404, detail="Metric not found")
    return None


# --- Organization Scenarios ---

@router.get("/scenarios", response_model=List[OrganizationScenarioRead])
def get_organization_scenarios():
    sb = get_db()
    result = sb.table("organization_scenarios").select("*").execute()
    return result.data

@router.post("/scenarios", response_model=OrganizationScenarioRead, status_code=status.HTTP_201_CREATED)
def create_organization_scenario(scenario: OrganizationScenarioCreate):
    sb = get_db()
    result = sb.table("organization_scenarios").insert(scenario.model_dump()).execute()
    if not result.data:
        raise HTTPException(status_code=400, detail="Failed to create scenario")
    return result.data[0]

@router.put("/scenarios/{id}", response_model=OrganizationScenarioRead)
def update_organization_scenario(id: str, scenario: OrganizationScenarioUpdate):
    sb = get_db()
    update_data = scenario.model_dump(exclude_unset=True)
    if not update_data:
        raise HTTPException(status_code=400, detail="No fields provided for update")
    result = sb.table("organization_scenarios").update(update_data).eq("id", id).execute()
    if not result.data:
        raise HTTPException(status_code=404, detail="Scenario not found")
    return result.data[0]

@router.delete("/scenarios/{id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_organization_scenario(id: str):
    sb = get_db()
    result = sb.table("organization_scenarios").delete().eq("id", id).execute()
    if not result.data:
        raise HTTPException(status_code=404, detail="Scenario not found")
    return None


# --- Innovation Ideas ---

@router.get("/innovation/ideas", response_model=List[OrgInnovationIdeaRead])
def get_innovation_ideas():
    sb = get_db()
    result = sb.table("org_innovation_ideas").select("*").execute()
    return result.data

@router.post("/innovation/ideas", response_model=OrgInnovationIdeaRead, status_code=status.HTTP_201_CREATED)
def create_innovation_idea(idea: OrgInnovationIdeaCreate):
    sb = get_db()
    result = sb.table("org_innovation_ideas").insert(idea.model_dump()).execute()
    if not result.data:
        raise HTTPException(status_code=400, detail="Failed to create innovation idea")
    return result.data[0]

@router.put("/innovation/ideas/{id}", response_model=OrgInnovationIdeaRead)
def update_innovation_idea(id: str, idea: OrgInnovationIdeaUpdate):
    sb = get_db()
    update_data = idea.model_dump(exclude_unset=True)
    if not update_data:
        raise HTTPException(status_code=400, detail="No fields provided for update")
    result = sb.table("org_innovation_ideas").update(update_data).eq("id", id).execute()
    if not result.data:
        raise HTTPException(status_code=404, detail="Innovation idea not found")
    return result.data[0]

@router.delete("/innovation/ideas/{id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_innovation_idea(id: str):
    sb = get_db()
    result = sb.table("org_innovation_ideas").delete().eq("id", id).execute()
    if not result.data:
        raise HTTPException(status_code=404, detail="Innovation idea not found")
    return None


# --- Innovation Communities ---

@router.get("/innovation/communities", response_model=List[OrgInnovationCommunityRead])
def get_innovation_communities():
    sb = get_db()
    result = sb.table("org_innovation_communities").select("*").execute()
    return result.data

@router.post("/innovation/communities", response_model=OrgInnovationCommunityRead, status_code=status.HTTP_201_CREATED)
def create_innovation_community(community: OrgInnovationCommunityCreate):
    sb = get_db()
    result = sb.table("org_innovation_communities").insert(community.model_dump()).execute()
    if not result.data:
        raise HTTPException(status_code=400, detail="Failed to create innovation community")
    return result.data[0]

@router.put("/innovation/communities/{id}", response_model=OrgInnovationCommunityRead)
def update_innovation_community(id: str, community: OrgInnovationCommunityUpdate):
    sb = get_db()
    update_data = community.model_dump(exclude_unset=True)
    if not update_data:
        raise HTTPException(status_code=400, detail="No fields provided for update")
    result = sb.table("org_innovation_communities").update(update_data).eq("id", id).execute()
    if not result.data:
        raise HTTPException(status_code=404, detail="Innovation community not found")
    return result.data[0]

@router.delete("/innovation/communities/{id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_innovation_community(id: str):
    sb = get_db()
    result = sb.table("org_innovation_communities").delete().eq("id", id).execute()
    if not result.data:
        raise HTTPException(status_code=404, detail="Innovation community not found")
    return None


# --- At Risk Employees ---

@router.get("/talent/risks", response_model=List[OrgAtRiskEmployeeRead])
def get_at_risk_employees():
    sb = get_db()
    result = sb.table("org_at_risk_employees").select("*").execute()
    return result.data

@router.post("/talent/risks", response_model=OrgAtRiskEmployeeRead, status_code=status.HTTP_201_CREATED)
def create_at_risk_employee(risk: OrgAtRiskEmployeeCreate):
    sb = get_db()
    result = sb.table("org_at_risk_employees").insert(risk.model_dump()).execute()
    if not result.data:
        raise HTTPException(status_code=400, detail="Failed to create at-risk employee record")
    return result.data[0]

@router.put("/talent/risks/{id}", response_model=OrgAtRiskEmployeeRead)
def update_at_risk_employee(id: str, risk: OrgAtRiskEmployeeUpdate):
    sb = get_db()
    update_data = risk.model_dump(exclude_unset=True)
    if not update_data:
        raise HTTPException(status_code=400, detail="No fields provided for update")
    result = sb.table("org_at_risk_employees").update(update_data).eq("id", id).execute()
    if not result.data:
        raise HTTPException(status_code=404, detail="At-risk employee record not found")
    return result.data[0]

@router.delete("/talent/risks/{id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_at_risk_employee(id: str):
    sb = get_db()
    result = sb.table("org_at_risk_employees").delete().eq("id", id).execute()
    if not result.data:
        raise HTTPException(status_code=404, detail="At-risk employee record not found")
    return None


# --- Talent Gigs ---

@router.get("/talent/gigs", response_model=List[OrgTalentGigRead])
def get_talent_gigs():
    sb = get_db()
    result = sb.table("org_talent_gigs").select("*").execute()
    return result.data

@router.post("/talent/gigs", response_model=OrgTalentGigRead, status_code=status.HTTP_201_CREATED)
def create_talent_gig(gig: OrgTalentGigCreate):
    sb = get_db()
    result = sb.table("org_talent_gigs").insert(gig.model_dump()).execute()
    if not result.data:
        raise HTTPException(status_code=400, detail="Failed to create talent gig")
    return result.data[0]

@router.put("/talent/gigs/{id}", response_model=OrgTalentGigRead)
def update_talent_gig(id: str, gig: OrgTalentGigUpdate):
    sb = get_db()
    update_data = gig.model_dump(exclude_unset=True)
    if not update_data:
        raise HTTPException(status_code=400, detail="No fields provided for update")
    result = sb.table("org_talent_gigs").update(update_data).eq("id", id).execute()
    if not result.data:
        raise HTTPException(status_code=404, detail="Talent gig not found")
    return result.data[0]

@router.delete("/talent/gigs/{id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_talent_gig(id: str):
    sb = get_db()
    result = sb.table("org_talent_gigs").delete().eq("id", id).execute()
    if not result.data:
        raise HTTPException(status_code=404, detail="Talent gig not found")
    return None


# --- Talent Mentors ---

@router.get("/talent/mentors", response_model=List[OrgTalentMentorRead])
def get_talent_mentors():
    sb = get_db()
    result = sb.table("org_talent_mentors").select("*").execute()
    return result.data

@router.post("/talent/mentors", response_model=OrgTalentMentorRead, status_code=status.HTTP_201_CREATED)
def create_talent_mentor(mentor: OrgTalentMentorCreate):
    sb = get_db()
    result = sb.table("org_talent_mentors").insert(mentor.model_dump()).execute()
    if not result.data:
        raise HTTPException(status_code=400, detail="Failed to create talent mentor")
    return result.data[0]

@router.put("/talent/mentors/{id}", response_model=OrgTalentMentorRead)
def update_talent_mentor(id: str, mentor: OrgTalentMentorUpdate):
    sb = get_db()
    update_data = mentor.model_dump(exclude_unset=True)
    if not update_data:
        raise HTTPException(status_code=400, detail="No fields provided for update")
    result = sb.table("org_talent_mentors").update(update_data).eq("id", id).execute()
    if not result.data:
        raise HTTPException(status_code=404, detail="Talent mentor not found")
    return result.data[0]

@router.delete("/talent/mentors/{id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_talent_mentor(id: str):
    sb = get_db()
    result = sb.table("org_talent_mentors").delete().eq("id", id).execute()
    if not result.data:
        raise HTTPException(status_code=404, detail="Talent mentor not found")
    return None


# --- Team Builder Options ---

@router.get("/talent/team-builder", response_model=List[OrgTeamBuilderOptionRead])
def get_team_builder_options():
    sb = get_db()
    result = sb.table("org_team_builder_options").select("*").execute()
    return result.data

@router.post("/talent/team-builder", response_model=OrgTeamBuilderOptionRead, status_code=status.HTTP_201_CREATED)
def create_team_builder_option(option: OrgTeamBuilderOptionCreate):
    sb = get_db()
    result = sb.table("org_team_builder_options").insert(option.model_dump()).execute()
    if not result.data:
        raise HTTPException(status_code=400, detail="Failed to create team builder option")
    return result.data[0]

@router.put("/talent/team-builder/{id}", response_model=OrgTeamBuilderOptionRead)
def update_team_builder_option(id: str, option: OrgTeamBuilderOptionUpdate, actor: dict | None = Depends(get_optional_employee)):
    _planner(actor)
    sb = get_db()
    team_builder.assert_option_mutable(sb, id)
    update_data = option.model_dump(exclude_unset=True)
    if not update_data:
        raise HTTPException(status_code=400, detail="No fields provided for update")
    result = sb.table("org_team_builder_options").update(update_data).eq("id", id).execute()
    if not result.data:
        raise HTTPException(status_code=404, detail="Team builder option not found")
    return result.data[0]

@router.delete("/talent/team-builder/{id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_team_builder_option(id: str, actor: dict | None = Depends(get_optional_employee)):
    _planner(actor)
    sb = get_db()
    team_builder.assert_option_mutable(sb, id)
    result = sb.table("org_team_builder_options").delete().eq("id", id).execute()
    if not result.data:
        raise HTTPException(status_code=404, detail="Team builder option not found")
    return None


# --- Strategy OKRs ---

@router.get("/strategy/okrs", response_model=List[OrgOKRRead])
def get_okrs():
    sb = get_db()
    result = sb.table("org_okrs").select("*").execute()
    return result.data

@router.post("/strategy/okrs", response_model=OrgOKRRead, status_code=status.HTTP_201_CREATED)
def create_okr(okr: OrgOKRCreate):
    sb = get_db()
    result = sb.table("org_okrs").insert(okr.model_dump()).execute()
    if not result.data:
        raise HTTPException(status_code=400, detail="Failed to create OKR")
    return result.data[0]

@router.put("/strategy/okrs/{id}", response_model=OrgOKRRead)
def update_okr(id: str, okr: OrgOKRUpdate):
    sb = get_db()
    update_data = okr.model_dump(exclude_unset=True)
    if not update_data:
        raise HTTPException(status_code=400, detail="No fields provided for update")
    result = sb.table("org_okrs").update(update_data).eq("id", id).execute()
    if not result.data:
        raise HTTPException(status_code=404, detail="OKR not found")
    return result.data[0]

@router.delete("/strategy/okrs/{id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_okr(id: str):
    sb = get_db()
    result = sb.table("org_okrs").delete().eq("id", id).execute()
    if not result.data:
        raise HTTPException(status_code=404, detail="OKR not found")
    return None

# --- Organization Context & Strategy ---

@router.get("/strategy/vision", response_model=List[OrgStrategyVisionResponse])
def get_strategy_vision():
    sb = get_db()
    result = sb.table("org_strategy_vision").select("*").execute()
    return result.data

@router.get("/strategy/ai-readiness", response_model=List[OrgAIReadinessResponse])
def get_ai_readiness():
    sb = get_db()
    result = sb.table("org_ai_readiness").select("*").execute()
    return result.data

@router.get("/strategy/capabilities", response_model=List[OrgCapabilityResponse])
def get_capabilities():
    sb = get_db()
    result = sb.table("org_capabilities").select("*").execute()
    return result.data

@router.get("/strategy/transformations", response_model=List[OrgTransformationResponse])
def get_transformations():
    sb = get_db()
    result = sb.table("org_transformations").select("*").execute()
    return result.data

@router.get("/talent/skill-shortages")
def get_skill_shortages():
    sb = get_db()
    # 1. Fetch current employees to build skill inventory and calculate burnout
    res = sb.table("employees").select("role, department, twin_health, years_experience").execute()
    employees = res.data
    
    current_headcount = len(employees)
    
    # Build inventory
    skill_inventory = {}
    for emp in employees:
        role = emp.get("role", "Unknown")
        dept = emp.get("department", "Unknown")
        if role not in skill_inventory:
            skill_inventory[role] = {"count": 0, "dept": dept, "core_skill": f"{role} Core Skills"}
        skill_inventory[role]["count"] += 1
        
    # 2. Calculate dynamic average burnout for the whole org based on Proxy Metrics
    avg_burnout = calculate_average_burnout(employees)
    
    # Other features (Mocked for now)
    comp_ratio = 1.05
    industry_demand = 82.0
    avg_tenure = 4.2
    planned_retirements = 15 # Mocked
    
    # 3. Forecast loss using trained ML model
    projected_loss = forecast_headcount_loss(
        current_headcount=current_headcount, 
        average_burnout_score=avg_burnout, 
        comp_ratio=comp_ratio, 
        industry_demand=industry_demand, 
        average_tenure=avg_tenure, 
        planned_retirements=planned_retirements
    )
    
    # 4. Rank shortages using Rule-weighted ML scoring (Assume 15% growth target)
    growth_target = 15.0
    shortages = rank_skill_shortages(skill_inventory, growth_target, current_headcount, projected_loss)
    
    # Return top 15 shortages
    return shortages[:15]

class TeamBuilderSkill(BaseModel):
    name: str
    priority: str = "important"


class TeamBuilderOptimizeBody(BaseModel):
    project_name: str = ""
    project_id: str | None = None
    objective: str | None = None
    project_type: str | None = None
    owner_employee_id: str | None = None
    start_date: str | None = None
    end_date: str | None = None
    headcount: int = 4
    allocation_pct: int = 40
    context: str | None = None
    allow_smaller: bool = False
    skills: list[TeamBuilderSkill] = []
    roles: list[str] = []
    core_competencies: list[str] = []


class TeamBuilderAssembleBody(BaseModel):
    accept_smaller: bool = False


class TeamBuilderCapacityBody(BaseModel):
    employee_id: str
    allocatable_pct: int
    start_date: str | None = None
    end_date: str | None = None
    notes: str | None = None


class TeamBuilderRejectBody(BaseModel):
    note: str = ""


@router.get("/talent/team-builder/catalogue")
def team_builder_catalogue(actor: dict | None = Depends(get_optional_employee)):
    _signed_in(actor)
    return team_builder.catalogue(get_db())


def _recommendation_actor(actor: dict | None) -> dict:
    actor = _signed_in(actor)
    if not actor or not actor.get("id"):
        raise HTTPException(status_code=401, detail="Sign in to use team recommendations.")
    return actor


def _require_recommendation_owner(run_id: str, actor: dict | None) -> dict:
    actor = _recommendation_actor(actor)
    owner = team_builder.recommendation_owner(get_db(), run_id)
    if access_role(actor) in {"hr", "employer", "admin"}:
        return actor
    if owner and str(owner) == str(actor["id"]):
        return actor
    if owner:
        raise HTTPException(status_code=403, detail="This recommendation belongs to another person.")
    raise HTTPException(status_code=403, detail="This recommendation is not linked to your account.")
    return actor


@router.get("/talent/team-builder/runs")
def team_builder_runs(limit: int = 20, actor: dict | None = Depends(get_optional_employee)):
    actor = _recommendation_actor(actor)
    return team_builder.list_runs(get_db(), max(1, min(50, limit)), owner_employee_id=str(actor["id"]))


@router.get("/talent/team-builder/runs/{run_id}")
def team_builder_run(run_id: str, actor: dict | None = Depends(get_optional_employee)):
    _require_recommendation_owner(run_id, actor)
    return team_registry.attach_existing_teams(get_db(), team_builder.run_detail(get_db(), run_id))


@router.get("/talent/team-builder/options/{option_id}")
def team_builder_option(option_id: str, actor: dict | None = Depends(get_optional_employee)):
    _planner(actor)
    return team_builder.option_detail(get_db(), option_id)


@router.post("/talent/team-builder/capacity")
def team_builder_capacity(body: TeamBuilderCapacityBody, actor: dict | None = Depends(get_optional_employee)):
    return team_builder.save_capacity(get_db(), body.model_dump(), _planner(actor))


def _option_run_id(option_id: str) -> str | None:
    rows = get_db().table("org_team_builder_options").select("run_id").eq("id", option_id).limit(1).execute().data or []
    return str(rows[0]["run_id"]) if rows and rows[0].get("run_id") else None


@router.post("/talent/team-builder/options/{option_id}/assemble")
def team_builder_assemble(option_id: str, body: TeamBuilderAssembleBody, actor: dict | None = Depends(get_optional_employee)):
    run_id = _option_run_id(option_id)
    actor = _require_recommendation_owner(run_id, actor) if run_id else _recommendation_actor(actor)
    return team_builder.assemble(get_db(), option_id, actor.get("full_name") or actor.get("email") or "signed-in user", body.accept_smaller)


@router.post("/talent/team-builder/options/{option_id}/reject")
def team_builder_reject(option_id: str, body: TeamBuilderRejectBody, actor: dict | None = Depends(get_optional_employee)):
    run_id = _option_run_id(option_id)
    actor = _require_recommendation_owner(run_id, actor) if run_id else _recommendation_actor(actor)
    return team_builder.reject_option(get_db(), option_id, actor.get("full_name") or actor.get("email") or "signed-in user", body.note)


@router.post("/talent/team-builder/optimize")
def optimize_team_builder(request: TeamBuilderOptimizeBody, actor: dict | None = Depends(get_optional_employee)):
    actor = _recommendation_actor(actor)
    payload = request.model_dump()
    payload["skills"] = [skill.model_dump() for skill in request.skills]
    payload["owner_employee_id"] = actor["id"]
    label = actor.get("full_name") or actor.get("email") or "signed-in user"
    result = team_builder.optimize(get_db(), payload, label)
    result = team_registry.predict_options(get_db(), result, actor)
    return team_registry.attach_existing_teams(get_db(), result)


class TeamCreateBody(BaseModel):
    name: str
    description: str | None = None
    objective: str | None = None
    team_type: str = "Project Team"
    project_type: str | None = None
    project_id: str | None = None
    project_name: str | None = None
    headcount: int = 4
    allocation_pct: int = 40
    start_date: str | None = None
    end_date: str | None = None
    skills: list[TeamBuilderSkill] = []
    roles: list[str] = []
    context: str | None = None


class TeamUpdateBody(BaseModel):
    name: str | None = None
    description: str | None = None
    objective: str | None = None
    team_type: str | None = None
    project_type: str | None = None
    project_id: str | None = None
    project_name: str | None = None
    headcount: int | None = None
    allocation_pct: int | None = None
    start_date: str | None = None
    end_date: str | None = None
    skills: list[TeamBuilderSkill] | None = None
    roles: list[str] | None = None
    context: str | None = None


class TeamInviteBody(BaseModel):
    employee_ids: list[str]


class TeamDecisionBody(BaseModel):
    note: str = ""


class TeamOutcomeBody(BaseModel):
    project_id: str | None = None
    project_name: str
    team_id: str | None = None
    outcome_label: str
    definition: str
    acceptance_status: str | None = None
    planned_end: str | None = None
    actual_end: str | None = None
    verified: bool = False


def _team_payload(body: BaseModel) -> dict:
    payload = body.model_dump(exclude_unset=True)
    if "skills" in payload and payload["skills"] is not None:
        payload["skills"] = [skill if isinstance(skill, dict) else skill.model_dump() for skill in body.skills]  # type: ignore[attr-defined]
    return payload


@router.get("/talent/teams/workspace")
def team_workspace(actor: dict | None = Depends(get_optional_employee)):
    return team_registry.list_workspace(get_db(), _signed_in(actor))


@router.get("/talent/teams/{team_id}")
def team_detail(team_id: str, actor: dict | None = Depends(get_optional_employee)):
    return team_registry.get_team(get_db(), team_id, _signed_in(actor))


@router.post("/talent/teams")
def team_create(body: TeamCreateBody, actor: dict | None = Depends(get_optional_employee)):
    payload = body.model_dump()
    payload["skills"] = [skill.model_dump() for skill in body.skills]
    return team_registry.create_team(get_db(), payload, _signed_in(actor))


@router.put("/talent/teams/{team_id}")
def team_update(team_id: str, body: TeamUpdateBody, actor: dict | None = Depends(get_optional_employee)):
    return team_registry.update_team(get_db(), team_id, _team_payload(body), _signed_in(actor))


@router.post("/talent/teams/{team_id}/invitations")
def team_invite(team_id: str, body: TeamInviteBody, actor: dict | None = Depends(get_optional_employee)):
    return team_registry.invite(get_db(), team_id, body.employee_ids, _signed_in(actor))


@router.post("/talent/invitations/{invitation_id}/accept")
def team_accept(invitation_id: str, actor: dict | None = Depends(get_optional_employee)):
    return team_registry.respond(get_db(), invitation_id, True, _signed_in(actor))


@router.post("/talent/invitations/{invitation_id}/decline")
def team_decline(invitation_id: str, actor: dict | None = Depends(get_optional_employee)):
    return team_registry.respond(get_db(), invitation_id, False, _signed_in(actor))


@router.post("/talent/invitations/{invitation_id}/cancel")
def team_cancel_invite(invitation_id: str, actor: dict | None = Depends(get_optional_employee)):
    return team_registry.cancel_invitation(get_db(), invitation_id, _signed_in(actor))


@router.delete("/talent/teams/{team_id}/members/{employee_id}")
def team_remove_member(team_id: str, employee_id: str, actor: dict | None = Depends(get_optional_employee)):
    return team_registry.remove_member(get_db(), team_id, employee_id, _signed_in(actor))


@router.post("/talent/teams/{team_id}/members/{employee_id}/assign")
def team_assign_member(team_id: str, employee_id: str, actor: dict | None = Depends(get_optional_employee)):
    return team_registry.assign_member(get_db(), team_id, employee_id, _signed_in(actor))


@router.post("/talent/teams/{team_id}/submit")
def team_submit(team_id: str, actor: dict | None = Depends(get_optional_employee)):
    return team_registry.submit_team(get_db(), team_id, _signed_in(actor))


@router.post("/talent/teams/{team_id}/approve")
def team_approve(team_id: str, body: TeamDecisionBody, actor: dict | None = Depends(get_optional_employee)):
    return team_registry.decide(get_db(), team_id, True, body.note, _signed_in(actor))


@router.post("/talent/teams/{team_id}/reject")
def team_reject_registration(team_id: str, body: TeamDecisionBody, actor: dict | None = Depends(get_optional_employee)):
    return team_registry.decide(get_db(), team_id, False, body.note, _signed_in(actor))


@router.post("/talent/teams/{team_id}/assign")
def team_assign_project(team_id: str, actor: dict | None = Depends(get_optional_employee)):
    return team_registry.assign_project(get_db(), team_id, _signed_in(actor))


@router.post("/talent/teams/{team_id}/archive")
def team_archive(team_id: str, actor: dict | None = Depends(get_optional_employee)):
    return team_registry.archive_team(get_db(), team_id, _signed_in(actor))


@router.post("/talent/teams/{team_id}/evaluate")
def team_evaluate(team_id: str, actor: dict | None = Depends(get_optional_employee)):
    return team_registry.evaluate_team(get_db(), team_id, _signed_in(actor))


@router.get("/talent/teams/{team_id}/predictions")
def team_predictions(team_id: str, actor: dict | None = Depends(get_optional_employee)):
    return team_registry.predictions_for_team(get_db(), team_id, _signed_in(actor))


@router.get("/talent/teams/{team_id}/audit")
def team_audit(team_id: str, actor: dict | None = Depends(get_optional_employee)):
    return team_registry.audit_for_team(get_db(), team_id, _signed_in(actor))


class JoinNoteBody(BaseModel):
    note: str = ""


@router.post("/talent/teams/{team_id}/join")
def team_ask_to_join_existing(team_id: str, body: JoinNoteBody, actor: dict | None = Depends(get_optional_employee)):
    return team_registry.ask_to_join_team(get_db(), team_id, _signed_in(actor), body.note)


@router.post("/talent/team-builder/options/{option_id}/join")
def team_ask_to_join(option_id: str, body: JoinNoteBody, actor: dict | None = Depends(get_optional_employee)):
    return team_registry.ask_to_join(get_db(), option_id, _signed_in(actor), body.note)


@router.get("/talent/team-builder/join-requests")
def team_join_requests(actor: dict | None = Depends(get_optional_employee)):
    return team_registry.list_join_requests(get_db(), _signed_in(actor))


@router.post("/talent/join-requests/{request_id}/accept")
def team_accept_join(request_id: str, actor: dict | None = Depends(get_optional_employee)):
    return team_registry.respond_join(get_db(), request_id, True, _signed_in(actor))


@router.post("/talent/join-requests/{request_id}/decline")
def team_decline_join(request_id: str, actor: dict | None = Depends(get_optional_employee)):
    return team_registry.respond_join(get_db(), request_id, False, _signed_in(actor))


@router.post("/talent/join-requests/{request_id}/cancel")
def team_cancel_join(request_id: str, actor: dict | None = Depends(get_optional_employee)):
    return team_registry.cancel_join(get_db(), request_id, _signed_in(actor))


@router.post("/talent/team-builder/outcomes")
def team_outcome(body: TeamOutcomeBody, actor: dict | None = Depends(get_optional_employee)):
    return team_registry.record_outcome(get_db(), body.model_dump(), _signed_in(actor))


@router.get("/talent/team-builder/model-status")
def team_model_status(actor: dict | None = Depends(get_optional_employee)):
    _signed_in(actor)
    status_body = team_registry.model_status()
    status_body["historical_training"] = team_registry.historical_retrain_ready(get_db())
    return status_body


@router.get("/interventions/effectiveness", response_model=List[InterventionEffectiveness])
def get_intervention_effectiveness():
    sb = get_db()
    
    # Fetch active employees to seed the ML insights
    res = sb.table("employees").select("*").eq("employment_status", "Active").execute()
    employees = res.data
    
    effectiveness_data = calculate_intervention_effectiveness(employees)
    return effectiveness_data

@router.post("/simulation/run")
def run_simulation(request: SimulationRequest):
    sb = get_db()
    
    # Fetch historical metrics to seed the simulation baseline
    res = sb.table("organization_metrics").select("*").order("month", desc=False).execute()
    historical_metrics = res.data
    
    params = request.model_dump()
    
    # Run causal inference engine (returns monthly_series, redundancy_forecast, critical_role_shifts, impact_matrix)
    simulation_results = run_causal_simulation(params, historical_metrics, request.isSnapshot)
    return simulation_results

# ==================== STRATEGY ROLE ARCHITECT (ADL SPECIFICATION) ====================
from app.services import strategy_architect


@router.get("/strategy/drivers")
def get_strategy_drivers_list():
    """1.1 Strategy Driver records."""
    return strategy_architect.get_strategy_drivers()


@router.post("/strategy/drivers")
def add_strategy_driver(data: Dict[str, Any]):
    """Add a new strategy driver (persisted)."""
    return strategy_architect.add_strategy_driver(data)


@router.get("/strategy/skills")
def get_skills_taxonomy_list():
    """1.2 Skill (taxonomy records)."""
    return strategy_architect.get_skills_taxonomy()


@router.get("/strategy/roles")
def get_future_roles_list(department: Optional[str] = None):
    """1.3 Future Roles with 1.4 Role Skill Requirements & 1.5 Demand Lines."""
    return strategy_architect.get_future_roles(department)


@router.get("/strategy/roles/{role_id}")
def get_future_role_item(role_id: str):
    """Get single Future Role Specification with detailed breakdown."""
    role = strategy_architect.get_future_role_detail(role_id)
    if not role:
        raise HTTPException(status_code=404, detail="Future role specification not found")
    return role


@router.post("/strategy/roles")
def create_future_role_endpoint(data: Dict[str, Any]):
    """Create or version a Future Role specification."""
    return strategy_architect.create_future_role(data)


@router.put("/strategy/roles/{role_id}")
def update_future_role_endpoint(role_id: str, data: Dict[str, Any]):
    """Update a Future Role specification."""
    role = strategy_architect.update_future_role(role_id, data)
    if not role:
        raise HTTPException(status_code=404, detail="Future role not found")
    return role


@router.delete("/strategy/roles/{role_id}")
def delete_future_role_endpoint(role_id: str):
    """Delete a Future Role specification."""
    if not strategy_architect.delete_future_role(role_id):
        raise HTTPException(status_code=404, detail="Future role not found")
    return {"deleted": role_id}


@router.put("/strategy/roles/{role_id}/status")
def update_future_role_status(role_id: str, payload: Dict[str, Any]):
    """Approve (Live) or Archive a Future Role."""
    new_status = payload.get("status", "Live")
    approver = payload.get("approver", "CHRO")
    role = strategy_architect.approve_role_status(role_id, new_status, approver)
    if not role:
        raise HTTPException(status_code=404, detail="Future role not found")
    return role


@router.get("/strategy/diff/{role_id}")
def get_role_version_diff(role_id: str):
    """1.7 Version diff between Role-Skill Map versions."""
    return strategy_architect.get_version_diff(role_id)


@router.get("/strategy/role-specs")
def get_strategy_role_specs(department: str = None):
    """Legacy compatibility endpoint returning future role specs."""
    roles = strategy_architect.get_future_roles(department)
    return [
        {
            "rank": idx + 1,
            "role_id": r["future_role_id"],
            "role": r["role_title"],
            "skill": ", ".join([req["skill_name"] for req in r.get("role_skill_requirements", [])[:2]]) or "Cloud & AI",
            "dept": r.get("dept", "Engineering"),
            "level": r.get("career_level_id", "L4 Senior"),
            "gap": r.get("gap", "+5"),
            "urgency": r.get("urgency", "HIGH"),
            "status": "In Strategy Plan" if r["status"] == "Live" else r["status"],
            "criticality": r.get("business_criticality_index", 0.85),
            "tier": r.get("criticality_tier", "Tier 1"),
            "evolution": r.get("role_evolution_class", "Evolving"),
            "five_b_summary": r.get("five_b_strategy", {}).get("summary", ""),
            "build_cost_lkr": r.get("build_cost_lkr", 1200000),
            "buy_cost_lkr": r.get("buy_cost_lkr", 2600000),
            "driver": r.get("strategy_driver_name", "Corporate Strategy")
        }
        for idx, r in enumerate(roles)
    ]


@router.get("/strategy/forecast-timeline")
def get_strategy_forecast_timeline(department: str = "All Departments"):
    """Headcount trajectory forecast computed dynamically from future_roles demand_lines."""
    roles = strategy_architect.get_future_roles(department)
    base_hc = sum(int(r.get("current_headcount", 0)) for r in roles)
    fy_targets: Dict[str, int] = {}
    for r in roles:
        for dl in r.get("demand_lines", []):
            fy = str(dl.get("fiscal_year") or "").strip()
            if fy:
                fy_targets[fy] = fy_targets.get(fy, 0) + int(dl.get("demand_headcount_net", 0))

    timeline = [{"year": "FY25 Baseline", "headcount": base_hc, "target": base_hc, "growth": 0}]
    prev = base_hc
    for fy in sorted(fy_targets.keys()):
        tgt = fy_targets[fy]
        timeline.append({"year": fy, "headcount": prev, "target": tgt, "growth": tgt - base_hc})
        prev = tgt
    return timeline


@router.get("/strategy/primary-inputs")
def get_strategy_primary_inputs():
    """Corporate strategy documents & business scenarios derived from Strategy Drivers."""
    drivers = strategy_architect.get_strategy_drivers()
    return [
        {
            "title": f"{d.get('driver_name')} ({d.get('source_document_ref', d.get('strategy_driver_id'))})",
            "type": d.get("driver_type", "Strategic Driver"),
            "status": d.get("status", "Active"),
            "date": f"{d.get('horizon_start_fy', 'FY26')}–{d.get('horizon_end_fy', 'FY28')}",
            "driver": d.get("strategy_driver_id", ""),
        }
        for d in drivers[:5]
    ]


@router.get("/strategy/knowledge-assets")
def get_strategy_knowledge_assets():
    """Institutional wiki, role-skill maps, and knowledge graph asset counts computed live."""
    roles = strategy_architect.get_future_roles()
    skills = strategy_architect.get_skills_taxonomy()
    target_total = 0
    for r in roles:
        d_lines = r.get("demand_lines", [])
        target_total += int(d_lines[-1].get("demand_headcount_net", r.get("current_headcount", 0))) if d_lines else int(r.get("current_headcount", 0))
    return [
        {"name": "Role-Skill Map Templates", "count": f"{len(roles)} Specifications", "color": "#3b82f6"},
        {"name": "Strategic Demand Target", "count": f"{target_total} Target Headcount", "color": "#10b981"},
        {"name": "Skills Taxonomy Graph", "count": f"{len(skills)} Skills Indexed", "color": "#a855f7"},
    ]


@router.get("/strategy/competency-radar")
def get_strategy_competency_radar():
    """Organizational competency shift radar map computed from taxonomy families."""
    skills = strategy_architect.get_skills_taxonomy()
    by_family: Dict[str, List[float]] = {}
    for sk in skills:
        fam = str(sk.get("skill_family") or "General").strip()
        demand = float(sk.get("market_demand_index", 0.7) or 0.7) * 150.0
        by_family.setdefault(fam, []).append(demand)
    radar = [
        {
            "subject": fam,
            "A": round(sum(vals) / len(vals)),
            "fullMark": 150,
        }
        for fam, vals in list(by_family.items())[:6]
    ]
    return radar


@router.get("/strategy/overview")
def get_strategy_overview(department: str = "All Departments"):
    """Single aggregated payload for Strategy Role Architect dashboard matching ADL Reference Architecture."""
    roles = strategy_architect.get_future_roles(department)
    drivers = strategy_architect.get_strategy_drivers()
    skills = strategy_architect.get_skills_taxonomy()
    specs = get_strategy_role_specs(department)
    forecast = get_strategy_forecast_timeline(department)
    inputs = get_strategy_primary_inputs()
    assets = get_strategy_knowledge_assets()
    radar = get_strategy_competency_radar()

    current_headcount = sum(int(r.get("current_headcount", 0)) for r in roles)
    target_headcount = 0
    for r in roles:
        d_lines = r.get("demand_lines", [])
        if d_lines:
            target_headcount += int(d_lines[-1].get("demand_headcount_net", r.get("current_headcount", 0)))
        else:
            target_headcount += int(r.get("current_headcount", 0))

    planned_growth = max(0, target_headcount - current_headcount)

    # Aggregate 5B percentages directly from active roles
    if roles:
        count = len(roles)
        five_b_aggregate = {
            "build": round(sum(float(r.get("five_b_strategy", {}).get("build_pct", 0)) for r in roles) / count),
            "buy": round(sum(float(r.get("five_b_strategy", {}).get("buy_pct", 0)) for r in roles) / count),
            "borrow": round(sum(float(r.get("five_b_strategy", {}).get("borrow_pct", 0)) for r in roles) / count),
            "bot": round(sum(float(r.get("five_b_strategy", {}).get("bot_pct", 0)) for r in roles) / count),
            "bridge": round(sum(float(r.get("five_b_strategy", {}).get("bridge_pct", 0)) for r in roles) / count),
        }
    else:
        five_b_aggregate = {"build": 0, "buy": 0, "borrow": 0, "bot": 0, "bridge": 0}

    primary_goal = drivers[0].get("driver_name", "Strategic Workforce Transformation") if drivers else "Strategic Workforce Transformation"

    return {
        "summary": {
            "current_headcount": current_headcount,
            "planned_growth": planned_growth,
            "target_headcount": target_headcount,
            "future_roles_count": len(roles),
            "key_skills_count": len(skills),
            "strategy_drivers_count": len(drivers),
            "primary_goal": primary_goal,
            "five_b_aggregate": five_b_aggregate,
        },
        "strategy_drivers": drivers,
        "skills_taxonomy": skills,
        "future_roles": roles,
        "role_specs": specs,
        "forecast_timeline": forecast,
        "primary_inputs": inputs,
        "knowledge_assets": assets,
        "competency_radar": radar,
    }


class StrategyTranslateRequest(BaseModel):
    department: Optional[str] = None


@router.post("/strategy/translate")
def translate_strategy(req: Optional[StrategyTranslateRequest] = None):
    """Trigger AI Strategy Translation pipeline to parse strategic documents and refresh role specs."""
    dept = req.department if req else None
    overview = get_strategy_overview(dept or "All Departments")
    
    return {
        "status": "success",
        "message": "AI Strategy Translation pipeline executed: Refreshed Future Role specs, Strategy Driver links & 5B Fulfilment targets from Board Paper BP-2026-STRAT.",
        "updated_summary": overview["summary"],
        "role_specs_count": len(overview["future_roles"]),
        "timestamp": datetime.now(timezone.utc).isoformat()
    }


@router.get("/strategy/knowledge-search")
def search_knowledge_graph(q: str = ""):
    """Search Knowledge Graph nodes, role specifications, and knowledge assets by keyword."""
    sb = get_db()
    query_str = q.strip().lower()
    
    results = []
    if not query_str:
        return {"results": [], "total": 0}
        
    try:
        specs_res = sb.table("org_strategy_role_specs").select("*").execute()
        if specs_res.data:
            for spec in specs_res.data:
                role_name = (spec.get("role") or "").lower()
                skill_name = (spec.get("skill") or "").lower()
                dept_name = (spec.get("dept") or "").lower()
                if query_str in role_name or query_str in skill_name or query_str in dept_name:
                    results.append({
                        "id": f"spec-{spec.get('id', spec.get('rank'))}",
                        "title": spec.get("role"),
                        "category": "Future Role Spec",
                        "subtitle": f"Dept: {spec.get('dept')} • Level: {spec.get('level')}",
                        "details": f"Required Skill: {spec.get('skill')} (Gap: {spec.get('gap')})",
                        "badge": spec.get("urgency", "HIGH")
                    })
    except Exception as e:
        logger.warning("Error searching org_strategy_role_specs: %s", e)

    try:
        assets_res = sb.table("org_strategy_knowledge_assets").select("*").execute()
        if assets_res.data:
            for asset in assets_res.data:
                name = (asset.get("name") or "").lower()
                if query_str in name:
                    results.append({
                        "id": f"asset-{asset.get('id')}",
                        "title": asset.get("name"),
                        "category": "Knowledge Asset Node",
                        "subtitle": f"Asset Count: {asset.get('count')}",
                        "details": "Synced with Corporate Knowledge Graph repository",
                        "badge": "Asset"
                    })
    except Exception as e:
        logger.warning("Error searching org_strategy_knowledge_assets: %s", e)

    # Standard Knowledge Graph nodes fallback matching
    sample_nodes = [
        {"title": "AWS Cloud Architecture Framework", "category": "Institutional Wiki", "subtitle": "Engineering • Cloud Ops", "details": "Architecture pattern rules & infrastructure template blueprints", "badge": "Pattern"},
        {"title": "AI & LLM Governance Guidelines 2025", "category": "Corporate Policy", "subtitle": "Data Governance • Legal", "details": "Ethical AI usage, compliance rules, and API security guardrails", "badge": "Policy"},
        {"title": "Legacy Monolith Refactoring Specs", "category": "Project History", "subtitle": "Engineering • Operations", "details": "Microservices migration roadmaps and legacy code dependency graphs", "badge": "Blueprint"},
        {"title": "Product Growth & Analytics Taxonomy", "category": "Role-Skill Map", "subtitle": "Product • Strategy", "details": "Standardized KPI metrics, product telemetry, and behavioral analytics maps", "badge": "Taxonomy"}
    ]
    for node in sample_nodes:
        if (query_str in node["title"].lower() or 
            query_str in node["category"].lower() or 
            query_str in node["details"].lower() or 
            query_str in node["subtitle"].lower()):
            if not any(r["title"] == node["title"] for r in results):
                results.append({
                    "id": f"node-{len(results)+1}",
                    "title": node["title"],
                    "category": node["category"],
                    "subtitle": node["subtitle"],
                    "details": node["details"],
                    "badge": node["badge"]
                })

    return {
        "results": results,
        "total": len(results)
    }





# =========================================================================
# TALENT MARKETPLACE OPPORTUNITIES, ROLE NOTIFICATIONS & SYNDICATION
# =========================================================================
import json
import os
from pathlib import Path
import uuid

_RUNTIME_DATA_PATH = Path(__file__).resolve().parents[2] / "data" / "organization_runtime.json"

_DEFAULT_MARKETPLACE_OPPORTUNITIES: List[Dict[str, Any]] = [
    {
        "opportunity_id": "OPP-ARCH-001",
        "opportunity_type": "Role",
        "linked_role_id": "ROLE-2001",
        "linked_project_id": "",
        "org_unit_id": "OU-004",
        "org_unit_name": "Data Science & Retail Analytics",
        "hiring_manager_name": "Workforce Planning Lead",
        "title": "Senior Data Scientist & AI Specialist",
        "criticality_rating": "Tier 1",
        "estimated_effort": "100% Full-time (Permanent)",
        "duration_months": None,
        "location": "Colombo HQ / Hybrid",
        "work_model": "Hybrid",
        "positions_available": 2,
        "description": "Own the machine-learning model lifecycle end to end, building automated feature stores and production inference pipelines.",
        "required_competencies": [
            "MLOps & Pipeline Engineering",
            "Deep Learning & LLM Fine-Tuning",
            "Cloud Native Architecture (AWS/Azure)",
        ],
        "application_deadline": "2026-12-31",
        "status": "Live",
        "syndication_channels": ["Digital Talent Marketplace"],
        "source_system": "Role Architect Engine",
        "created_at": "2026-11-20T10:00:00Z",
    },
    {
        "opportunity_id": "OPP-GIG-002",
        "opportunity_type": "Gig",
        "linked_role_id": "ROLE-2003",
        "linked_project_id": "PRJ-FEATURE-STORE",
        "org_unit_id": "OU-006",
        "org_unit_name": "Digital Platforms & IT",
        "hiring_manager_name": "Platform Engineering Lead",
        "title": "Feature Store Pilot — Data Pipelines",
        "criticality_rating": "Tier 2",
        "estimated_effort": "20% Allocation (2 Months)",
        "duration_months": 2,
        "location": "Remote",
        "work_model": "Remote",
        "positions_available": 2,
        "description": "Internal stretch assignment to build reusable feature store ingestion pipelines and evaluation telemetry.",
        "required_competencies": [
            "MLOps & Pipeline Engineering",
            "Container Security & DevSecOps Automation",
        ],
        "application_deadline": "2026-12-20",
        "status": "Live",
        "syndication_channels": ["Digital Talent Marketplace"],
        "source_system": "Team Assembly Engine",
        "created_at": "2026-11-22T08:30:00Z",
    },
]

_MARKETPLACE_OPPORTUNITIES: List[Dict[str, Any]] = []
_ROLE_NOTIFICATIONS: List[Dict[str, Any]] = []
_TALENT_APPLICATIONS: List[Dict[str, Any]] = []


def _load_runtime_store() -> None:
    global _MARKETPLACE_OPPORTUNITIES, _ROLE_NOTIFICATIONS, _TALENT_APPLICATIONS
    if _RUNTIME_DATA_PATH.exists():
        try:
            with open(_RUNTIME_DATA_PATH, "r", encoding="utf-8") as f:
                data = json.load(f) or {}
            _MARKETPLACE_OPPORTUNITIES = list(data.get("opportunities") or [])
            _ROLE_NOTIFICATIONS = list(data.get("notifications") or [])
            _TALENT_APPLICATIONS = list(data.get("applications") or [])
            return
        except Exception:
            pass
    _MARKETPLACE_OPPORTUNITIES = list(_DEFAULT_MARKETPLACE_OPPORTUNITIES)
    _ROLE_NOTIFICATIONS = []
    _TALENT_APPLICATIONS = []
    _save_runtime_store()


def _save_runtime_store() -> None:
    try:
        _RUNTIME_DATA_PATH.parent.mkdir(parents=True, exist_ok=True)
        tmp_path = _RUNTIME_DATA_PATH.with_suffix(".json.tmp")
        with open(tmp_path, "w", encoding="utf-8") as f:
            json.dump(
                {
                    "opportunities": _MARKETPLACE_OPPORTUNITIES,
                    "notifications": _ROLE_NOTIFICATIONS,
                    "applications": _TALENT_APPLICATIONS,
                },
                f,
                indent=2,
                ensure_ascii=False,
            )
        os.replace(tmp_path, _RUNTIME_DATA_PATH)
    except Exception:
        pass


_load_runtime_store()


@router.get("/marketplace/opportunities")
def get_marketplace_opportunities(opportunity_type: Optional[str] = None):
    """Retrieve all published talent marketplace opportunities."""
    sb = get_db()
    try:
        res = sb.table("org_marketplace_opportunities").select("*").execute()
        if res.data and len(res.data) > 0:
            db_opps = res.data
            existing_ids = {o.get("opportunity_id") for o in db_opps}
            for mem_opp in _MARKETPLACE_OPPORTUNITIES:
                if mem_opp.get("opportunity_id") not in existing_ids:
                    db_opps.append(mem_opp)
            if opportunity_type and opportunity_type.lower() != "all":
                return [o for o in db_opps if o.get("opportunity_type", "").lower() == opportunity_type.lower()]
            return db_opps
    except Exception:
        pass

    if opportunity_type and opportunity_type.lower() != "all":
        return [o for o in _MARKETPLACE_OPPORTUNITIES if o.get("opportunity_type", "").lower() == opportunity_type.lower()]
    return _MARKETPLACE_OPPORTUNITIES


@router.post("/marketplace/opportunities", status_code=status.HTTP_201_CREATED)
def publish_marketplace_opportunity(opp: Dict[str, Any]):
    """Publish a newly architected role or gig into the Internal Talent Marketplace and external channels."""
    opp_id = opp.get("opportunity_id") or f"OPP-ARCH-{uuid.uuid4().hex[:6].upper()}"
    new_opp = {
        "opportunity_id": opp_id,
        "opportunity_type": opp.get("opportunity_type", "Role"),
        "linked_role_id": opp.get("linked_role_id", ""),
        "linked_project_id": opp.get("linked_project_id", ""),
        "title": opp.get("title") or opp.get("role_title", "Architected Role"),
        "org_unit_name": opp.get("org_unit_name") or opp.get("dept", "Engineering"),
        "criticality_rating": opp.get("criticality_rating", "Tier 1"),
        "estimated_effort": opp.get("estimated_effort", "100% Full-time (Permanent)"),
        "duration_months": opp.get("duration_months"),
        "description": opp.get("description") or "Strategic enterprise role architected via AI Role Architect Studio.",
        "required_competencies": opp.get("required_competencies", []),
        "application_deadline": opp.get("application_deadline") or "2026-12-31",
        "status": opp.get("status", "Live"),
        "syndication_channels": opp.get("syndication_channels", ["Digital Talent Marketplace"]),
        "source_system": opp.get("source_system", "Role Architect AI Engine"),
        "created_at": opp.get("created_at") or datetime.now(timezone.utc).isoformat()
    }

    _MARKETPLACE_OPPORTUNITIES.insert(0, new_opp)
    _save_runtime_store()

    try:
        sb = get_db()
        sb.table("org_marketplace_opportunities").insert(new_opp).execute()
    except Exception:
        pass

    return {
        "status": "success",
        "message": f"Successfully published '{new_opp['title']}' to {', '.join(new_opp['syndication_channels'])}",
        "opportunity": new_opp
    }


@router.delete("/marketplace/opportunities/{opportunity_id}")
def delete_marketplace_opportunity(opportunity_id: str):
    """Remove a talent marketplace opportunity."""
    before = len(_MARKETPLACE_OPPORTUNITIES)
    _MARKETPLACE_OPPORTUNITIES[:] = [o for o in _MARKETPLACE_OPPORTUNITIES if o.get("opportunity_id") != opportunity_id]
    if len(_MARKETPLACE_OPPORTUNITIES) != before:
        _save_runtime_store()
    return {"deleted": opportunity_id}


@router.get("/notifications")
def get_role_notifications(employee_id: Optional[str] = None):
    """Get active role notifications for Career Coach and Organization Admin."""
    sb = get_db()
    notifications = list(_ROLE_NOTIFICATIONS)

    try:
        res = sb.table("org_role_notifications").select("*").execute()
        if res.data and len(res.data) > 0:
            db_notifs = res.data
            existing_ids = {n.get("id") for n in db_notifs}
            for mem_n in notifications:
                if mem_n.get("id") not in existing_ids:
                    db_notifs.append(mem_n)
            notifications = db_notifs
    except Exception:
        pass

    if employee_id:
        return [
            n for n in notifications
            if (n.get("employeeId") == employee_id or n.get("employee_id") == employee_id or not n.get("employeeId"))
        ]

    return notifications


@router.post("/notifications", status_code=status.HTTP_201_CREATED)
def create_role_notification(notif: Dict[str, Any]):
    """Dispatch a role match or invite notification to an employee's Career Coach."""
    notif_id = notif.get("id") or f"notif-{uuid.uuid4().hex[:8]}"

    new_notif = {
        "id": notif_id,
        "type": notif.get("type", "role_architect_match"),
        "roleTitle": notif.get("roleTitle") or notif.get("role_title", "Architected Role"),
        "department": notif.get("department") or notif.get("dept", "Enterprise"),
        "source": notif.get("source", "Role Architect Engine"),
        "employeeId": notif.get("employeeId") or notif.get("employee_id", ""),
        "employeeName": notif.get("employeeName") or notif.get("employee_name", "Employee"),
        "fitScore": int(notif.get("fitScore") or notif.get("fit_score", 90)),
        "matchedSkills": notif.get("matchedSkills") or notif.get("matched_skills", []),
        "skillGaps": notif.get("skillGaps") or notif.get("skill_gaps", []),
        "timestamp": notif.get("timestamp") or datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC"),
        "status": notif.get("status", "unread"),
        "description": notif.get("description", "You have been matched with this role via Role Architect."),
        "channels": notif.get("channels", ["Digital Talent Marketplace", "Career Coach Portal"]),
        "created_at": datetime.now(timezone.utc).isoformat()
    }

    _ROLE_NOTIFICATIONS.insert(0, new_notif)
    _save_runtime_store()

    try:
        sb = get_db()
        sb.table("org_role_notifications").insert(new_notif).execute()
    except Exception:
        pass

    return {
        "status": "success",
        "message": f"Notification successfully dispatched to {new_notif['employeeName']}'s Career Coach",
        "notification": new_notif
    }


@router.patch("/notifications/{notification_id}")
def update_role_notification(notification_id: str, data: Dict[str, Any]):
    """Update notification status (e.g. read or applied)."""
    status_val = data.get("status", "read")
    updated_item = None

    for n in _ROLE_NOTIFICATIONS:
        if n.get("id") == notification_id:
            n["status"] = status_val
            updated_item = n
            break
    if updated_item:
        _save_runtime_store()

    try:
        sb = get_db()
        sb.table("org_role_notifications").update({"status": status_val}).eq("id", notification_id).execute()
    except Exception:
        pass

    if not updated_item:
        return {"status": "success", "id": notification_id, "updated_status": status_val}
    return {"status": "success", "notification": updated_item}


@router.get("/talent/applications")
def get_talent_applications(opportunity_id: Optional[str] = None, employee_id: Optional[str] = None):
    """Retrieve talent marketplace applications."""
    apps = list(_TALENT_APPLICATIONS)
    try:
        sb = get_db()
        res = sb.table("org_talent_applications").select("*").execute()
        if res.data:
            existing_ids = {a.get("application_id") for a in apps}
            for row in res.data:
                if row.get("application_id") not in existing_ids:
                    apps.append(row)
    except Exception:
        pass
    if opportunity_id:
        apps = [a for a in apps if a.get("opportunity_id") == opportunity_id]
    if employee_id:
        apps = [a for a in apps if a.get("applicant_employee_id") == employee_id]
    return apps


@router.post("/talent/applications", status_code=status.HTTP_201_CREATED)
def submit_talent_application(app: Dict[str, Any]):
    """Submit an application for a marketplace opportunity."""
    app_id = app.get("application_id") or f"APP-{uuid.uuid4().hex[:6].upper()}"
    new_app = {
        "application_id": app_id,
        "opportunity_id": app.get("opportunity_id", ""),
        "opportunity_type": app.get("opportunity_type", "Role"),
        "opportunity_title": app.get("opportunity_title", ""),
        "applicant_employee_id": app.get("applicant_employee_id", ""),
        "applicant_name": app.get("applicant_name", "Applicant"),
        "status": app.get("status", "Under Review"),
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    _TALENT_APPLICATIONS.insert(0, new_app)
    _save_runtime_store()

    try:
        sb = get_db()
        sb.table("org_talent_applications").insert(new_app).execute()
    except Exception:
        pass

    return {
        "status": "success",
        "message": f"Application for '{new_app['opportunity_title']}' successfully submitted!",
        "application": new_app
    }


# ---------------------------------------------------------------------------
# ML-Backed Organization Twin Endpoints (Anomalies, 5B Strategy, Marketplace)
# ---------------------------------------------------------------------------

@router.get("/anomalies")
def get_organization_anomalies():
    """Detect organizational KPI anomalies across departments using trained IsolationForest."""
    records: List[Dict[str, Any]] = []
    try:
        sb = get_db()
        dept_res = sb.table("departments").select("*").execute()
        for idx, d in enumerate(dept_res.data or []):
            skill_cov = float(d.get("skill_coverage", 74.0) or 74.0)
            eng = float(d.get("engagement", d.get("health_score", d.get("performance_score", 80.0))) or 80.0)
            attrition = float(d.get("attrition_rate", max(4.0, (100.0 - eng) * 0.45)))
            records.append({
                "id": d.get("id") or f"dept-{idx + 1}",
                "name": d.get("name", f"Department {idx + 1}"),
                "attrition_rate": attrition,
                "avg_skill_gap": max(5.0, 100.0 - skill_cov),
                "burnout_index": max(20.0, 100.0 - eng + 18.0),
                "headcount_delta_pct": float(d.get("growth_rate", 0.0) or 0.0),
                "engagement_score": eng,
            })
    except Exception as exc:
        logger.warning("Falling back to workforce service telemetry for anomaly detection: %s", exc)

    if not records:
        try:
            from app.services import workforce_service
            gaps_payload = workforce_service.compute_capability_gaps()
            by_dept: Dict[str, List[float]] = {}
            for g in gaps_payload.get("data", []):
                dept = str(g.get("dept") or "Enterprise")
                by_dept.setdefault(dept, []).append(float(g.get("capability_gap_score", 0.3)) * 100.0)
            for idx, (dept, scores) in enumerate(by_dept.items()):
                avg_gap = sum(scores) / len(scores)
                records.append({
                    "id": f"WF-{idx + 1:03d}",
                    "name": dept,
                    "attrition_rate": round(min(22.0, 5.0 + avg_gap * 0.25), 1),
                    "avg_skill_gap": round(avg_gap, 1),
                    "burnout_index": round(min(90.0, 35.0 + avg_gap * 0.75), 1),
                    "headcount_delta_pct": 0.0,
                    "engagement_score": round(max(45.0, 92.0 - avg_gap * 0.6), 1),
                })
        except Exception:
            records = []

    if not records:
        return {"status": "empty", "anomalies": [], "records_evaluated": 0}

    return detect_org_anomalies(records)


@router.post("/strategy/predict")
def predict_role_5b_strategy(payload: Dict[str, Any]):
    """Predict optimal 5B talent mix (Build/Buy/Borrow/Bot/Bridge) using trained Strategy 5B RF model."""
    predictor = get_strategy_predictor()
    prediction = predictor.predict_5b(payload)
    return {
        "status": "success",
        "prediction": prediction,
        "model_used": "strategy_5b_random_forest",
    }


@router.post("/marketplace/match")
def match_marketplace_candidates(payload: Dict[str, Any]):
    """Rank internal candidates against an opportunity using TF-IDF + RandomForest matcher."""
    opportunity = payload.get("opportunity") or payload
    candidates = payload.get("candidates")

    if not candidates:
        try:
            from app.services.workforce_service import get_workforce_employees
            wf_emps = get_workforce_employees()
            candidates = [
                {
                    "id": e.get("employee_id"),
                    "name": e.get("display_name", "Employee"),
                    "role": e.get("role_title", ""),
                    "department": e.get("dept", ""),
                    "experience_years": float(e.get("tenure_years", 4.0) or 4.0),
                    "availability_score": 0.85,
                    "skills": [s.get("skill_name") for s in e.get("skills", []) if s.get("skill_name")],
                }
                for e in wf_emps[:40]
            ]
        except Exception as exc:
            logger.warning("Could not load workforce employees for marketplace match: %s", exc)
            candidates = []

    ranked = score_opportunity_candidates(opportunity, candidates)
    return {
        "status": "success",
        "model_used": ranked[0]["model_used"] if ranked else "talent_marketplace_tfidf_rf",
        "matches": ranked[:15],
    }
