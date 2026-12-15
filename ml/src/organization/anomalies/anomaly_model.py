"""Runtime IsolationForest anomaly detector for Organization Twin Dashboard."""
from __future__ import annotations

import logging
from pathlib import Path
from typing import Any, Dict, List

import joblib
import numpy as np

logger = logging.getLogger(__name__)

_MODEL_PATH = Path(__file__).resolve().parent / "models" / "anomaly_model.joblib"
_MODEL_CACHE = None


def _load_model():
    global _MODEL_CACHE
    if _MODEL_CACHE is None and _MODEL_PATH.exists():
        try:
            _MODEL_CACHE = joblib.load(_MODEL_PATH)
        except Exception as exc:
            logger.warning("Failed to load anomaly_model.joblib: %s", exc)
    return _MODEL_CACHE


def _extract_feature_row(record: Dict[str, Any]) -> List[float]:
    return [
        float(record.get("attrition_rate", 7.5)),
        float(record.get("avg_skill_gap", 24.0)),
        float(record.get("burnout_index", 42.0)),
        float(record.get("headcount_delta_pct", 0.0)),
        float(record.get("engagement_score", 82.0)),
    ]


def _describe_drivers(record: Dict[str, Any]) -> str:
    drivers: List[str] = []
    if float(record.get("attrition_rate", 0)) >= 14.0:
        drivers.append(f"elevated attrition ({record['attrition_rate']:.1f}%)")
    if float(record.get("avg_skill_gap", 0)) >= 40.0:
        drivers.append(f"wide skill deficit ({record['avg_skill_gap']:.1f}%)")
    if float(record.get("burnout_index", 0)) >= 68.0:
        drivers.append(f"high burnout index ({record['burnout_index']:.0f})")
    if float(record.get("headcount_delta_pct", 0)) <= -6.0:
        drivers.append(f"headcount contraction ({record['headcount_delta_pct']:.1f}%)")
    if float(record.get("engagement_score", 100)) <= 66.0:
        drivers.append(f"engagement drop ({record['engagement_score']:.0f}/100)")
    return ", ".join(drivers) if drivers else "multi-metric drift from organizational baseline"


def detect_org_anomalies(records: List[Dict[str, Any]]) -> Dict[str, Any]:
    """Score department or period telemetry records with IsolationForest."""
    if not records:
        return {
            "count": 0,
            "anomalies": [],
            "model_used": "org_anomaly_isolation_forest",
            "model_loaded": _load_model() is not None,
        }

    model = _load_model()
    X = np.array([_extract_feature_row(r) for r in records], dtype=float)

    if model is not None:
        preds = model.predict(X)
        raw_scores = model.decision_function(X)
    else:
        # Safe Z-score fallback if artifact is missing
        means = np.mean(X, axis=0)
        stds = np.where(np.std(X, axis=0) > 1e-6, np.std(X, axis=0), 1.0)
        z = np.max(np.abs((X - means) / stds), axis=1)
        preds = np.where(z > 2.0, -1, 1)
        raw_scores = 0.2 - (z / 10.0)

    anomalies: List[Dict[str, Any]] = []
    scored_records: List[Dict[str, Any]] = []
    for idx, rec in enumerate(records):
        is_anomaly = bool(preds[idx] == -1)
        decision = float(raw_scores[idx])
        risk_score = int(round(np.clip((0.25 - decision) * 200.0, 5.0, 99.0)))
        severity = "critical" if risk_score >= 75 else ("warning" if is_anomaly or risk_score >= 55 else "normal")
        item = {
            "id": rec.get("id", f"anom-{idx + 1}"),
            "entity": rec.get("name") or rec.get("department") or rec.get("period") or f"Unit {idx + 1}",
            "is_anomaly": is_anomaly,
            "anomaly_score": risk_score,
            "severity": severity,
            "reason": _describe_drivers(rec),
            "metrics": {
                "attrition_rate": round(float(rec.get("attrition_rate", 7.5)), 1),
                "avg_skill_gap": round(float(rec.get("avg_skill_gap", 24.0)), 1),
                "burnout_index": round(float(rec.get("burnout_index", 42.0)), 1),
                "engagement_score": round(float(rec.get("engagement_score", 82.0)), 1),
            },
        }
        scored_records.append(item)
        if is_anomaly:
            anomalies.append(item)

    anomalies.sort(key=lambda x: x["anomaly_score"], reverse=True)
    return {
        "count": len(anomalies),
        "anomalies": anomalies,
        "telemetry": scored_records,
        "model_used": "org_anomaly_isolation_forest" if model is not None else "z_score_fallback",
        "model_loaded": model is not None,
    }
