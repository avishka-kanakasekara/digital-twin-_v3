"""Promotion Readiness & Bias Check — aggregated, explainable cohort comparison for HR/Managers."""
from __future__ import annotations

from collections import defaultdict
from typing import Any

from app.database import Client


def compute_promotion_bias_report(sb: Client) -> dict[str, Any]:
    """Compare readiness scores across employees aiming for the same target role or department.
    Returns aggregated statistics and flags cohorts with high dispersion or inconsistent outcomes."""
    goals = sb.table("career_goals").select("*").eq("is_active", True).execute().data or []
    if not goals:
        return {
            "total_active_goals": 0,
            "cohorts": [],
            "flags": [],
            "advisory": "No active career goals to compare yet. Insights are advisory only.",
        }

    emp_ids = list({g["employee_id"] for g in goals})
    emps = sb.table("employees").select("id, department, role").in_("id", emp_ids).execute().data or []
    emp_map = {e["id"]: e for e in emps}

    by_role: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for g in goals:
        role = str(g.get("target_role") or "Unspecified").strip()
        emp = emp_map.get(g["employee_id"], {})
        by_role[role].append({
            "readiness": int(g.get("readiness_score") or 0),
            "department": emp.get("department") or "Unknown",
            "visible": bool(g.get("visible_to_manager")),
        })

    cohorts: list[dict[str, Any]] = []
    flags: list[dict[str, Any]] = []
    for role, rows in by_role.items():
        scores = [r["readiness"] for r in rows]
        avg = round(sum(scores) / len(scores), 1)
        min_s = min(scores)
        max_s = max(scores)
        spread = max_s - min_s
        ready_count = sum(1 for s in scores if s >= 80)

        cohorts.append({
            "target_role": role,
            "count": len(rows),
            "avg_readiness": avg,
            "min_readiness": min_s,
            "max_readiness": max_s,
            "spread": spread,
            "ready_count": ready_count,
        })

        if len(rows) >= 2 and spread >= 35:
            flags.append({
                "cohort": role,
                "severity": "warning",
                "reason": f"High readiness dispersion ({min_s}% to {max_s}%, spread {spread}pp) across {len(rows)} candidates.",
                "recommendation": "Review evidence standards and role requirement bars for consistency.",
            })

    cohorts.sort(key=lambda c: (-c["count"], c["target_role"]))
    return {
        "total_active_goals": len(goals),
        "cohorts": cohorts,
        "flags": flags,
        "advisory": "Aggregated statistical comparison only — never an automated promotion decision.",
    }
