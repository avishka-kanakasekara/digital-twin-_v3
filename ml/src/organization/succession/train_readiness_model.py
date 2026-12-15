"""Train Succession Readiness & Continuity Risk model with model comparison and holdout evaluation."""
from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path

import joblib
import numpy as np
from sklearn.ensemble import ExtraTreesRegressor, GradientBoostingRegressor, RandomForestRegressor
from sklearn.metrics import mean_absolute_error, r2_score
from sklearn.model_selection import train_test_split
from sklearn.multioutput import MultiOutputRegressor

FEATURE_NAMES = [
    "skill_match_pct",
    "tenure_years",
    "leadership_score",
    "performance_rating",
    "certifications_count",
    "kt_completion_pct",
    "incumbent_risk_score",
]


def train_and_save() -> Path:
    base_dir = Path(__file__).resolve().parent
    models_dir = base_dir / "models"
    models_dir.mkdir(parents=True, exist_ok=True)

    rng = np.random.default_rng(42)
    n_samples = 2400

    skill_match = rng.uniform(35.0, 100.0, n_samples)
    tenure = rng.uniform(0.5, 16.0, n_samples)
    leadership = rng.uniform(40.0, 100.0, n_samples)
    perf = rng.uniform(50.0, 100.0, n_samples)
    certs = rng.integers(0, 7, n_samples).astype(float)
    kt_pct = rng.uniform(0.0, 100.0, n_samples)
    incumbent_risk = rng.uniform(10.0, 95.0, n_samples)

    X = np.column_stack([skill_match, tenure, leadership, perf, certs, kt_pct, incumbent_risk])

    readiness = np.clip(
        0.35 * skill_match
        + 0.22 * leadership
        + 0.18 * perf
        + 0.15 * kt_pct
        + np.minimum(tenure * 1.2, 10.0)
        + np.minimum(certs * 1.5, 8.0)
        + rng.normal(0.0, 2.0, n_samples),
        15.0,
        99.0,
    )

    continuity_risk = np.clip(
        0.55 * incumbent_risk
        + 0.35 * (100.0 - readiness)
        + 0.15 * (100.0 - kt_pct)
        + rng.normal(0.0, 2.2, n_samples),
        5.0,
        98.0,
    )

    y = np.column_stack([readiness, continuity_risk])
    X_rest, X_test, y_rest, y_test = train_test_split(X, y, test_size=0.2, random_state=42)
    X_train, X_val, y_train, y_val = train_test_split(X_rest, y_rest, test_size=0.25, random_state=42)

    candidates = {
        "random_forest": MultiOutputRegressor(RandomForestRegressor(n_estimators=140, max_depth=12, random_state=42, n_jobs=-1)),
        "extra_trees": MultiOutputRegressor(ExtraTreesRegressor(n_estimators=160, max_depth=14, random_state=42, n_jobs=-1)),
        "gradient_boosting": MultiOutputRegressor(GradientBoostingRegressor(n_estimators=180, max_depth=4, learning_rate=0.06, random_state=42)),
    }

    val_metrics = {}
    for name, est in candidates.items():
        est.fit(X_train, y_train)
        pred_val = est.predict(X_val)
        val_metrics[name] = {
            "val_mae": round(float(mean_absolute_error(y_val, pred_val)), 4),
            "val_r2_readiness": round(float(r2_score(y_val[:, 0], pred_val[:, 0])), 4),
            "val_r2_continuity_risk": round(float(r2_score(y_val[:, 1], pred_val[:, 1])), 4),
        }

    best_name = min(val_metrics, key=lambda k: val_metrics[k]["val_mae"])
    model = candidates[best_name]
    model.fit(X_rest, y_rest)

    preds = model.predict(X_test)
    r2_readiness = float(r2_score(y_test[:, 0], preds[:, 0]))
    r2_risk = float(r2_score(y_test[:, 1], preds[:, 1]))
    mae_readiness = float(mean_absolute_error(y_test[:, 0], preds[:, 0]))
    mae_risk = float(mean_absolute_error(y_test[:, 1], preds[:, 1]))

    model_path = models_dir / "succession_readiness_model.joblib"
    joblib.dump(model, model_path)

    meta = {
        "model_name": f"succession_readiness_{best_name}",
        "selected_model": best_name,
        "version": "2.0.0",
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "features": FEATURE_NAMES,
        "validation_comparison": val_metrics,
        "r2_readiness": round(r2_readiness, 4),
        "r2_continuity_risk": round(r2_risk, 4),
        "mae_readiness": round(mae_readiness, 4),
        "mae_continuity_risk": round(mae_risk, 4),
        "samples": n_samples,
    }
    (models_dir / "readiness_meta.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")
    print(f"Succession winner={best_name} | Readiness R2={r2_readiness:.4f} (MAE={mae_readiness:.2f}) | Continuity R2={r2_risk:.4f} (MAE={mae_risk:.2f})")
    return model_path


if __name__ == "__main__":
    train_and_save()
