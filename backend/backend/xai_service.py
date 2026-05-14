"""
XAI Service — Explainability orchestrator for CreditAI.

This module is now a thin coordinator.  Heavy logic lives in:
  - shap_service.py        (SHAP computation + explainer caching)
  - neo4j_service.py       (knowledge-graph reasoning + driver singleton)
  - fallback_reasoning.py  (embedded KB used when Neo4j is unavailable)

Public API:
  explain_individual(record) -> dict
  explain_corporate(record)  -> dict

Both return:
{
    "shap_contributions":    {feature: float, ...},  # sorted by |val| desc
    "expected_value":        float,   # model base rate (for waterfall chart)
    "predicted_value":       float,   # base + sum contributions
    "reasoning":             [...],   # enriched entries (Neo4j or fallback KB)
    "probability_of_default": float,
    "credit_score":          float,
}
"""

import logging
import pandas as pd

from ml_loader import get_individual_model, get_corporate_model
from shap_service import compute_shap
from neo4j_service import enrich_features_individual, enrich_features_corporate
from fallback_reasoning import build_individual_reasoning, build_corporate_reasoning

logger = logging.getLogger(__name__)


# ---- Feature vector builders -------------------------------------------------

def _build_individual_df(record) -> pd.DataFrame:
    loan_to_income = record.loan_amount / (record.annual_income + 1)
    return pd.DataFrame([{
        "annual_inc":     record.annual_income,
        "loan_amnt":      record.loan_amount,
        "term":           record.term,
        "emp_length":     record.emp_length,
        "dti":            record.dti,
        "revol_util":     record.revol_util,
        "delinq_2yrs":    record.delinq_2yrs,
        "open_acc":       record.open_acc,
        "pub_rec":        record.pub_rec,
        "loan_to_income": loan_to_income,
    }])


def _build_corporate_df(record) -> pd.DataFrame:
    return pd.DataFrame([{
        "A1":                           record.a1,
        "A4":                           record.a4,
        "A36":                          record.a36,
        "A9":                           record.a9,
        "A7":                           record.a7,
        "A2":                           record.a2,
        "A34":                          record.a34,
        "A3":                           record.a3,
        "A6":                           record.a6,
        "A19":                          record.a19,
        "cash_flow_adequacy":           record.a9,
        "cash_interest_stress":         record.a3 - record.a9,
        "short_term_solvency_pressure": record.a34 - record.a36,
        "operating_volatility_3y":      record.operating_volatility_3y,
        "debt_expansion_risk":          record.a7 * record.a34,
    }])


# ---- Public API --------------------------------------------------------------

def explain_individual(record) -> dict:
    model      = get_individual_model()
    X          = _build_individual_df(record)
    shap_out   = compute_shap(model, X)
    raw_values = X.iloc[0].to_dict()

    # Always build the rich fallback KB entries — these have full explanations
    # and detailed review hints that Neo4j's current graph does not store.
    kb_reasoning  = build_individual_reasoning(shap_out["contributions"], raw_values)
    kb_by_feature = {entry["feature"]: entry for entry in kb_reasoning}

    reasoning = []

    # Try Neo4j — use its concept/risk_factor labels, but override
    # explanation and review_hint with the richer KB text.
    try:
        neo4j_result = enrich_features_individual(shap_out["contributions"], raw_values)
        if neo4j_result:
            for entry in neo4j_result:
                kb_entry = kb_by_feature.get(entry["feature"], {})
                reasoning.append({
                    **entry,
                    "explanation": kb_entry.get("explanation") or entry.get("explanation", ""),
                    "review_hint": kb_entry.get("review_hint") or entry.get("review_hint"),
                })
            logger.info(f"[xai_individual] Neo4j+KB merged {len(reasoning)} features")
        else:
            logger.info("[xai_individual] Neo4j returned no entries — using fallback KB")
    except Exception as exc:
        logger.warning(f"[xai_individual] Neo4j unavailable — using fallback KB. {exc}")

    # Fallback to embedded KB when Neo4j yields nothing
    if not reasoning:
        reasoning = kb_reasoning
        logger.info(f"[xai_individual] Fallback KB produced {len(reasoning)} reasoning entries")

    return {
        "shap_contributions":     {k: float(v) for k, v in shap_out["contributions"].items()},
        "expected_value":         shap_out["expected_value"],
        "predicted_value":        shap_out["predicted_value"],
        "reasoning":              reasoning,
        "probability_of_default": record.probability_of_default,
        "credit_score":           record.credit_score,
    }


def explain_corporate(record) -> dict:
    model      = get_corporate_model()
    X          = _build_corporate_df(record)
    shap_out   = compute_shap(model, X)
    raw_values = X.iloc[0].to_dict()

    # Same pattern — KB has richer explanations than the Neo4j graph.
    kb_reasoning  = build_corporate_reasoning(shap_out["contributions"], raw_values)
    kb_by_feature = {entry["feature"]: entry for entry in kb_reasoning}

    reasoning = []

    try:
        neo4j_result = enrich_features_corporate(shap_out["contributions"], raw_values)
        if neo4j_result:
            for entry in neo4j_result:
                kb_entry = kb_by_feature.get(entry["feature"], {})
                reasoning.append({
                    **entry,
                    "explanation": kb_entry.get("explanation") or entry.get("explanation", ""),
                    "review_hint": kb_entry.get("review_hint") or entry.get("review_hint"),
                })
            logger.info(f"[xai_corporate] Neo4j+KB merged {len(reasoning)} features")
        else:
            logger.info("[xai_corporate] Neo4j returned no entries — using fallback KB")
    except Exception as exc:
        logger.warning(f"[xai_corporate] Neo4j unavailable — using fallback KB. {exc}")

    # Fallback to embedded KB when Neo4j yields nothing
    if not reasoning:
        reasoning = kb_reasoning
        logger.info(f"[xai_corporate] Fallback KB produced {len(reasoning)} reasoning entries")

    return {
        "shap_contributions":     {k: float(v) for k, v in shap_out["contributions"].items()},
        "expected_value":         shap_out["expected_value"],
        "predicted_value":        shap_out["predicted_value"],
        "reasoning":              reasoning,
        "probability_of_default": record.probability_of_default,
        "credit_score":           record.credit_score,
    }
