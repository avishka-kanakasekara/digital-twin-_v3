"""Five-step handovers over the succession register, pairing records and KT tasks."""
import json
import math
import uuid
from datetime import timedelta

from fastapi import HTTPException

from app.services import succession as sx
from app.services.authorization import access_role, settings_enforce
from app.services.career.roles import _match_requirement_level
from app.services.gamification import ledger as gamification_ledger


def uid():
    return str(uuid.uuid4())


def all_rows(db, table, fields="*"):
    rows = []
    while True:
        page = db.table(table).select(fields).order("id").range(len(rows), len(rows) + 499).execute().data
        rows.extend(page)
        if len(page) < 500:
            return rows


def management(actor):
    return not settings_enforce() or access_role(actor or {}) in {"hr", "employer", "admin"}


def progress(tasks, base):
    fraction = sum(t["done"] for t in tasks) / len(tasks) if tasks else 0
    return fraction, min(99, math.floor(base + (99 - base) * fraction + .5))


def ensure_local_schema(db):
    db.db.execute("""CREATE TABLE IF NOT EXISTS succession_handovers
            (id TEXT PRIMARY KEY, revision INTEGER NOT NULL, payload TEXT NOT NULL)""")
    for operation, source in (("insert", "new"), ("update", "new"), ("delete", "old")):
        db.db.execute(f"""CREATE TRIGGER IF NOT EXISTS signed_kt_task_{operation}
            BEFORE {operation} ON kt_tasks WHEN EXISTS (
              SELECT 1 FROM succession_handovers h JOIN kt_plans p
              ON p.succession_record_id=json_extract(h.payload, '$.record_id')
              WHERE p.id={source}.plan_id AND json_extract(h.payload, '$.completed_at') IS NOT NULL)
            BEGIN SELECT RAISE(ABORT, 'This handover is already signed off'); END""")
    db.db.execute("""CREATE TRIGGER IF NOT EXISTS signed_succession_pairing
        BEFORE UPDATE OF pairing_status, nominee_employee_id ON succession_records WHEN EXISTS (
          SELECT 1 FROM succession_handovers h WHERE json_extract(h.payload, '$.record_id')=OLD.id
          AND json_extract(h.payload, '$.completed_at') IS NOT NULL)
        BEGIN SELECT RAISE(ABORT, 'This handover is already signed off'); END""")


def catalogue(db, actor):
    if db.db.dialect == "sqlite":
        ensure_local_schema(db)
    roles = [r for r in all_rows(db, "succession_roles") if r["is_business_critical"]]
    if not roles:
        return []
    employees = {p["id"]: p for p in all_rows(db, "employees", sx.EMPLOYEE_FIELDS)}
    skills = {}
    for skill in all_rows(db, "skills", "id, employee_id, name, proficiency"):
        skills.setdefault(skill["employee_id"], []).append(skill)
    states = {r["id"]: (r["revision"], sx._loads(r["payload"], {})) for r in all_rows(db, "succession_handovers")}
    holders = {}
    for _, state in states.values():
        if state.get("completed_at"):
            for domain in state["domains"]:
                holders.setdefault(domain["skill"].casefold(), set()).add(state["successor_id"])
    records = {}
    for rec in sorted(all_rows(db, "succession_records"), key=lambda x: x["created_at"]):
        if rec["pairing_status"] != sx.STATUS_WITHDRAWN:
            records[rec["role_id"]] = rec
    plans = {p["succession_record_id"]: p for p in all_rows(db, "kt_plans")}
    tasks = {}
    for task in all_rows(db, "kt_tasks"):
        if not task.get("cancelled_at"):
            tasks.setdefault(task["plan_id"], []).append(task)
    result = []
    for role in roles:
        rid = role["id"]
        revision, saved = states.get(rid, (0, {}))
        record = records.get(rid, {})
        plan = plans.get(record.get("id"), {})
        successor = record.get("nominee_employee_id") if record.get("pairing_status") == sx.STATUS_CONFIRMED else None
        if saved.get("record_id") != record.get("id") or saved.get("successor_id") != successor:
            saved = {}
        incumbent = record.get("incumbent_employee_id") if successor else role["incumbent_employee_id"]
        pid = (actor or {}).get("id")
        manage = management(actor)
        if not manage and pid not in (incumbent, successor, role.get("owner_manager_id")):
            continue
        reqs = saved.get("domains") or sx._requirements(role)["items"]
        domain_rows, fits = [], {key: {} for key in employees}
        for req in reqs:
            name = req["skill"]
            owners = set(holders.get(name.casefold(), set()))
            for key, person in employees.items():
                if (person.get("employment_status") or "active").lower() != "active":
                    continue
                level, _ = _match_requirement_level(name, skills.get(key, []))
                fit = min(1, level / max(1, req["level"]))
                fits[key][name] = fit
                if fit >= 1:
                    owners.add(key)
            domain_rows.append({"name": name, "level": req["level"], "holders": [
                sx._person(employees, key) for key in sorted(owners) if key in employees]})
        candidates = []
        for key, scores in fits.items():
            if not reqs or key == incumbent or not any(scores.values()):
                continue
            weighted = sum(scores.values()) + scores[reqs[0]["skill"]]
            score = min(96, max(30, math.floor(95 * weighted / (len(reqs) + 1) + .5)))
            candidates.append({"person": sx._person(employees, key), "score": score, "fit": scores})
        candidates.sort(key=lambda c: (-c["score"], c["person"]["full_name"], c["person"]["id"]))
        base = saved.get("base", next((c["score"] for c in candidates if c["person"]["id"] == successor), 0))
        start = sx._parse_date(plan.get("created_at")) or sx._today()
        steps = [{"id": t["id"], "title": t["title"], "due": t["due_date"], "done": t["status"] == "Complete",
                  "week": max(1, round(((sx._parse_date(t["due_date"]) or start) - start).days / 7))}
                 for t in sorted(tasks.get(plan.get("id"), []), key=lambda x: x["sort_order"])]
        fraction, readiness = progress(steps, base) if successor else (0, 0)
        signed = saved.get("signatures", {})
        parties = {incumbent, successor}
        artifacts = []
        for index, label in enumerate([r["skill"] + " runbook & architecture notes" for r in reqs] + ["Ownership & access transfer record"]):
            key = str(index)
            receipt = signed.get(key, {})
            signatures = receipt.get("signers", {})
            artifacts.append({"key": key, "name": label, "reference": receipt.get("reference", ""),
                              "signers": signatures, "signed": parties <= signatures.keys()})
        for d in domain_rows:
            fit = (saved.get("fit") or fits.get(successor, {})).get(d["name"], 0)
            d["coverage"] = round(100 * min(1, .7 * fit + .5 * fraction))
        done = saved.get("completed_at")
        risk = "Transferred" if done else "SPOF" if any(len(d["holders"]) <= 1 for d in domain_rows) and not successor else "Medium" if readiness < 90 else "Covered"
        result.append(dict(id=rid, title=role["role_title"], incumbent=sx._person(employees, incumbent),
                           successor=sx._person(employees, successor), window=role.get("expected_departure_date"),
                           revision=revision, record_id=record.get("id"), plan_id=plan.get("id"), domains=domain_rows,
                           candidates=candidates[:4] if manage else [], base=base, readiness=readiness, risk=risk,
                           steps=steps, progress=round(fraction * 100), artifacts=artifacts, completed_at=done,
                           can_complete=bool(successor and not done and fraction >= .8 and readiness >= 90 and all(a["signed"] for a in artifacts)),
                           can_manage=manage, can_work=manage or pid in parties, can_sign=bool(pid and pid in parties)))
    return sorted(result, key=lambda r: (r["title"].casefold(), r["id"]))


def schedule(domains):
    for i, d in enumerate(domains):
        week = 1 + 2 * i
        yield f"Shadow sessions: {d} (3 × 90 min)", week, "Shadowing Session", d
        yield f"Write or update the {d} runbook together", week + 1, "Documentation Task", d
        yield f"Lead one {d} change with the incumbent as reviewer", week + 3, "Handover Checklist Item", d
    yield "Stakeholder and vendor introductions", 2 * len(domains) + 3, "Mentor Meeting", None
    yield "On-call, access and ownership re-assigned", 2 * len(domains) + 4, "Handover Checklist Item", None


def mutate(db, role_id, action, body, actor):
    row = next((r for r in catalogue(db, actor) if r["id"] == role_id), None)
    if not row:
        raise HTTPException(404, "Critical role unavailable.")
    if body.revision != row["revision"]:
        raise HTTPException(409, "This transfer changed. Refresh and try again.")
    if row["completed_at"]:
        raise HTTPException(409, "This handover is already signed off.")
    now = sx._now().isoformat()
    who = (actor or {}).get("full_name") or "HR / Talent Mobility"
    incumbent = row["incumbent"]["id"]
    state = dict(domains=[{"skill": d["name"], "level": d["level"]} for d in row["domains"]],
                 record_id=row["record_id"], base=row["base"], successor_id=(row["successor"] or {}).get("id"),
                 fit={}, signatures={a["key"]: {"reference": a["reference"], "signers": a["signers"]} for a in row["artifacts"]})
    previous = db.table("succession_handovers").select("payload").eq("id", role_id).execute().data
    if previous:
        old = sx._loads(previous[0]["payload"], {})
        if old.get("record_id") == state["record_id"]:
            state["fit"] = old.get("fit", {})
    change = {"action": action, "actor": who, "now": now, "plan_id": row["plan_id"], "record_id": row["record_id"]}
    if action == "confirm":
        if not row["can_manage"]:
            raise HTTPException(403, "HR approval is required.")
        candidate = next((c for c in row["candidates"] if c["person"]["id"] == body.target), None)
        if not candidate or body.target == state["successor_id"]:
            raise HTTPException(422, "Choose a different ranked candidate.")
        record_id, plan_id = uid(), uid()
        state.update(record_id=record_id, successor_id=body.target, base=candidate["score"], fit=candidate["fit"], signatures={})
        record = dict(id=record_id, role_id=role_id, incumbent_employee_id=incumbent, trigger_reason=sx.TRIGGER_BUSINESS_CRITICAL,
                      requested_by=who, pairing_status=sx.STATUS_CONFIRMED, nominee_employee_id=body.target,
                      approved_by_hr=1, approved_by=who, approved_at=now, shared_with_candidates=0,
                      generated_at=now, created_at=now, updated_at=now)
        tasks = []
        for index, (title, week, kind, domain) in enumerate(schedule([d["name"] for d in row["domains"]])):
            tasks.append(dict(id=uid(), plan_id=plan_id, task_type=kind, title=title, knowledge_area=domain,
                              owner_employee_id=body.target, due_date=(sx._today()+timedelta(weeks=week)).isoformat(),
                              status="Not Started", sort_order=index, created_at=now, updated_at=now))
        plan = dict(id=plan_id, succession_record_id=record_id, role_id=role_id, incumbent_employee_id=incumbent,
                    successor_employee_id=body.target, opened_reason="Pairing Confirmed", status="Open",
                    overall_progress_pct=0, target_handover_date=tasks[-1]["due_date"], drafted_by="Knowledge domains",
                    created_by=who, created_at=now, updated_at=now)
        slate = []
        for rank, item in enumerate(row["candidates"], 1):
            evidence = [{"skill": d["name"], "required": d["level"],
                         "current": round(d["level"] * item["fit"][d["name"]]),
                         "gap": d["level"] - round(d["level"] * item["fit"][d["name"]])}
                        for d in row["domains"]]
            fit_pct = round(100 * sum(item["fit"].values()) / len(evidence), 1)
            slate.append(dict(id=uid(), succession_record_id=record_id, employee_id=item["person"]["id"],
                              rank_position=rank, candidate_readiness_score=item["score"],
                              candidate_skill_gap_pct=round(100-fit_pct, 1), readiness_band=sx._band(item["score"]),
                              components_json=json.dumps({"coverage_pct": fit_pct}),
                              gaps_json=json.dumps([e for e in evidence if e["gap"]]),
                              strengths_json=json.dumps([e for e in evidence if not e["gap"]]), created_at=now))
        change.update(record=record, plan=plan, tasks=tasks, slate=slate)
    elif not state["successor_id"] or not row["plan_id"]:
        raise HTTPException(409, "Confirm a successor first.")
    elif action == "step":
        if not row["can_work"]:
            raise HTTPException(403, "Only the transfer participants or HR can update the plan.")
        step = next((s for s in row["steps"] if s["id"] == body.target), None)
        if not step or body.done is None:
            raise HTTPException(422, "Choose a step in this plan and its completion state.")
        step["done"] = body.done
        fraction, _ = progress(row["steps"], state["base"])
        change.update(task_id=step["id"], status="Complete" if body.done else "Not Started", pct=round(100*fraction, 1))
    elif action == "sign":
        if not row["can_sign"]:
            raise HTTPException(403, "Sign in as the incumbent or successor to attest to this handover.")
        receipt = state["signatures"].get(body.target)
        if receipt is None:
            raise HTTPException(422, "Unknown handover artifact.")
        reference = (body.reference or "").strip()
        if not receipt["reference"] and len(reference) < 5:
            raise HTTPException(422, "Provide a document reference or evidence note.")
        if receipt["reference"] and reference and reference != receipt["reference"]:
            raise HTTPException(409, "Signed evidence cannot be changed.")
        receipt["reference"] = receipt["reference"] or reference
        receipt["signers"].setdefault(actor["id"], {"name": who, "at": now})
    elif action == "complete":
        if not row["can_manage"]:
            raise HTTPException(403, "HR sign-off is required.")
        if not row["can_complete"]:
            raise HTTPException(409, "Reach 90% readiness, complete 80% of steps and obtain both signatures on every artifact.")
        state["completed_at"] = now
        state["notice"] = {"role": row["title"], "successor": row["successor"]["full_name"],
                           "recipients": [incumbent, state["successor_id"]]}
    else:
        raise HTTPException(422, "Unknown transfer action.")
    persist(db, role_id, row["revision"], state, change)


def persist(db, role_id, revision, state, change):
    payload = json.dumps(state)
    if db.db.dialect == "postgresql":
        db.commit_handover(role_id, revision, payload, change)
        return
    with db.transaction():
        current = db.table("succession_handovers").select("revision").eq("id", role_id).execute().data
        if (current[0]["revision"] if current else 0) != revision:
            raise HTTPException(409, "This transfer changed. Refresh and try again.")
        db.table("succession_handovers").upsert(dict(id=role_id, revision=revision+1, payload=payload)).execute()
        now = change["now"]
        if change["action"] == "confirm":
            if change["record_id"]:
                db.table("succession_records").update({"pairing_status": sx.STATUS_WITHDRAWN,"updated_at":now}).eq("id",change["record_id"]).execute()
            for table, rows in [("succession_records",[change["record"]]),("succession_candidates",change["slate"]),("kt_plans",[change["plan"]]),("kt_tasks",change["tasks"])]:
                db.table(table).insert(rows).execute()
        elif change["action"] == "step":
            db.table("kt_tasks").update(dict(status=change["status"],updated_at=now,completed_at=now if change["status"]=="Complete" else None)).eq("id",change["task_id"]).execute()
            sx.recompute_progress(db, change["plan_id"])
        elif change["action"] == "complete":
            db.table("kt_plans").update(dict(assurance_status="Verified", validated_by=change["actor"],validated_at=now,updated_at=now)).eq("id",change["plan_id"]).execute()
            gamification_ledger.award(
                db,
                state["successor_id"],
                500,
                "Succession transfer completed",
                "succession",
                "succession",
                "succession_transfer",
                str(role_id),
            )
        sx._audit(db,"handover",role_id,change["action"],change["actor"],record_id=state["record_id"])
