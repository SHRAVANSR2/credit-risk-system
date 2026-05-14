"""
SHAP Service — Feature importance computation for CreditAI models.

Responsibilities:
  - Cache one TreeExplainer per model (not rebuilt on every request)
  - Handle LightGBM's shap_values output correctly (list vs. 2-D array)
  - Return expected_value so the front-end can render a proper waterfall chart

Usage:
    from shap_service import compute_shap
    result = compute_shap(model, X_dataframe)
    # result["contributions"]   → {feature: shap_val, ...}  (sorted by |shap|)
    # result["expected_value"]  → float  (model base rate)
    # result["predicted_value"] → float  (base + sum of all contributions)
"""

import logging
import threading
from functools import lru_cache

import numpy as np
import pandas as pd
import shap

logger = logging.getLogger(__name__)

# ── Explainer cache ───────────────────────────────────────────────────────────
# One lock + dict per interpreter; explainers are heavy and thread-safe for reads.
_cache: dict = {}
_cache_lock  = threading.Lock()


def _get_explainer(model) -> shap.TreeExplainer:
    """
    Returns a cached TreeExplainer for the given model.
    Creates it on first call; subsequent calls return the same instance.
    Key is the model object's id() — valid because models live for the full
    process lifetime (loaded once in ml_loader.py).
    """
    key = id(model)
    if key not in _cache:
        with _cache_lock:
            if key not in _cache:           # double-checked locking
                logger.info(f"[shap] Building TreeExplainer for model id={key}")
                _cache[key] = shap.TreeExplainer(model)
    return _cache[key]


# ── SHAP value extraction ─────────────────────────────────────────────────────

def _extract_shap_row(explainer: shap.TreeExplainer, X: pd.DataFrame) -> tuple[np.ndarray, float]:
    """
    Returns (shap_row, expected_value) for the *positive/default class*.

    LightGBM's TreeExplainer can return:
      - A plain 2-D ndarray  → shape (n_samples, n_features)   [regression / binary raw]
      - A list of two arrays → [neg_class, pos_class]           [binary classification]

    We always want the contribution towards the default (positive) class.
    """
    raw = explainer.shap_values(X)
    ev  = explainer.expected_value

    if isinstance(raw, list):
        # Binary classification: raw = [neg_shap, pos_shap]
        shap_row  = raw[1][0]       # positive-class contributions, first row
        base_val  = ev[1] if hasattr(ev, "__len__") else float(ev)
    else:
        # Single 2-D array (regression objective or raw margin)
        shap_row  = raw[0]
        base_val  = float(ev) if not hasattr(ev, "__len__") else float(ev[0])

    return shap_row, base_val


# ── Public API ────────────────────────────────────────────────────────────────

def compute_shap(model, X: pd.DataFrame) -> dict:
    """
    Run SHAP for one row.  Returns a dict with three keys:

    {
      "contributions":   {feature_name: float, ...},   # sorted by |value| desc
      "expected_value":  float,                         # model base rate (logit space)
      "predicted_value": float,                         # base + sum(contributions)
    }

    The front-end can use expected_value and contributions to build a waterfall:
      predicted = expected_value + sum(contributions.values())
    """
    explainer           = _get_explainer(model)
    shap_row, base_val  = _extract_shap_row(explainer, X)

    feature_names = list(X.columns)
    raw           = dict(zip(feature_names, shap_row.tolist()))

    # Sort by absolute contribution, most impactful first
    sorted_contributions = dict(
        sorted(raw.items(), key=lambda kv: abs(kv[1]), reverse=True)
    )

    predicted_val = base_val + sum(raw.values())

    logger.debug(
        f"[shap] base={base_val:.4f}  predicted={predicted_val:.4f}  "
        f"top_feature={next(iter(sorted_contributions))}"
    )

    return {
        "contributions":   sorted_contributions,
        "expected_value":  float(base_val),
        "predicted_value": float(predicted_val),
    }