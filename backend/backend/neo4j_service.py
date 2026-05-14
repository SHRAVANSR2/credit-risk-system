"""
Neo4j Service — Knowledge-graph reasoning lookups for CreditAI.

Responsibilities:
  - Maintain a single driver instance (not reopened per request)
  - Expose query helpers for individual and corporate feature reasoning
  - Degrade gracefully when Neo4j is unavailable

Usage:
    from neo4j_service import query_individual_reasoning, query_corporate_reasoning
    data = query_individual_reasoning("dti")
    # Returns None if Neo4j is unreachable or the feature has no graph entry
"""

import logging
import os
import threading

from neo4j import GraphDatabase
from dotenv import load_dotenv

load_dotenv()
logger = logging.getLogger(__name__)

# ── Config ────────────────────────────────────────────────────────────────────
NEO4J_URI      = os.getenv("NEO4J_URI")
NEO4J_USER     = os.getenv("NEO4J_USER")
NEO4J_PASSWORD = os.getenv("NEO4J_PASSWORD")

# ── Driver singleton ──────────────────────────────────────────────────────────
_driver      = None
_driver_lock = threading.Lock()


def _get_driver():
    """
    Returns the module-level Neo4j driver, creating it on first call.
    Raises RuntimeError if credentials are not configured.
    """
    global _driver
    if _driver is None:
        with _driver_lock:
            if _driver is None:
                if not all([NEO4J_URI, NEO4J_USER, NEO4J_PASSWORD]):
                    raise RuntimeError(
                        "Neo4j credentials not configured. "
                        "Set NEO4J_URI, NEO4J_USER, NEO4J_PASSWORD in .env"
                    )
                logger.info("[neo4j] Creating driver singleton")
                _driver = GraphDatabase.driver(
                    NEO4J_URI, auth=(NEO4J_USER, NEO4J_PASSWORD)
                )
    return _driver


def close_driver():
    """Call on application shutdown to cleanly close the connection pool."""
    global _driver
    if _driver is not None:
        _driver.close()
        _driver = None
        logger.info("[neo4j] Driver closed")


# ── Query helpers ─────────────────────────────────────────────────────────────

def query_individual_reasoning(feature: str) -> dict | None:
    """
    Looks up a named Individual feature in the knowledge graph.

    Returns:
        {
            "concept":      str,
            "risk_factor":  str,
            "explanation":  str,
            "review_hint":  str | None,
        }
        or None if no match / Neo4j unavailable.
    """
    QUERY = """
    MATCH (f:Feature {name: $feature})-[:REPRESENTS]->(c)
    OPTIONAL MATCH (c)-[:INDICATES]->(r)
    OPTIONAL MATCH (r)-[:EXPLAINED_BY]->(e)
    OPTIONAL MATCH (r)-[:REVIEW_HINT]->(h)
    RETURN c.name  AS concept,
           r.name  AS risk,
           e.text  AS explanation,
           h.text  AS review_hint
    """
    try:
        driver = _get_driver()
        with driver.session() as session:
            record = session.run(QUERY, feature=feature).single()
            if record:
                return {
                    "concept":     record["concept"],
                    "risk_factor": record["risk"],
                    "explanation": record["explanation"],
                    "review_hint": record["review_hint"],
                }
        return None
    except Exception as exc:
        logger.warning(f"[neo4j] individual reasoning query failed for '{feature}': {exc}")
        return None


def query_corporate_reasoning(feature: str) -> dict | None:
    """
    Looks up a named Corporate feature in the knowledge graph.

    Returns:
        {
            "concept":     str,
            "risk_factor": str,
            "explanation": str,
        }
        or None if no match / Neo4j unavailable.
    """
    QUERY = """
    MATCH (f:CompanyFeature {name: $feature})-[:REPRESENTS]->(c)
    OPTIONAL MATCH (c)-[:INDICATES]->(r)
    OPTIONAL MATCH (r)-[:EXPLAINED_BY]->(e)
    RETURN c.name  AS concept,
           r.name  AS risk,
           e.text  AS explanation
    """
    try:
        driver = _get_driver()
        with driver.session() as session:
            record = session.run(QUERY, feature=feature).single()
            if record:
                return {
                    "concept":     record["concept"],
                    "risk_factor": record["risk"],
                    "explanation": record["explanation"],
                }
        return None
    except Exception as exc:
        logger.warning(f"[neo4j] corporate reasoning query failed for '{feature}': {exc}")
        return None


def enrich_features_individual(contributions: dict, raw_values: dict) -> list[dict]:
    """
    For each feature in `contributions`, attempt a Neo4j lookup.
    Returns a list of enriched dicts — only for features that have graph data.

    Each item:
    {
        "feature":     str,
        "value":       float,   # actual input value
        "shap":        float,   # SHAP contribution
        "concept":     str,
        "risk_factor": str,
        "explanation": str,
        "review_hint": str | None,
        "direction":   "risk" | "protective",
    }
    """
    enriched = []
    for feature, shap_val in contributions.items():
        data = query_individual_reasoning(feature)
        if data:
            enriched.append({
                "feature":    feature,
                "value":      float(raw_values[feature]),
                "shap":       float(shap_val),
                "direction":  "risk" if shap_val > 0 else "protective",
                **data,
            })
    return enriched


def enrich_features_corporate(contributions: dict, raw_values: dict) -> list[dict]:
    """
    Same as enrich_features_individual but uses corporate feature nodes.
    """
    enriched = []
    for feature, shap_val in contributions.items():
        data = query_corporate_reasoning(feature)
        if data:
            enriched.append({
                "feature":   feature,
                "value":     float(raw_values[feature]),
                "shap":      float(shap_val),
                "direction": "risk" if shap_val > 0 else "protective",
                **data,
            })
    return enriched