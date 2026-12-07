"""Role requirement library: internal roles + market research + fallback library."""
from __future__ import annotations

import json
import re
from datetime import datetime, timezone
from typing import Any

from app.database import Client

ROLE_SKILL_LIBRARY: dict[str, list[dict[str, Any]]] = {
    "default": [
        {"skill": "Backend Development", "level": 8, "category": "Engineering", "why": "A senior engineer owns services end to end, from design to production."},
        {"skill": "System Design", "level": 8, "category": "Architecture", "why": "Senior engineers are expected to propose designs and defend tradeoffs."},
        {"skill": "CI/CD", "level": 7, "category": "DevOps", "why": "Shipping safely and often is part of the senior bar."},
        {"skill": "Leadership", "level": 7, "category": "Collaboration", "why": "Reviewing, mentoring, and unblocking others is how seniority shows."},
    ],
    "principal": [
        {"skill": "System Design", "level": 9, "category": "Architecture", "why": "Staff and principal engineers set the technical direction across teams."},
        {"skill": "Technical Leadership", "level": 9, "category": "Leadership", "why": "The role leads through influence across teams."},
        {"skill": "Stakeholder Management", "level": 8, "category": "Collaboration", "why": "Technical plans have to be agreed with product and business leads."},
        {"skill": "Architecture Reviews", "level": 8, "category": "Architecture", "why": "The role is accountable for the quality of other teams' designs."},
    ],
    "manager": [
        {"skill": "People Leadership", "level": 8, "category": "Leadership", "why": "An engineering manager is measured on the growth and health of the team."},
        {"skill": "Delivery Management", "level": 7, "category": "Delivery", "why": "Predictable delivery is the first thing the business expects from the role."},
        {"skill": "Stakeholder Management", "level": 8, "category": "Collaboration", "why": "The manager negotiates scope, dates, and priorities with other leads."},
        {"skill": "Hiring & Coaching", "level": 7, "category": "Leadership", "why": "Building the team through hiring and coaching is a core duty."},
        {"skill": "System Design", "level": 7, "category": "Architecture", "why": "Engineering managers still need enough depth to judge technical risk."},
    ],
    "product": [
        {"skill": "Product Discovery", "level": 8, "category": "Product", "why": "The role decides what to build from evidence about users."},
        {"skill": "Roadmapping", "level": 8, "category": "Product", "why": "Turning strategy into a sequenced plan is the visible output of the role."},
        {"skill": "Stakeholder Management", "level": 8, "category": "Collaboration", "why": "Product managers align engineering, design, and business on one plan."},
        {"skill": "Data Analysis", "level": 7, "category": "Analytics", "why": "Decisions are expected to be backed by product data."},
        {"skill": "User Research", "level": 7, "category": "Product", "why": "Direct user evidence is the current hiring bar for product roles."},
    ],
    "security": [
        {"skill": "Cloud Security", "level": 8, "category": "Security", "why": "Most production risk now sits in cloud configuration and identity."},
        {"skill": "Threat Modeling", "level": 8, "category": "Security", "why": "Security engineers are expected to find risk at design time."},
        {"skill": "Identity & Access", "level": 7, "category": "Security", "why": "Identity is the main control boundary in modern systems."},
        {"skill": "Incident Response", "level": 7, "category": "Security", "why": "The role leads the response when something goes wrong."},
        {"skill": "Secure Coding", "level": 7, "category": "Security", "why": "Reviewing and fixing application code is part of daily work."},
    ],
    "platform": [
        {"skill": "Kubernetes", "level": 8, "category": "DevOps", "why": "Most platform teams run workloads on a container platform."},
        {"skill": "Terraform", "level": 8, "category": "DevOps", "why": "Platform changes are expected to be reviewed as code."},
        {"skill": "CI/CD", "level": 8, "category": "DevOps", "why": "The platform team owns the path from commit to production."},
        {"skill": "Observability", "level": 7, "category": "Operations", "why": "Reliability work starts from metrics, logs, and traces."},
        {"skill": "Cloud Security", "level": 7, "category": "Security", "why": "Platform defaults decide how secure every service is."},
        {"skill": "Linux", "level": 7, "category": "Operations", "why": "Debugging production still ends at the operating system."},
    ],
    "cloud": [
        {"skill": "AWS", "level": 8, "category": "Cloud", "why": "A cloud architect designs production systems on at least one major platform."},
        {"skill": "Azure", "level": 7, "category": "Cloud", "why": "One additional platform at working depth is the usual bar."},
        {"skill": "Terraform", "level": 8, "category": "DevOps", "why": "Infrastructure has to be reviewed as code."},
        {"skill": "Kubernetes", "level": 8, "category": "DevOps", "why": "The runtime the architect is accountable for is usually a container platform."},
        {"skill": "System Design", "level": 8, "category": "Architecture", "why": "The role is judged on the design tradeoffs it makes and explains."},
        {"skill": "Cloud Security", "level": 8, "category": "Security", "why": "Identity, network boundaries, and data protection belong in the design."},
        {"skill": "Cloud Networking", "level": 7, "category": "Cloud", "why": "Connectivity, DNS, and private access are part of the architecture."},
        {"skill": "Cloud Cost", "level": 7, "category": "Cloud", "why": "Current hiring expects every design to account for its running cost."},
    ],
    "data": [
        {"skill": "Python", "level": 8, "category": "Programming", "why": "Python is the working language of most data and ML teams."},
        {"skill": "Machine Learning", "level": 8, "category": "AI/ML", "why": "The role is judged on models that work on real data."},
        {"skill": "Data Architecture", "level": 7, "category": "Data", "why": "Models are only as good as the data design behind them."},
        {"skill": "Model Deployment", "level": 7, "category": "MLOps", "why": "Current hiring expects models to reach production and stay healthy there."},
        {"skill": "Statistics", "level": 7, "category": "Analytics", "why": "Sound model evaluation rests on statistics."},
    ],
    "data_engineering": [
        {"skill": "SQL", "level": 8, "category": "Data", "why": "SQL is the daily tool for building and checking data."},
        {"skill": "Python", "level": 7, "category": "Programming", "why": "Pipelines and tooling are usually written in Python."},
        {"skill": "Data Pipelines", "level": 8, "category": "Data", "why": "The role owns reliable movement of data between systems."},
        {"skill": "Data Modeling", "level": 7, "category": "Data", "why": "Good models keep analytics fast and correct."},
        {"skill": "Cloud Data Platforms", "level": 7, "category": "Cloud", "why": "Most data work now runs on managed cloud platforms."},
    ],
    "frontend": [
        {"skill": "React", "level": 8, "category": "Frontend", "why": "React is the most common frontend stack in current hiring."},
        {"skill": "TypeScript", "level": 8, "category": "Frontend", "why": "Typed frontends are the expected standard for production work."},
        {"skill": "UI/UX", "level": 7, "category": "Design", "why": "Frontend engineers are expected to judge usability as well as build screens."},
        {"skill": "Performance Optimization", "level": 7, "category": "Frontend", "why": "Load time and responsiveness are measured product outcomes."},
    ],
}

ROLE_SUGGESTIONS = [
    "Cloud Architect",
    "Senior Software Engineer",
    "Staff Engineer",
    "Principal Engineer",
    "Engineering Manager",
    "Platform Engineer",
    "Site Reliability Engineer",
    "Security Engineer",
    "Data Scientist",
    "Machine Learning Engineer",
    "Data Engineer",
    "Frontend Engineer",
    "Product Manager",
]

REQUIREMENT_ALIASES: dict[str, tuple[str, ...]] = {
    "aws": ("aws", "amazon web services"),
    "azure": ("azure",),
    "gcp": ("gcp", "google cloud"),
    "terraform": ("terraform",),
    "kubernetes": ("kubernetes", "k8s"),
    "system design": ("system design",),
    "cloud security": ("cloud security",),
    "cloud networking": ("cloud networking", "networking", "network architecture"),
    "cloud cost": ("cloud cost", "finops", "cost optimization"),
    "ci/cd": ("ci/cd", "cicd", "continuous delivery", "continuous integration"),
    "leadership": ("leadership", "mentoring"),
    "backend development": ("backend", "api development", "server-side"),
    "technical leadership": ("technical leadership", "tech lead", "leadership"),
    "architecture reviews": ("architecture review", "design review"),
    "stakeholder management": ("stakeholder", "communication"),
    "people leadership": ("people leadership", "people management", "team leadership", "leadership"),
    "delivery management": ("delivery management", "project management", "agile", "scrum"),
    "hiring & coaching": ("hiring", "coaching", "mentoring"),
    "product discovery": ("product discovery", "discovery"),
    "roadmapping": ("roadmap", "product strategy"),
    "data analysis": ("data analysis", "analytics"),
    "user research": ("user research", "ux research"),
    "threat modeling": ("threat model",),
    "identity & access": ("identity", "iam", "access management"),
    "incident response": ("incident",),
    "secure coding": ("secure coding", "appsec", "application security"),
    "observability": ("observability", "monitoring", "prometheus", "grafana", "datadog"),
    "linux": ("linux",),
    "machine learning": ("machine learning", "deep learning"),
    "model deployment": ("model deployment", "mlops"),
    "statistics": ("statistic",),
    "data architecture": ("data architecture",),
    "data pipelines": ("pipeline", "etl", "airflow"),
    "data modeling": ("data model",),
    "cloud data platforms": ("snowflake", "databricks", "bigquery", "redshift", "data platform"),
    "ui/ux": ("ui/ux", "ux design", "user experience", "ui design"),
    "performance optimization": ("performance",),
}


def _normalize_skill_level(value: Any) -> int:
    try:
        n = int(float(value or 0))
    except Exception:
        return 0
    if n > 10:
        return max(0, min(10, round(n / 10)))
    return max(0, min(10, n))


def _role_family(role_lower: str) -> str:
    words = set(re.findall(r"[a-z]+", role_lower))
    if "principal" in words or "staff" in words:
        return "principal"
    if "product" in words and ("manager" in words or "owner" in words):
        return "product"
    if "manager" in words or "head" in words or ("team" in words and "lead" in words):
        return "manager"
    if "security" in words or "appsec" in words:
        return "security"
    if words & {"devops", "platform", "sre", "reliability", "infrastructure"}:
        return "platform"
    if "cloud" in words or "architect" in words:
        return "cloud"
    if "data" in words and "engineer" in words:
        return "data_engineering"
    if words & {"data", "ai", "ml", "scientist"} or "machine learning" in role_lower:
        return "data"
    if words & {"frontend", "ui"} or "front-end" in role_lower or "front end" in role_lower:
        return "frontend"
    return "default"


def _match_requirement_level(requirement: str, skills: list[dict[str, Any]]) -> tuple[int, str | None]:
    key = requirement.lower().strip()
    aliases = REQUIREMENT_ALIASES.get(key, (key,))
    best = 0
    matched_name = None
    for skill in skills:
        skill_name = str(skill.get("name") or "").strip()
        lowered = skill_name.lower()
        if not lowered:
            continue
        if any(alias == lowered or alias in lowered for alias in aliases):
            level = _normalize_skill_level(skill.get("proficiency"))
            if level >= best:
                best = level
                matched_name = skill_name
    return best, matched_name


def _requirements_for_goal(
    target_role: str, focus_area: str | None, internal_roles: list[dict[str, Any]]
) -> list[dict[str, Any]]:
    role_lower = f"{target_role} {focus_area or ''}".lower()
    for role in internal_roles:
        title = str(role.get("title") or "")
        if title and (title.lower() in target_role.lower() or target_role.lower() in title.lower()):
            raw = role.get("required_skills") or []
            if isinstance(raw, str):
                try:
                    raw = json.loads(raw)
                except Exception:
                    raw = []
            if isinstance(raw, list) and raw:
                return [
                    {
                        "skill": r.get("skill") or r.get("name") or "Unknown Skill",
                        "level": _normalize_skill_level(r.get("level") or r.get("target_level") or 7),
                        "category": r.get("category") or "General",
                        "why": r.get("why") or f"Defined in internal role '{title}'.",
                    }
                    for r in raw
                ]
    return ROLE_SKILL_LIBRARY[_role_family(role_lower)]


def list_role_library(sb: Client) -> list[dict[str, Any]]:
    """Return role requirement library entries combining internal_roles + fallback library."""
    internal = sb.table("internal_roles").select("*").execute().data or []
    entries: list[dict[str, Any]] = []
    seen_titles: set[str] = set()

    for role in internal:
        title = str(role.get("title") or "").strip()
        if not title:
            continue
        seen_titles.add(title.lower())
        raw = role.get("required_skills") or []
        if isinstance(raw, str):
            try:
                raw = json.loads(raw)
            except Exception:
                raw = []
        reqs = [
            {
                "skill": r.get("skill") or r.get("name"),
                "level": _normalize_skill_level(r.get("level") or r.get("target_level") or 7),
                "category": r.get("category") or "General",
            }
            for r in (raw if isinstance(raw, list) else [])
        ]
        entries.append({
            "role": title,
            "department": role.get("department") or "Organization",
            "is_open": bool(role.get("is_open", True)),
            "source": "internal",
            "refreshed_at": role.get("updated_at") or role.get("created_at") or datetime.now(timezone.utc).isoformat(),
            "requirements": reqs,
        })

    for title in ROLE_SUGGESTIONS:
        if title.lower() in seen_titles:
            continue
        fam = _role_family(title.lower())
        entries.append({
            "role": title,
            "department": "Standard Library",
            "is_open": False,
            "source": "fallback",
            "refreshed_at": datetime.now(timezone.utc).isoformat(),
            "requirements": [
                {"skill": r["skill"], "level": r["level"], "category": r.get("category", "General")}
                for r in ROLE_SKILL_LIBRARY[fam]
            ],
        })
    return entries
