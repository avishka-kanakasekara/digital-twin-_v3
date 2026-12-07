from __future__ import annotations
"""
Gamification router — XP, leaderboard, challenges, achievements, rewards, admin.
Operational data is stored in Microsoft Fabric SQL Database. Gamification rules live in gamification_engine.
"""

import uuid
from datetime import datetime, timezone, timedelta
from fastapi import APIRouter, Depends, HTTPException, status, UploadFile, File
from typing import Optional

from app.database import get_db
from app.services.authorization import settings_enforce
from app.services.gamification import (
    anti_gaming,
    audit as gamification_audit,
    challenges as gamification_challenges,
    leaderboard as gamification_leaderboard,
    ledger as gamification_ledger,
    levels as gamification_levels,
    missions as gamification_missions,
    rewards as gamification_rewards,
    streaks as gamification_streaks,
)
from app.utils.auth import get_optional_employee
from app.schemas.gamification import (
    GamificationProfileResponse,
    LeaderboardEntry,
    ChallengeResponse,
    ChallengeProgressUpdate,
    ChallengeVerifyRequest,
    AchievementResponse,
    XPTransactionResponse,
    RecentActivityResponse,
    StreakResponse,
    StreakCalendarDay,
    RewardItemResponse,
    ChallengeCreateWithSteps,
    ChallengeDetailResponse,
    ChallengeStepResponse,
    SubmitStepRequest,
    EvaluationResponse,
    ManualReviewRequest,
    RecommendationsResponse,
    GenerateChallengeRequest,
    HintRequest,
    HintResponse,
    SkillProgressItem,
)
from app.services.gamification_engine import (
    award_xp,
    check_achievement_unlocks,
    _recalculate_ranks,
    fire_gamification_event,
    ensure_profile,
    _award_daily_activity_xp,
)

router = APIRouter(prefix="/api/gamification", tags=["Gamification"])


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _parse_dt(dt_str: str | None) -> datetime | None:
    if not dt_str:
        return None
    try:
        dt = datetime.fromisoformat(dt_str)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt
    except (ValueError, TypeError):
        return None


def _passed_step_ids(sb, employee_id: str, step_ids: list[str]) -> set[str]:
    """Return step IDs the employee has passed (latest evaluation)."""
    if not step_ids:
        return set()

    latest_sub_by_step: dict[str, dict] = {}
    for i in range(0, len(step_ids), 80):
        chunk = step_ids[i : i + 80]
        subs = (
            sb.table("submissions")
            .select("id, step_id, submitted_at")
            .eq("employee_id", employee_id)
            .in_("step_id", chunk)
            .order("submitted_at", desc=True)
            .execute()
            .data
            or []
        )
        for sub in subs:
            sid = sub.get("step_id")
            if sid and sid not in latest_sub_by_step:
                latest_sub_by_step[sid] = sub

    sub_ids = [s["id"] for s in latest_sub_by_step.values()]
    latest_eval_by_sub: dict[str, dict] = {}
    for i in range(0, len(sub_ids), 80):
        chunk = sub_ids[i : i + 80]
        evals = (
            sb.table("evaluations")
            .select("submission_id, pass, evaluated_at")
            .in_("submission_id", chunk)
            .order("evaluated_at", desc=True)
            .execute()
            .data
            or []
        )
        for ev in evals:
            sid = ev.get("submission_id")
            if sid and sid not in latest_eval_by_sub:
                latest_eval_by_sub[sid] = ev

    passed: set[str] = set()
    for step_id, sub in latest_sub_by_step.items():
        ev = latest_eval_by_sub.get(sub["id"])
        if ev and ev.get("pass"):
            passed.add(step_id)
    return passed


def _compute_streak_from_days(active_days: set[str]) -> tuple[int, int]:
    """Compute current + longest streak from YYYY-MM-DD activity day keys."""
    if not active_days:
        return 0, 0
    today = _utc_now().date()
    current = 0
    cursor = today
    # Allow streak to count yesterday if no activity yet today
    if cursor.strftime("%Y-%m-%d") not in active_days:
        cursor = today - timedelta(days=1)
    while cursor.strftime("%Y-%m-%d") in active_days:
        current += 1
        cursor -= timedelta(days=1)

    longest = 0
    run = 0
    sorted_days = sorted(active_days)
    prev = None
    for day_str in sorted_days:
        day = datetime.strptime(day_str, "%Y-%m-%d").date()
        if prev and day == prev + timedelta(days=1):
            run += 1
        else:
            run = 1
        longest = max(longest, run)
        prev = day
    return current, longest


# ─── Player Profile ───────────────────────────────────────────

def _require_role(viewer: dict | None, allowed: set[str]) -> None:
    if not settings_enforce():
        return
    if not viewer:
        raise HTTPException(status_code=401, detail="Not authenticated")
    role = str(viewer.get("access_role") or viewer.get("role") or "employee").strip().lower()
    if role not in allowed:
        raise HTTPException(status_code=403, detail="Forbidden")


@router.get("/levels")
def get_level_curve():
    """Return the canonical level curve and titles."""
    return {"levels": gamification_levels.level_curve_summary()}


@router.get("/{employee_id}/ledger")
def get_xp_ledger(
    employee_id: str,
    module: str | None = None,
    category: str | None = None,
    from_date: str | None = None,
    to_date: str | None = None,
    limit: int = 100,
):
    """Filterable XP ledger with source module, source type, and source_id."""
    sb = get_db()
    gamification_ledger.ensure_sqlite_ledger_schema(sb)
    q = sb.table("xp_ledger").select("*").eq("employee_id", employee_id).order("created_at", desc=True).limit(limit)
    if module:
        q = q.eq("source_module", module)
    if category:
        q = q.eq("category", category)
    if from_date:
        q = q.gte("created_at", from_date)
    if to_date:
        q = q.lte("created_at", to_date)
    return {"entries": q.execute().data or []}


@router.get("/{employee_id}/missions/generated")
def get_generated_missions(employee_id: str):
    """Daily, weekly, and personal missions generated from real Twin state."""
    sb = get_db()
    return {"missions": gamification_missions.generate_missions_for_employee(sb, employee_id)}


@router.get("/{employee_id}/privacy")
def get_privacy(employee_id: str):
    return gamification_leaderboard.get_privacy_preferences(get_db(), employee_id)


@router.patch("/{employee_id}/privacy")
def update_privacy(employee_id: str, data: dict):
    return gamification_leaderboard.update_privacy_preferences(get_db(), employee_id, data)


@router.get("/{employee_id}/profile", response_model=GamificationProfileResponse)
def get_gamification_profile(employee_id: str):
    """Get gamification profile for an employee."""
    sb = get_db()

    profile = ensure_profile(sb, employee_id)
    if not profile:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Employee not found")
    try:
        _award_daily_activity_xp(sb, employee_id)
        refreshed = sb.table("gamification_profiles").select("*").eq("employee_id", employee_id).execute()
        if refreshed.data:
            profile = refreshed.data[0]
    except Exception:
        pass

    # Recompute streak from live XP ledger so hero stats aren't seeded leftovers
    try:
        since = (_utc_now() - timedelta(days=180)).isoformat()
        tx_rows = sb.table("xp_transactions").select("amount, created_at").eq(
            "employee_id", employee_id
        ).gte("created_at", since).execute().data or []
        active_days = set()
        for tx in tx_rows:
            if int(tx.get("amount") or 0) <= 0:
                continue
            dt = _parse_dt(tx.get("created_at"))
            if dt:
                active_days.add(dt.strftime("%Y-%m-%d"))
        live_streak, live_longest = _compute_streak_from_days(active_days)
        profile = {
            **profile,
            "streak_days": live_streak,
            "longest_streak": max(live_longest, live_streak),
        }
        sb.table("gamification_profiles").update({
            "streak_days": live_streak,
            "longest_streak": max(live_longest, live_streak),
            "updated_at": _utc_now().isoformat(),
        }).eq("employee_id", employee_id).execute()
    except Exception:
        pass

    emp_result = sb.table("employees").select("full_name, initials, department").eq("id", employee_id).execute()
    emp = emp_result.data[0] if emp_result.data else {}

    total_result = sb.table("gamification_profiles").select("id", count="exact").execute()
    total = total_result.count or 0

    dept_count = 0
    if emp.get("department"):
        dept_result = (
            sb.table("gamification_profiles")
            .select("id, employees!inner(department)", count="exact")
            .eq("employees.department", emp["department"])
            .execute()
        )
        dept_count = dept_result.count or 0

    return GamificationProfileResponse(
        employee_id=employee_id,
        name=emp.get("full_name", ""),
        initials=emp.get("initials", ""),
        level=profile.get("level", 1),
        xp=profile.get("xp", 0),
        next_level_xp=profile.get("next_level_xp", 1000),
        total_xp_earned=profile.get("total_xp_earned", 0),
        company_rank=profile.get("company_rank"),
        department_rank=profile.get("department_rank"),
        total_players=total,
        department_players=dept_count,
        streak_days=profile.get("streak_days", 0),
        longest_streak=profile.get("longest_streak", 0),
        title=profile.get("title", "Newcomer"),
    )


# ─── Leaderboard ──────────────────────────────────────────────

@router.get("/leaderboard", response_model=list[LeaderboardEntry])
def get_leaderboard(
    department: str | None = None,
    scope: str = "company",
    period: str = "all_time",
    limit: int = 10,
    current_employee_id: str | None = None,
):
    """Opt-in leaderboard across company, department, or team for weekly, monthly, or all-time."""
    sb = get_db()
    rows = gamification_leaderboard.get_scoped_leaderboard(
        sb,
        scope=scope,
        period=period,
        department=department,
        viewer_id=current_employee_id,
        limit=limit,
    )
    return [
        LeaderboardEntry(
            rank=r["rank"],
            name=r["full_name"],
            initials=r["initials"],
            level=r["level"],
            xp=r["xp"],
            department=r["department"],
            badge=r["badge"],
            trend=r["trend"],
            is_me=r["is_current_user"],
        )
        for r in rows
    ]


# ─── Challenges ────────────────────────────────────────────────

@router.get("/{employee_id}/challenges", response_model=list[ChallengeResponse])
def get_challenges(employee_id: str):
    """Get active challenges with employee progress (batched — no N+1)."""
    sb = get_db()

    challenges = (
        sb.table("challenges")
        .select("*")
        .eq("is_active", True)
        .order("end_date")
        .execute()
        .data
        or []
    )
    if not challenges:
        return []

    challenge_ids = [ch["id"] for ch in challenges]

    emp_prog = (
        sb.table("challenge_progress")
        .select("*")
        .eq("employee_id", employee_id)
        .in_("challenge_id", challenge_ids)
        .execute()
        .data
        or []
    )
    prog_by_ch = {p["challenge_id"]: p for p in emp_prog}

    all_prog = (
        sb.table("challenge_progress")
        .select("challenge_id")
        .in_("challenge_id", challenge_ids)
        .execute()
        .data
        or []
    )
    part_counts: dict[str, int] = {}
    for row in all_prog:
        cid = row.get("challenge_id")
        if cid:
            part_counts[cid] = part_counts.get(cid, 0) + 1

    steps = (
        sb.table("challenge_steps")
        .select("id, challenge_id")
        .in_("challenge_id", challenge_ids)
        .execute()
        .data
        or []
    )
    steps_by_ch: dict[str, list] = {}
    all_step_ids: list[str] = []
    for s in steps:
        steps_by_ch.setdefault(s["challenge_id"], []).append(s)
        all_step_ids.append(s["id"])

    passed_by_step: dict[str, bool] = {}
    if all_step_ids:
        latest_sub_by_step: dict[str, dict] = {}
        for i in range(0, len(all_step_ids), 80):
            chunk = all_step_ids[i : i + 80]
            subs = (
                sb.table("submissions")
                .select("id, step_id, submitted_at")
                .eq("employee_id", employee_id)
                .in_("step_id", chunk)
                .order("submitted_at", desc=True)
                .execute()
                .data
                or []
            )
            for sub in subs:
                sid = sub.get("step_id")
                if sid and sid not in latest_sub_by_step:
                    latest_sub_by_step[sid] = sub

        sub_ids = [s["id"] for s in latest_sub_by_step.values()]
        latest_eval_by_sub: dict[str, dict] = {}
        for i in range(0, len(sub_ids), 80):
            chunk = sub_ids[i : i + 80]
            evals = (
                sb.table("evaluations")
                .select("submission_id, pass, evaluated_at")
                .in_("submission_id", chunk)
                .order("evaluated_at", desc=True)
                .execute()
                .data
                or []
            )
            for ev in evals:
                sid = ev.get("submission_id")
                if sid and sid not in latest_eval_by_sub:
                    latest_eval_by_sub[sid] = ev

        for step_id, sub in latest_sub_by_step.items():
            ev = latest_eval_by_sub.get(sub["id"])
            passed_by_step[step_id] = bool(ev and ev.get("pass"))

    result_list = []
    now = _utc_now()
    for ch in challenges:
        cid = ch["id"]
        ch_steps = steps_by_ch.get(cid, [])
        prog = prog_by_ch.get(cid)

        if ch_steps:
            total = len(ch_steps)
            passed = sum(1 for s in ch_steps if passed_by_step.get(s["id"]))
            progress = int((passed / total) * 100) if total else 0
            completed = total > 0 and passed == total
        else:
            progress = prog["progress"] if prog else 0
            completed = bool(prog.get("completed")) if prog else False

        days_left = 0
        end_date = _parse_dt(ch.get("end_date"))
        if end_date:
            days_left = max(0, (end_date - now).days)

        result_list.append(ChallengeResponse(
            id=ch["id"],
            title=ch["title"],
            description=ch.get("description"),
            xp_reward=ch.get("xp_reward", 0),
            bonus_badge=ch.get("bonus_badge"),
            difficulty=ch.get("difficulty"),
            type=ch.get("type"),
            category=ch.get("category"),
            color=ch.get("color"),
            days_left=days_left,
            progress=progress,
            completed=completed,
            participants=part_counts.get(cid, 0),
            is_active=ch.get("is_active", True),
        ))

    return result_list


@router.post("/{employee_id}/challenges/{challenge_id}/progress")
def update_challenge_progress(
    employee_id: str,
    challenge_id: str,
    data: ChallengeProgressUpdate,
):
    """Update challenge progress manually. Auto-completes and awards XP at 100%."""
    sb = get_db()

    prog_result = sb.table("challenge_progress").select("*").eq(
        "employee_id", employee_id
    ).eq("challenge_id", challenge_id).execute()

    if not prog_result.data:
        prog_data = {
            "id": str(uuid.uuid4()),
            "employee_id": employee_id,
            "challenge_id": challenge_id,
            "progress": min(100, data.progress),
            "completed": False,
        }
        sb.table("challenge_progress").insert(prog_data).execute()
        prog = prog_data
    else:
        prog = prog_result.data[0]
        if prog.get("completed"):
            return {"status": "already_completed", "progress": 100, "completed": True}
        new_progress = min(100, data.progress)
        sb.table("challenge_progress").update({"progress": new_progress}).eq(
            "id", prog["id"]
        ).execute()
        prog["progress"] = new_progress

    completed = prog.get("completed", False)

    return {"status": "updated", "progress": prog["progress"], "completed": completed, "pending_verification": prog["progress"] == 100 and not completed}


# ─── Verification ──────────────────────────────────────────────

@router.get("/admin/pending-verifications")
def get_pending_verifications(viewer: dict | None = Depends(get_optional_employee)):
    """Get all challenges that have reached 100% progress but are not yet verified (completed=False)."""
    _require_role(viewer, {"manager", "admin", "hr", "organization"})
    sb = get_db()
    
    # We join challenge_progress with challenges and employees
    # Joined selects require FK relationships
    res = sb.table("challenge_progress").select(
        "id, employee_id, challenge_id, progress, completed, "
        "challenges!left(title, xp_reward), "
        "employees!left(full_name)"
    ).eq("progress", 100).eq("completed", False).execute()
    
    return res.data or []

@router.post("/admin/verify-challenge")
def verify_challenge(data: ChallengeVerifyRequest, viewer: dict | None = Depends(get_optional_employee)):
    """Reviewer/Admin endpoint to approve or reject a challenge that has reached 100% progress."""
    _require_role(viewer, {"manager", "admin", "hr", "organization"})
    sb = get_db()
    if settings_enforce() or viewer:
        anti_gaming.check_reviewer_conflict(sb, viewer, data.employee_id)
    
    prog_result = sb.table("challenge_progress").select("*").eq(
        "employee_id", data.employee_id
    ).eq("challenge_id", data.challenge_id).execute()
    
    if not prog_result.data:
        raise HTTPException(status_code=404, detail="Challenge progress not found")
        
    prog = prog_result.data[0]
    if prog.get("completed"):
        return {"status": "already_completed"}
        
    if not data.approve:
        # Rejected: reset progress to 0 so they can try again
        sb.table("challenge_progress").update({"progress": 0}).eq("id", prog["id"]).execute()
        return {"status": "rejected", "progress": 0}
        
    # Approved: Mark as completed and award XP
    sb.table("challenge_progress").update({
        "completed": True,
        "completed_at": _utc_now().isoformat(),
    }).eq("id", prog["id"]).execute()

    ch_result = sb.table("challenges").select("xp_reward, title").eq("id", data.challenge_id).execute()
    steps_count = sb.table("challenge_steps").select("id", count="exact").eq(
        "challenge_id", data.challenge_id
    ).execute()
    has_steps = (steps_count.count or 0) > 0
    if ch_result.data and not has_steps:
        challenge = ch_result.data[0]
        award_xp(
            sb,
            data.employee_id,
            challenge["xp_reward"],
            f"Challenge Verified: {challenge['title']}",
            "challenge",
            "🎯",
            idempotency_key=f"challenge_verify:{data.challenge_id}",
        )
    gamification_challenges.award_linked_skill_evidence(sb, data.employee_id, data.challenge_id, prog["id"])
    gamification_audit.log_audit(
        sb,
        "challenge.verified",
        f"Challenge {data.challenge_id} approved",
        employee_id=data.employee_id,
        actor_id=(viewer or {}).get("id"),
    )

    return {"status": "approved", "completed": True}


@router.get("/admin/pending-reviews")
def get_pending_reviews(viewer: dict | None = Depends(get_optional_employee)):
    """Submissions flagged for manual review awaiting reviewer grading."""
    _require_role(viewer, {"manager", "admin", "hr", "organization"})
    sb = get_db()
    subs = sb.table("submissions").select(
        "id, employee_id, challenge_id, step_id, content, submitted_at, status, "
        "employees!left(full_name), "
        "challenge_steps!left(title, xp_value), "
        "challenges!left(title)"
    ).eq("status", "manual_review").order("submitted_at", desc=True).execute()
    return subs.data or []


@router.post("/admin/review-submission")
def review_submission(data: ManualReviewRequest, viewer: dict | None = Depends(get_optional_employee)):
    """Reviewer/Admin grades a manual-review submission (with conflict-of-interest check)."""
    from app.services.challenge_evaluator import _compute_xp

    _require_role(viewer, {"manager", "admin", "hr", "organization"})
    sb = get_db()
    sub_res = sb.table("submissions").select("*").eq("id", data.submission_id).execute()
    if not sub_res.data:
        raise HTTPException(status_code=404, detail="Submission not found")
    sub = sub_res.data[0]
    if settings_enforce() or viewer:
        anti_gaming.check_reviewer_conflict(sb, viewer, sub["employee_id"])

    step_res = sb.table("challenge_steps").select("*").eq("id", sub["step_id"]).execute()
    if not step_res.data:
        raise HTTPException(status_code=404, detail="Step not found")
    step = step_res.data[0]

    if not data.approve:
        score, passed, feedback, xp_awarded = 0, False, data.feedback or "Submission rejected by admin.", 0
        final_status = "failed"
    else:
        score = max(0, min(100, int(data.score or 80)))
        passed = score >= 70
        feedback = data.feedback or ("Approved by admin." if passed else "Did not meet requirements.")
        xp_awarded = _compute_xp(score, step["xp_value"]) if passed else 0
        final_status = "evaluated"

    eval_id = str(uuid.uuid4())
    sb.table("evaluations").insert({
        "id": eval_id,
        "submission_id": sub["id"],
        "ai_score": score,
        "pass": passed,
        "feedback": feedback,
        "xp_awarded": xp_awarded,
        "raw_model_response": "manual_review",
    }).execute()
    sb.table("submissions").update({"status": final_status}).eq("id", sub["id"]).execute()

    if passed and xp_awarded > 0:
        award_xp(
            sb,
            sub["employee_id"],
            xp_awarded,
            f"Step '{step['title']}' passed (admin review)",
            "challenge",
            "🎯",
            idempotency_key=f"step_review:{sub['id']}",
        )

    progress, all_done = _compute_challenge_progress(sb, sub["employee_id"], sub["challenge_id"])
    prog_res = sb.table("challenge_progress").select("id, completed").eq(
        "employee_id", sub["employee_id"]
    ).eq("challenge_id", sub["challenge_id"]).execute()
    if prog_res.data:
        update_data: dict = {"progress": progress}
        if all_done and not prog_res.data[0].get("completed"):
            update_data["completed"] = True
            update_data["completed_at"] = _utc_now().isoformat()
        sb.table("challenge_progress").update(update_data).eq("id", prog_res.data[0]["id"]).execute()
    else:
        sb.table("challenge_progress").insert({
            "id": str(uuid.uuid4()),
            "employee_id": sub["employee_id"],
            "challenge_id": sub["challenge_id"],
            "progress": progress,
            "completed": all_done,
            "completed_at": _utc_now().isoformat() if all_done else None,
        }).execute()

    return {
        "status": "reviewed",
        "passed": passed,
        "ai_score": score,
        "feedback": feedback,
        "xp_awarded": xp_awarded,
        "progress": progress,
    }


# ─── Achievements ──────────────────────────────────────────────

@router.get("/{employee_id}/achievements", response_model=list[AchievementResponse])
def get_achievements(employee_id: str):
    """Get all achievements with unlock status. Triggers a live achievement check."""
    sb = get_db()

    # Run achievement check on every load to catch any newly qualifying criteria
    check_achievement_unlocks(sb, employee_id)

    all_achievements = sb.table("achievements").select("*").order("name").execute()
    unlocked_result = sb.table("employee_achievements").select("achievement_id, unlocked_at").eq(
        "employee_id", employee_id
    ).execute()

    unlocked_map = {ea["achievement_id"]: ea["unlocked_at"] for ea in (unlocked_result.data or [])}

    result = []
    for ach in all_achievements.data or []:
        is_unlocked = ach["id"] in unlocked_map
        unlocked_at = unlocked_map.get(ach["id"])
        unlocked_date = None
        if unlocked_at:
            dt = _parse_dt(unlocked_at)
            if dt:
                unlocked_date = dt.strftime("%b %Y")

        result.append(AchievementResponse(
            id=ach["id"],
            name=ach["name"],
            description=ach.get("description"),
            emoji=ach.get("emoji"),
            xp_value=ach.get("xp_value", 0),
            rarity=ach.get("rarity"),
            unlocked=is_unlocked,
            unlocked_date=unlocked_date,
        ))

    return result


# ─── XP History ────────────────────────────────────────────────

@router.get("/{employee_id}/xp-history")
def get_xp_history(employee_id: str, months: int = 6):
    """Get monthly XP aggregation for charts."""
    sb = get_db()

    since = (_utc_now() - timedelta(days=months * 30)).isoformat()
    result = sb.table("xp_transactions").select("amount, created_at").eq(
        "employee_id", employee_id
    ).gte("created_at", since).order("created_at").execute()

    monthly: dict[str, int] = {}
    for tx in result.data or []:
        if (tx.get("amount") or 0) <= 0:
            continue  # skip redemptions for the chart
        dt = _parse_dt(tx["created_at"])
        if dt:
            month_key = dt.strftime("%b")
            monthly[month_key] = monthly.get(month_key, 0) + tx["amount"]

    return [{"month": m, "xp": xp} for m, xp in monthly.items()]


# ─── Recent Activity ───────────────────────────────────────────

@router.get("/{employee_id}/activity", response_model=list[RecentActivityResponse])
def get_recent_activity(employee_id: str, limit: int = 10):
    """Get recent XP activity feed."""
    sb = get_db()

    result = sb.table("xp_transactions").select("*").eq(
        "employee_id", employee_id
    ).order("created_at", desc=True).limit(limit).execute()

    activities = []
    for tx in result.data or []:
        dt = _parse_dt(tx["created_at"])
        if dt:
            delta = _utc_now() - dt
            if delta.total_seconds() < 3600:
                time_str = f"{int(delta.total_seconds() / 60)}m ago"
            elif delta.total_seconds() < 86400:
                time_str = f"{int(delta.total_seconds() / 3600)}h ago"
            else:
                time_str = f"{delta.days}d ago"
        else:
            time_str = "Unknown"

        activities.append(RecentActivityResponse(
            action=tx.get("reason") or "XP earned",
            xp=tx["amount"],
            time=time_str,
            emoji=tx.get("emoji") or "⚡",
        ))

    return activities


# ─── Streak Calendar ──────────────────────────────────────────

@router.get("/{employee_id}/streak", response_model=StreakResponse)
def get_streak_calendar(employee_id: str, days: int = 42):
    """Get activity streak calendar from live XP transactions (not seeded profile fields)."""
    sb = get_db()
    ensure_profile(sb, employee_id)

    since = (_utc_now() - timedelta(days=max(days, 120))).isoformat()
    result = sb.table("xp_transactions").select("amount, created_at").eq(
        "employee_id", employee_id
    ).gte("created_at", since).execute()

    daily_xp: dict[str, int] = {}
    for tx in result.data or []:
        if (tx.get("amount") or 0) <= 0:
            continue
        dt = _parse_dt(tx["created_at"])
        if dt:
            day_key = dt.strftime("%Y-%m-%d")
            daily_xp[day_key] = daily_xp.get(day_key, 0) + int(tx["amount"])

    active_days = {day for day, xp in daily_xp.items() if xp > 0}
    streak_days, longest_streak = _compute_streak_from_days(active_days)

    # Keep profile in sync with ledger-derived streak so ranks/UI stay consistent
    try:
        sb.table("gamification_profiles").update({
            "streak_days": streak_days,
            "longest_streak": max(longest_streak, streak_days),
            "updated_at": _utc_now().isoformat(),
        }).eq("employee_id", employee_id).execute()
    except Exception:
        pass

    calendar = []
    for i in range(days - 1, -1, -1):
        d = _utc_now() - timedelta(days=i)
        day_str = d.strftime("%Y-%m-%d")
        xp = daily_xp.get(day_str, 0)
        intensity = 3 if xp >= 200 else 2 if xp >= 100 else 1 if xp > 0 else 0
        calendar.append(StreakCalendarDay(date=day_str, intensity=intensity, xp=xp))

    return StreakResponse(
        streak_days=streak_days,
        longest_streak=max(longest_streak, streak_days),
        calendar=calendar,
    )


@router.get("/{employee_id}/missions")
def get_daily_missions(employee_id: str):
    """
    Today's missions from live challenge step progress + today's XP ledger.
    Does not use seeded challenge_progress rows.
    """
    sb = get_db()
    ensure_profile(sb, employee_id)

    today_start = datetime.combine(_utc_now().date(), datetime.min.time()).replace(tzinfo=timezone.utc).isoformat()
    today_tx = sb.table("xp_transactions").select("amount, category, reason").eq(
        "employee_id", employee_id
    ).gte("created_at", today_start).execute().data or []
    cats = {tx.get("category") for tx in today_tx}
    today_xp = sum(int(tx.get("amount") or 0) for tx in today_tx if int(tx.get("amount") or 0) > 0)

    challenges = (
        sb.table("challenges")
        .select("id, title, xp_reward, end_date, is_active, type, category")
        .eq("is_active", True)
        .order("end_date")
        .execute()
        .data
        or []
    )
    challenge_ids = [ch["id"] for ch in challenges]
    steps = []
    if challenge_ids:
        steps = (
            sb.table("challenge_steps")
            .select("id, challenge_id, step_order, title, xp_value")
            .in_("challenge_id", challenge_ids)
            .order("step_order")
            .execute()
            .data
            or []
        )
    steps_by_ch: dict[str, list] = {}
    all_step_ids: list[str] = []
    for s in steps:
        steps_by_ch.setdefault(s["challenge_id"], []).append(s)
        all_step_ids.append(s["id"])

    passed = _passed_step_ids(sb, employee_id, all_step_ids)

    missions: list[dict] = []
    for ch in challenges:
        ch_steps = steps_by_ch.get(ch["id"], [])
        if ch_steps:
            total = len(ch_steps)
            passed_n = sum(1 for s in ch_steps if s["id"] in passed)
            progress = int((passed_n / total) * 100) if total else 0
            completed = passed_n == total and total > 0
            next_step = next((s for s in ch_steps if s["id"] not in passed), None)
            remaining_xp = sum(int(s.get("xp_value") or 0) for s in ch_steps if s["id"] not in passed)
        else:
            # Legacy challenges without steps: do NOT trust seeded challenge_progress %.
            # Only treat as complete when an XP ledger entry proves completion.
            title = str(ch.get("title") or "")
            completed = any(
                title.lower() in str(tx.get("reason") or "").lower()
                and int(tx.get("amount") or 0) > 0
                for tx in (
                    sb.table("xp_transactions")
                    .select("amount, reason")
                    .eq("employee_id", employee_id)
                    .ilike("reason", f"%{title[:40]}%")
                    .limit(5)
                    .execute()
                    .data
                    or []
                )
            ) if title else False
            progress = 100 if completed else 0
            next_step = None
            remaining_xp = 0 if completed else int(ch.get("xp_reward") or 0)

        if completed:
            continue

        end_dt = _parse_dt(ch.get("end_date"))
        days_left = max(0, (end_dt - _utc_now()).days) if end_dt else None
        missions.append({
            "id": ch["id"],
            "name": ch["title"],
            "xp": remaining_xp or int(ch.get("xp_reward") or 0),
            "completed": False,
            "progress": progress,
            "type": "challenge",
            "category": ch.get("category"),
            "days_left": days_left,
            "next_step": (next_step or {}).get("title"),
            "steps_passed": sum(1 for s in ch_steps if s["id"] in passed) if ch_steps else 0,
            "steps_total": len(ch_steps),
        })

    # Prefer soonest deadlines / most in-progress work
    missions.sort(key=lambda m: (
        0 if (m.get("progress") or 0) > 0 else 1,
        m.get("days_left") if m.get("days_left") is not None else 999,
        -int(m.get("progress") or 0),
    ))
    missions = missions[:4]

    checked_in = "daily_login" in cats or any(
        "daily activity" in str(tx.get("reason") or "").lower() for tx in today_tx
    )
    missions.append({
        "id": "daily_login",
        "name": "Daily check-in bonus",
        "xp": 25,
        "completed": checked_in,
        "progress": 100 if checked_in else 0,
        "type": "daily",
        "detail": f"+{today_xp} XP earned today" if today_xp else "Open the hub to claim today's bonus",
    })

    learned = bool(cats & {"course_completed", "certification_added", "learning", "learning_path"})
    missions.append({
        "id": "learning_today",
        "name": "Complete a learning activity",
        "xp": 150,
        "completed": learned,
        "progress": 100 if learned else 0,
        "type": "learning",
        "detail": "Finish a Learning Hub course or certification",
    })

    return {
        "missions": missions,
        "today_xp": today_xp,
        "generated_at": _utc_now().isoformat(),
    }


# ─── Reward Store ──────────────────────────────────────────────

@router.get("/rewards", response_model=list[RewardItemResponse])
def get_rewards():
    """Get all available reward items."""
    sb = get_db()
    result = sb.table("reward_items").select("*").order("cost").execute()
    return result.data


@router.get("/{employee_id}/reward-claims")
def get_reward_claims(employee_id: str):
    sb = get_db()
    result = sb.table("reward_claims").select("reward_id").eq("employee_id", employee_id).execute()
    return [row["reward_id"] for row in (result.data or [])]


@router.post("/{employee_id}/rewards/{reward_id}/claim")
def claim_reward(employee_id: str, reward_id: str):
    """Atomically claim a reward using spendable points (never lowers lifetime XP/level)."""
    return gamification_rewards.claim_reward(get_db(), employee_id, reward_id)


# ─── Admin Endpoints ──────────────────────────────────────────

@router.patch("/admin/reward-claims/{claim_id}")
def admin_update_reward_claim(
    claim_id: str,
    data: dict,
    viewer: dict | None = Depends(get_optional_employee),
):
    _require_role(viewer, {"admin", "hr"})
    actor_id = str((viewer or {}).get("id") or "admin")
    return gamification_rewards.update_claim_fulfilment(
        get_db(),
        claim_id,
        str(data.get("status") or "fulfilled"),
        actor_id,
        note=data.get("admin_note"),
    )


@router.get("/admin/suspicious-flags")
def admin_suspicious_flags(
    include_resolved: bool = False,
    viewer: dict | None = Depends(get_optional_employee),
):
    _require_role(viewer, {"admin", "hr"})
    return {"flags": anti_gaming.list_suspicious_flags(get_db(), include_resolved=include_resolved)}


@router.get("/admin/audit")
def admin_audit_logs(
    employee_id: str | None = None,
    limit: int = 100,
    viewer: dict | None = Depends(get_optional_employee),
):
    _require_role(viewer, {"admin", "hr"})
    return {"logs": gamification_audit.list_audit_logs(get_db(), limit=limit, employee_id=employee_id)}


@router.get("/admin/analytics")
def admin_analytics(viewer: dict | None = Depends(get_optional_employee)):
    """Aggregate-only gamification analytics for HR/admin (no individual ranking export)."""
    _require_role(viewer, {"admin", "hr"})
    sb = get_db()
    gamification_ledger.ensure_sqlite_ledger_schema(sb)
    profiles = sb.table("gamification_profiles").select("level, total_xp_earned, streak_days").execute().data or []
    ledger_rows = sb.table("xp_ledger").select("source_module, amount").execute().data or []
    claims = sb.table("reward_claims").select("status").execute().data or []
    by_module: dict[str, int] = {}
    for row in ledger_rows:
        mod = str(row.get("source_module") or "gamification")
        by_module[mod] = by_module.get(mod, 0) + max(0, int(row.get("amount") or 0))
    return {
        "active_players": len(profiles),
        "total_xp_awarded": sum(int(p.get("total_xp_earned") or 0) for p in profiles),
        "avg_level": round(sum(int(p.get("level") or 1) for p in profiles) / max(1, len(profiles)), 2),
        "xp_by_module": by_module,
        "total_reward_claims": len(claims),
        "pending_claims": sum(1 for c in claims if c.get("status", "pending") == "pending"),
    }


@router.post("/admin/challenges", status_code=201)
def admin_create_challenge(data: ChallengeCreateWithSteps, viewer: dict | None = Depends(get_optional_employee)):
    """Create a challenge, optionally with ordered AI-evaluated steps."""
    _require_role(viewer, {"admin", "hr"})
    sb = get_db()
    total_xp = sum(s.xp_value for s in data.steps) if data.steps else data.model_dump().get("xp_reward", 0) or 0
    if not data.steps:
        total_xp = 500

    challenge_id = str(uuid.uuid4())
    payload = {
        "id": challenge_id,
        "title": data.title,
        "description": data.description,
        "xp_reward": total_xp,
        "bonus_badge": data.bonus_badge,
        "difficulty": data.difficulty,
        "type": data.type,
        "category": data.category,
        "color": data.color,
        "start_date": _utc_now().isoformat(),
        "end_date": data.end_date,
        "is_active": data.is_active,
    }
    sb.table("challenges").insert(payload).execute()

    for i, step in enumerate(data.steps):
        sb.table("challenge_steps").insert({
            "id": str(uuid.uuid4()),
            "challenge_id": challenge_id,
            "step_order": step.step_order if step.step_order else i + 1,
            "title": step.title,
            "instructions": step.instructions,
            "submission_type": step.submission_type,
            "evaluation_rubric": step.evaluation_rubric,
            "xp_value": step.xp_value,
            "reference_url": step.reference_url,
        }).execute()

    return {"id": challenge_id, "total_xp": total_xp, "steps_created": len(data.steps), **payload}


@router.patch("/admin/challenges/{challenge_id}")
def admin_update_challenge(challenge_id: str, data: dict, viewer: dict | None = Depends(get_optional_employee)):
    """Admin: edit or deactivate a challenge."""
    _require_role(viewer, {"admin", "hr"})
    sb = get_db()
    result = sb.table("challenges").update(data).eq("id", challenge_id).execute()
    return result.data[0] if result.data else {"status": "updated"}


@router.post("/admin/achievements", status_code=201)
def admin_create_achievement(data: dict, viewer: dict | None = Depends(get_optional_employee)):
    """Admin: create or update an achievement."""
    _require_role(viewer, {"admin", "hr"})
    sb = get_db()
    payload = {
        "id": data.get("id", str(uuid.uuid4())),
        "name": data["name"],
        "description": data.get("description"),
        "emoji": data.get("emoji", "🏆"),
        "xp_value": data.get("xp_value", 100),
        "rarity": data.get("rarity", "Common"),
        "criteria_type": data.get("criteria_type"),
        "criteria_value": data.get("criteria_value"),
    }
    result = sb.table("achievements").upsert(payload).execute()
    return result.data[0] if result.data else payload


@router.post("/admin/rewards", status_code=201)
def admin_create_reward(data: dict, viewer: dict | None = Depends(get_optional_employee)):
    """Admin: create a reward item."""
    _require_role(viewer, {"admin", "hr"})
    sb = get_db()
    payload = {
        "id": data.get("id", str(uuid.uuid4())),
        "name": data["name"],
        "description": data.get("description"),
        "cost": data.get("cost", 1000),
        "emoji": data.get("emoji", "🎁"),
        "category": data.get("category", "General"),
        "available": data.get("available", True),
        "stock": data.get("stock"),
        "stock_remaining": data.get("stock_remaining", data.get("stock")),
    }
    result = sb.table("reward_items").upsert(payload).execute()
    return result.data[0] if result.data else payload


@router.patch("/admin/rewards/{reward_id}")
def admin_toggle_reward(reward_id: str, data: dict, viewer: dict | None = Depends(get_optional_employee)):
    """Admin: toggle availability or update a reward."""
    _require_role(viewer, {"admin", "hr"})
    sb = get_db()
    result = sb.table("reward_items").update(data).eq("id", reward_id).execute()
    return result.data[0] if result.data else {"status": "updated"}


@router.post("/admin/xp")
def admin_grant_xp(data: dict, viewer: dict | None = Depends(get_optional_employee)):
    """Admin: manually grant or deduct XP with mandatory reason and audit log."""
    _require_role(viewer, {"admin", "hr"})
    sb = get_db()
    employee_id = data.get("employee_id")
    amount = int(data.get("amount") or 0)
    reason = str(data.get("reason") or "").strip()
    if not employee_id:
        raise HTTPException(status_code=400, detail="employee_id required")
    if not reason:
        raise HTTPException(status_code=400, detail="A reason is required for manual XP adjustments")

    res = gamification_ledger.award(
        sb,
        employee_id,
        amount,
        reason,
        "admin",
        "admin",
        "admin_adjust",
        str(uuid.uuid4()),
        actor_id=(viewer or {}).get("id"),
        emoji="🔧",
    )
    profile = res.get("profile") or {}
    gamification_audit.log_audit(
        sb,
        "admin.xp_adjusted",
        f"Adjusted {amount:+d} XP: {reason}",
        employee_id=employee_id,
        actor_id=(viewer or {}).get("id"),
    )
    return {"status": "ok", "new_xp": profile.get("xp"), "new_level": profile.get("level")}


@router.post("/admin/recalculate-ranks")
def admin_recalculate_ranks():
    """Admin: force-recalculate all company and department ranks."""
    sb = get_db()
    _recalculate_ranks(sb)
    return {"status": "ranks recalculated"}


@router.post("/admin/check-achievements/{employee_id}")
def admin_check_achievements(employee_id: str):
    """Admin: force-run achievement checks for an employee."""
    sb = get_db()
    check_achievement_unlocks(sb, employee_id)
    return {"status": "achievement check complete"}


@router.post("/admin/fire-event/{employee_id}")
def admin_fire_event(employee_id: str, data: dict):
    """Admin/Test: fire a gamification event for an employee."""
    sb = get_db()
    event_type = data.get("event_type", "profile_updated")
    fire_gamification_event(sb, employee_id, event_type)
    return {"status": "event fired", "event_type": event_type}


# ─── Challenge Steps & AI Evaluation ──────────────────────────

@router.post("/{employee_id}/submissions/upload")
async def upload_submission_file(employee_id: str, file: UploadFile = File(...)):
    """Upload a file for a challenge step submission. Returns extracted content + storage path."""
    sb = get_db()
    emp = sb.table("employees").select("id").eq("id", employee_id).execute()
    if not emp.data:
        raise HTTPException(status_code=404, detail="Employee not found")

    from app.services.challenge_upload import save_submission_file

    content = await file.read()
    try:
        result = save_submission_file(employee_id, file.filename or "upload", content)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    return result


def _compute_challenge_progress(sb, employee_id: str, challenge_id: str) -> tuple[int, bool]:
    """Return (progress_percent, all_completed) based on passing evaluations."""
    steps_res = sb.table("challenge_steps").select("id").eq("challenge_id", challenge_id).execute()
    all_steps = steps_res.data or []
    total = len(all_steps)
    if total == 0:
        prog_res = sb.table("challenge_progress").select("progress, completed").eq(
            "employee_id", employee_id
        ).eq("challenge_id", challenge_id).execute()
        if prog_res.data:
            row = prog_res.data[0]
            return int(row.get("progress") or 0), bool(row.get("completed"))
        return 0, False

    passed = 0
    for step in all_steps:
        # Find latest submission for this employee + step
        subs = sb.table("submissions").select("id, status").eq(
            "employee_id", employee_id
        ).eq("step_id", step["id"]).order("submitted_at", desc=True).limit(1).execute()
        if not subs.data:
            continue
        sub = subs.data[0]
        # Find latest evaluation for that submission
        evals = sb.table("evaluations").select("pass").eq(
            "submission_id", sub["id"]
        ).order("evaluated_at", desc=True).limit(1).execute()
        if evals.data and evals.data[0].get("pass"):
            passed += 1

    progress = int((passed / total) * 100)
    return progress, (passed == total)


# ─── Challenge Steps & AI Evaluation ──────────────────────────

@router.get("/{employee_id}/challenges/{challenge_id}/detail", response_model=ChallengeDetailResponse)
def get_challenge_detail(employee_id: str, challenge_id: str):
    """Full challenge detail with ordered steps and per-step status for this employee."""
    sb = get_db()

    ch_res = sb.table("challenges").select("*").eq("id", challenge_id).execute()
    if not ch_res.data:
        raise HTTPException(status_code=404, detail="Challenge not found")
    ch = ch_res.data[0]

    steps_res = sb.table("challenge_steps").select("*").eq(
        "challenge_id", challenge_id
    ).order("step_order").execute()
    steps_raw = steps_res.data or []

    step_responses = []
    for step in steps_raw:
        # Latest submission for this employee + step
        subs = sb.table("submissions").select("id, status").eq(
            "employee_id", employee_id
        ).eq("step_id", step["id"]).order("submitted_at", desc=True).limit(1).execute()

        step_status = "not_started"
        latest_score = None
        latest_feedback = None
        xp_awarded = 0

        if subs.data:
            sub = subs.data[0]
            step_status = sub.get("status", "submitted")

            evals = sb.table("evaluations").select("*").eq(
                "submission_id", sub["id"]
            ).order("evaluated_at", desc=True).limit(1).execute()

            if evals.data:
                ev = evals.data[0]
                latest_score = ev.get("ai_score")
                latest_feedback = ev.get("feedback")
                xp_awarded = ev.get("xp_awarded", 0)
                step_status = "passed" if ev.get("pass") else (
                    "manual_review" if sub.get("status") == "manual_review" else "failed"
                )

        step_responses.append(ChallengeStepResponse(
            id=step["id"],
            challenge_id=step["challenge_id"],
            step_order=step["step_order"],
            title=step["title"],
            instructions=step["instructions"],
            submission_type=step["submission_type"],
            evaluation_rubric=step["evaluation_rubric"],
            xp_value=step["xp_value"],
            reference_url=step.get("reference_url"),
            status=step_status,
            latest_score=latest_score,
            latest_feedback=latest_feedback,
            xp_awarded=xp_awarded,
        ))

    total_xp = sum(s.xp_value for s in step_responses)
    progress, all_done = _compute_challenge_progress(sb, employee_id, challenge_id)

    days_left = 0
    end_date = _parse_dt(ch.get("end_date"))
    if end_date:
        delta = end_date - _utc_now()
        days_left = max(0, delta.days)

    return ChallengeDetailResponse(
        id=ch["id"],
        title=ch["title"],
        description=ch.get("description"),
        difficulty=ch.get("difficulty"),
        type=ch.get("type"),
        category=ch.get("category"),
        color=ch.get("color"),
        bonus_badge=ch.get("bonus_badge"),
        days_left=days_left,
        total_xp=total_xp,
        progress=progress,
        completed=all_done,
        steps=step_responses,
    )


@router.post("/{employee_id}/challenges/{challenge_id}/steps/{step_id}/submit", response_model=EvaluationResponse)
def submit_step(employee_id: str, challenge_id: str, step_id: str, data: SubmitStepRequest):
    """
    Submit work for a single challenge step.
    Immediately evaluates via Gemini, persists the result, and awards XP on a pass.
    Resubmission is allowed — history is preserved.
    """
    from app.services.challenge_evaluator import evaluate_submission

    sb = get_db()
    gamification_challenges.validate_submission_storage_path(employee_id, data.storage_path)
    step_res = sb.table("challenge_steps").select("*").eq("id", step_id).execute()
    if not step_res.data:
        raise HTTPException(status_code=404, detail="Step not found")
    step = step_res.data[0]

    # Check employee already passed this step (no need to re-evaluate)
    subs = sb.table("submissions").select("id").eq(
        "employee_id", employee_id
    ).eq("step_id", step_id).order("submitted_at", desc=True).execute()
    for s in (subs.data or []):
        ev = sb.table("evaluations").select("pass").eq("submission_id", s["id"]).execute()
        if ev.data and ev.data[0].get("pass"):
            raise HTTPException(status_code=400, detail="Step already passed — no resubmission needed.")

    # Persist submission as 'pending'
    sub_id = str(uuid.uuid4())
    sb.table("submissions").insert({
        "id": sub_id,
        "employee_id": employee_id,
        "challenge_id": challenge_id,
        "step_id": step_id,
        "submission_type": step["submission_type"],
        "content": data.content,
        "status": "pending",
    }).execute()

    # AI evaluation (synchronous)
    result = evaluate_submission(
        step_title=step["title"],
        instructions=step["instructions"],
        evaluation_rubric=step["evaluation_rubric"],
        submission_type=step["submission_type"],
        content=data.content,
        max_xp=step["xp_value"],
        reference_url=step.get("reference_url"),
        storage_path=data.storage_path,
    )

    final_status = "manual_review" if result.raw.startswith("ERROR") or result.raw == "NO_API_KEY" else "evaluated"

    # Persist evaluation
    eval_id = str(uuid.uuid4())
    sb.table("evaluations").insert({
        "id": eval_id,
        "submission_id": sub_id,
        "ai_score": result.score,
        "pass": result.passed,
        "feedback": result.feedback,
        "xp_awarded": result.xp_awarded,
        "raw_model_response": result.raw[:4000],
    }).execute()

    # Update submission status
    sb.table("submissions").update({"status": final_status}).eq("id", sub_id).execute()

    # Award XP if passed
    # Award XP if passed (minus any recorded hint penalty)
    hint_penalty = gamification_challenges.total_hint_penalty(sb, employee_id, step_id)
    effective_xp = max(0, int(result.xp_awarded) - hint_penalty) if result.passed else 0
    if result.passed and effective_xp > 0:
        award_xp(
            sb, employee_id, effective_xp,
            f"Step '{step['title']}' passed", "challenge", "🎯",
            idempotency_key=f"challenge_step:{sub_id}",
        )

    # Recompute overall challenge progress
    progress, all_done = _compute_challenge_progress(sb, employee_id, challenge_id)

    # If all steps passed, update challenge_progress record
    prog_res = sb.table("challenge_progress").select("id, completed").eq(
        "employee_id", employee_id
    ).eq("challenge_id", challenge_id).execute()

    if prog_res.data:
        prog = prog_res.data[0]
        update_data: dict = {"progress": progress}
        if all_done and not prog.get("completed"):
            update_data["completed"] = True
            update_data["completed_at"] = _utc_now().isoformat()
        sb.table("challenge_progress").update(update_data).eq("id", prog["id"]).execute()
    else:
        sb.table("challenge_progress").insert({
            "id": str(uuid.uuid4()),
            "employee_id": employee_id,
            "challenge_id": challenge_id,
            "progress": progress,
            "completed": all_done,
            "completed_at": _utc_now().isoformat() if all_done else None,
        }).execute()

    return EvaluationResponse(
        submission_id=sub_id,
        ai_score=result.score,
        passed=result.passed,
        feedback=result.feedback,
        xp_awarded=result.xp_awarded,
        status=final_status,
        criteria=result.criteria,
        strengths=result.strengths,
        improvements=result.improvements,
    )


# ─── Recommendations ──────────────────────────────────────────

@router.get("/{employee_id}/recommendations", response_model=RecommendationsResponse)
def get_recommendations(employee_id: str):
    """Get personalized challenge recommendations based on the employee's Digital Twin."""
    sb = get_db()
    from app.services.challenge_recommender import get_recommendations as _get_recs
    result = _get_recs(sb, employee_id)
    return RecommendationsResponse(**result)


# ─── AI Challenge Generation ─────────────────────────────────

@router.post("/admin/challenges/generate")
def generate_challenge(data: GenerateChallengeRequest):
    """AI-generate a complete challenge from goal/skill/difficulty. Returns preview for review."""
    from app.services.challenge_generator import generate_challenge as _gen
    result = _gen(
        goal=data.goal,
        target_skill=data.target_skill,
        difficulty=data.difficulty,
        duration=data.duration,
        style=data.style,
    )
    if result.get("error"):
        raise HTTPException(status_code=422, detail=result["error"])
    return result


# ─── Progressive Hints ────────────────────────────────────────

@router.post("/{employee_id}/challenges/{challenge_id}/steps/{step_id}/hint", response_model=HintResponse)
def get_step_hint(employee_id: str, challenge_id: str, step_id: str, data: HintRequest):
    """Get a progressive hint for a challenge step. Higher levels give more guidance but penalize bonus XP."""
    sb = get_db()

    step_res = sb.table("challenge_steps").select("title, instructions, xp_value").eq("id", step_id).execute()
    if not step_res.data:
        raise HTTPException(status_code=404, detail="Step not found")
    step = step_res.data[0]

    hint_level = max(1, min(3, data.hint_level))

    from app.services.challenge_generator import generate_hint
    result = generate_hint(
        step_title=step["title"],
        instructions=step["instructions"],
        hint_level=hint_level,
        max_xp=step.get("xp_value", 200),
    )
    gamification_challenges.record_hint_use(
        sb,
        employee_id,
        challenge_id,
        step_id,
        hint_level,
        int(result.get("xp_penalty") or 0),
    )
    return HintResponse(**result)


# ─── Skill Progress ───────────────────────────────────────────

@router.get("/{employee_id}/skill-progress", response_model=list[SkillProgressItem])
def get_skill_progress(employee_id: str):
    """Get employee skill progress data for gamification display."""
    sb = get_db()
    from app.services.challenge_recommender import get_skill_progress as _get_sp
    return _get_sp(sb, employee_id)
