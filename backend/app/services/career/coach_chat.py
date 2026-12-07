"""Grounded Career Coach chat with proposed actions requiring explicit confirmation."""
from __future__ import annotations

import json
import os
from typing import Any

from app.database import Client


def propose_actions_from_question(question: str, plan: dict[str, Any]) -> list[dict[str, Any]]:
    q = (question or "").lower()
    proposals: list[dict[str, Any]] = []
    if any(k in q for k in ("check in", "check-in", "log hours", "hours", "practiced")):
        top_req = next((r["skill"] for r in (plan.get("requirements") or []) if r.get("gap", 0) > 0), None)
        proposals.append({
            "id": "propose-checkin",
            "action_type": "create_checkin",
            "label": f"Log 2h check-in" + (f" for {top_req}" if top_req else ""),
            "payload": {"hours": 2, "skill": top_req, "note": "Logged via Career Coach"},
        })
    if any(k in q for k in ("schedule", "hours per week", "behind", "pace")):
        proposals.append({
            "id": "propose-hours",
            "action_type": "raise_hours",
            "label": "Raise weekly target by +2 hours",
            "payload": {"delta_hours": 2},
        })
    return proposals


def answer_coach_question(
    sb: Client,
    employee_id: str,
    question: str,
    history: list[dict[str, Any]],
    plan: dict[str, Any],
) -> dict[str, Any]:
    del sb, employee_id, history
    goal = plan.get("goal")
    if not goal:
        return {
            "answer": "Set a target role first. I can then tell you which skills to build and in what order.",
            "grounding": [],
            "source": "deterministic_fallback",
            "proposed_actions": [],
        }

    readiness = plan.get("readiness") or {}
    timeline = plan.get("timeline") or {}
    reqs = plan.get("requirements") or []
    gaps = [r for r in reqs if (r.get("gap") or 0) > 0]
    grounding = [
        f"Goal: {goal.get('target_role')} ({readiness.get('pct', 0)}% ready)",
        f"Open gaps: {', '.join(g['skill'] for g in gaps[:4]) or 'None'}",
        f"Pace: {timeline.get('pace', 'on_track')} · {timeline.get('hours_remaining', 0)}h remaining",
    ]
    proposed_actions = propose_actions_from_question(question, plan)

    answer = ""
    source = "deterministic_fallback"
    if os.getenv("CAREER_MARKET_AI", "true").lower() not in ("false", "0", "no"):
        try:
            from app.services.gemini_safe import ask_gemini_timed

            facts = {
                "target_role": goal.get("target_role"),
                "readiness": readiness,
                "open_gaps": [{"skill": g["skill"], "current": g["current"], "required": g["required"]} for g in gaps[:6]],
                "next_action": plan.get("next_action"),
                "timeline": timeline,
            }
            prompt = (
                "You are an internal Career Coach. Answer in <=160 words using ONLY these facts:\n"
                f"{json.dumps(facts)}\n"
                f"Question: {question}"
            )
            raw = (ask_gemini_timed(prompt, timeout=10, fallback="") or "").strip()
            if raw:
                answer = raw
                source = "ai_gemini"
        except Exception:
            pass

    if not answer:
        if gaps:
            top = gaps[0]
            answer = (
                f"For **{goal.get('target_role')}**, your readiness is **{readiness.get('pct', 0)}%**. "
                f"Your highest-priority gap is **{top['skill']}** ({top['current']}/10 → {top['required']}/10). "
                f"You have {timeline.get('hours_remaining', 0)}h remaining; focus on completing your next milestone."
            )
        else:
            answer = (
                f"You meet all skill requirements for **{goal.get('target_role')}** "
                f"({readiness.get('pct', 0)}% readiness). Submit evidence on remaining milestones to finalize."
            )

    return {
        "answer": answer,
        "grounding": grounding,
        "source": source,
        "proposed_actions": proposed_actions,
    }
