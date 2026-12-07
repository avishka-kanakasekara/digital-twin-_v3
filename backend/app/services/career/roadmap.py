"""Roadmap generation (Gemini with schema validation + deterministic fallback),
rescheduling, and automatic advancement when Learning items complete."""
from __future__ import annotations

import json
import os
from datetime import date
from typing import Any

from pydantic import BaseModel, Field

from app.database import Client


class RoadmapStepProposal(BaseModel):
    title: str = Field(min_length=3, max_length=160)
    description: str = Field(min_length=5, max_length=500)
    estimated_hours: int = Field(default=6, ge=1, le=80)
    phase: str = Field(default="apply", pattern="^(learn|apply|prove)$")


class RoadmapAIResponse(BaseModel):
    steps: list[RoadmapStepProposal] = Field(min_length=1, max_length=6)


def generate_ai_roadmap_suggestions(
    target_role: str,
    gaps: list[dict[str, Any]],
) -> dict[str, Any]:
    """Generate validated AI roadmap suggestions via gemini_safe, or deterministic fallback."""
    gap_names = [str(g.get("skill") or "") for g in gaps[:5] if g.get("skill")]
    if not gap_names:
        return {"source": "deterministic_fallback", "steps": []}

    if os.getenv("CAREER_MARKET_AI", "true").lower() not in ("false", "0", "no"):
        try:
            from app.services.gemini_safe import ask_gemini_timed

            prompt = (
                f"Generate 3 practical career roadmap steps for an employee targeting '{target_role}' "
                f"to close these skill gaps: {', '.join(gap_names)}. "
                f"Respond ONLY with JSON matching: "
                f'{{"steps":[{{"title":"...","description":"...","estimated_hours":6,"phase":"learn|apply|prove"}}]}}'
            )
            raw = ask_gemini_timed(prompt, timeout=8, fallback="")
            if raw:
                start = raw.find("{")
                end = raw.rfind("}") + 1
                if start >= 0 and end > start:
                    parsed = RoadmapAIResponse.model_validate(json.loads(raw[start:end]))
                    return {
                        "source": "ai_gemini",
                        "steps": [s.model_dump() for s in parsed.steps],
                    }
        except Exception:
            pass

    # Deterministic fallback
    fallback_steps = [
        RoadmapStepProposal(
            title=f"Build hands-on {skill} project artifact",
            description=f"Apply {skill} in a scoped deliverable and attach evidence for review.",
            estimated_hours=8,
            phase="apply",
        ).model_dump()
        for skill in gap_names[:3]
    ]
    return {"source": "deterministic_fallback", "steps": fallback_steps}


def reschedule_step(sb: Client, employee_id: str, step_id: str, new_due_window: str) -> dict[str, Any] | None:
    goals = sb.table("career_goals").select("id").eq("employee_id", employee_id).eq("is_active", True).limit(1).execute().data or []
    if not goals:
        return None
    rows = (
        sb.table("career_roadmap_steps")
        .select("*")
        .eq("id", step_id)
        .eq("career_goal_id", goals[0]["id"])
        .limit(1)
        .execute()
        .data
        or []
    )
    if not rows:
        return None
    date.fromisoformat(new_due_window)  # validate ISO date
    sb.table("career_roadmap_steps").update({"due_window": new_due_window}).eq("id", step_id).execute()
    return {**rows[0], "due_window": new_due_window}


def advance_linked_steps_for_learning(sb: Client, employee_id: str, item_id: str) -> int:
    """When a Learning plan item completes, advance any linked 'learn' roadmap step."""
    items = sb.table("lr_plan_items").select("*").eq("id", item_id).limit(1).execute().data or []
    if not items:
        return 0
    plan_rows = sb.table("lr_plans").select("*").eq("id", items[0].get("learning_plan_id")).limit(1).execute().data or []
    if not plan_rows:
        return 0
    source_gap_ref = plan_rows[0].get("source_gap_reference")
    goals = sb.table("career_goals").select("id").eq("employee_id", employee_id).eq("is_active", True).limit(1).execute().data or []
    if not goals:
        return 0
    steps = (
        sb.table("career_roadmap_steps")
        .select("*")
        .eq("career_goal_id", goals[0]["id"])
        .eq("step_type", "learning")
        .execute()
        .data
        or []
    )
    advanced = 0
    for s in steps:
        if source_gap_ref and s.get("related_skill_gap_id") == source_gap_ref and s.get("status") == "upcoming":
            sb.table("career_roadmap_steps").update({"status": "in_progress"}).eq("id", s["id"]).execute()
            advanced += 1
    return advanced
