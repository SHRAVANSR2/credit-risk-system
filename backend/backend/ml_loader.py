"""
Loads the LightGBM models once at startup and exposes predict helpers.
Models are stored in /app/ml_models/ inside the Docker container.
"""
import joblib
import numpy as np
import os
import logging

logger = logging.getLogger(__name__)

MODEL_DIR = os.path.join(os.path.dirname(__file__), "ml_models")

_individual_model = None
_corporate_model  = None


def _load_models():
    global _individual_model, _corporate_model
    ind_path  = os.path.join(MODEL_DIR, "Individual_credit_lgbm_modelsss.pkl")
    corp_path = os.path.join(MODEL_DIR, "Corp_credit_risk_lgbm_model.pkl")

    try:
        _individual_model = joblib.load(ind_path)
        logger.info("✅ Individual LightGBM model loaded")
    except Exception as e:
        logger.error(f"❌ Failed to load individual model: {e}")

    try:
        _corporate_model = joblib.load(corp_path)
        logger.info("✅ Corporate LightGBM model loaded")
    except Exception as e:
        logger.error(f"❌ Failed to load corporate model: {e}")


def get_individual_model():
    if _individual_model is None:
        _load_models()
    return _individual_model


def get_corporate_model():
    if _corporate_model is None:
        _load_models()
    return _corporate_model


def predict_individual(features: list) -> float:
    """Returns probability of default (float 0-1)."""
    model = get_individual_model()
    if model is None:
        raise RuntimeError("Individual model not loaded")
    X = np.array(features).reshape(1, -1)
    prob = model.predict_proba(X)[0][1]
    return float(prob)


def predict_corporate(features: list) -> float:
    """Returns probability of default (float 0-1)."""
    model = get_corporate_model()
    if model is None:
        raise RuntimeError("Corporate model not loaded")
    X = np.array(features).reshape(1, -1)
    # Class 1 is the default label; expose its probability as PD.
    prob = model.predict_proba(X)[0][1]
    return float(prob)


