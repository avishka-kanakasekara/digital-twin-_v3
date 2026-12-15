import copy
import shutil
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.routers import organization as org_router
from app.services import admin_settings, scenario_service, strategy_architect


@pytest.fixture()
def isolated_stores(monkeypatch, tmp_path):
    """Isolate disk-backed JSON stores so tests leave repository data untouched."""
    settings_copy = tmp_path / "admin_settings.json"
    if admin_settings.SETTINGS_FILE.exists():
        shutil.copyfile(admin_settings.SETTINGS_FILE, settings_copy)
    monkeypatch.setattr(admin_settings, "SETTINGS_FILE", settings_copy)

    scenario_copy = tmp_path / "scenario_data.json"
    if scenario_service.DATA_FILE.exists():
        shutil.copyfile(scenario_service.DATA_FILE, scenario_copy)
    monkeypatch.setattr(scenario_service, "DATA_FILE", scenario_copy)

    strategy_copy = tmp_path / "m1_strategy_data.json"
    orig_strategy_path = Path(strategy_architect._ACTIVE_DATA_PATH)
    if orig_strategy_path.exists():
        shutil.copyfile(orig_strategy_path, strategy_copy)
    monkeypatch.setattr(strategy_architect, "_ACTIVE_DATA_PATH", str(strategy_copy))

    runtime_copy = tmp_path / "organization_runtime.json"
    if org_router._RUNTIME_DATA_PATH.exists():
        shutil.copyfile(org_router._RUNTIME_DATA_PATH, runtime_copy)
    monkeypatch.setattr(org_router, "_RUNTIME_DATA_PATH", runtime_copy)

    orig_drivers = copy.deepcopy(strategy_architect._STRATEGY_DRIVERS)
    orig_taxonomy = copy.deepcopy(strategy_architect._SKILLS_TAXONOMY)
    orig_future_roles = copy.deepcopy(strategy_architect._FUTURE_ROLES)
    orig_snapshots = copy.deepcopy(scenario_service._SNAPSHOTS)
    orig_scenarios = copy.deepcopy(scenario_service._SCENARIOS)
    orig_audit = copy.deepcopy(scenario_service._AUDIT_TRAIL)
    orig_opps = copy.deepcopy(org_router._MARKETPLACE_OPPORTUNITIES)

    yield

    strategy_architect._STRATEGY_DRIVERS[:] = orig_drivers
    strategy_architect._SKILLS_TAXONOMY[:] = orig_taxonomy
    strategy_architect._FUTURE_ROLES[:] = orig_future_roles
    scenario_service._SNAPSHOTS.clear()
    scenario_service._SNAPSHOTS.update(orig_snapshots)
    scenario_service._SCENARIOS.clear()
    scenario_service._SCENARIOS.update(orig_scenarios)
    scenario_service._AUDIT_TRAIL[:] = orig_audit
    org_router._MARKETPLACE_OPPORTUNITIES[:] = orig_opps


@pytest.fixture()
def client(isolated_stores):
    with TestClient(app) as c:
        yield c


def test_admin_settings_crud_roundtrip(client: TestClient):
    res = client.get("/api/admin/settings")
    assert res.status_code == 200
    body = res.json()
    for key in ("skills", "project_types", "roles", "integrations", "planning_horizons"):
        assert key in body

    # Skill add & delete
    skill_name = "Rust Systems Testing"
    r_add = client.post("/api/admin/settings/skills", json={"name": skill_name, "category": "Technical"})
    assert r_add.status_code == 201
    assert skill_name in client.get("/api/admin/settings").json()["skills"]

    r_del = client.delete(f"/api/admin/settings/skills?name={skill_name}")
    assert r_del.status_code == 200
    assert skill_name not in client.get("/api/admin/settings").json()["skills"]

    # Project type add & delete
    pt_name = "Edge Compute Rollout"
    assert client.post("/api/admin/settings/project-types", json={"name": pt_name}).status_code == 201
    assert pt_name in client.get("/api/admin/settings").json()["project_types"]
    assert client.delete(f"/api/admin/settings/project-types?name={pt_name}").status_code == 200

    # Role add, update & delete
    r_role = client.post(
        "/api/admin/settings/roles",
        json={"title": "Principal Quantum Lead", "dept": "Engineering", "req": ["Python"]},
    )
    assert r_role.status_code == 201
    role_id = r_role.json()["id"]
    assert client.put(f"/api/admin/settings/roles/{role_id}", json={"dept": "R&D"}).status_code == 200
    assert client.delete(f"/api/admin/settings/roles/{role_id}").status_code == 200

    # Integration add, toggle & delete
    r_int = client.post(
        "/api/admin/settings/integrations",
        json={"name": "Workday Sync", "type": "HRIS", "status": "connected"},
    )
    assert r_int.status_code == 201
    int_id = r_int.json()["id"]
    assert client.patch(f"/api/admin/settings/integrations/{int_id}", json={"status": "paused"}).status_code == 200
    assert client.delete(f"/api/admin/settings/integrations/{int_id}").status_code == 200

    # Horizon add & delete
    r_hor = client.post(
        "/api/admin/settings/horizons",
        json={"label": "FY27–FY31 (5 Years)", "start_fy": "FY27", "end_fy": "FY31", "years": 5},
    )
    assert r_hor.status_code == 201
    hor_id = r_hor.json()["id"]
    assert client.delete(f"/api/admin/settings/horizons/{hor_id}").status_code == 200


def test_scenario_crud_and_simulation(client: TestClient):
    org_units = client.get("/api/scenarios/org-units")
    assert org_units.status_code == 200
    units = org_units.json()
    assert isinstance(units, list) and len(units) > 0

    created = client.post(
        "/api/scenarios",
        json={
            "scenario_name": "Pytest Automation Baseline",
            "scenario_type": "Automation",
            "org_unit_id": "ALL",
            "horizon_start_fy": "FY26",
            "horizon_end_fy": "FY28",
            "automation_share": 0.2,
            "reskilling_rate": 0.15,
            "attrition_rate": 0.08,
            "hiring_rate": 0.05,
        },
    )
    assert created.status_code == 201
    scenario_id = created.json()["scenario_id"]

    sim = client.post(
        f"/api/scenarios/{scenario_id}/simulate",
        json={
            "automation_share": 0.25,
            "reskilling_rate": 0.2,
            "headcount_delta_pct": -5,
            "offshoring_rate": 0.1,
            "wage_inflation": 0.04,
            "org_unit_id": "ALL",
            "horizon_start_fy": "FY26",
            "horizon_end_fy": "FY28",
        },
    )
    assert sim.status_code == 200
    sim_data = sim.json()
    assert "simulation_summary" in sim_data
    assert "yearly_projections" in sim_data

    deleted = client.delete(f"/api/scenarios/{scenario_id}")
    assert deleted.status_code == 200


def test_strategy_drivers_and_marketplace_persistence(client: TestClient):
    drv = client.post(
        "/api/organization/strategy/drivers",
        json={
            "title": "Zero-Trust Automation Driver",
            "category": "Technology",
            "impact": "High",
            "timeline": "FY26-FY28",
        },
    )
    assert drv.status_code in (200, 201)

    opp = client.post(
        "/api/organization/marketplace/opportunities",
        json={
            "title": "Pytest AI Specialist Opening",
            "opportunity_type": "Project",
            "org_unit_name": "Engineering",
            "required_skills": [{"skill_name": "Python", "target_proficiency": 4}],
        },
    )
    assert opp.status_code in (200, 201)
    opp_id = opp.json()["opportunity"]["opportunity_id"]

    del_opp = client.delete(f"/api/organization/marketplace/opportunities/{opp_id}")
    assert del_opp.status_code == 200
