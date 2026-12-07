"""Single source of truth for the Gamification level curve and titles."""
from __future__ import annotations

from app.services.gamification.ledger import level_for_total_xp, title_for_level, xp_for_level


def level_curve_summary(max_level: int = 25) -> list[dict]:
    return [
        {
            "level": lvl,
            "xp_required": xp_for_level(lvl),
            "title": title_for_level(lvl),
        }
        for lvl in range(1, max_level + 1)
    ]


__all__ = ["xp_for_level", "title_for_level", "level_for_total_xp", "level_curve_summary"]
