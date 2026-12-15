"""
Strategy Role Architect - 5B Fulfilment & Capacity ML Training Pipeline
Reference Architecture Edition (ADL September 2026 Specification).

Predicts optimal 5B workforce fulfillment allocation (Build, Buy, Borrow, Bot, Bridge)
based on role criticality, skill distance to feeders, market scarcity, automation gain,
headcount gap, and role evolution class.
"""
from __future__ import annotations

import json
import os
import sys
from datetime import datetime, timezone
from pathlib import Path

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import ExtraTreesRegressor, GradientBoostingRegressor, RandomForestRegressor
from sklearn.metrics import mean_absolute_error, r2_score
from sklearn.model_selection import KFold, cross_val_score, train_test_split
from sklearn.multioutput import MultiOutputRegressor

CURRENT_DIR = Path(__file__).resolve().parent
MODEL_PATH = CURRENT_DIR / "strategy_5b_model.pkl"
META_PATH = CURRENT_DIR / "model_meta.json"
STRATEGY_DATA_PATH = CURRENT_DIR.parents[3] / "backend" / "data" / "m1_strategy_data.json"

EVOLUTION_MAP = {
    "Emerging": 0,
    "Evolving": 1,
    "Stable": 2,
    "Declining-Sunsetting": 3,
    "Declining": 3,
}

TIER_MAP = {"Tier 1": 1, "Tier 2": 2, "Tier 3": 3}

LEVEL_MAP = {
    "L1": 1, "L1 Associate": 1,
    "L2": 2, "L2 Specialist": 2,
    "L3": 3, "L3 Mid": 3,
    "L4": 4, "L4 Senior": 4,
    "L5": 5, "L5 Staff": 5, "L5 Lead": 5,
    "L6": 6, "L6 Principal": 6,
    "L7": 7, "L7 Executive": 7,
}

FEATURE_COLUMNS = [
    "skill_distance_to_feeders",
    "business_criticality_index",
    "current_headcount",
    "target_headcount_demand",
    "market_scarcity_index",
    "workforce_growth_pct",
    "expected_productivity_gain_pct",
    "evolution_class_idx",
    "criticality_tier_idx",
    "career_level_idx",
]

TARGET_COLUMNS = ["build_pct", "buy_pct", "borrow_pct", "bot_pct", "bridge_pct"]


def _load_seed_roles() -> list[dict]:
    if not STRATEGY_DATA_PATH.exists():
        return []
    try:
        payload = json.loads(STRATEGY_DATA_PATH.read_text(encoding="utf-8"))
        return list(payload.get("future_roles", []))
    except Exception:
        return []


def generate_training_data(n_samples: int = 2400, random_seed: int = 42) -> pd.DataFrame:
    """
    Generate domain-calibrated enterprise 5B training scenarios grounded in m1_strategy_data.json seeds.
    Every target (Build/Buy/Borrow/Bot/Bridge) follows explicit structural signals from the 10 inputs
    before simplex normalization so no channel collapses to uncorrelated residual noise.
    """
    rng = np.random.default_rng(random_seed)
    seed_roles = _load_seed_roles()
    records = []

    for idx in range(n_samples):
        if seed_roles and idx < len(seed_roles) * 20 and rng.random() < 0.35:
            base = seed_roles[idx % len(seed_roles)]
            evo_class = base.get("role_evolution_class", "Evolving")
            if evo_class not in EVOLUTION_MAP:
                evo_class = "Evolving"
            tier = base.get("criticality_tier", "Tier 1")
            if tier not in TIER_MAP:
                tier = "Tier 1"
            level_str = str(base.get("career_level_id", "L4")).split()[0]
            if level_str not in LEVEL_MAP:
                level_str = "L4"
            cur_hc = max(0, int(base.get("current_headcount", 4)) + int(rng.integers(-1, 3)))
            bci_mean = float(base.get("business_criticality_index", 0.75))
            dist_mean = float(base.get("skill_distance_to_feeders", 0.35))
        else:
            evo_class = str(rng.choice(["Emerging", "Evolving", "Stable", "Declining-Sunsetting"], p=[0.26, 0.42, 0.18, 0.14]))
            tier = str(rng.choice(["Tier 1", "Tier 2", "Tier 3"], p=[0.40, 0.40, 0.20]))
            level_str = str(rng.choice(["L1", "L2", "L3", "L4", "L5", "L6"], p=[0.10, 0.20, 0.28, 0.24, 0.12, 0.06]))
            cur_hc = int(rng.integers(0, 4) if evo_class == "Emerging" else rng.integers(3, 24))
            bci_mean = 0.85 if tier == "Tier 1" else (0.55 if tier == "Tier 2" else 0.32)
            dist_mean = 0.72 if evo_class == "Emerging" else (0.62 if evo_class == "Declining-Sunsetting" else 0.30)

        evo_idx = EVOLUTION_MAP[evo_class]
        tier_idx = TIER_MAP[tier]
        level_idx = LEVEL_MAP[level_str]

        bci = float(np.clip(rng.normal(bci_mean, 0.08), 0.10, 0.99))
        prod_gain = float(np.clip(rng.uniform(0.05, 0.45), 0.05, 0.45))
        scarcity = float(np.clip(rng.uniform(0.15, 0.95), 0.10, 0.95))

        if evo_class == "Declining-Sunsetting":
            cur_hc = max(4, cur_hc)
            target_hc = int(max(0, cur_hc - int(rng.integers(2, max(3, int(cur_hc * 0.7) + 1)))))
            skill_dist = float(np.clip(rng.normal(max(dist_mean, 0.50), 0.14), 0.15, 0.95))
            growth_pct = float(np.clip((target_hc - cur_hc) / max(cur_hc, 1), -0.80, -0.05))

            bridge_raw = 42.0 + (-growth_pct * 30.0) + (1.0 - bci) * 14.0 + rng.normal(0.0, 2.0)
            bot_raw = 8.0 + prod_gain * 55.0 + rng.normal(0.0, 1.5)
            build_raw = max(2.0, 18.0 * (1.0 - skill_dist)) + rng.normal(0.0, 1.0)
            buy_raw = 0.0
            borrow_raw = max(0.0, scarcity * 6.0)

        elif evo_class == "Emerging":
            target_hc = int(cur_hc + rng.integers(3, 16))
            skill_dist = float(np.clip(rng.normal(max(dist_mean, 0.65), 0.12), 0.30, 0.98))
            growth_pct = float(np.clip((target_hc - cur_hc) / max(cur_hc + 2, 1), 0.15, 1.20))
            gap_pressure = (target_hc - cur_hc) / max(target_hc, 1)

            buy_raw = 28.0 + skill_dist * 26.0 + (1.0 - scarcity) * 14.0 + bci * 8.0 + rng.normal(0.0, 2.0)
            build_raw = 34.0 * (1.0 - skill_dist * 0.6) + (cur_hc * 1.2) + rng.normal(0.0, 1.8)
            borrow_raw = 6.0 + scarcity * 18.0 + (level_idx / 6.0) * 8.0 + gap_pressure * 6.0 + rng.normal(0.0, 1.2)
            bot_raw = 4.0 + prod_gain * 45.0 + rng.normal(0.0, 1.2)
            bridge_raw = 0.0

        else:  # Evolving or Stable
            target_hc = int(cur_hc + rng.integers(1, 12))
            base_dist = 0.28 if evo_class == "Stable" else 0.36
            skill_dist = float(np.clip(rng.normal(base_dist, 0.12), 0.05, 0.70))
            growth_pct = float(np.clip((target_hc - cur_hc) / max(cur_hc, 1), 0.02, 0.90))
            gap_pressure = (target_hc - cur_hc) / max(target_hc, 1)

            build_raw = 46.0 + (1.0 - skill_dist) * 28.0 - (0.0 if evo_class == "Stable" else 5.0) + rng.normal(0.0, 2.0)
            buy_raw = 14.0 + skill_dist * 24.0 + gap_pressure * 12.0 + rng.normal(0.0, 1.8)
            borrow_raw = 4.0 + scarcity * 15.0 + (level_idx / 6.0) * 6.0 + gap_pressure * 5.0 + rng.normal(0.0, 1.0)
            bot_raw = 4.0 + prod_gain * 50.0 + (4.0 if evo_class == "Stable" else 1.0) + rng.normal(0.0, 1.2)
            bridge_raw = 2.0 if growth_pct < 0.08 else 0.0

        vals = np.maximum([build_raw, buy_raw, borrow_raw, bot_raw, bridge_raw], 0.0)
        raw_sum = float(np.sum(vals)) or 100.0
        norm = np.round((vals / raw_sum) * 100.0, 1)
        # Keep exact 100.0 sum cleanly on dominant channel
        dominant = int(np.argmax(norm))
        diff = round(100.0 - float(np.sum(norm)), 1)
        norm[dominant] = round(norm[dominant] + diff, 1)

        records.append({
            "skill_distance_to_feeders": round(skill_dist, 3),
            "business_criticality_index": round(bci, 3),
            "current_headcount": cur_hc,
            "target_headcount_demand": target_hc,
            "market_scarcity_index": round(scarcity, 3),
            "workforce_growth_pct": round(growth_pct, 3),
            "expected_productivity_gain_pct": round(prod_gain, 3),
            "evolution_class_idx": evo_idx,
            "criticality_tier_idx": tier_idx,
            "career_level_idx": level_idx,
            "build_pct": float(norm[0]),
            "buy_pct": float(norm[1]),
            "borrow_pct": float(norm[2]),
            "bot_pct": float(norm[3]),
            "bridge_pct": float(norm[4]),
        })

    return pd.DataFrame(records)


def train_and_save_model() -> Path:
    df = generate_training_data(n_samples=2400, random_seed=42)
    X = df[FEATURE_COLUMNS]
    y = df[TARGET_COLUMNS]

    X_rest, X_test, y_rest, y_test = train_test_split(X, y, test_size=0.2, random_state=42)
    X_train, X_val, y_train, y_val = train_test_split(X_rest, y_rest, test_size=0.25, random_state=42)

    candidates = {
        "random_forest": RandomForestRegressor(n_estimators=160, max_depth=14, min_samples_leaf=2, random_state=42, n_jobs=-1),
        "extra_trees": ExtraTreesRegressor(n_estimators=180, max_depth=14, min_samples_leaf=2, random_state=42, n_jobs=-1),
        "gradient_boosting": MultiOutputRegressor(GradientBoostingRegressor(n_estimators=180, max_depth=4, learning_rate=0.06, random_state=42)),
    }

    val_scores = {}
    for name, est in candidates.items():
        est.fit(X_train, y_train)
        pred_val = est.predict(X_val)
        val_scores[name] = {
            "val_mae": round(float(mean_absolute_error(y_val, pred_val)), 3),
            "val_r2": round(float(r2_score(y_val, pred_val)), 3),
        }

    best_name = min(val_scores, key=lambda k: val_scores[k]["val_mae"])
    best_model = candidates[best_name]
    best_model.fit(X_rest, y_rest)

    preds = best_model.predict(X_test)
    mae_per_target = mean_absolute_error(y_test, preds, multioutput="raw_values")
    r2_per_target = r2_score(y_test, preds, multioutput="raw_values")
    overall_mae = float(mean_absolute_error(y_test, preds))
    overall_r2 = float(r2_score(y_test, preds))

    cv_r2 = cross_val_score(
        best_model, X_rest, y_rest, cv=KFold(n_splits=5, shuffle=True, random_state=42), scoring="r2"
    )

    joblib.dump(best_model, MODEL_PATH)

    meta = {
        "model_type": f"Strategy5B({best_name})",
        "selected_model": best_name,
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "samples": len(df),
        "features": FEATURE_COLUMNS,
        "targets": TARGET_COLUMNS,
        "validation_comparison": val_scores,
        "cv_r2_mean": round(float(cv_r2.mean()), 3),
        "overall_mae": round(overall_mae, 3),
        "overall_r2": round(overall_r2, 3),
        "target_metrics": {
            t: {"mae": round(float(m), 3), "r2": round(float(r), 3)}
            for t, m, r in zip(TARGET_COLUMNS, mae_per_target, r2_per_target)
        },
    }
    META_PATH.write_text(json.dumps(meta, indent=2), encoding="utf-8")
    print(f"Strategy 5B winner={best_name} | Test MAE={overall_mae:.3f}% | Test R2={overall_r2:.3f}")
    for t, m, r in zip(TARGET_COLUMNS, mae_per_target, r2_per_target):
        print(f"  - {t:12s}: MAE={m:.2f}% | R2={r:.3f}")
    return MODEL_PATH


if __name__ == "__main__":
    train_and_save_model()
