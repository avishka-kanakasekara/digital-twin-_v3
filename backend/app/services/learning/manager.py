"""Manager Team View & Paid-Course Plan Approvals (scoped to direct reports, no assessment answers)."""
from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Any

from fastapi import HTTPException

from app.database import Client
from app.services.learning.audit import log_learning_audit


def _ensure_sqlite_approvals_table(sb: Client) -> None:
    if getattr(sb.db, "dialect", None) != "sqlite":
        return
    try:
        sb.db.execute(
            """CREATE TABLE IF NOT EXISTS plan_approvals (
                id TEXT PRIMARY KEY,
                plan_id TEXT NOT NULL,
                employee_id TEXT NOT NULL,
                manager_id TEXT,
                status TEXT NOT NULL DEFAULT 'pending',
                comment TEXT,
                created_at TEXT NOT NULL
            )"""
        )
    except Exception:
        pass


def direct_reports_for_manager(sb: Client, manager_id: str) -> list[dict[str, Any]]:
    rows = sb.table("employees").select("id, full_name, role, department, manager_id").execute().data or []
    return [r for r in rows if str(r.get("manager_id") or "") == manager_id]


def approve_paid_plan(
    sb: Client,
    plan_id: str,
    manager_id: str,
    *,
    approved: bool,
    comment: str | None = None,
) -> dict[str, Any]:
    _ensure_sqlite_approvals_table(sb)
    plans = sb.table("lr_plans").select("*").eq("id", plan_id).limit(1).execute().data or []
    if not plans:
        raise HTTPException(status_code=404, detail="Learning plan not found.")
    emp_id = plans[0]["employee_id"]

    # Verify direct report relationship when manager_id is checked
    emp_rows = sb.table("employees").select("id, manager_id").eq("id", emp_id).limit(1).execute().data or []
    if emp_rows and emp_rows[0].get("manager_id") and emp_rows[0]["manager_id"] != manager_id:
        mgr_rows = sb.table("employees").select("access_role").eq("id", manager_id).limit(1).execute().data or []
        role = str((mgr_rows[0] if mgr_rows else {}).get("access_role") or "").lower()
        if role not in ("admin", "hr"):
            raise HTTPException(status_code=403, detail="You can only approve plans for your direct reports.")

    status_val = "approved" if approved else "rejected"
    row = {
        "id": str(uuid.uuid4()),
        "plan_id": plan_id,
        "employee_id": emp_id,
        "manager_id": manager_id,
        "status": status_val,
        "comment": (comment or "").strip()[:500] or None,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    sb.table("plan_approvals").insert(row).execute()
    log_learning_audit(
        sb,
        emp_id,
        f"plan.{status_val}",
        f"Plan {plan_id} {status_val}" + (f": {comment}" if comment else ""),
        actor_id=manager_id,
    )
    return row


def list_pending_approvals(sb: Client, manager_id: str) -> list[dict[str, Any]]:
    _ensure_sqlite_approvals_table(sb)
    reports = {r["id"]: r for r in direct_reports_for_manager(sb, manager_id)}
    if not reports:
        return []
    plans = sb.table("lr_plans").select("*").in_("employee_id", list(reports.keys())).execute().data or []
    approvals = sb.table("plan_approvals").select("*").in_("employee_id", list(reports.keys())).execute().data or []
    by_plan = {a["plan_id"]: a for a in approvals}
    out = []
    for p in plans:
        emp = reports.get(p["employee_id"], {})
        app_row = by_plan.get(p["id"])
        out.append({
            "plan_id": p["id"],
            "title": p.get("title"),
            "employee_id": p["employee_id"],
            "employee_name": emp.get("full_name"),
            "plan_status": p.get("plan_status"),
            "approval_status": app_row.get("status") if app_row else "pending",
            "comment": app_row.get("comment") if app_row else None,
        })
    return out
