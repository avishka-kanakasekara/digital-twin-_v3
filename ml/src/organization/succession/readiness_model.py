"""Runtime RandomForest predictor for Succession Readiness & Continuity Risk."""
from __future__ import annotations

import logging
from pathlib import Path
from typing import Any, Dict

import joblib
import numpy as np

logger = logging.getLogger(__name__)

_MODEL_PATH = Path(__file__).resolve().parent / "models" / "succession_readiness_model.joblib"
_MODEL_CACHE = None


def _load_model():
    global _MODEL_CACHE
    if _MODEL_CACHE is None and _MODEL_PATH.exists():
        try:
            _MODEL_CACHE = joblib.load(_MODEL_PATH)
        except Exception as exc:
            logger.warning("Failed to load succession_readiness_model.joblib: %s", exc)
    return _MODEL_CACHE


def predict_succession_readiness(features: Dict[str, Any]) -> Dict[str, Any]:
    """Predict readiness score (0-100) and continuity risk (0-100) for a succession candidate."""
    skill_match = float(features.get("skill_match_pct", 70.0))
    tenure = float(features.get("tenure_years", 3.5))
    leadership = float(features.get("leadership_score", 72.0))
    perf = float(features.get("performance_rating", 78.0))
    certs = float(features.get("certifications_count", 2.0))
    kt_pct = float(features.get("kt_completion_pct", 45.0))
    incumbent_risk = float(features.get("incumbent_risk_score", 50.0))

    model = _load_model()
    if model is not None:
        X = np.array([[skill_match, tenure, leadership, perf, certs, kt_pct, incumbent_risk]], dtype=float)
        pred = model.predict(X)[0]
        readiness = float(np.clip(pred[0], 10.0, 99.0))
        continuity_risk = float(np.clip(pred[1], 5.0, 98.0))
        model_used = "succession_readiness_rf"
    else:
        readiness = float(np.clip(0.4 * skill_match + 0.25 * leadership + 0.2 * perf + 0.15 * kt_pct, 10.0, 99.0))
        continuity_risk = float(np.clip(0.55 * incumbent_risk + 0.45 * (100.0 - readiness), 5.0, 98.0))
        model_used = "weighted_fallback"

    if readiness >= 80.0:
        band = "Ready Now"
    elif readiness >= 60.0:
        band = "1-2 Years"
    else:
        band = "Emergency"

    return {
        "ml_readiness_score": round(readiness, 1),
        "continuity_risk_score": round(continuity_risk, 1),
        "readiness_band": band,
        "model_used": model_used,
    }
