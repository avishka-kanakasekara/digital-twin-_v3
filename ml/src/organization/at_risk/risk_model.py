import logging
import os
from collections import defaultdict
from typing import Any, Dict, List
import joblib
import numpy as np
import pandas as pd

logger = logging.getLogger(__name__)

# Load the trained model lazily to prevent uvicorn deadlocks during module import
trained_model = None
model_loaded = False


def get_model():
    global trained_model, model_loaded
    if not model_loaded:
        model_path = os.path.join(os.path.dirname(__file__), "models", "risk_model.joblib")
        if os.path.exists(model_path):
            try:
                trained_model = joblib.load(model_path)
            except Exception as e:
                logger.warning("Failed to load trained risk model: %s", e)
        model_loaded = True
    return trained_model


def _extract_employee_features(emp: Dict[str, Any]) -> Dict[str, float]:
    """Derive deterministic ML input features from live employee records without RNG."""
    twin_health = emp.get("twin_health")
    if twin_health is None:
        twin_health = emp.get("profile_completeness")
    if twin_health is None:
        twin_health = 75.0
    twin_health = float(np.clip(float(twin_health), 10.0, 100.0))

    raw_hours = emp.get("hours_worked") or emp.get("weekly_hours")
    if raw_hours is not None:
        hours_worked = float(np.clip(float(raw_hours), 30.0, 80.0))
    else:
        utilization = emp.get("utilization_pct")
        if utilization is not None:
            hours_worked = float(np.clip(float(utilization) * 0.45, 32.0, 72.0))
        else:
            hours_worked = float(np.clip(38.0 + (100.0 - twin_health) * 0.28, 34.0, 68.0))

    tenure_months_raw = emp.get("tenure_months")
    if tenure_months_raw is not None:
        tenure_months = float(np.clip(float(tenure_months_raw), 1.0, 180.0))
    else:
        yic = emp.get("years_in_company")
        if yic is None:
            yic = emp.get("years_experience", 3.0)
        tenure_months = float(np.clip(float(yic or 3.0) * 12.0, 3.0, 180.0))

    perf_raw = emp.get("performance_score") or emp.get("performance_rating")
    if perf_raw is not None:
        perf_val = float(perf_raw)
        performance_score = perf_val / 20.0 if perf_val > 5.0 else perf_val
        performance_score = float(np.clip(performance_score, 1.0, 5.0))
    else:
        ai_conf = float(emp.get("ai_confidence") or twin_health)
        performance_score = float(np.clip(2.2 + (ai_conf / 100.0) * 2.6, 1.5, 4.9))

    days_raw = emp.get("last_1_on_1_days") or emp.get("days_since_checkin")
    if days_raw is not None:
        last_1_on_1_days = int(np.clip(int(float(days_raw)), 1, 90))
    else:
        engagement = float(emp.get("engagement_score") or twin_health)
        last_1_on_1_days = int(np.clip(round(10.0 + (100.0 - engagement) * 0.65), 7, 75))

    comp_sat_raw = emp.get("compensation_satisfaction")
    if comp_sat_raw is not None:
        comp_satisfaction = float(np.clip(float(comp_sat_raw), 0.1, 0.99))
    elif emp.get("comp_ratio") is not None:
        comp_satisfaction = float(np.clip(float(emp["comp_ratio"]) * 0.65, 0.2, 0.95))
    else:
        # Derive deterministically from tenure-to-performance alignment
        tenure_years = tenure_months / 12.0
        comp_satisfaction = float(np.clip(0.55 + (performance_score - 3.0) * 0.12 - max(0.0, tenure_years - 4.0) * 0.03, 0.25, 0.92))

    return {
        "hours_worked": round(hours_worked, 2),
        "tenure_months": round(tenure_months, 1),
        "performance_score": round(performance_score, 2),
        "last_1_on_1_days": float(last_1_on_1_days),
        "comp_satisfaction": round(comp_satisfaction, 3),
    }


def predict_attrition_risk(employees: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """
    Predictive Analytics & Uplift Modeling for At-Risk Radar.
    Computes burnout probability, career stagnation, and attrition risk deterministically from employee telemetry.
    """
    if not employees:
        return []

    model = get_model()
    extracted = [_extract_employee_features(emp) for emp in employees]

    if model is not None:
        feature_df = pd.DataFrame(
            [
                {
                    "hours_worked": f["hours_worked"],
                    "tenure_months": f["tenure_months"],
                    "performance_score": f["performance_score"],
                    "last_1_on_1_days": f["last_1_on_1_days"],
                }
                for f in extracted
            ]
        )
        preds_matrix = model.predict(feature_df)
    else:
        preds_matrix = None

    risk_profiles: List[Dict[str, Any]] = []
    for idx, emp in enumerate(employees):
        feat = extracted[idx]
        comp_satisfaction = feat["comp_satisfaction"]

        if preds_matrix is not None:
            burnout_prob = float(np.clip(preds_matrix[idx][0], 0.05, 0.98))
            career_stagnation = float(np.clip(preds_matrix[idx][1], 0.05, 0.98))
        else:
            burnout_prob = float(
                np.clip(
                    (feat["hours_worked"] - 40.0) / 40.0 + (feat["last_1_on_1_days"] / 90.0) * 0.5,
                    0.05,
                    0.95,
                )
            )
            career_stagnation = float(
                np.clip(
                    0.5 + (feat["tenure_months"] / 120.0) - (feat["performance_score"] / 5.0) * 0.5,
                    0.05,
                    0.95,
                )
            )

        factors = {
            "Burnout": burnout_prob,
            "Career Stagnation": career_stagnation,
            "Compensation Dissatisfaction": 1.0 - comp_satisfaction,
        }
        primary_factor = max(factors, key=factors.get)
        risk_score = (burnout_prob * 0.5 + career_stagnation * 0.3 + (1.0 - comp_satisfaction) * 0.2) * 100.0

        if risk_score > 80:
            risk_level = "Critical"
        elif risk_score > 60:
            risk_level = "High"
        elif risk_score > 40:
            risk_level = "Medium"
        else:
            risk_level = "Low"

        if primary_factor == "Burnout":
            ai_suggestion = (
                "Schedule immediate 1-on-1, redistribute high-load tasks, and encourage PTO recovery."
                if burnout_prob >= 0.7
                else "Rebalance sprint allocation and establish bi-weekly manager check-ins."
            )
        elif primary_factor == "Career Stagnation":
            ai_suggestion = (
                "Launch 90-day promotion or internal mobility plan with targeted upskilling."
                if career_stagnation >= 0.65
                else "Pair with cross-functional mentoring and stretch certification tracks."
            )
        else:
            ai_suggestion = "Benchmark market compensation bands and review bonus/retention incentives."

        risk_profiles.append({
            "employee_id": emp.get("full_name") or emp.get("id") or f"emp-{idx + 1}",
            "raw_employee_id": emp.get("id"),
            "department": emp.get("department") or "General",
            "risk_level": risk_level,
            "risk_score": round(risk_score, 1),
            "primary_factor": primary_factor,
            "burnout_probability": round(burnout_prob, 2),
            "compensation_satisfaction": round(comp_satisfaction, 2),
            "career_stagnation_score": round(career_stagnation, 2),
            "last_1_on_1": f"{int(feat['last_1_on_1_days'])} days ago",
            "ai_retention_suggestion": ai_suggestion,
        })

    risk_profiles.sort(key=lambda x: x["risk_score"], reverse=True)
    return risk_profiles


def calculate_intervention_effectiveness(employees: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """
    Computes dynamic risk-reduction intervention impact grouped by actual department telemetry.
    """
    if not employees:
        return []

    profiles = predict_attrition_risk(employees)
    by_dept: Dict[str, List[Dict[str, Any]]] = defaultdict(list)
    for prof in profiles:
        by_dept[str(prof.get("department") or "General")].append(prof)

    action_catalog = {
        "Burnout": (
            "Workload Rebalancing & Recovery Cadence",
            "Reduces sustained overtime load and restores regular 1-on-1 coaching cadence",
            "rose",
        ),
        "Career Stagnation": (
            "Internal Mobility & Cross-Skilling Accelerator",
            "Connects tenured specialists to high-visibility roles and skill progression paths",
            "indigo",
        ),
        "Compensation Dissatisfaction": (
            "Market Comp Calibration & Retention Review",
            "Aligns role compensation bands to competitive market benchmarks",
            "emerald",
        ),
    }

    interventions: List[Dict[str, Any]] = []
    for dept_name, dept_profiles in by_dept.items():
        avg_risk = sum(p["risk_score"] for p in dept_profiles) / len(dept_profiles)
        driver_counts: Dict[str, int] = defaultdict(int)
        for p in dept_profiles:
            driver_counts[p["primary_factor"]] += 1
        dominant_driver = max(driver_counts, key=driver_counts.get)
        intervention_name, desc, color = action_catalog.get(
            dominant_driver,
            ("Targeted Manager Check-ins & Role Calibration", "Mitigates retention risk through structured feedback", "amber"),
        )
        # Projected reduction scales deterministically with addressable risk exposure
        reduction_pct = int(round(np.clip(8.0 + (avg_risk * 0.24), 10.0, 32.0)))
        interventions.append({
            "role_group": dept_name,
            "intervention_name": intervention_name,
            "risk_reduction_percentage": reduction_pct,
            "description": f"{desc} ({len(dept_profiles)} tracked staff, avg risk {round(avg_risk, 1)}%).",
            "theme_color": color,
        })

    interventions.sort(key=lambda item: item["risk_reduction_percentage"], reverse=True)
    return interventions[:6]
