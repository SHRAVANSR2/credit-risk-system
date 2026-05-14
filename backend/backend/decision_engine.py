import numpy as np


# ── Credit Score Formulas ─────────────────────────────────────────────────────

def individual_pd_to_score(pd: float) -> float:
    pd = max(min(pd, 0.9999), 0.0001)
    odds = (1 - pd) / pd
    raw = float(5 + 2 * np.log(odds))
    return max(0.0, min(10.0, raw))  # clamp to 0–10


def corporate_pd_to_score(pd: float) -> float:
    """Linear PD-scaled 0-10 score (10 = very low default probability).
    Using linear scaling so healthy firms (pd < 0.2) correctly score above 8.
    Previous formula (1-pd)^2 was too aggressive — a 16% PD yielded 7.02 instead of ~8.4.
    """
    pd = max(min(pd, 0.9999), 0.0001)
    return float(10 * (1 - pd))


# ── Decision Rules ────────────────────────────────────────────────────────────

def make_decision(score: float) -> str:
    """
    Score > 8  → AUTO_APPROVE
    3–8        → MANUAL_REVIEW
    < 3        → AUTO_REJECT
    """
    if score > 8:
        return "AUTO_APPROVE"
    elif score >= 3:
        return "MANUAL_REVIEW"
    else:
        return "AUTO_REJECT"