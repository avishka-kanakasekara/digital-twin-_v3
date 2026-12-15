"""Train Workforce Attrition Count Forecasting model with validation benchmark and metadata export."""
from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path

import joblib
import pandas as pd
from sklearn.ensemble import ExtraTreesRegressor, GradientBoostingRegressor, RandomForestRegressor
from sklearn.metrics import mean_absolute_error, r2_score
from sklearn.model_selection import KFold, cross_val_score, train_test_split


def train_and_save_model() -> Path:
    current_dir = Path(__file__).resolve().parent
    data_path = current_dir / "historical_attrition_data.csv"
    if not data_path.exists():
        raise FileNotFoundError(f"Data file not found at {data_path}")

    df = pd.read_csv(data_path)
    X = df.drop(columns=["actual_attrition_count"])
    y = df["actual_attrition_count"]

    X_rest, X_test, y_rest, y_test = train_test_split(X, y, test_size=0.2, random_state=42)
    X_train, X_val, y_train, y_val = train_test_split(X_rest, y_rest, test_size=0.25, random_state=42)

    candidates = {
        "random_forest": RandomForestRegressor(n_estimators=160, max_depth=12, min_samples_leaf=2, random_state=42, n_jobs=-1),
        "extra_trees": ExtraTreesRegressor(n_estimators=180, max_depth=12, min_samples_leaf=2, random_state=42, n_jobs=-1),
        "gradient_boosting": GradientBoostingRegressor(n_estimators=180, max_depth=4, learning_rate=0.06, random_state=42),
    }

    val_metrics = {}
    for name, est in candidates.items():
        est.fit(X_train, y_train)
        pred_val = est.predict(X_val)
        val_metrics[name] = {
            "val_mae": round(float(mean_absolute_error(y_val, pred_val)), 4),
            "val_r2": round(float(r2_score(y_val, pred_val)), 4),
        }

    best_name = min(val_metrics, key=lambda k: val_metrics[k]["val_mae"])
    best_model = candidates[best_name]
    best_model.fit(X_rest, y_rest)

    test_pred = best_model.predict(X_test)
    mae = float(mean_absolute_error(y_test, test_pred))
    r2 = float(r2_score(y_test, test_pred))
    cv_r2 = cross_val_score(best_model, X_rest, y_rest, cv=KFold(n_splits=5, shuffle=True, random_state=42), scoring="r2")

    model_path = current_dir / "attrition_rf_model.pkl"
    joblib.dump(best_model, model_path)

    meta = {
        "model_name": "workforce_attrition_forecaster",
        "selected_model": best_name,
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "samples": len(df),
        "features": list(X.columns),
        "validation_comparison": val_metrics,
        "cv_r2_mean": round(float(cv_r2.mean()), 4),
        "test_mae": round(mae, 4),
        "test_r2": round(r2, 4),
    }
    (current_dir / "attrition_model_meta.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")
    print(f"Workforce Attrition winner={best_name} | Test MAE={mae:.3f} | Test R2={r2:.4f}")
    return model_path


if __name__ == "__main__":
    train_and_save_model()
