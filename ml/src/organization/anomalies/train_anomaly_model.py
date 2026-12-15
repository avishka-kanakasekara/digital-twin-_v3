"""Train IsolationForest anomaly detection model for Organization Twin Dashboard with strict holdout evaluation."""
from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path

import joblib
import numpy as np
from sklearn.ensemble import IsolationForest
from sklearn.metrics import f1_score, roc_auc_score
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

FEATURE_NAMES = [
    "attrition_rate",
    "avg_skill_gap",
    "burnout_index",
    "headcount_delta_pct",
    "engagement_score",
]

ROOT_DIR = Path(__file__).resolve().parents[4]


def _load_baseline_stats() -> dict[str, float]:
    """Read actual baseline telemetry stats from scenario_data.json when available."""
    defaults = {
        "attrition_mean": 7.5,
        "burnout_mean": 42.0,
        "engagement_mean": 82.0,
        "skill_gap_mean": 24.0,
    }
    scen_path = ROOT_DIR / "backend" / "data" / "scenario_data.json"
    if not scen_path.exists():
        return defaults
    try:
        data = json.loads(scen_path.read_text(encoding="utf-8"))
        metrics = data.get("operational_causal_metrics", [])
        if metrics:
            attr_vals = [float(m.get("voluntary_attrition_rate", 2.0)) * 4.0 for m in metrics]
            eng_vals = [float(m.get("csat", 82.0)) for m in metrics]
            defaults["attrition_mean"] = float(np.clip(np.mean(attr_vals), 5.0, 12.0))
            defaults["engagement_mean"] = float(np.clip(np.mean(eng_vals), 72.0, 92.0))
        snaps = data.get("baseline_snapshot", [])
        if snaps:
            gaps = [float(s.get("capability_gap_at_snapshot", 0.25)) * 100.0 for s in snaps]
            defaults["skill_gap_mean"] = float(np.clip(np.mean(gaps), 15.0, 40.0))
    except Exception:
        pass
    return defaults


def _sample_normal(n: int, stats: dict[str, float], rng: np.random.Generator) -> np.ndarray:
    return np.column_stack([
        rng.normal(stats["attrition_mean"], 1.8, n).clip(1.0, 14.0),
        rng.normal(stats["skill_gap_mean"], 5.0, n).clip(5.0, 42.0),
        rng.normal(stats["burnout_mean"], 7.5, n).clip(15.0, 62.0),
        rng.normal(1.2, 2.0, n).clip(-5.0, 8.0),
        rng.normal(stats["engagement_mean"], 4.8, n).clip(68.0, 96.0),
    ])


def _sample_anomalies(n: int, rng: np.random.Generator) -> np.ndarray:
    half = n // 2
    # Multi-axis severe org shocks
    severe = np.column_stack([
        rng.uniform(16.0, 30.0, half),
        rng.uniform(46.0, 78.0, half),
        rng.uniform(70.0, 95.0, half),
        rng.uniform(-16.0, -7.0, half),
        rng.uniform(42.0, 64.0, half),
    ])
    # Single/dual-axis targeted drift anomalies
    rem = n - half
    targeted = _sample_normal(rem, {"attrition_mean": 7.5, "burnout_mean": 42.0, "engagement_mean": 82.0, "skill_gap_mean": 24.0}, rng)
    for idx in range(rem):
        mode = idx % 3
        if mode == 0:
            targeted[idx, 0] = rng.uniform(18.0, 32.0)
            targeted[idx, 2] = rng.uniform(68.0, 90.0)
        elif mode == 1:
            targeted[idx, 1] = rng.uniform(52.0, 76.0)
            targeted[idx, 4] = rng.uniform(45.0, 62.0)
        else:
            targeted[idx, 3] = rng.uniform(-18.0, -8.5)
            targeted[idx, 2] = rng.uniform(70.0, 92.0)
    return np.vstack([severe, targeted])


def train_and_save() -> Path:
    base_dir = Path(__file__).resolve().parent
    models_dir = base_dir / "models"
    models_dir.mkdir(parents=True, exist_ok=True)

    stats = _load_baseline_stats()
    rng = np.random.default_rng(42)

    X_train_normal = _sample_normal(900, stats, rng)
    # Mix a tiny 4% unlabeled anomaly tail matching contamination=0.04
    X_train_tail = _sample_anomalies(38, rng)
    X_train = np.vstack([X_train_normal, X_train_tail])

    # Strictly unseen held-out test set
    X_test_normal = _sample_normal(300, stats, rng)
    X_test_anom = _sample_anomalies(80, rng)
    X_test = np.vstack([X_test_normal, X_test_anom])
    y_test = np.concatenate([np.zeros(len(X_test_normal), dtype=int), np.ones(len(X_test_anom), dtype=int)])

    pipeline = Pipeline([
        ("scaler", StandardScaler()),
        ("iso_forest", IsolationForest(n_estimators=200, contamination=0.04, random_state=42)),
    ])
    pipeline.fit(X_train)

    test_preds = (pipeline.predict(X_test) == -1).astype(int)
    decision_scores = -pipeline.decision_function(X_test)
    normal_acc = float(np.mean(test_preds[: len(X_test_normal)] == 0))
    anomaly_recall = float(np.mean(test_preds[len(X_test_normal) :] == 1))
    test_f1 = float(f1_score(y_test, test_preds))
    test_auc = float(roc_auc_score(y_test, decision_scores))

    model_path = models_dir / "anomaly_model.joblib"
    joblib.dump(pipeline, model_path)

    meta = {
        "model_name": "org_anomaly_isolation_forest",
        "version": "2.0.0",
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "features": FEATURE_NAMES,
        "train_samples": int(len(X_train)),
        "test_samples": int(len(X_test)),
        "normal_accuracy": round(normal_acc, 4),
        "anomaly_recall": round(anomaly_recall, 4),
        "test_f1": round(test_f1, 4),
        "test_roc_auc": round(test_auc, 4),
    }
    (models_dir / "anomaly_model_meta.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")
    print(f"Anomaly Detector | Holdout Normal Acc={normal_acc:.4f} | Recall={anomaly_recall:.4f} | F1={test_f1:.4f} | AUC={test_auc:.4f}")
    return model_path


if __name__ == "__main__":
    train_and_save()
