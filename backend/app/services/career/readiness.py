"""Explainable Readiness Engine — weighted components, snapshots, and 'what moved it'."""
from __future__ import annotations

import json
import uuid
from datetime import datetime, timezone
from typing import Any

from app.database import Client

# Single authoritative config for readiness component weights (sum = 100)
READINESS_WEIGHTS: dict[str, int] = {
    "skills_fit": 45,
    "learning_progress": 20,
    "projects": 15,
    "experience": 10,
    "certifications": 10,
}


def _ensure_sqlite_snapshot_table(sb: Client) -> None:
    if getattr(sb.db, "dialect", None) != "sqlite":
        return
    try:
        sb.db.execute(
            """CREATE TABLE IF NOT EXISTS promotion_readiness_snapshots (
                id TEXT PRIMARY KEY,
                employee_id TEXT NOT NULL,
                goal_id TEXT NOT NULL,
                score INTEGER NOT NULL,
                components TEXT NOT NULL DEFAULT '[]',
                delta_reason TEXT,
                created_at TEXT NOT NULL
            )"""
        )
    except Exception:
        pass


def compute_readiness_breakdown(
    *,
    requirements: list[dict[str, Any]],
    employee: dict[str, Any],
    projects: list[dict[str, Any]],
    certifications: list[dict[str, Any]],
    learning_progress_pct: float,
) -> dict[str, Any]:
    """Compute weighted explainable readiness score across 5 components."""
    total_req = len(requirements)
    if total_req > 0:
        skill_ratios = [
            min(1.0, (r.get("current") or 0) / max(1, r.get("required") or 1))
            for r in requirements
        ]
        skills_score = round((sum(skill_ratios) / total_req) * 100)
        met_count = sum(1 for r in requirements if (r.get("gap") or 0) == 0)
        skills_expl = f"Met {met_count} of {total_req} role skill requirements."
    else:
        skills_score = 0
        skills_expl = "No role requirements available to score skills fit."

    years_exp = float(employee.get("years_experience") or 0)
    exp_score = min(100, round((years_exp / 5.0) * 100)) if years_exp > 0 else 20
    exp_expl = f"{years_exp:g} years of experience recorded (5y benchmark)."

    completed_projects = sum(
        1 for p in projects if str(p.get("status") or "").lower() in ("completed", "done")
    )
    active_projects = len(projects) - completed_projects
    proj_score = min(100, completed_projects * 35 + active_projects * 15)
    proj_expl = f"{completed_projects} completed and {active_projects} active project(s)."

    cert_count = len(certifications)
    cert_score = min(100, cert_count * 40)
    cert_expl = f"{cert_count} certification(s) recorded on your twin."

    learn_score = max(0, min(100, round(learning_progress_pct)))
    learn_expl = f"{learn_score}% progress across linked Learning Hub items."

    components = [
        {
            "key": "skills_fit",
            "name": "Skills Fit",
            "weight": READINESS_WEIGHTS["skills_fit"],
            "score": skills_score,
            "weighted_points": round(skills_score * READINESS_WEIGHTS["skills_fit"] / 100, 1),
            "explanation": skills_expl,
        },
        {
            "key": "learning_progress",
            "name": "Learning Progress",
            "weight": READINESS_WEIGHTS["learning_progress"],
            "score": learn_score,
            "weighted_points": round(learn_score * READINESS_WEIGHTS["learning_progress"] / 100, 1),
            "explanation": learn_expl,
        },
        {
            "key": "projects",
            "name": "Project Exposure",
            "weight": READINESS_WEIGHTS["projects"],
            "score": proj_score,
            "weighted_points": round(proj_score * READINESS_WEIGHTS["projects"] / 100, 1),
            "explanation": proj_expl,
        },
        {
            "key": "experience",
            "name": "Experience",
            "weight": READINESS_WEIGHTS["experience"],
            "score": exp_score,
            "weighted_points": round(exp_score * READINESS_WEIGHTS["experience"] / 100, 1),
            "explanation": exp_expl,
        },
        {
            "key": "certifications",
            "name": "Certifications",
            "weight": READINESS_WEIGHTS["certifications"],
            "score": cert_score,
            "weighted_points": round(cert_score * READINESS_WEIGHTS["certifications"] / 100, 1),
            "explanation": cert_expl,
        },
    ]
    overall = min(100, max(0, round(sum(c["weighted_points"] for c in components))))
    return {
        "overall_score": overall,
        "weights": dict(READINESS_WEIGHTS),
        "components": components,
    }


def record_readiness_snapshot(
    sb: Client,
    employee_id: str,
    goal_id: str,
    breakdown: dict[str, Any],
) -> tuple[list[dict[str, Any]], str | None]:
    """Persist snapshot when score changes and return (recent_snapshots, what_moved_it)."""
    _ensure_sqlite_snapshot_table(sb)
    score = int(breakdown["overall_score"])
    what_moved: str | None = None
    try:
        prev_rows = (
            sb.table("promotion_readiness_snapshots")
            .select("*")
            .eq("employee_id", employee_id)
            .eq("goal_id", goal_id)
            .order("created_at", desc=True)
            .limit(10)
            .execute()
            .data
            or []
        )
        latest = prev_rows[0] if prev_rows else None
        if latest is None or int(latest.get("score") or 0) != score:
            delta = score - int(latest.get("score") or 0) if latest else score
            reason = (
                f"Readiness {'increased' if delta >= 0 else 'changed'} by {delta:+d}% (now {score}%)"
                if latest
                else f"Initial readiness baseline recorded at {score}%"
            )
            what_moved = reason
            row = {
                "id": str(uuid.uuid4()),
                "employee_id": employee_id,
                "goal_id": goal_id,
                "score": score,
                "components": json.dumps(breakdown["components"])
                if getattr(sb.db, "dialect", None) == "sqlite"
                else breakdown["components"],
                "delta_reason": reason,
                "created_at": datetime.now(timezone.utc).isoformat(),
            }
            sb.table("promotion_readiness_snapshots").insert(row).execute()
            prev_rows = [row, *prev_rows][:10]
        else:
            what_moved = latest.get("delta_reason")
        return prev_rows, what_moved
    except Exception:
        return [], None
