"""
Admin Settings & Master Catalog Persistence Service.

Persists dynamic configuration catalogs (skills, project_types, roles,
integrations, planning_horizons) to backend/data/admin_settings.json,
mirrors mutations to the optional `admin_settings` database table when present,
and keeps the Strategy Role Architect skills taxonomy synchronized.
"""

from __future__ import annotations

import copy
import json
import logging
import os
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

from app.services import strategy_architect

logger = logging.getLogger(__name__)

SETTINGS_FILE = Path(__file__).resolve().parents[2] / "data" / "admin_settings.json"

_COLOR_PALETTE = [
    "#3b82f6",
    "#8b5cf6",
    "#10b981",
    "#f59e0b",
    "#ec4899",
    "#06b6d4",
    "#6366f1",
]

_DEFAULT_PROJECT_TYPES: List[str] = [
    "New Product Development",
    "System Migration",
    "Platform Modernization",
    "AI & Automation Initiative",
    "Operational Excellence",
]

_DEFAULT_INTEGRATIONS: List[Dict[str, Any]] = [
    {
        "id": "int-hris",
        "name": "Enterprise HRIS Sync",
        "type": "Core Employee & Org Data",
        "status": "connected",
        "sync": "Active",
        "color": "#3b82f6",
    },
    {
        "id": "int-lms",
        "name": "Learning & Skills Graph",
        "type": "Course & Certification Feed",
        "status": "connected",
        "sync": "Active",
        "color": "#10b981",
    },
    {
        "id": "int-talent",
        "name": "Talent Marketplace Feed",
        "type": "Internal & External Syndication",
        "status": "connected",
        "sync": "Active",
        "color": "#8b5cf6",
    },
]

_DEFAULT_HORIZONS: List[Dict[str, Any]] = [
    {
        "id": "HOR-3Y",
        "label": "FY26 – FY28 (3 Years)",
        "start_fy": "FY26",
        "end_fy": "FY28",
        "years": 3,
    },
    {
        "id": "HOR-4Y",
        "label": "FY26 – FY29 (4 Years)",
        "start_fy": "FY26",
        "end_fy": "FY29",
        "years": 4,
    },
    {
        "id": "HOR-5Y",
        "label": "FY26 – FY30 (5 Years)",
        "start_fy": "FY26",
        "end_fy": "FY30",
        "years": 5,
    },
]


def _now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _atomic_write(payload: Dict[str, Any]) -> None:
    SETTINGS_FILE.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = SETTINGS_FILE.with_suffix(".json.tmp")
    with open(tmp_path, "w", encoding="utf-8") as f:
        json.dump(payload, f, indent=2, ensure_ascii=False)
    os.replace(tmp_path, SETTINGS_FILE)


def _seed_initial_state() -> Dict[str, Any]:
    """Bootstrap initial persisted state from backend catalog datasets once."""
    seen_skills: set[str] = set()
    skills: List[str] = []
    for item in strategy_architect.get_skills_taxonomy():
        name = str(item.get("skill_name") or item.get("name") or "").strip()
        if name and name.lower() not in seen_skills:
            seen_skills.add(name.lower())
            skills.append(name)

    roles: List[Dict[str, Any]] = []
    for idx, r in enumerate(strategy_architect.get_future_roles()):
        reqs = [
            str(req.get("skill_name")).strip()
            for req in r.get("role_skill_requirements", [])
            if req.get("skill_name")
        ]
        roles.append(
            {
                "id": str(r.get("future_role_id") or f"ROLE-{idx + 1}"),
                "title": str(r.get("role_title") or "Role"),
                "dept": str(r.get("dept") or "Engineering"),
                "req": reqs[:8],
                "color": _COLOR_PALETTE[idx % len(_COLOR_PALETTE)],
            }
        )

    state: Dict[str, Any] = {
        "skills": skills,
        "project_types": list(_DEFAULT_PROJECT_TYPES),
        "roles": roles,
        "integrations": copy.deepcopy(_DEFAULT_INTEGRATIONS),
        "planning_horizons": copy.deepcopy(_DEFAULT_HORIZONS),
        "updated_at": _now_iso(),
    }
    _atomic_write(state)
    return state


def _load_state() -> Dict[str, Any]:
    if SETTINGS_FILE.exists():
        try:
            with open(SETTINGS_FILE, "r", encoding="utf-8") as f:
                data = json.load(f)
            if isinstance(data, dict):
                return {
                    "skills": list(data.get("skills") or []),
                    "project_types": list(data.get("project_types") or []),
                    "roles": list(data.get("roles") or []),
                    "integrations": list(data.get("integrations") or []),
                    "planning_horizons": list(data.get("planning_horizons") or []),
                    "updated_at": data.get("updated_at") or _now_iso(),
                }
        except Exception as exc:
            logger.warning("Failed to read admin_settings.json, re-seeding: %s", exc)
    return _seed_initial_state()


def _save_state(state: Dict[str, Any]) -> Dict[str, Any]:
    state["updated_at"] = _now_iso()
    _atomic_write(state)
    _mirror_to_db(state)
    return copy.deepcopy(state)


def _mirror_to_db(state: Dict[str, Any]) -> None:
    try:
        from app.database import get_db

        db = get_db()
        if db.db.dialect == "sqlite":
            db.db.execute(
                """CREATE TABLE IF NOT EXISTS admin_settings (
                    setting_key TEXT PRIMARY KEY,
                    value_json TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                )"""
            )
            db.db.execute(
                "INSERT OR REPLACE INTO admin_settings (setting_key, value_json, updated_at) VALUES (?, ?, ?)",
                ("master_catalog", json.dumps(state), state["updated_at"]),
            )
    except Exception:
        # Supabase / external DB may not have admin_settings table yet; JSON store remains source of truth
        pass


def get_all_settings() -> Dict[str, Any]:
    return _load_state()


# ---------------------------------------------------------------------------
# Skills CRUD (synced with Strategy Role Architect taxonomy)
# ---------------------------------------------------------------------------

def add_skill(name: str, category: str = "Technical", family: str = "General") -> Dict[str, Any]:
    trimmed = name.strip()
    if not trimmed:
        raise ValueError("Skill name cannot be empty")
    state = _load_state()
    if not any(s.lower() == trimmed.lower() for s in state["skills"]):
        state["skills"].append(trimmed)
    strategy_architect.add_skill_to_taxonomy(trimmed, category=category, family=family)
    _save_state(state)
    return {"skills": state["skills"], "added": trimmed}


def delete_skill(name: str) -> Dict[str, Any]:
    target = name.strip().lower()
    if not target:
        raise ValueError("Skill name cannot be empty")
    state = _load_state()
    state["skills"] = [s for s in state["skills"] if s.lower() != target]
    strategy_architect.remove_skill_from_taxonomy(name)
    _save_state(state)
    return {"skills": state["skills"], "removed": name.strip()}


# ---------------------------------------------------------------------------
# Project Types CRUD
# ---------------------------------------------------------------------------

def add_project_type(name: str) -> Dict[str, Any]:
    trimmed = name.strip()
    if not trimmed:
        raise ValueError("Project type cannot be empty")
    state = _load_state()
    if not any(t.lower() == trimmed.lower() for t in state["project_types"]):
        state["project_types"].append(trimmed)
    _save_state(state)
    return {"project_types": state["project_types"], "added": trimmed}


def delete_project_type(name: str) -> Dict[str, Any]:
    target = name.strip().lower()
    state = _load_state()
    state["project_types"] = [t for t in state["project_types"] if t.lower() != target]
    _save_state(state)
    return {"project_types": state["project_types"], "removed": name.strip()}


# ---------------------------------------------------------------------------
# Role Definitions CRUD
# ---------------------------------------------------------------------------

def create_role(title: str, dept: str, req: Optional[List[str]] = None, color: Optional[str] = None) -> Dict[str, Any]:
    t = title.strip()
    d = dept.strip()
    if not t or not d:
        raise ValueError("Role title and department are required")
    state = _load_state()
    new_role = {
        "id": f"RDEF-{uuid.uuid4().hex[:6].upper()}",
        "title": t,
        "dept": d,
        "req": [s.strip() for s in (req or []) if str(s).strip()],
        "color": color or _COLOR_PALETTE[len(state["roles"]) % len(_COLOR_PALETTE)],
    }
    state["roles"].append(new_role)
    _save_state(state)
    return new_role


def update_role(role_id: str, title: Optional[str] = None, dept: Optional[str] = None, req: Optional[List[str]] = None, color: Optional[str] = None) -> Dict[str, Any]:
    state = _load_state()
    for role in state["roles"]:
        if role.get("id") == role_id:
            if title is not None and title.strip():
                role["title"] = title.strip()
            if dept is not None and dept.strip():
                role["dept"] = dept.strip()
            if req is not None:
                role["req"] = [str(s).strip() for s in req if str(s).strip()]
            if color:
                role["color"] = color
            _save_state(state)
            return role
    raise ValueError(f"Role definition not found: {role_id}")


def delete_role(role_id: str) -> Dict[str, Any]:
    state = _load_state()
    before = len(state["roles"])
    state["roles"] = [r for r in state["roles"] if r.get("id") != role_id]
    if len(state["roles"]) == before:
        raise ValueError(f"Role definition not found: {role_id}")
    _save_state(state)
    return {"deleted": role_id, "roles": state["roles"]}


# ---------------------------------------------------------------------------
# Integrations CRUD / Toggle
# ---------------------------------------------------------------------------

def add_integration(name: str, int_type: str, status: str = "connected", color: Optional[str] = None) -> Dict[str, Any]:
    n = name.strip()
    t = int_type.strip()
    if not n or not t:
        raise ValueError("Integration name and type are required")
    state = _load_state()
    item = {
        "id": f"int-{uuid.uuid4().hex[:6]}",
        "name": n,
        "type": t,
        "status": "connected" if status == "connected" else "disconnected",
        "sync": _now_iso() if status == "connected" else "Never",
        "color": color or _COLOR_PALETTE[len(state["integrations"]) % len(_COLOR_PALETTE)],
    }
    state["integrations"].append(item)
    _save_state(state)
    return item


def toggle_integration(integration_id: str, status: Optional[str] = None) -> Dict[str, Any]:
    state = _load_state()
    for item in state["integrations"]:
        if item.get("id") == integration_id:
            next_status = status if status in {"connected", "disconnected"} else (
                "disconnected" if item.get("status") == "connected" else "connected"
            )
            item["status"] = next_status
            item["sync"] = "Just synced" if next_status == "connected" else "Disconnected"
            _save_state(state)
            return item
    raise ValueError(f"Integration not found: {integration_id}")


def delete_integration(integration_id: str) -> Dict[str, Any]:
    state = _load_state()
    before = len(state["integrations"])
    state["integrations"] = [i for i in state["integrations"] if i.get("id") != integration_id]
    if len(state["integrations"]) == before:
        raise ValueError(f"Integration not found: {integration_id}")
    _save_state(state)
    return {"deleted": integration_id, "integrations": state["integrations"]}


# ---------------------------------------------------------------------------
# Planning Horizons CRUD
# ---------------------------------------------------------------------------

def add_horizon(label: str, start_fy: str = "FY26", end_fy: str = "FY28", years: int = 3) -> Dict[str, Any]:
    clean = label.strip()
    if not clean:
        raise ValueError("Horizon label cannot be empty")
    state = _load_state()
    existing = next((h for h in state["planning_horizons"] if h.get("label", "").lower() == clean.lower()), None)
    if existing:
        return existing
    item = {
        "id": f"HOR-{uuid.uuid4().hex[:6].upper()}",
        "label": clean,
        "start_fy": start_fy.strip() or "FY26",
        "end_fy": end_fy.strip() or "FY28",
        "years": max(1, min(10, int(years))),
    }
    state["planning_horizons"].append(item)
    _save_state(state)
    return item


def delete_horizon(horizon_id: str) -> Dict[str, Any]:
    state = _load_state()
    before = len(state["planning_horizons"])
    state["planning_horizons"] = [
        h for h in state["planning_horizons"]
        if h.get("id") != horizon_id and h.get("label") != horizon_id
    ]
    if len(state["planning_horizons"]) == before:
        raise ValueError(f"Horizon not found: {horizon_id}")
    _save_state(state)
    return {"deleted": horizon_id, "planning_horizons": state["planning_horizons"]}
