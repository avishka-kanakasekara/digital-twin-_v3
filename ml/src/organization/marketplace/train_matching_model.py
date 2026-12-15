"""Train TF-IDF + Regression suitability matcher for Digital Talent Marketplace."""
from __future__ import annotations

import json
import sqlite3
from datetime import datetime, timezone
from pathlib import Path

import joblib
import numpy as np
from sklearn.ensemble import ExtraTreesRegressor, GradientBoostingRegressor, RandomForestRegressor
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics import mean_absolute_error, r2_score
from sklearn.metrics.pairwise import cosine_similarity
from sklearn.model_selection import train_test_split

BASE_SKILL_POOL = [
    "Python", "TypeScript", "React", "FastAPI", "SQL", "PostgreSQL", "Cloud Architecture",
    "AWS", "Azure", "Kubernetes", "Docker", "Machine Learning", "MLOps", "Data Engineering",
    "Cybersecurity", "5G Core", "Network Automation", "DevOps", "CI/CD", "System Design",
    "Product Strategy", "Agile Leadership", "NLP", "LLM Integration", "Data Governance",
]

ROOT_DIR = Path(__file__).resolve().parents[4]


def _collect_enterprise_skills() -> list[str]:
    skills = set(BASE_SKILL_POOL)

    admin_path = ROOT_DIR / "backend" / "data" / "admin_settings.json"
    if admin_path.exists():
        try:
            data = json.loads(admin_path.read_text(encoding="utf-8"))
            for s in data.get("skills", []):
                if str(s).strip():
                    skills.add(str(s).strip())
        except Exception:
            pass

    strat_path = ROOT_DIR / "backend" / "data" / "m1_strategy_data.json"
    if strat_path.exists():
        try:
            data = json.loads(strat_path.read_text(encoding="utf-8"))
            for s in data.get("skills", []):
                name = s.get("skill_name") if isinstance(s, dict) else s
                if name and str(name).strip():
                    skills.add(str(name).strip())
        except Exception:
            pass

    db_path = ROOT_DIR / "backend" / "data" / "edt_local.sqlite"
    if db_path.exists():
        try:
            conn = sqlite3.connect(str(db_path))
            for query in ("SELECT name FROM skills", "SELECT skill_name FROM skills_taxonomy"):
                try:
                    for (name,) in conn.execute(query).fetchall():
                        if name and str(name).strip():
                            skills.add(str(name).strip())
                except Exception:
                    pass
            conn.close()
        except Exception:
            pass

    return sorted(skills)


def train_and_save() -> Path:
    base_dir = Path(__file__).resolve().parent
    models_dir = base_dir / "models"
    models_dir.mkdir(parents=True, exist_ok=True)

    skill_pool = _collect_enterprise_skills()
    rng = np.random.default_rng(42)

    corpus = [" ".join(skill_pool)] + list(skill_pool)
    for _ in range(900):
        subset = rng.choice(skill_pool, size=int(rng.integers(2, min(9, len(skill_pool)))), replace=False)
        corpus.append(" ".join(subset))

    vectorizer = TfidfVectorizer(ngram_range=(1, 2), lowercase=True)
    vectorizer.fit(corpus)

    # Generate candidate-opportunity pairs and compute actual TF-IDF + overlap features
    n_samples = 2000
    rows_x = []
    targets = []
    for _ in range(n_samples):
        req_n = int(rng.integers(2, 7))
        req_skills = list(rng.choice(skill_pool, size=req_n, replace=False))
        shared_k = int(rng.integers(0, req_n + 1))
        shared = list(rng.choice(req_skills, size=shared_k, replace=False)) if shared_k > 0 else []
        extra_n = int(rng.integers(1, 5))
        remaining = [s for s in skill_pool if s not in req_skills]
        extra = list(rng.choice(remaining, size=min(extra_n, len(remaining)), replace=False)) if remaining else []
        cand_skills = shared + extra

        mat = vectorizer.transform([" ".join(req_skills), " ".join(cand_skills)])
        cos_sim = float(cosine_similarity(mat[0:1], mat[1:2])[0][0])
        overlap = len(shared) / max(len(req_skills), 1)
        exp_fit = float(rng.uniform(0.2, 1.0))
        avail = float(rng.uniform(0.3, 1.0))
        dept_align = float(rng.choice([0.5, 1.0], p=[0.4, 0.6]))

        score = float(np.clip(
            (cos_sim * 36.0) + (overlap * 34.0) + (exp_fit * 14.0) + (avail * 10.0) + (dept_align * 6.0) + rng.normal(0.0, 2.0),
            10.0,
            99.0,
        ))
        rows_x.append([cos_sim, overlap, exp_fit, avail, dept_align])
        targets.append(score)

    X = np.array(rows_x, dtype=float)
    y = np.array(targets, dtype=float)

    X_rest, X_test, y_rest, y_test = train_test_split(X, y, test_size=0.2, random_state=42)
    X_train, X_val, y_train, y_val = train_test_split(X_rest, y_rest, test_size=0.25, random_state=42)

    candidates = {
        "random_forest": RandomForestRegressor(n_estimators=140, max_depth=12, min_samples_leaf=2, random_state=42, n_jobs=-1),
        "extra_trees": ExtraTreesRegressor(n_estimators=160, max_depth=12, min_samples_leaf=2, random_state=42, n_jobs=-1),
        "gradient_boosting": GradientBoostingRegressor(n_estimators=160, max_depth=4, learning_rate=0.05, random_state=42),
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
    test_r2 = float(r2_score(y_test, test_pred))
    test_mae = float(mean_absolute_error(y_test, test_pred))

    bundle = {
        "vectorizer": vectorizer,
        "regressor": best_model,
        "features": ["tfidf_cosine", "exact_overlap_ratio", "experience_fit", "availability_score", "dept_alignment"],
    }
    model_path = models_dir / "marketplace_matcher.joblib"
    joblib.dump(bundle, model_path)

    meta = {
        "model_name": f"talent_marketplace_tfidf_{best_name}",
        "selected_model": best_name,
        "version": "2.0.0",
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "skills_indexed": len(skill_pool),
        "vocab_size": len(vectorizer.vocabulary_),
        "samples": n_samples,
        "validation_comparison": val_metrics,
        "r2_score": round(test_r2, 4),
        "test_mae": round(test_mae, 4),
    }
    (models_dir / "matcher_meta.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")
    print(f"Marketplace winner={best_name} | Vocab={len(vectorizer.vocabulary_)} | Test R2={test_r2:.4f} | Test MAE={test_mae:.4f}")
    return model_path


if __name__ == "__main__":
    train_and_save()
