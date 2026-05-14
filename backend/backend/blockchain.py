"""
blockchain.py  —  Hyperledger Fabric integration for CreditAI
================================================================
DROP-IN replacement for the old Ganache/Web3 version.

The public function signatures are IDENTICAL to the old blockchain.py:
    store_on_blockchain(loan_id, name, score, decision)  →  {"hash": ..., "tx": ...}

predict_router.py does NOT need any changes whatsoever.

How it works:
    FastAPI  →  blockchain.py  →  fabric-gateway/server.js  →  Fabric peer

Add to backend/.env:
    FABRIC_GATEWAY_URL=http://localhost:8080
    FABRIC_CHANNEL=creditchannel
    FABRIC_CHAINCODE=creditai
    FABRIC_GATEWAY_TIMEOUT=10
"""

import hashlib
import os
import logging
import requests
from datetime import datetime, timezone

logger = logging.getLogger(__name__)

# ── Config ────────────────────────────────────────────────────────────────────
FABRIC_GATEWAY_URL     = os.getenv("FABRIC_GATEWAY_URL",     "http://localhost:8080")
FABRIC_CHANNEL         = os.getenv("FABRIC_CHANNEL",         "creditchannel")
FABRIC_CHAINCODE       = os.getenv("FABRIC_CHAINCODE",       "creditai")
FABRIC_GATEWAY_TIMEOUT = int(os.getenv("FABRIC_GATEWAY_TIMEOUT", "10"))


# ── Internal helpers ──────────────────────────────────────────────────────────

def hash_loan_data(name: str, score: float, decision: str, timestamp: str) -> str:
    """SHA-256 of (name + score + decision + timestamp).
    Raw financials never touch the blockchain — only this hash does."""
    raw = f"{name}{score}{decision}{timestamp}"
    return hashlib.sha256(raw.encode()).hexdigest()


def _invoke(function: str, args: list) -> str | None:
    """
    POST to the Fabric Gateway REST server to submit a transaction.
    Returns the transaction ID on success, None if Fabric is unreachable.
    """
    url     = f"{FABRIC_GATEWAY_URL}/channels/{FABRIC_CHANNEL}/chaincodes/{FABRIC_CHAINCODE}"
    payload = {"function": function, "args": [str(a) for a in args]}

    try:
        resp = requests.post(url, json=payload, timeout=FABRIC_GATEWAY_TIMEOUT)
        resp.raise_for_status()
        data  = resp.json()
        tx_id = (
            data.get("transactionId")
            or data.get("txId")
            or data.get("result", {}).get("txId")
            or "committed"
        )
        return str(tx_id)

    except requests.exceptions.ConnectionError:
        logger.warning("⚠️  Fabric Gateway not reachable — hash stored in MySQL only")
        return None
    except requests.exceptions.Timeout:
        logger.warning("⚠️  Fabric Gateway timed out after %ss", FABRIC_GATEWAY_TIMEOUT)
        return None
    except requests.exceptions.HTTPError as e:
        logger.error("Fabric Gateway HTTP %s: %s", e.response.status_code, e.response.text)
        return None
    except Exception as e:
        logger.error("Fabric invoke error: %s", e)
        return None


# ── Public API (same signatures as old blockchain.py) ─────────────────────────

def store_on_blockchain(loan_id: int, name: str, score: float, decision: str) -> dict:
    """
    Called by predict_router after every AUTO_APPROVE / AUTO_REJECT prediction.
    Records a SHA-256 hash of the decision on the Fabric ledger.

    Returns:
        { "hash": "<sha256_hex>", "tx": "<fabric_tx_id or None>" }
    """
    timestamp = datetime.now(timezone.utc).isoformat()
    data_hash = hash_loan_data(name, score, decision, timestamp)
    score_int = int(score * 100)      # 7.53 → 753  (Fabric args are strings/ints)

    tx_id = _invoke("StoreLoan", [str(loan_id), data_hash, score_int, decision, name])

    if tx_id:
        logger.info("✅ Fabric StoreLoan  loan_id=%s  tx=%s", loan_id, tx_id)
    else:
        logger.warning("⚠️  Fabric unavailable — hash=%s stored in MySQL only", data_hash[:16])

    return {"hash": data_hash, "tx": tx_id}


def update_decision_on_blockchain(
    loan_id: int,
    name: str,
    score: float,
    new_decision: str,
    event_type: str = "OVERRIDE",
) -> dict:
    """
    Called when a loan officer overrides or confirms a decision.
    Appends an audit event on the Fabric ledger.

    event_type: "OVERRIDE" | "CONFIRM"

    Returns:
        { "hash": "<sha256_hex>", "tx": "<fabric_tx_id or None>" }
    """
    timestamp = datetime.now(timezone.utc).isoformat()
    data_hash = hash_loan_data(name, score, new_decision, timestamp)
    score_int = int(score * 100)

    tx_id = _invoke(
        "UpdateDecision",
        [str(loan_id), data_hash, score_int, new_decision, name, event_type],
    )

    if tx_id:
        logger.info("✅ Fabric UpdateDecision  loan_id=%s  event=%s  tx=%s", loan_id, event_type, tx_id)

    return {"hash": data_hash, "tx": tx_id}


def query_loan_from_blockchain(loan_id: int) -> dict | None:
    """
    Reads a loan record from the Fabric ledger (no transaction, read-only).
    Useful for audit verification endpoints.
    """
    url = (
        f"{FABRIC_GATEWAY_URL}/channels/{FABRIC_CHANNEL}"
        f"/chaincodes/{FABRIC_CHAINCODE}"
        f"?function=GetLoan&args={loan_id}"
    )
    try:
        resp = requests.get(url, timeout=FABRIC_GATEWAY_TIMEOUT)
        resp.raise_for_status()
        return resp.json()
    except Exception as e:
        logger.error("Fabric query error: %s", e)
        return None