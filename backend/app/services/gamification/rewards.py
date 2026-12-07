"""Rewards catalogue, atomic stock-checked claims on spendable points, and admin fulfilment."""
from __future__ import annotations

import threading
import uuid
from datetime import datetime, timezone
from typing import Any

from fastapi import HTTPException

from app.database import Client
from app.services.gamification import audit, ledger
from app.services.gamification.ledger import _ensure_profile, ensure_sqlite_ledger_schema

_CLAIM_LOCK = threading.Lock()


def claim_reward(sb: Client, employee_id: str, reward_id: str) -> dict[str, Any]:
    """
    Atomically claim a reward using spendable points_balance (never lowering lifetime XP/level).
    Enforces availability, stock_remaining, and idempotency on (employee_id, reward_id).
    """
    ensure_sqlite_ledger_schema(sb)
    with _CLAIM_LOCK:
        profile = _ensure_profile(sb, employee_id)
        if not profile:
            raise HTTPException(status_code=404, detail="Profile not found")

        rew_rows = sb.table("reward_items").select("*").eq("id", reward_id).limit(1).execute().data or []
        if not rew_rows:
            raise HTTPException(status_code=404, detail="Reward not found")
        reward = rew_rows[0]

        if not reward.get("available", True):
            raise HTTPException(status_code=400, detail="Reward not available")

        stock = reward.get("stock_remaining")
        if stock is not None and int(stock) <= 0:
            raise HTTPException(status_code=400, detail="Reward is out of stock")

        existing = (
            sb.table("reward_claims")
            .select("id")
            .eq("employee_id", employee_id)
            .eq("reward_id", reward_id)
            .limit(1)
            .execute()
            .data
            or []
        )
        if existing:
            raise HTTPException(status_code=409, detail="Reward already claimed")

        cost = int(reward.get("cost") or 0)
        points_bal = int(profile.get("points_balance") or 0)
        if points_bal < cost:
            raise HTTPException(
                status_code=400,
                detail=f"Insufficient points. You have {points_bal} pts but need {cost} pts.",
            )

        try:
            pts_res = ledger.adjust_points(
                sb,
                employee_id,
                -cost,
                f"Reward Redeemed: {reward['name']}",
                "reward_claim",
                reward_id,
            )
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

        if pts_res.get("deduplicated"):
            raise HTTPException(status_code=409, detail="Reward already claimed")

        if stock is not None:
            sb.table("reward_items").update({"stock_remaining": max(0, int(stock) - 1)}).eq("id", reward_id).execute()

        claim_id = str(uuid.uuid4())
        now_iso = datetime.now(timezone.utc).isoformat()
        sb.table("reward_claims").insert({
            "id": claim_id,
            "employee_id": employee_id,
            "reward_id": reward_id,
            "status": "pending",
            "idempotency_key": f"{employee_id}:{reward_id}",
            "claimed_at": now_iso,
        }).execute()

        audit.log_audit(sb, "reward.claimed", f"Claimed '{reward['name']}' for {cost} pts", employee_id=employee_id, actor_id=employee_id)

        try:
            from app.services import events as event_bus
            event_bus.publish(
                sb,
                "reward.claimed",
                employee_id=employee_id,
                payload={"reward_id": reward_id, "reward_name": reward["name"], "cost": cost},
                idempotency_key=f"reward_claimed:{employee_id}:{reward_id}",
            )
        except Exception:
            pass

        updated = _ensure_profile(sb, employee_id)
        return {
            "status": "claimed",
            "claim_id": claim_id,
            "reward": reward["name"],
            "points_spent": cost,
            "points_remaining": int(updated.get("points_balance") or 0),
            "profile": {
                "xp": int(updated.get("xp") or 0),
                "total_xp_earned": int(updated.get("total_xp_earned") or 0),
                "points_balance": int(updated.get("points_balance") or 0),
                "level": int(updated.get("level") or 1),
                "title": updated.get("title") or "Newcomer",
            },
        }


def update_claim_fulfilment(
    sb: Client,
    claim_id: str,
    status_val: str,
    actor_id: str,
    note: str | None = None,
) -> dict[str, Any]:
    ensure_sqlite_ledger_schema(sb)
    if status_val not in {"pending", "fulfilled", "cancelled"}:
        raise HTTPException(status_code=400, detail="Invalid fulfilment status")
    rows = sb.table("reward_claims").select("*").eq("id", claim_id).limit(1).execute().data or []
    if not rows:
        raise HTTPException(status_code=404, detail="Reward claim not found")
    claim = rows[0]
    now_iso = datetime.now(timezone.utc).isoformat()
    sb.table("reward_claims").update({
        "status": status_val,
        "fulfilled_at": now_iso if status_val == "fulfilled" else claim.get("fulfilled_at"),
        "admin_note": (note or "").strip()[:300] or None,
    }).eq("id", claim_id).execute()

    if status_val == "cancelled" and claim.get("status") != "cancelled":
        rew = sb.table("reward_items").select("cost, name").eq("id", claim["reward_id"]).limit(1).execute().data or []
        if rew:
            ledger.adjust_points(
                sb,
                claim["employee_id"],
                int(rew[0].get("cost") or 0),
                f"Refund: {rew[0].get('name')}",
                "reward_refund",
                claim_id,
            )

    audit.log_audit(sb, f"reward_claim.{status_val}", f"Claim {claim_id} -> {status_val}", employee_id=claim["employee_id"], actor_id=actor_id)
    return {**claim, "status": status_val, "admin_note": note}
