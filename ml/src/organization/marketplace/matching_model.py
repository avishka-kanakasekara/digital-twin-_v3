"""Runtime TF-IDF + RandomForest matcher for Digital Talent Marketplace."""
from __future__ import annotations

import logging
from pathlib import Path
from typing import Any, Dict, List

import joblib
import numpy as np
from sklearn.metrics.pairwise import cosine_similarity

logger = logging.getLogger(__name__)

_MODEL_PATH = Path(__file__).resolve().parent / "models" / "marketplace_matcher.joblib"
_BUNDLE_CACHE = None


def _load_bundle():
    global _BUNDLE_CACHE
    if _BUNDLE_CACHE is None and _MODEL_PATH.exists():
        try:
            _BUNDLE_CACHE = joblib.load(_MODEL_PATH)
        except Exception as exc:
            logger.warning("Failed to load marketplace_matcher.joblib: %s", exc)
    return _BUNDLE_CACHE


def _normalize_skills(skills: Any) -> List[str]:
    if not skills:
        return []
    if isinstance(skills, str):
        return [s.strip() for s in skills.split(",") if s.strip()]
    out: List[str] = []
    for item in skills:
        if isinstance(item, dict):
            name = item.get("name") or item.get("skill") or item.get("skill_name")
            if name:
                out.append(str(name).strip())
        elif item:
            out.append(str(item).strip())
    return out


def score_opportunity_candidates(
    opportunity: Dict[str, Any],
    candidates: List[Dict[str, Any]],
) -> List[Dict[str, Any]]:
    """Rank candidates against an opportunity using TF-IDF cosine similarity + RF regressor."""
    bundle = _load_bundle()
    req_skills = _normalize_skills(opportunity.get("required_skills") or opportunity.get("skills"))
    req_text = " ".join(req_skills) or str(opportunity.get("title", ""))
    req_set = {s.lower() for s in req_skills}
    opp_dept = str(opportunity.get("department", "")).strip().lower()

    results: List[Dict[str, Any]] = []
    for cand in candidates:
        cand_skills = _normalize_skills(cand.get("skills"))
        cand_text = " ".join(cand_skills) or str(cand.get("role", ""))
        cand_set = {s.lower() for s in cand_skills}

        matched = [s for s in req_skills if s.lower() in cand_set]
        missing = [s for s in req_skills if s.lower() not in cand_set]
        overlap_ratio = len(matched) / max(len(req_set), 1)

        if bundle is not None:
            vec = bundle["vectorizer"]
            mat = vec.transform([req_text, cand_text])
            cos_sim = float(cosine_similarity(mat[0:1], mat[1:2])[0][0])
        else:
            cos_sim = overlap_ratio

        exp_years = float(cand.get("experience_years", cand.get("tenure_years", 4.0)))
        exp_fit = min(exp_years / 6.0, 1.0)
        avail = float(cand.get("availability_score", 0.85))
        cand_dept = str(cand.get("department", "")).strip().lower()
        dept_align = 1.0 if (opp_dept and cand_dept == opp_dept) else 0.5

        if bundle is not None:
            feat = np.array([[cos_sim, overlap_ratio, exp_fit, avail, dept_align]], dtype=float)
            score = float(bundle["regressor"].predict(feat)[0])
        else:
            score = (cos_sim * 40.0) + (overlap_ratio * 35.0) + (exp_fit * 15.0) + (avail * 10.0)

        match_score = int(round(np.clip(score, 10.0, 99.0)))
        tier = "Strong Match" if match_score >= 80 else ("Good Fit" if match_score >= 65 else "Stretch Candidate")

        results.append({
            "employee_id": cand.get("id") or cand.get("employee_id"),
            "name": cand.get("name", "Unknown"),
            "current_role": cand.get("role") or cand.get("current_role", ""),
            "department": cand.get("department", ""),
            "match_score": match_score,
            "skill_similarity": round(cos_sim * 100.0, 1),
            "matched_skills": matched,
            "missing_skills": missing,
            "recommendation_tier": tier,
            "model_used": "talent_marketplace_tfidf_rf" if bundle is not None else "heuristic_fallback",
        })

    results.sort(key=lambda r: r["match_score"], reverse=True)
    return results
