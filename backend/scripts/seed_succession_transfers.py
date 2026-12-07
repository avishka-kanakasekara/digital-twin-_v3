"""Seed realistic skills, critical succession roles, records, KT plans, and handovers into the database."""
from __future__ import annotations

import json
import uuid
from datetime import datetime, timedelta, timezone

from app.database import get_db
from app.services import succession as sx
from app.services import succession_transfer as st

NOW = datetime.now(timezone.utc)
TODAY = NOW.date()


def _uid() -> str:
    return str(uuid.uuid4())


def _iso(days_offset: int = 0) -> str:
    return (NOW + timedelta(days=days_offset)).isoformat()


def _date(days_offset: int = 0) -> str:
    return (TODAY + timedelta(days=days_offset)).isoformat()


SKILL_SEEDS: dict[str, list[tuple[str, int, str]]] = {
    "marcus.lee@company.com": [
        ("Kubernetes", 90, "Cloud & DevOps"),
        ("Cloud Security", 82, "Security"),
        ("MLOps", 78, "AI & ML"),
        ("Terraform", 85, "Cloud & DevOps"),
        ("Zero Trust IAM", 75, "Security"),
    ],
    "priya.sharma@company.com": [
        ("Demand Forecasting", 90, "Data Science"),
        ("Feature Stores", 84, "AI & ML"),
        ("Python", 92, "Engineering"),
        ("MLOps", 76, "AI & ML"),
        ("Machine Learning", 88, "AI & ML"),
    ],
    "david.chen@company.com": [
        ("Demand Forecasting", 95, "Data Science"),
        ("Feature Stores", 90, "AI & ML"),
        ("Python", 90, "Engineering"),
        ("SQL", 88, "Data Engineering"),
    ],
    "tom.wright@company.com": [
        ("Kafka Streaming", 95, "Data Engineering"),
        ("Kubernetes", 85, "Cloud & DevOps"),
        ("Data Pipeline Engineering", 92, "Data Engineering"),
        ("System Design", 88, "Architecture"),
    ],
    "nina.osei@company.com": [
        ("SRE Runbooks", 84, "Reliability"),
        ("Service Mesh (Istio)", 78, "Cloud & DevOps"),
        ("Kubernetes", 86, "Cloud & DevOps"),
        ("Observability", 85, "Reliability"),
    ],
    "riya.patel@company.com": [
        ("SRE Runbooks", 94, "Reliability"),
        ("Service Mesh (Istio)", 90, "Cloud & DevOps"),
        ("Observability", 92, "Reliability"),
        ("Incident Command", 90, "Reliability"),
    ],
    "james.obrien@company.com": [
        ("Zero Trust IAM", 95, "Security"),
        ("Service Mesh (Istio)", 90, "Cloud & DevOps"),
        ("Cloud Security", 92, "Security"),
    ],
    "aisha.khan@company.com": [
        ("Zero Trust IAM", 92, "Security"),
        ("Service Mesh (Istio)", 88, "Cloud & DevOps"),
        ("Cloud Security", 86, "Security"),
        ("Kubernetes", 84, "Cloud & DevOps"),
    ],
    "sofia.reyes@company.com": [
        ("Feature Stores", 74, "AI & ML"),
        ("Demand Forecasting", 70, "Data Science"),
        ("Product Strategy", 90, "Product"),
        ("Stakeholder Management", 88, "Leadership"),
    ],
    "imashaperera@gmail.com": [
        ("Kubernetes", 78, "Cloud & DevOps"),
        ("Cloud Security", 74, "Security"),
        ("SRE Runbooks", 76, "Reliability"),
        ("Python", 82, "Engineering"),
    ],
}


def seed_skills(db) -> int:
    existing = db.table("skills").select("id, employee_id, name").execute().data
    by_emp = {}
    for row in existing:
        by_emp.setdefault(row["employee_id"], set()).add(row["name"].casefold())

    emps = {
        (e.get("email") or "").lower(): e["id"]
        for e in db.table("employees").select("id, email").execute().data
    }

    inserted = 0
    for email, items in SKILL_SEEDS.items():
        eid = emps.get(email.lower())
        if not eid:
            continue
        have = by_emp.get(eid, set())
        for name, prof, cat in items:
            if name.casefold() in have:
                continue
            db.table("skills").insert({
                "id": _uid(),
                "employee_id": eid,
                "name": name,
                "category": cat,
                "proficiency": prof,
                "verified": True,
                "source": "seed_succession",
                "last_updated": _iso(-1),
            }).execute()
            inserted += 1
    return inserted


def seed_succession(db) -> None:
    existing_roles = db.table("succession_roles").select("id, role_title").execute().data
    if existing_roles:
        print(f"Found {len(existing_roles)} existing succession_roles; skipping role seed.")
        return

    emps = {
        (e.get("email") or "").lower(): e
        for e in db.table("employees").select("id, full_name, email, department").execute().data
    }

    def emp_id(email: str) -> str:
        return emps[email.lower()]["id"]

    def emp_name(email: str) -> str:
        return emps[email.lower()]["full_name"]

    roles_spec = [
        {
            "id": "role-cloud-platforms",
            "title": "Head of Cloud Platforms",
            "dept": "Product & Engineering",
            "inc_email": "alex.carter@company.com",
            "succ_email": "marcus.lee@company.com",
            "window": _date(150),
            "domains": [
                {"skill": "Kubernetes", "level": 4},
                {"skill": "Cloud Security", "level": 4},
                {"skill": "MLOps", "level": 4},
            ],
            "mode": "in_progress_high",  # 8 of 11 steps done, successor signed 2/4, Alex can sign remaining!
        },
        {
            "id": "role-ds-forecasting",
            "title": "Data Science Lead, Forecasting",
            "dept": "Data Science",
            "inc_email": "david.chen@company.com",
            "succ_email": "priya.sharma@company.com",
            "window": _date(95),
            "domains": [
                {"skill": "Demand Forecasting", "level": 4},
                {"skill": "Feature Stores", "level": 4},
                {"skill": "Python", "level": 4},
            ],
            "mode": "in_progress_mid",  # 3 of 11 steps done, 1 artifact signed
        },
        {
            "id": "role-principal-kafka",
            "title": "Principal Streaming Engineer (Kafka)",
            "dept": "Engineering",
            "inc_email": "tom.wright@company.com",
            "succ_email": None,
            "window": _date(30),
            "domains": [
                {"skill": "Kafka Streaming", "level": 5},
                {"skill": "Kubernetes", "level": 4},
            ],
            "mode": "spof",  # No successor yet — user can pick & confirm in Step 2
        },
        {
            "id": "role-security-arch",
            "title": "Security Architecture Lead",
            "dept": "Leadership",
            "inc_email": "james.obrien@company.com",
            "succ_email": "aisha.khan@company.com",
            "window": _date(240),
            "domains": [
                {"skill": "Zero Trust IAM", "level": 4},
                {"skill": "Service Mesh (Istio)", "level": 4},
            ],
            "mode": "completed",  # 100% transferred
        },
        {
            "id": "role-sre-lead",
            "title": "SRE Practice Lead",
            "dept": "Product",
            "inc_email": "riya.patel@company.com",
            "succ_email": "nina.osei@company.com",
            "window": _date(180),
            "domains": [
                {"skill": "SRE Runbooks", "level": 4},
                {"skill": "Service Mesh (Istio)", "level": 4},
            ],
            "mode": "in_progress_early",  # 1 step done, 0 artifacts signed
        },
    ]

    for spec in roles_spec:
        rid = spec["id"]
        inc_id = emp_id(spec["inc_email"])
        succ_email = spec["succ_email"]
        succ_id = emp_id(succ_email) if succ_email else None

        db.table("succession_roles").insert({
            "id": rid,
            "role_title": spec["title"],
            "department": spec["dept"],
            "incumbent_employee_id": inc_id,
            "owner_manager_id": inc_id,
            "is_business_critical": 1,
            "criticality_reason": "Tier 1 Critical Platform & Knowledge Role",
            "departure_risk": "High" if spec["mode"] == "spof" else "Medium",
            "expected_departure_date": spec["window"],
            "requirements_json": json.dumps({"items": spec["domains"]}),
            "created_at": _iso(-20),
            "updated_at": _iso(-1),
        }).execute()

        if not succ_id:
            continue

        record_id = _uid()
        plan_id = _uid()
        mode = spec["mode"]
        domain_names = [d["skill"] for d in spec["domains"]]
        sched = list(st.schedule(domain_names))

        done_count = {
            "in_progress_high": 8,
            "in_progress_mid": 3,
            "in_progress_early": 1,
            "completed": len(sched),
        }[mode]

        db.table("succession_records").insert({
            "id": record_id,
            "role_id": rid,
            "incumbent_employee_id": inc_id,
            "trigger_reason": sx.TRIGGER_BUSINESS_CRITICAL,
            "requested_by": "Alex Carter",
            "pairing_status": sx.STATUS_CONFIRMED,
            "nominee_employee_id": succ_id,
            "approved_by_hr": 1,
            "approved_by": "Alex Carter",
            "approved_at": _iso(-14),
            "shared_with_candidates": 1,
            "generated_at": _iso(-14),
            "created_at": _iso(-14),
            "updated_at": _iso(-1),
        }).execute()

        pct = round(100 * done_count / len(sched), 1)
        last_due = _date(7 * sched[-1][1])
        db.table("kt_plans").insert({
            "id": plan_id,
            "succession_record_id": record_id,
            "role_id": rid,
            "incumbent_employee_id": inc_id,
            "successor_employee_id": succ_id,
            "opened_reason": "Pairing Confirmed",
            "status": "Complete" if mode == "completed" else "In Progress",
            "overall_progress_pct": pct,
            "target_handover_date": last_due,
            "assurance_status": "Verified" if mode == "completed" else "Pending",
            "validated_by": "Alex Carter" if mode == "completed" else None,
            "validated_at": _iso(-1) if mode == "completed" else None,
            "drafted_by": "Knowledge domains",
            "created_by": "Alex Carter",
            "created_at": _iso(-14),
            "updated_at": _iso(-1),
        }).execute()

        tasks_rows = []
        for idx, (title, week, kind, domain) in enumerate(sched):
            is_done = idx < done_count
            tasks_rows.append({
                "id": _uid(),
                "plan_id": plan_id,
                "task_type": kind,
                "title": title,
                "knowledge_area": domain,
                "owner_employee_id": succ_id,
                "due_date": _date(7 * week),
                "status": "Complete" if is_done else "Not Started",
                "sort_order": idx,
                "completed_at": _iso(-2) if is_done else None,
                "created_at": _iso(-14),
                "updated_at": _iso(-1),
            })
        db.table("kt_tasks").insert(tasks_rows).execute()

        # Build handover signatures payload
        inc_name = emp_name(spec["inc_email"])
        succ_name = emp_name(succ_email)
        signatures: dict[str, dict] = {}
        num_arts = len(domain_names) + 1
        for k in range(num_arts):
            key = str(k)
            ref = ""
            signers = {}
            if mode == "completed":
                ref = f"Vault-verified handover packet #{k + 1} — reviewed & approved"
                signers = {
                    inc_id: {"name": inc_name, "at": _iso(-3)},
                    succ_id: {"name": succ_name, "at": _iso(-2)},
                }
            elif mode == "in_progress_high":
                if k < 2:
                    ref = f"Runbook v2.{k + 1} — Confluence & GitOps repo"
                    signers = {
                        inc_id: {"name": inc_name, "at": _iso(-4)},
                        succ_id: {"name": succ_name, "at": _iso(-3)},
                    }
                else:
                    # Successor already signed; incumbent (Alex Carter) just needs to sign to complete!
                    ref = f"Handover dossier #{k + 1} — pending incumbent review"
                    signers = {
                        succ_id: {"name": succ_name, "at": _iso(-1)},
                    }
            elif mode == "in_progress_mid" and k == 0:
                ref = "Forecasting pipeline architecture doc v1.4"
                signers = {
                    inc_id: {"name": inc_name, "at": _iso(-2)},
                }
            signatures[key] = {"reference": ref, "signers": signers}

        base_score = {"in_progress_high": 84, "in_progress_mid": 74, "in_progress_early": 70, "completed": 88}[mode]
        payload = {
            "domains": spec["domains"],
            "record_id": record_id,
            "base": base_score,
            "successor_id": succ_id,
            "fit": {d["skill"]: 0.85 for d in spec["domains"]},
            "signatures": signatures,
        }
        if mode == "completed":
            payload["completed_at"] = _iso(-1)
            payload["notice"] = {
                "role": spec["title"],
                "successor": succ_name,
                "recipients": [inc_id, succ_id],
            }

        db.table("succession_handovers").insert({
            "id": rid,
            "revision": 1,
            "payload": json.dumps(payload),
        }).execute()

    print(f"Seeded {len(roles_spec)} critical succession roles with plans, tasks, and handover records.")


if __name__ == "__main__":
    database = get_db()
    added_skills = seed_skills(database)
    print(f"Inserted {added_skills} employee skill rows.")
    seed_succession(database)
