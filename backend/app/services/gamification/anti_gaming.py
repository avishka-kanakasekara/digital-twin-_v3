"""Anti-gaming rules, daily caps, diminishing returns, conflict checks, and suspicious pattern flags."""
from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

from fastapi import HTTPException

from app.database import Client
from app.services.gamification.ledger import ensure_sqlite_ledger_schema

ANTI_GAMING_CONFIG: dict[str, Any] = {
    "daily_category_caps": {
        "learning_enroll": 3,
        "learning": 3,
        "recognition": 3,
        "recognition_given": 3,
        "skill": 5,
        "document": 5,
        "challenge": 5,
    },
    "min_repeat_interval_seconds": {
        "recognition_given": 30,
        "challenge": 15,
    },
    "evidence_required_xp_threshold": 100,
    "diminishing_returns_after": 3,
    "diminishing_factor": 0.5,
}


def flag_suspicious_pattern(
    sb: Client,
    employee_id: str,
    rule_code: str,
    detail: str,
    severity: str = "medium",
) -> dict[str, Any]:
    ensure_sqlite_ledger_schema(sb)
    row = {
        "id": str(uuid.uuid4()),
        "employee_id": employee_id,
        "rule_code": rule_code,
        "severity": severity,
        "detail": detail[:500],
        "resolved": False,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    try:
        sb.table("gamification_suspicious_flags").insert(row).execute()
    except Exception:
        pass
    return row


def list_suspicious_flags(sb: Client, include_resolved: bool = False) -> list[dict[str, Any]]:
    ensure_sqlite_ledger_schema(sb)
    q = sb.table("gamification_suspicious_flags").select("*").order("created_at", desc=True).limit(100)
    if not include_resolved:
        q = q.eq("resolved", False)
    return q.execute().data or []


def apply_caps_and_diminishing_returns(
    sb: Client,
    employee_id: str,
    category: str,
    base_amount: int,
) -> tuple[int, str | None]:
    """
    Return (effective_amount, skip_reason).
    Enforces daily category caps and diminishing returns without silently breaking callers.
    """
    if base_amount <= 0:
        return base_amount, None
    ensure_sqlite_ledger_schema(sb)
    today_prefix = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    recent = (
        sb.table("xp_ledger")
        .select("id, created_at")
        .eq("employee_id", employee_id)
        .eq("category", category)
        .gte("created_at", today_prefix)
        .execute()
        .data
        or []
    )
    cap = ANTI_GAMING_CONFIG["daily_category_caps"].get(category)
    if cap is not None and len(recent) >= cap:
        if len(recent) >= cap + 3:
            flag_suspicious_pattern(
                sb,
                employee_id,
                "DAILY_CAP_BURST",
                f"Exceeded daily cap ({cap}) for category '{category}' ({len(recent)} attempts today).",
                severity="low",
            )
        return 0, f"Daily cap ({cap}) reached for {category}"

    dim_after = ANTI_GAMING_CONFIG["diminishing_returns_after"]
    if len(recent) >= dim_after:
        reduced = max(5, int(base_amount * ANTI_GAMING_CONFIG["diminishing_factor"]))
        return reduced, None
    return base_amount, None


def check_reviewer_conflict(sb: Client, reviewer: dict | None, target_employee_id: str) -> None:
    """
    Prevent self-approval and prevent a direct manager from approving their own report's
    submission when an admin/hr reviewer should handle it, or block self-review unconditionally.
    """
    if not reviewer:
        raise HTTPException(status_code=401, detail="Authentication required for review actions.")
    role = str(reviewer.get("access_role") or reviewer.get("role") or "").strip().lower()
    if role not in {"manager", "admin", "hr", "organization"}:
        raise HTTPException(status_code=403, detail="Only managers, HR, or admins can review submissions.")

    reviewer_id = str(reviewer.get("id") or "")
    if reviewer_id and reviewer_id == str(target_employee_id):
        flag_suspicious_pattern(
            sb,
            target_employee_id,
            "SELF_REVIEW_ATTEMPT",
            "Attempted to approve or verify own submission.",
            severity="high",
        )
        raise HTTPException(status_code=403, detail="Reviewers cannot approve their own submissions.")

    # Conflict check: direct manager cannot approve their own direct report's high-stakes challenge unless admin/hr
    if role == "manager":
        emp_rows = sb.table("employees").select("manager_id").eq("id", target_employee_id).limit(1).execute().data or []
        if emp_rows and str(emp_rows[0].get("manager_id") or "") == reviewer_id:
            raise HTTPException(
                status_code=403,
                detail="Conflict of interest: direct managers cannot approve their own report's submission; escalate to another reviewer or admin.",
            )
