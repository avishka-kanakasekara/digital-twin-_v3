"""Learning Recommender, AI Feed with Feedback, and Grounded Learning Assistant."""
from __future__ import annotations

import json
import os
import uuid
from datetime import datetime, timezone
from typing import Any

from app.database import Client


def _ensure_sqlite_feed_feedback(sb: Client) -> None:
    if getattr(sb.db, "dialect", None) != "sqlite":
        return
    try:
        sb.db.execute(
            """CREATE TABLE IF NOT EXISTS learning_feed_feedback (
                id TEXT PRIMARY KEY,
                employee_id TEXT NOT NULL,
                resource_id TEXT NOT NULL,
                relevant INTEGER NOT NULL DEFAULT 1,
                created_at TEXT NOT NULL
            )"""
        )
    except Exception:
        pass


def explain_course_match(course: dict[str, Any], skill: str, current: int, required: int) -> str:
    reasons: list[str] = []
    reasons.append(f"Targets {skill} ({current}→{required})")
    if course.get("is_mandatory"):
        reasons.append("Mandatory compliance")
    if course.get("strategic_priority_flag"):
        reasons.append("Strategic priority")
    if course.get("has_assessment"):
        reasons.append("Includes verified assessment")
    hours = course.get("duration_hours") or 0
    cost = course.get("cost_lkr") or 0
    reasons.append(f"{hours:g}h · {course.get('modality', 'Self-paced')} · {'Free' if cost == 0 else f'LKR {cost:,.0f}'}")
    return " · ".join(reasons)


def get_learning_feed(sb: Client, employee_id: str, gaps: list[dict[str, Any]]) -> dict[str, Any]:
    """Return AI-curated or deterministic learning feed, respecting 'not relevant' feedback."""
    _ensure_sqlite_feed_feedback(sb)
    hidden: set[str] = set()
    try:
        fb = (
            sb.table("learning_feed_feedback")
            .select("resource_id, relevant")
            .eq("employee_id", employee_id)
            .execute()
            .data
            or []
        )
        hidden = {str(r["resource_id"]) for r in fb if not bool(r.get("relevant"))}
    except Exception:
        pass

    top_skills = [str(g.get("skill") or "") for g in gaps[:4] if g.get("skill")]
    source = "deterministic_fallback"
    items: list[dict[str, Any]] = []

    if top_skills and os.getenv("CAREER_MARKET_AI", "true").lower() not in ("false", "0", "no"):
        try:
            from app.services.gemini_safe import ask_gemini_timed

            prompt = (
                f"Suggest 3 concise learning resources (articles, labs, or guides) for these skills: {', '.join(top_skills)}. "
                f"Respond ONLY with JSON array: "
                f'[{{"id":"res-1","title":"...","skill":"...","kind":"Article|Lab|Guide","summary":"...","minutes":20}}]'
            )
            raw = ask_gemini_timed(prompt, timeout=6, fallback="")
            if raw:
                s = raw.find("[")
                e = raw.rfind("]") + 1
                if s >= 0 and e > s:
                    parsed = json.loads(raw[s:e])
                    if isinstance(parsed, list) and parsed:
                        source = "ai_gemini"
                        items = parsed[:4]
        except Exception:
            pass

    if not items:
        skills_seed = top_skills or ["System Design", "Cloud Security", "Python"]
        items = [
            {
                "id": f"feed-{sk.lower().replace(' ', '-')}",
                "title": f"{sk}: Applied Architecture & Practice Lab",
                "skill": sk,
                "kind": "Lab",
                "summary": f"Focused hands-on guide to close your {sk} skill gap before taking the assessment.",
                "minutes": 25,
            }
            for sk in skills_seed[:3]
        ]

    filtered = [it for it in items if str(it.get("id")) not in hidden]
    return {"source": source, "items": filtered}


def record_feed_feedback(
    sb: Client, employee_id: str, resource_id: str, relevant: bool
) -> dict[str, Any]:
    _ensure_sqlite_feed_feedback(sb)
    row = {
        "id": str(uuid.uuid4()),
        "employee_id": employee_id,
        "resource_id": resource_id,
        "relevant": bool(relevant),
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    sb.table("learning_feed_feedback").insert(row).execute()
    return row


def learning_assistant_chat(
    sb: Client,
    employee_id: str,
    message: str,
    gaps: list[dict[str, Any]],
    plans: list[dict[str, Any]],
    courses: list[dict[str, Any]],
) -> dict[str, Any]:
    del sb, employee_id
    top_gap = gaps[0] if gaps else None
    grounding = [
        f"{len(gaps)} active skill gap(s)",
        f"{len(plans)} learning plan(s)",
    ]
    proposed_actions: list[dict[str, Any]] = []
    if top_gap:
        matching = [
            c for c in courses
            if any(str(s.get("skill_name", "")).lower() == str(top_gap.get("skill", "")).lower() for s in c.get("skills", []))
        ]
        if matching:
            c = matching[0]
            proposed_actions.append({
                "id": f"propose-plan-{c['id']}",
                "action_type": "generate_plan",
                "label": f"Generate plan for {top_gap['skill']} ({c['course_title']})",
                "payload": {
                    "source_gap_reference": top_gap["source_gap_reference"],
                    "course_ids": [c["id"]],
                },
            })

    answer = ""
    source = "deterministic_fallback"
    if os.getenv("CAREER_MARKET_AI", "true").lower() not in ("false", "0", "no"):
        try:
            from app.services.gemini_safe import ask_gemini_timed

            prompt = (
                f"You are an internal Learning Assistant. Answer in <=120 words.\n"
                f"Gaps: {json.dumps(gaps[:4], default=str)}\n"
                f"Active plans: {json.dumps([{'title': p.get('title'), 'progress': p.get('progress_pct')} for p in plans[:3]])}\n"
                f"Question: {message}"
            )
            raw = (ask_gemini_timed(prompt, timeout=6, fallback="") or "").strip()
            if raw:
                answer = raw
                source = "ai_gemini"
        except Exception:
            pass

    if not answer:
        if top_gap:
            answer = (
                f"Your top priority gap is **{top_gap['skill']}** "
                f"({top_gap.get('display_current', top_gap.get('current_level'))}/"
                f"{top_gap.get('display_scale', 10)} → "
                f"{top_gap.get('display_required', top_gap.get('required_level'))}/"
                f"{top_gap.get('display_scale', 10)}). "
                f"Generate a plan for this gap, complete the course, and pass the assessment to verify proficiency."
            )
        else:
            answer = "You have no open skill gaps right now. Browse the Catalogue to explore strategic courses."

    return {
        "answer": answer,
        "grounding": grounding,
        "source": source,
        "proposed_actions": proposed_actions,
    }
