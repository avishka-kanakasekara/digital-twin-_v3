"""Rebuild tests for Gamification Hub: ledger idempotency, spendable points, caps,
missions auto-completion, upload validation, reviewer conflict, rewards, leaderboard opt-in,
backfill migration, and single-writer architecture check."""

import pathlib
import uuid

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

from app.config import settings
from app.database import get_db
from app.main import app
from app.services import events as event_bus
from app.services.challenge_upload import save_submission_file
from app.services.gamification import (
    anti_gaming,
    challenges as gamification_challenges,
    leaderboard as gamification_leaderboard,
    ledger as gamification_ledger,
    missions as gamification_missions,
    rewards as gamification_rewards,
)
from app.utils.auth import create_access_token


def _seed_emp(*, access_role: str = "employee", manager_id: str | None = None, department: str = "Engineering"):
    db = get_db()
    gamification_ledger.ensure_sqlite_ledger_schema(db)
    emp_id = str(uuid.uuid4())
    db.table("employees").insert({
        "id": emp_id,
        "employee_code": "G-" + emp_id[:8],
        "full_name": f"Player {emp_id[:4]}",
        "email": f"{emp_id[:8]}@example.com",
        "role": "Engineer",
        "department": department,
        "access_role": access_role,
        "manager_id": manager_id,
    }).execute()
    return db, emp_id


def test_ledger_idempotency_and_never_negative_xp():
    db, emp_id = _seed_emp()
    first = gamification_ledger.award(
        db, emp_id, 150, "Passed assessment", "learning", "learning", "assessment", "asm-1"
    )
    second = gamification_ledger.award(
        db, emp_id, 150, "Passed assessment", "learning", "learning", "assessment", "asm-1"
    )
    assert first["deduplicated"] is False
    assert second["deduplicated"] is True
    assert second["profile"]["total_xp_earned"] == 150
    assert second["profile"]["points_balance"] == 150

    # Negative adjustment cannot make XP negative
    neg = gamification_ledger.award(
        db, emp_id, -9999, "Correction", "admin", "admin", "admin_adjust", "adj-1"
    )
    assert neg["profile"]["xp"] == 0
    assert neg["profile"]["total_xp_earned"] == 0


def test_caps_and_diminishing_returns():
    db, emp_id = _seed_emp()
    # Daily cap for 'learning' is 3; diminishing returns after 3
    for i in range(3):
        amt, reason = anti_gaming.apply_caps_and_diminishing_returns(db, emp_id, "learning", 40)
        assert amt == 40 and reason is None
        gamification_ledger.award(db, emp_id, amt, f"Course {i}", "learning", "learning", "plan_item", f"pi-{i}")

    amt_4, reason_4 = anti_gaming.apply_caps_and_diminishing_returns(db, emp_id, "learning", 40)
    assert amt_4 == 0
    assert reason_4 is not None


def test_missions_generated_and_auto_completed_by_event():
    db, emp_id = _seed_emp()
    missions = gamification_missions.generate_missions_for_employee(db, emp_id)
    checkin_mission = next((m for m in missions if m["trigger_event"] == "checkin.done"), None)
    assert checkin_mission is not None
    assert checkin_mission["status"] == "active"

    event_bus.publish(db, "checkin.done", employee_id=emp_id, payload={}, idempotency_key=f"chk:{emp_id}")
    updated = gamification_missions.list_missions(db, emp_id)
    done = next(m for m in updated if m["id"] == checkin_mission["id"])
    assert done["status"] == "completed"


def test_upload_validation_and_storage_path_ownership():
    with pytest.raises(ValueError):
        save_submission_file("emp-1", "malware.exe", b"binary")
    with pytest.raises(ValueError):
        save_submission_file("emp-1", "empty.txt", b"")

    # Path traversal or another employee's path rejected
    with pytest.raises(HTTPException) as exc:
        gamification_challenges.validate_submission_storage_path("emp-1", "challenges/emp-2/secret.pdf")
    assert exc.value.status_code == 403

    gamification_challenges.validate_submission_storage_path("emp-1", "challenges/emp-1/proof.pdf")


def test_reviewer_conflict_and_role_checks(monkeypatch):
    db, emp_id = _seed_emp(access_role="employee")
    _, mgr_id = _seed_emp(access_role="manager")
    _, report_id = _seed_emp(access_role="employee", manager_id=mgr_id)

    # Self-review blocked
    with pytest.raises(HTTPException) as exc_self:
        anti_gaming.check_reviewer_conflict(db, {"id": mgr_id, "access_role": "manager"}, mgr_id)
    assert exc_self.value.status_code == 403

    # Direct manager blocked from approving own direct report
    with pytest.raises(HTTPException) as exc_mgr:
        anti_gaming.check_reviewer_conflict(db, {"id": mgr_id, "access_role": "manager"}, report_id)
    assert exc_mgr.value.status_code == 403

    # Employee cannot access admin analytics when AUTH_ENFORCE=true
    monkeypatch.setattr(settings, "AUTH_ENFORCE", True)
    client = TestClient(app)
    emp_tok = create_access_token({"sub": emp_id, "role": "employee"})
    r = client.get("/api/gamification/admin/analytics", headers={"Authorization": f"Bearer {emp_tok}"})
    assert r.status_code == 403


def test_rewards_claim_points_stock_and_level_unchanged():
    db, emp_id = _seed_emp()
    gamification_ledger.award(
        db, emp_id, 1200, "Milestone", "career", "career", "milestone", "ms-1"
    )
    rew_id = str(uuid.uuid4())
    db.table("reward_items").insert({
        "id": rew_id,
        "name": "Coffee Voucher",
        "description": "Free coffee",
        "cost": 500,
        "emoji": "☕",
        "category": "Perks",
        "available": True,
        "stock_remaining": 2,
    }).execute()

    claim = gamification_rewards.claim_reward(db, emp_id, rew_id)
    assert claim["status"] == "claimed"
    assert claim["points_remaining"] == 700
    # Lifetime XP and level never decrease on reward claim
    assert claim["profile"]["total_xp_earned"] == 1200
    assert claim["profile"]["level"] >= 2

    # Double claim returns 409
    with pytest.raises(HTTPException) as exc_dup:
        gamification_rewards.claim_reward(db, emp_id, rew_id)
    assert exc_dup.value.status_code == 409


def test_leaderboard_opt_out_and_scope():
    db, emp_in = _seed_emp(department="Data")
    _, emp_out = _seed_emp(department="Data")
    gamification_ledger.award(db, emp_in, 300, "Work", "learning", "learning", "l", "1")
    gamification_ledger.award(db, emp_out, 900, "Work", "learning", "learning", "l", "2")

    gamification_leaderboard.update_privacy_preferences(db, emp_out, {"leaderboard_opt_in": False})
    board = gamification_leaderboard.get_scoped_leaderboard(db, scope="department", department="Data", viewer_id=emp_in)
    names_or_ids = [b["employee_id"] for b in board]
    assert emp_in in names_or_ids
    assert emp_out not in names_or_ids


def test_backfill_and_single_writer_architecture():
    db, emp_id = _seed_emp()
    tx_id = str(uuid.uuid4())
    db.table("xp_transactions").insert({
        "id": tx_id,
        "employee_id": emp_id,
        "amount": 50,
        "reason": "Legacy row",
        "category": "learning",
        "emoji": "📚",
    }).execute()
    inserted = gamification_ledger.backfill_xp_transactions_to_ledger(db)
    assert inserted >= 1

    # Architecture check: no module outside services/gamification/ inserts into xp_transactions
    app_root = pathlib.Path(__file__).resolve().parents[1] / "app"
    offenders: list[str] = []
    for py_file in app_root.rglob("*.py"):
        rel = py_file.relative_to(app_root).as_posix()
        if rel.startswith("services/gamification/"):
            continue
        text = py_file.read_text(encoding="utf-8", errors="ignore")
        if 'table("xp_transactions").insert' in text or "table('xp_transactions').insert" in text:
            offenders.append(rel)
    assert offenders == []
