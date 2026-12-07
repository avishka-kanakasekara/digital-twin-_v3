"""Employee Twin command center & unified bundle — fast live snapshot across
twin health, career, learning (lr_* tables), XP, peers, and timeline.

No Gemini calls. Every block returns an explicit {status, data, error} envelope
in build_twin_bundle so partial failures surface cleanly without fake zeros.
"""
from __future__ import annotations

import json
import time
from datetime import datetime, timezone
from typing import Any

from app.database import Client
from app.services import privacy_service

_PEER_TYPE = "peer_recommendation"
_CACHE_TTL_SEC = 20.0
_BUNDLE_CACHE: dict[tuple[str, str], tuple[float, dict[str, Any]]] = {}


def invalidate_command_center_cache(employee_id: str | None = None) -> None:
    if employee_id is None:
        _BUNDLE_CACHE.clear()
        return
    keys = [k for k in _BUNDLE_CACHE if k[0] == employee_id]
    for k in keys:
        _BUNDLE_CACHE.pop(k, None)


def _block(fn) -> dict[str, Any]:
    try:
        return {"status": "ok", "data": fn(), "error": None}
    except Exception as exc:
        name = fn.__name__ if hasattr(fn, "__name__") else "block"
        print(f"[command_center] {name} error: {exc}")
        return {"status": "error", "data": None, "error": str(exc)}


def _iso_today_start() -> str:
    return datetime.combine(datetime.now(timezone.utc).date(), datetime.min.time()).replace(
        tzinfo=timezone.utc
    ).isoformat()


def _parse_dt(val: Any) -> datetime | None:
    if not val:
        return None
    try:
        dt = datetime.fromisoformat(str(val).replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt
    except Exception:
        return None


def _freshness_weight(iso_ts: Any, now: datetime) -> float:
    dt = _parse_dt(iso_ts)
    if dt is None:
        return 0.25
    days = max(0, (now - dt).days)
    if days <= 30:
        return 1.0
    if days <= 90:
        return 0.7
    if days <= 180:
        return 0.4
    return 0.15


def compute_twin_health(sb: Client, emp: dict[str, Any], employee_id: str) -> dict[str, Any]:
    """Compute twin health: coverage 40%, evidence quality 30%, freshness 30%."""
    profile_fields = [
        emp.get("full_name"),
        emp.get("email"),
        emp.get("department"),
        emp.get("role"),
        emp.get("team"),
        emp.get("location"),
        emp.get("biography"),
        emp.get("education"),
        emp.get("languages"),
        emp.get("phone"),
        emp.get("headline"),
        emp.get("years_experience"),
    ]
    profile_completeness = int((sum(1 for f in profile_fields if f) / len(profile_fields)) * 100)

    skills = sb.table("skills").select("*").eq("employee_id", employee_id).execute().data or []
    sources = sb.table("knowledge_sources").select("*").eq("employee_id", employee_id).execute().data or []

    total_skills = len(skills)
    verified_skills = sum(1 for s in skills if bool(s.get("verified")))
    evidence_backed = sum(
        1
        for s in skills
        if bool(s.get("evidence_id"))
        or bool(s.get("verified"))
        or int(s.get("endorsements") or 0) > 0
        or str(s.get("source") or "").lower() in ("assessment", "manager", "milestone_evidence", "challenge", "peer")
    )

    # 1. Coverage (0-40): 60% profile completeness + 40% skills with evidence (capped at >=5 skills)
    skill_cov_ratio = min(1.0, evidence_backed / 5.0) if total_skills > 0 else 0.0
    coverage_score = round((profile_completeness / 100.0) * 24.0 + skill_cov_ratio * 16.0, 1)

    # 2. Evidence quality (0-30): verified share of skills
    verified_share = (verified_skills / total_skills) if total_skills > 0 else 0.0
    evidence_quality_score = round(verified_share * 30.0, 1)

    # 3. Freshness (0-30): decay over days since validation for skills and knowledge sources
    now = datetime.now(timezone.utc)
    weights: list[float] = []
    for s in skills:
        weights.append(_freshness_weight(s.get("last_validated_at") or s.get("last_updated"), now))
    for ks in sources:
        weights.append(_freshness_weight(ks.get("last_synced") or ks.get("created_at"), now))
    avg_freshness = (sum(weights) / len(weights)) if weights else 0.0
    freshness_score = round(avg_freshness * 30.0, 1)

    score = min(100, max(0, round(coverage_score + evidence_quality_score + freshness_score)))
    quality_label = "Excellent" if score >= 80 else "Good" if score >= 60 else "Needs Data"

    what_to_add_next: list[str] = []
    if not emp.get("headline"):
        what_to_add_next.append("Add a professional headline in Identity")
    if not emp.get("biography"):
        what_to_add_next.append("Write a short biography to improve twin context")
    if total_skills < 3:
        what_to_add_next.append("Add at least 3 core skills to your Skill DNA")
    unverified = total_skills - verified_skills
    if unverified > 0:
        what_to_add_next.append(f"Review or verify {unverified} pending skill(s) with evidence")
    if len(sources) == 0:
        what_to_add_next.append("Upload a CV, certificate, or project brief in Knowledge")
    if freshness_score < 18 and (skills or sources):
        what_to_add_next.append("Re-validate aging skills or sync fresh documents")

    return {
        "score": score,
        "coverage_score": coverage_score,
        "evidence_quality_score": evidence_quality_score,
        "freshness_score": freshness_score,
        "verified_skills_count": verified_skills,
        "total_skills_count": total_skills,
        "evidence_backed_skills_count": evidence_backed,
        "profile_completeness": profile_completeness,
        "quality_label": quality_label,
        "what_to_add_next": what_to_add_next[:5],
    }


def _skills_summary_data(sb: Client, employee_id: str) -> dict[str, Any]:
    from app.services.skills_service import list_skills

    skills = list_skills(sb, employee_id)
    verified = sum(1 for s in skills if bool(s.get("verified")))
    pending = sum(1 for s in skills if not bool(s.get("verified")) and str(s.get("source") or "").lower() == "document")
    avg_prof = round(sum(s["proficiency"] for s in skills) / len(skills), 1) if skills else 0.0
    top = sorted(skills, key=lambda x: x["proficiency"], reverse=True)[:6]
    return {
        "total": len(skills),
        "verified": verified,
        "pending_review": pending,
        "avg_proficiency": avg_prof,
        "top_skills": top,
    }


def _projects_summary_data(sb: Client, employee_id: str) -> dict[str, Any]:
    rows = sb.table("projects").select("*").eq("employee_id", employee_id).execute().data or []
    completed = [p for p in rows if str(p.get("status") or "").lower() in ("completed", "done")]
    active = [p for p in rows if str(p.get("status") or "").lower() not in ("completed", "done")]
    return {
        "total": len(rows),
        "active": len(active),
        "completed": len(completed),
        "recent": rows[:5],
    }


def _career_block_data(sb: Client, employee_id: str) -> dict[str, Any]:
    goals = (
        sb.table("career_goals")
        .select("*")
        .eq("employee_id", employee_id)
        .eq("is_active", True)
        .limit(1)
        .execute()
        .data
        or []
    )
    if not goals:
        return {
            "has_goal": False,
            "target_role": None,
            "timeline": None,
            "readiness_score": 0,
            "next_action": None,
            "top_gap": None,
            "open_steps": 0,
        }
    goal = goals[0]
    gid = goal["id"]
    steps = (
        sb.table("career_roadmap_steps")
        .select("*")
        .eq("career_goal_id", gid)
        .order("step_order")
        .execute()
        .data
        or []
    )
    open_steps = [s for s in steps if str(s.get("status") or "upcoming") in ("upcoming", "in_progress")]
    next_step = open_steps[0] if open_steps else None
    gaps = (
        sb.table("skill_gaps")
        .select("*")
        .eq("goal_id", gid)
        .order("gap", desc=True)
        .limit(3)
        .execute()
        .data
        or []
    )
    top_gap = gaps[0] if gaps else None
    next_action = None
    if next_step:
        next_action = {
            "title": next_step.get("title"),
            "description": next_step.get("description"),
            "kind": "roadmap",
            "xp_reward": next_step.get("xp_reward") or 75,
            "estimated_hours": next_step.get("estimated_hours") or 0,
        }
    elif top_gap:
        next_action = {
            "title": f"Close the {top_gap.get('skill')} gap",
            "description": top_gap.get("recommended_path"),
            "kind": "skill_gap",
            "xp_reward": 75,
            "estimated_hours": 0,
        }
    return {
        "has_goal": True,
        "target_role": goal.get("target_role"),
        "timeline": goal.get("timeline"),
        "readiness_score": int(goal.get("readiness_score") or 0),
        "next_action": next_action,
        "top_gap": {
            "skill": top_gap.get("skill"),
            "gap": top_gap.get("gap"),
            "current_level": top_gap.get("current_level"),
            "target_level": top_gap.get("target_level"),
            "priority": top_gap.get("priority"),
        } if top_gap else None,
        "open_steps": len(open_steps),
    }


def _learning_block_data(sb: Client, employee_id: str) -> dict[str, Any]:
    """Read learning state from lr_* tables (lr_plans, lr_plan_items, lr_courses, lr_assessments)."""
    plans = (
        sb.table("lr_plans")
        .select("*")
        .eq("employee_id", employee_id)
        .order("created_at", desc=True)
        .execute()
        .data
        or []
    )
    active_plan_row = next(
        (p for p in plans if str(p.get("plan_status") or "").lower() == "active"),
        plans[0] if plans else None,
    )

    plan_items: list[dict[str, Any]] = []
    if active_plan_row:
        plan_items = (
            sb.table("lr_plan_items")
            .select("*")
            .eq("learning_plan_id", active_plan_row["id"])
            .order("sequence_order")
            .execute()
            .data
            or []
        )

    courses_by_id: dict[str, dict[str, Any]] = {}
    course_ids = list({str(it.get("course_id")) for it in plan_items if it.get("course_id")})
    if course_ids:
        c_rows = sb.table("lr_courses").select("*").in_("id", course_ids).execute().data or []
        courses_by_id = {str(c["id"]): c for c in c_rows}

    total_items = len(plan_items)
    completed_items = sum(1 for it in plan_items if str(it.get("status") or "").lower() == "completed")
    progress_pct = int((completed_items / total_items) * 100) if total_items else 0

    next_item_row = next(
        (it for it in plan_items if str(it.get("status") or "").lower() != "completed"),
        None,
    )
    next_item = None
    if next_item_row:
        course = courses_by_id.get(str(next_item_row.get("course_id")), {})
        next_item = {
            "id": next_item_row.get("id"),
            "title": course.get("course_title") or next_item_row.get("course_id") or "Next module",
            "course_id": next_item_row.get("course_id"),
            "status": next_item_row.get("status") or "Recommended",
            "estimated_hours": course.get("duration_hours") or 0,
        }

    mandatory_due = sum(
        1
        for it in plan_items
        if str(it.get("status") or "").lower() != "completed"
        and bool(courses_by_id.get(str(it.get("course_id")), {}).get("is_mandatory"))
    )

    assessments = (
        sb.table("lr_assessments")
        .select("id, passed")
        .eq("employee_id", employee_id)
        .execute()
        .data
        or []
    )
    assessments_passed = sum(1 for a in assessments if bool(a.get("passed")))

    all_completed_items = (
        sb.table("lr_plan_items")
        .select("id")
        .in_("learning_plan_id", [p["id"] for p in plans])
        .eq("status", "Completed")
        .execute()
        .data
        or []
    ) if plans else []

    return {
        "active_plan": {
            "id": active_plan_row["id"],
            "title": active_plan_row.get("title") or "Learning Plan",
            "progress": progress_pct,
            "total_items": total_items,
            "completed_items": completed_items,
        } if active_plan_row else None,
        "next_item": next_item,
        "mandatory_due": mandatory_due,
        "assessments_passed": assessments_passed,
        "courses_completed": len(all_completed_items),
        "courses_in_progress": max(0, total_items - completed_items),
        "active_course": next_item["title"] if next_item else None,
        "active_path": {
            "id": active_plan_row["id"],
            "title": active_plan_row.get("title"),
            "progress": progress_pct,
        } if active_plan_row else None,
        "paths": len(plans),
    }


def _game_block_data(sb: Client, employee_id: str) -> dict[str, Any]:
    from app.services.gamification_engine import ensure_profile

    profile = ensure_profile(sb, employee_id) or {}
    today = _iso_today_start()
    tx = (
        sb.table("xp_transactions")
        .select("category")
        .eq("employee_id", employee_id)
        .gte("created_at", today)
        .execute()
        .data
        or []
    )
    cats = {t.get("category") for t in tx}
    total_players = profile.get("total_players") or 0
    rank = profile.get("company_rank")
    rank_pct = max(1, round((rank / total_players) * 100)) if (rank and total_players) else None
    return {
        "level": profile.get("level") or 1,
        "xp": profile.get("xp") or 0,
        "next_level_xp": profile.get("next_level_xp") or 1000,
        "total_xp_earned": profile.get("total_xp_earned") or 0,
        "title": profile.get("title") or "Newcomer",
        "streak_days": profile.get("streak_days") or 0,
        "company_rank": rank,
        "rank_pct": rank_pct,
        "checked_in_today": "daily_login" in cats or "checkin" in cats,
    }


def _social_block_data(sb: Client, employee_id: str) -> dict[str, Any]:
    received = (
        sb.table("recognitions")
        .select("id", count="exact")
        .eq("employee_id", employee_id)
        .eq("type", _PEER_TYPE)
        .execute()
    )
    given = (
        sb.table("recognitions")
        .select("id", count="exact")
        .eq("awarded_by", employee_id)
        .eq("type", _PEER_TYPE)
        .execute()
    )
    latest = (
        sb.table("recognitions")
        .select("title, description, awarded_by, created_at")
        .eq("employee_id", employee_id)
        .eq("type", _PEER_TYPE)
        .order("created_at", desc=True)
        .limit(1)
        .execute()
        .data
        or []
    )
    latest_from = None
    if latest:
        giver_id = latest[0].get("awarded_by")
        if giver_id:
            g = sb.table("employees").select("full_name").eq("id", giver_id).limit(1).execute().data or []
            if g:
                latest_from = g[0].get("full_name")
    return {
        "received": received.count or 0,
        "given": given.count or 0,
        "latest_from": latest_from,
    }


def _timeline_data(sb: Client, employee_id: str) -> list[dict[str, Any]]:
    entries: list[dict[str, Any]] = []
    try:
        ev_rows = (
            sb.table("twin_events")
            .select("*")
            .eq("employee_id", employee_id)
            .order("created_at", desc=True)
            .limit(15)
            .execute()
            .data
            or []
        )
        for r in ev_rows:
            payload = r.get("payload")
            if isinstance(payload, str):
                try:
                    payload = json.loads(payload)
                except Exception:
                    payload = {}
            payload = payload if isinstance(payload, dict) else {}
            entries.append({
                "id": str(r.get("id")),
                "event_type": r.get("event_type") or "event",
                "title": payload.get("title") or r.get("event_type") or "Twin event",
                "detail": payload.get("detail") or payload.get("skill_name"),
                "module": payload.get("module") or "twin",
                "xp_delta": None,
                "created_at": r.get("created_at") or "",
            })
    except Exception:
        pass

    xp_rows = (
        sb.table("xp_transactions")
        .select("id, amount, reason, category, created_at")
        .eq("employee_id", employee_id)
        .order("created_at", desc=True)
        .limit(12)
        .execute()
        .data
        or []
    )
    for x in xp_rows:
        entries.append({
            "id": str(x.get("id")),
            "event_type": "xp.awarded",
            "title": x.get("reason") or "XP awarded",
            "detail": x.get("category"),
            "module": "gamification",
            "xp_delta": x.get("amount") or 0,
            "created_at": x.get("created_at") or "",
        })

    entries.sort(key=lambda e: str(e.get("created_at") or ""), reverse=True)
    return entries[:20]


def _weekly_focus(health, career, learning, game, social) -> list[dict[str, Any]]:
    items: list[dict[str, Any]] = []
    if not career.get("has_goal"):
        items.append({
            "id": "set-goal",
            "hub": "career",
            "href": "/career-coach",
            "title": "Set a career goal",
            "detail": "Tell Career Coach the role you want so the twin builds your weekly plan.",
            "cta": "Open Career Coach",
            "priority": "critical",
            "done": False,
        })
    elif career.get("next_action"):
        na = career["next_action"]
        items.append({
            "id": "career-next",
            "hub": "career",
            "href": "/career-coach",
            "title": na.get("title") or "Next career step",
            "detail": na.get("description") or f"Toward {career.get('target_role')}",
            "cta": "Continue roadmap",
            "priority": "high",
            "done": False,
            "meta": f"+{na.get('xp_reward') or 0} XP",
        })

    if career.get("top_gap"):
        gap = career["top_gap"]
        skill_q = str(gap.get("skill") or "").strip()
        items.append({
            "id": "close-gap",
            "hub": "learning",
            "href": f"/learning-hub?skill={skill_q}" if skill_q else "/learning-hub",
            "title": f"Close {skill_q} gap",
            "detail": f"{gap.get('current_level')} → {gap.get('target_level')} · Learning Hub has courses for this.",
            "cta": "Open Learning Hub",
            "priority": "high",
            "done": False,
        })
    elif learning.get("next_item"):
        ni = learning["next_item"]
        items.append({
            "id": "learn-next",
            "hub": "learning",
            "href": "/learning-hub",
            "title": f"Continue “{ni.get('title')}”",
            "detail": f"{ni.get('estimated_hours') or 0}h · {ni.get('status')}",
            "cta": "Open Learning Hub",
            "priority": "medium",
            "done": False,
        })

    if not game.get("checked_in_today"):
        items.append({
            "id": "checkin",
            "hub": "dashboard",
            "href": "/employee-twin",
            "title": "Daily twin check-in",
            "detail": "Keep your streak alive and earn +25 XP.",
            "cta": "Check in",
            "priority": "low",
            "done": False,
            "action": "checkin",
            "meta": "+25 XP",
        })

    if (health.get("what_to_add_next") or []):
        items.append({
            "id": "enrich",
            "hub": "dashboard",
            "href": "/employee-twin?tab=skills",
            "title": health["what_to_add_next"][0],
            "detail": "Higher twin health improves Career Coach & Learning accuracy.",
            "cta": "Update twin",
            "priority": "medium",
            "done": False,
        })

    if social.get("received", 0) == 0:
        items.append({
            "id": "give-rec",
            "hub": "peers",
            "href": "/employee-twin?tab=peers",
            "title": "Recommend a colleague",
            "detail": "Peer recognition strengthens both twins and awards XP.",
            "cta": "Open Peers",
            "priority": "low",
            "done": False,
        })

    order = {"critical": 0, "high": 1, "medium": 2, "low": 3}
    items.sort(key=lambda x: order.get(x.get("priority") or "low", 9))
    return items[:4]


def build_twin_bundle(
    sb: Client,
    employee_id: str,
    viewer_role: str = "self",
    *,
    use_cache: bool = True,
) -> dict[str, Any]:
    cache_key = (employee_id, viewer_role)
    now_ts = time.monotonic()
    if use_cache and cache_key in _BUNDLE_CACHE:
        ts, cached = _BUNDLE_CACHE[cache_key]
        if now_ts - ts < _CACHE_TTL_SEC:
            return cached

    emp_rows = sb.table("employees").select("*").eq("id", employee_id).limit(1).execute().data or []
    if not emp_rows:
        return {"ok": False, "detail": "Employee not found"}
    emp = emp_rows[0]
    settings = privacy_service.get_privacy_settings(sb, employee_id)
    filtered_emp, _ = privacy_service.filter_employee_profile(emp, settings, viewer_role)

    profile_blk = {"status": "ok", "data": filtered_emp, "error": None}
    health_blk = _block(lambda: compute_twin_health(sb, emp, employee_id))
    skills_blk = _block(lambda: _skills_summary_data(sb, employee_id)) if privacy_service.can_view_field("skills", settings, viewer_role) else {"status": "ok", "data": None, "error": "Restricted by privacy settings"}
    projects_blk = _block(lambda: _projects_summary_data(sb, employee_id)) if privacy_service.can_view_field("projects", settings, viewer_role) else {"status": "ok", "data": None, "error": "Restricted by privacy settings"}
    career_blk = _block(lambda: _career_block_data(sb, employee_id)) if privacy_service.can_view_field("career_goals", settings, viewer_role) else {"status": "ok", "data": None, "error": "Restricted by privacy settings"}
    learning_blk = _block(lambda: _learning_block_data(sb, employee_id)) if privacy_service.can_view_field("learning_plans", settings, viewer_role) else {"status": "ok", "data": None, "error": "Restricted by privacy settings"}
    game_blk = _block(lambda: _game_block_data(sb, employee_id))
    social_blk = _block(lambda: _social_block_data(sb, employee_id)) if privacy_service.can_view_field("peer_recommendations", settings, viewer_role) else {"status": "ok", "data": None, "error": "Restricted by privacy settings"}
    timeline_blk = _block(lambda: _timeline_data(sb, employee_id))

    focus_blk = _block(
        lambda: _weekly_focus(
            health_blk["data"] or {},
            career_blk["data"] or {},
            learning_blk["data"] or {},
            game_blk["data"] or {},
            social_blk["data"] or {},
        )
    )

    blocks = {
        "profile": profile_blk,
        "health": health_blk,
        "skills_summary": skills_blk,
        "projects_summary": projects_blk,
        "career": career_blk,
        "learning": learning_blk,
        "gamification": game_blk,
        "social": social_blk,
        "weekly_focus": focus_blk,
        "timeline": timeline_blk,
    }
    degraded = [k for k, v in blocks.items() if v["status"] == "error"]

    bundle = {
        "employee_id": employee_id,
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "viewer_role": viewer_role,
        **blocks,
        "data_quality": {
            "degraded_blocks": degraded,
            "is_partial": len(degraded) > 0,
        },
    }
    _BUNDLE_CACHE[cache_key] = (now_ts, bundle)
    return bundle


def build_command_center(sb: Client, employee_id: str) -> dict[str, Any]:
    """Legacy command-center shape backed by the new health & lr_* queries."""
    bundle = build_twin_bundle(sb, employee_id, viewer_role="self", use_cache=False)
    if bundle.get("ok") is False:
        return bundle
    emp = (bundle["profile"]["data"] or {})
    health = bundle["health"]["data"] or {}
    skills = bundle["skills_summary"]["data"] or {}
    projects = bundle["projects_summary"]["data"] or {}
    career = bundle["career"]["data"] or {}
    learning = bundle["learning"]["data"] or {}
    game = bundle["gamification"]["data"] or {}
    social = bundle["social"]["data"] or {}
    timeline = bundle["timeline"]["data"] or []

    return {
        "employee_id": employee_id,
        "employee_name": emp.get("full_name"),
        "role": emp.get("role"),
        "department": emp.get("department"),
        "generated_at": bundle["generated_at"],
        "twin": {
            "health": health.get("score", 0),
            "completeness": health.get("profile_completeness", 0),
            "ai_confidence": int(emp.get("ai_confidence") or 0),
            "knowledge_freshness": "High" if (health.get("freshness_score") or 0) >= 22 else "Medium" if (health.get("freshness_score") or 0) >= 12 else "Low",
            "knowledge_sources": 0,
            "skills": skills.get("total", 0),
            "projects_total": projects.get("total", 0),
            "projects_active": projects.get("active", 0),
            "missing": health.get("what_to_add_next", [])[:4],
            "quality": health.get("quality_label", "Needs Data"),
        },
        "career": career,
        "learning": learning,
        "gamification": game,
        "social": social,
        "weekly_focus": bundle["weekly_focus"]["data"] or [],
        "activity": [
            {
                "amount": t.get("xp_delta") or 0,
                "reason": t.get("title") or "Activity",
                "category": t.get("detail") or t.get("module") or "general",
                "emoji": "⚡",
                "created_at": t.get("created_at"),
            }
            for t in timeline[:8]
            if t.get("xp_delta")
        ],
        "checked_in_today": bool(game.get("checked_in_today")),
    }


def daily_checkin(sb: Client, employee_id: str) -> dict[str, Any]:
    from app.services.gamification_engine import award_xp, ensure_profile
    from app.services import events

    ensure_profile(sb, employee_id)
    today_key = datetime.now(timezone.utc).date().isoformat()
    today = _iso_today_start()
    existing = (
        sb.table("xp_transactions")
        .select("id")
        .eq("employee_id", employee_id)
        .in_("category", ["daily_login", "checkin"])
        .gte("created_at", today)
        .limit(1)
        .execute()
        .data
        or []
    )
    if existing:
        return {"already": True, "xp_awarded": 0, "command_center": build_command_center(sb, employee_id)}

    award_xp(
        sb,
        employee_id,
        25,
        "Daily twin check-in",
        "daily_login",
        "✅",
        _skip_rank_recalc=True,
        idempotency_key=f"checkin:{today_key}",
    )
    events.publish(
        sb,
        "checkin.done",
        employee_id,
        {"title": "Completed daily twin check-in", "module": "gamification"},
        idempotency_key=f"checkin:{today_key}",
    )
    return {"already": False, "xp_awarded": 25, "command_center": build_command_center(sb, employee_id)}
