"""
Module 3: Scenario Simulator Machine Learning Model Training.
Calibrated on baseline snapshots and organizational units from backend/data/scenario_data.json.
Fixes the break-even discontinuity and benchmarks multi-output regressors via validation MAE/R2.
"""
from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import ExtraTreesRegressor, GradientBoostingRegressor, RandomForestRegressor
from sklearn.metrics import mean_absolute_error, r2_score
from sklearn.model_selection import train_test_split
from sklearn.multioutput import MultiOutputRegressor

ROOT_DIR = Path(__file__).resolve().parents[4]
DATA_PATH = ROOT_DIR / "backend" / "data" / "scenario_data.json"
MODEL_DIR = Path(__file__).resolve().parent / "models"
MODEL_PATH = MODEL_DIR / "scenario_simulator_model.joblib"
META_PATH = MODEL_DIR / "scenario_model_meta.json"

FEATURE_COLS = [
    "baseline_headcount",
    "baseline_run_cost_lkr",
    "baseline_capability_gap",
    "automation_share",
    "reskilling_rate",
    "hiring_rate",
    "attrition_rate",
    "horizon_years",
    "ramp_profile",
    "opex_ceiling_lkr",
    "hiring_capacity",
    "reskilling_capacity",
]

TARGET_COLS = [
    "target_headcount",
    "target_run_cost_lkr",
    "target_transition_cost_lkr",
    "target_capability_gap",
    "target_productivity_score",
    "target_csat_score",
    "target_absenteeism_rate",
    "target_break_even_months",
]


def generate_training_dataset(n_samples: int = 2400, seed: int = 42) -> pd.DataFrame:
    with open(DATA_PATH, "r", encoding="utf-8") as f:
        data = json.load(f)

    snapshots = list({s["snapshot_id"]: s for s in data["baseline_snapshot"]}.values())
    org_units = {o["org_unit_id"]: o for o in data["org_unit"]}

    # Also synthesize enterprise-aggregate snapshot seed matching "ALL" simulations
    all_hc = sum(int(s.get("headcount_current", 0)) for s in snapshots)
    all_cost = sum(float(s.get("run_cost_annual_lkr", 0)) for s in snapshots)
    avg_gap = float(np.mean([float(s.get("capability_gap_at_snapshot", 0.45)) for s in snapshots]))
    snapshots.append({
        "snapshot_id": "SNP-ALL",
        "org_unit_id": "ALL",
        "headcount_current": all_hc,
        "run_cost_annual_lkr": all_cost,
        "capability_gap_at_snapshot": round(avg_gap, 3),
    })

    rng = np.random.default_rng(seed)
    rows = []

    for _ in range(n_samples):
        snap = snapshots[int(rng.integers(0, len(snapshots)))]
        ou_id = snap["org_unit_id"]
        ou = org_units.get(ou_id, {})

        hc_base = max(1, int(snap["headcount_current"]))
        run_cost_base = float(snap["run_cost_annual_lkr"])
        cost_per_head_base = run_cost_base / hc_base
        gap_base = float(snap["capability_gap_at_snapshot"])
        opex_ceiling = float(ou.get("opex_ceiling_lkr") or (run_cost_base * 1.15))
        hiring_cap = int(rng.choice([2, 3, 4, 5, 8, 12]))
        reskill_cap = int(rng.choice([4, 6, 8, 10, 14]))

        auto_share = float(rng.uniform(0.0, 0.60))
        reskill_rate = float(rng.uniform(0.0, 0.50))
        hiring_rate = float(rng.uniform(0.0, 0.30))
        attrition_rate = float(rng.uniform(0.03, 0.35))
        horizon_years = int(rng.choice([1, 2, 3, 4]))
        ramp_profile = int(rng.choice([0, 1, 2]))

        curr_hc = hc_base
        total_transition_cost = 0.0

        for yr in range(1, horizon_years + 1):
            if ramp_profile == 0:
                ramp = 1.0
            elif ramp_profile == 1:
                ramp = yr / horizon_years
            else:
                ramp = (yr / horizon_years) ** 2

            eff_auto = auto_share * ramp
            eff_reskill = reskill_rate * ramp
            eff_hiring = hiring_rate * ramp
            eff_attrition = attrition_rate * ramp

            hires = round(curr_hc * eff_hiring)
            reskilled = round(curr_hc * eff_reskill)
            attrition = round(curr_hc * eff_attrition)
            displaced = round(hc_base * eff_auto * 0.5)

            curr_hc = max(1, curr_hc + hires - attrition - displaced)

            cost_hiring = hires * 450000
            cost_reskill = reskilled * 1200000
            cost_severance = displaced * 1800000
            cost_automation = 1500000 if auto_share > 0.05 and yr == 1 else 0
            total_transition_cost += cost_hiring + cost_reskill + cost_severance + cost_automation

        proj_hc = curr_hc
        proj_cost = proj_hc * cost_per_head_base

        gap_reduction = (reskill_rate * 0.45) + (hiring_rate * 0.20) - (attrition_rate * 0.15)
        proj_gap = float(np.clip(gap_base - gap_reduction, 0.04, 0.95))

        prod_score = float(np.clip(85.0 + (auto_share * 14.0) + (reskill_rate * 12.0) - (attrition_rate * 16.0) + rng.normal(0.0, 0.6), 65.0, 98.0))
        csat_score = float(np.clip(83.5 + (auto_share * 10.0) + (reskill_rate * 8.0) - (attrition_rate * 12.0) + rng.normal(0.0, 0.6), 65.0, 98.0))
        absent_rate = float(np.clip(3.6 - (reskill_rate * 1.5) - (auto_share * 1.0) + (attrition_rate * 2.5) + rng.normal(0.0, 0.15), 1.2, 8.5))

        # Continuous break-even curve: non-saving scenarios saturate smoothly at horizon ceiling (48.0 months)
        cost_saving = max(0.0, run_cost_base - proj_cost)
        monthly_saving = cost_saving / 12.0
        if total_transition_cost <= 0:
            break_even = 0.0
        elif monthly_saving <= 1.0:
            break_even = 48.0
        else:
            break_even = float(np.clip(total_transition_cost / monthly_saving, 1.0, 48.0))

        rows.append({
            "baseline_headcount": hc_base,
            "baseline_run_cost_lkr": run_cost_base,
            "baseline_capability_gap": gap_base,
            "automation_share": auto_share,
            "reskilling_rate": reskill_rate,
            "hiring_rate": hiring_rate,
            "attrition_rate": attrition_rate,
            "horizon_years": horizon_years,
            "ramp_profile": ramp_profile,
            "opex_ceiling_lkr": opex_ceiling,
            "hiring_capacity": hiring_cap,
            "reskilling_capacity": reskill_cap,
            "target_headcount": proj_hc,
            "target_run_cost_lkr": proj_cost,
            "target_transition_cost_lkr": total_transition_cost,
            "target_capability_gap": proj_gap,
            "target_productivity_score": prod_score,
            "target_csat_score": csat_score,
            "target_absenteeism_rate": absent_rate,
            "target_break_even_months": round(break_even, 1),
        })

    return pd.DataFrame(rows)


def train() -> Path:
    df = generate_training_dataset(n_samples=2400, seed=42)
    X = df[FEATURE_COLS]
    y = df[TARGET_COLS]

    X_rest, X_test, y_rest, y_test = train_test_split(X, y, test_size=0.2, random_state=42)
    X_train, X_val, y_train, y_val = train_test_split(X_rest, y_rest, test_size=0.25, random_state=42)

    candidates = {
        "random_forest": MultiOutputRegressor(RandomForestRegressor(n_estimators=120, max_depth=14, random_state=42, n_jobs=-1)),
        "extra_trees": MultiOutputRegressor(ExtraTreesRegressor(n_estimators=140, max_depth=14, random_state=42, n_jobs=-1)),
        "gradient_boosting": MultiOutputRegressor(GradientBoostingRegressor(n_estimators=160, max_depth=4, learning_rate=0.06, random_state=42)),
    }

    val_r2_scores = {}
    for name, est in candidates.items():
        est.fit(X_train, y_train)
        pred_val = est.predict(X_val)
        mean_r2 = float(np.mean([r2_score(y_val[col], pred_val[:, i]) for i, col in enumerate(TARGET_COLS)]))
        val_r2_scores[name] = round(mean_r2, 4)

    best_name = max(val_r2_scores, key=lambda k: val_r2_scores[k])
    model = candidates[best_name]
    model.fit(X_rest, y_rest)

    y_pred = model.predict(X_test)
    r2_scores = {}
    mae_scores = {}
    for i, col in enumerate(TARGET_COLS):
        r2_scores[col] = round(float(r2_score(y_test[col], y_pred[:, i])), 4)
        mae_scores[col] = round(float(mean_absolute_error(y_test[col], y_pred[:, i])), 4)
        print(f"  - {col:28s}: R2={r2_scores[col]:.4f}, MAE={mae_scores[col]:.4f}")

    overall_r2 = round(float(np.mean(list(r2_scores.values()))), 4)
    print(f"Scenario Simulator winner={best_name} | Mean Test R2={overall_r2:.4f}")

    MODEL_DIR.mkdir(parents=True, exist_ok=True)
    joblib.dump(model, MODEL_PATH)

    meta = {
        "model_type": f"MultiOutputRegressor({best_name})",
        "selected_model": best_name,
        "validation_r2_comparison": val_r2_scores,
        "overall_r2": overall_r2,
        "r2_per_target": r2_scores,
        "mae_per_target": mae_scores,
        "features": FEATURE_COLS,
        "targets": TARGET_COLS,
        "training_samples": len(df),
        "trained_date": datetime.now(timezone.utc).strftime("%Y-%m-%d"),
    }
    META_PATH.write_text(json.dumps(meta, indent=2), encoding="utf-8")
    return MODEL_PATH


if __name__ == "__main__":
    train()
