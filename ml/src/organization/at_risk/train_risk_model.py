"""Train and benchmark At-Risk Attrition & Burnout/Stagnation ML model."""
from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import ExtraTreesRegressor, GradientBoostingRegressor, RandomForestRegressor
from sklearn.metrics import mean_absolute_error, r2_score
from sklearn.model_selection import KFold, cross_val_score, train_test_split
from sklearn.multioutput import MultiOutputRegressor

FEATURE_COLUMNS = ["hours_worked", "tenure_months", "performance_score", "last_1_on_1_days"]
TARGET_COLUMNS = ["burnout_probability", "career_stagnation_score"]


def generate_synthetic_data(num_samples: int = 2400, seed: int = 42) -> pd.DataFrame:
    rng = np.random.default_rng(seed)

    hours_worked = np.clip(rng.normal(loc=45.0, scale=8.5, size=num_samples), 30.0, 80.0)
    tenure_months = rng.integers(1, 132, size=num_samples).astype(float)
    performance_score = np.clip(rng.normal(loc=3.5, scale=0.8, size=num_samples), 1.0, 5.0)
    last_1_on_1_days = rng.integers(1, 90, size=num_samples).astype(float)

    burnout_base = (hours_worked - 40.0) / 40.0 + (last_1_on_1_days / 90.0) * 0.5
    burnout_prob = np.clip(burnout_base + rng.normal(0.0, 0.06, size=num_samples), 0.05, 0.95)

    stagnation_base = 0.5 + (tenure_months / 120.0) - (performance_score / 5.0) * 0.5
    stagnation_score = np.clip(stagnation_base + rng.normal(0.0, 0.06, size=num_samples), 0.05, 0.95)

    return pd.DataFrame({
        "hours_worked": hours_worked,
        "tenure_months": tenure_months,
        "performance_score": performance_score,
        "last_1_on_1_days": last_1_on_1_days,
        "burnout_probability": burnout_prob,
        "career_stagnation_score": stagnation_score,
    })


def train_and_save_model() -> Path:
    df = generate_synthetic_data(num_samples=2400, seed=42)
    X = df[FEATURE_COLUMNS]
    y = df[TARGET_COLUMNS]

    X_rest, X_test, y_rest, y_test = train_test_split(X, y, test_size=0.2, random_state=42)
    X_train, X_val, y_train, y_val = train_test_split(X_rest, y_rest, test_size=0.25, random_state=42)

    candidates = {
        "random_forest": RandomForestRegressor(n_estimators=140, max_depth=12, min_samples_leaf=3, random_state=42, n_jobs=-1),
        "extra_trees": ExtraTreesRegressor(n_estimators=160, max_depth=12, min_samples_leaf=3, random_state=42, n_jobs=-1),
        "gradient_boosting": MultiOutputRegressor(GradientBoostingRegressor(n_estimators=160, max_depth=4, learning_rate=0.06, random_state=42)),
    }

    val_results = {}
    trained_models = {}
    for name, est in candidates.items():
        est.fit(X_train, y_train)
        val_pred = est.predict(X_val)
        val_results[name] = {
            "val_mae": round(float(mean_absolute_error(y_val, val_pred)), 4),
            "val_r2": round(float(r2_score(y_val, val_pred)), 4),
        }
        trained_models[name] = est

    best_name = min(val_results, key=lambda k: val_results[k]["val_mae"])
    best_model = trained_models[best_name]

    # Refit winning configuration on train+val, then evaluate once on held-out test set
    best_model.fit(X_rest, y_rest)
    test_pred = best_model.predict(X_test)
    test_mae = float(mean_absolute_error(y_test, test_pred))
    test_r2 = float(r2_score(y_test, test_pred))

    cv_r2 = cross_val_score(
        best_model, X_rest, y_rest, cv=KFold(n_splits=5, shuffle=True, random_state=42), scoring="r2"
    )

    models_dir = Path(__file__).resolve().parent / "models"
    models_dir.mkdir(parents=True, exist_ok=True)
    model_path = models_dir / "risk_model.joblib"
    joblib.dump(best_model, model_path)

    meta = {
        "model_name": "at_risk_predictor",
        "selected_model": best_name,
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "samples": len(df),
        "features": FEATURE_COLUMNS,
        "targets": TARGET_COLUMNS,
        "validation_comparison": val_results,
        "cv_r2_mean": round(float(cv_r2.mean()), 4),
        "test_mae": round(test_mae, 4),
        "test_r2": round(test_r2, 4),
    }
    (models_dir / "risk_model_meta.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")
    print(f"At-Risk winner={best_name} | Test MAE={test_mae:.4f} | Test R2={test_r2:.4f} | CV R2={cv_r2.mean():.4f}")
    return model_path


if __name__ == "__main__":
    train_and_save_model()
