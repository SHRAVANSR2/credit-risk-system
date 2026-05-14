"""
Hyperledger Fabric Service — CreditAI
Drop-in replacement for blockchain.py.

Invokes chaincode via 'docker exec' into the tools container.
No host binaries needed — everything runs in Docker.
"""
import hashlib
import json
import logging
import os
import subprocess
from datetime import datetime

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

FABRIC_ENABLED   = os.getenv("FABRIC_ENABLED", "false").lower() == "true"
FABRIC_CHANNEL   = os.getenv("FABRIC_CHANNEL", "creditaichannel")
FABRIC_CHAINCODE = os.getenv("FABRIC_CHAINCODE", "creditai")
TOOLS_CONTAINER  = os.getenv("FABRIC_TOOLS_CONTAINER", "fabric-network-tools-1")

# Paths INSIDE the tools container
ORDERER_CA = (
    "/etc/hyperledger/fabric/crypto-config/ordererOrganizations/example.com"
    "/orderers/orderer.example.com/msp/tlscacerts/tlsca.example.com-cert.pem"
)
BANK_TLS_CERT = (
    "/etc/hyperledger/fabric/crypto-config/peerOrganizations"
    "/bankorg.example.com/peers/peer0.bankorg.example.com/tls/ca.crt"
)
BANK_MSP_PATH = (
    "/etc/hyperledger/fabric/crypto-config/peerOrganizations"
    "/bankorg.example.com/users/Admin@bankorg.example.com/msp"
)
REGULATOR_TLS_CERT = (
    "/etc/hyperledger/fabric/crypto-config/peerOrganizations"
    "/regulatororg.example.com/peers/peer0.regulatororg.example.com/tls/ca.crt"
)


def _fabric_loan_id(loan_id: int, loan_type: str) -> str:
    """Builds a unique on-chain key: IND-9 or CORP-9."""
    prefix = "IND" if loan_type == "individual" else "CORP"
    return f"{prefix}-{loan_id}"


def hash_loan_data(name: str, score: float, decision: str, timestamp: str) -> str:
    """Same hashing logic as old blockchain.py — backward compatible."""
    data_string = f"{name}{score}{decision}{timestamp}"
    return hashlib.sha256(data_string.encode()).hexdigest()


def _docker_exec_peer(peer_cmd: list) -> subprocess.CompletedProcess:
    """
    Runs a peer command inside the tools Docker container.
    This is the key trick — no Fabric binaries needed on Windows host.
    """
    env_vars = [
        "-e", "CORE_PEER_TLS_ENABLED=true",
        "-e", "CORE_PEER_LOCALMSPID=BankOrgMSP",
        "-e", "CORE_PEER_ADDRESS=peer0.bankorg.example.com:7051",
        "-e", f"CORE_PEER_TLS_ROOTCERT_FILE={BANK_TLS_CERT}",
        "-e", f"CORE_PEER_MSPCONFIGPATH={BANK_MSP_PATH}",
    ]

    cmd = ["docker", "exec"] + env_vars + [TOOLS_CONTAINER] + peer_cmd

    return subprocess.run(cmd, capture_output=True, text=True, timeout=30)


def _invoke_chaincode(func: str, args: list) -> str | None:
    """Invoke a chaincode function. Returns tx ID or None."""
    if not FABRIC_ENABLED:
        logger.info("Fabric disabled — set FABRIC_ENABLED=true in .env")
        return None

    args_json = json.dumps({
        "function": func,
        "Args": [str(a) for a in args]
    })

    peer_cmd = [
        "peer", "chaincode", "invoke",
        "-o", "orderer.example.com:7050",
        "--ordererTLSHostnameOverride", "orderer.example.com",
        "--tls", "--cafile", ORDERER_CA,
        "-C", FABRIC_CHANNEL,
        "-n", FABRIC_CHAINCODE,
        "--peerAddresses", "peer0.bankorg.example.com:7051",
        "--tlsRootCertFiles", BANK_TLS_CERT,
        "--peerAddresses", "peer0.regulatororg.example.com:9051",
        "--tlsRootCertFiles", REGULATOR_TLS_CERT,
        "-c", args_json,
        "--waitForEvent",
    ]

    try:
        result = _docker_exec_peer(peer_cmd)
        if result.returncode == 0:
            # Extract txid from stderr (Fabric logs txid there)
            for line in result.stderr.split("\n"):
                if "txid" in line.lower():
                    parts = line.split("[")
                    for part in parts:
                        if "txid" in part.lower():
                            return part.split("]")[0].strip().replace("txid: ", "")
            return "fabric-tx-committed"
        else:
            logger.error(f"Chaincode invoke failed:\n{result.stderr}")
            return None
    except subprocess.TimeoutExpired:
        logger.error("Chaincode invoke timed out after 30s")
        return None
    except FileNotFoundError:
        logger.error("'docker' command not found — is Docker Desktop running?")
        return None
    except Exception as e:
        logger.error(f"Fabric invoke error: {e}")
        return None


def store_on_blockchain(loan_id: int, name: str, score: float, decision: str, loan_type: str = "individual") -> dict:
    """
    Drop-in replacement for blockchain.py store_on_blockchain().
    Identical return shape: {"hash": ..., "tx": ...}

    loan_type: "individual" → IND-{id}
                "corporate"  → CORP-{id}
    """
    timestamp = datetime.utcnow().isoformat()
    data_hash = hash_loan_data(name, score, decision, timestamp)
    fid = _fabric_loan_id(loan_id, loan_type)

    tx = _invoke_chaincode(
        func="StoreLoanDecision",
        args=[fid, data_hash, str(round(score, 4)), decision, "creditai-system", timestamp]
    )

    if tx:
        logger.info(f"✅ Fabric tx: loanId={fid} tx={tx}")
    else:
        logger.warning(f"⚠️  Fabric write failed — hash stored in DB only for loan {loan_id}")

    return {"hash": data_hash, "tx": tx}


def query_loan_record(loan_id: int, loan_type: str = "individual") -> dict | None:
    """
    Query a loan record from Fabric by ID + type.

    loan_type: "individual" → queries IND-{id}
                "corporate"  → queries CORP-{id}
    """
    if not FABRIC_ENABLED:
        return None

    fid = _fabric_loan_id(loan_id, loan_type)
    args_json = json.dumps({
        "function": "GetLoanRecord",
        "Args": [fid]
    })

    peer_cmd = [
        "peer", "chaincode", "query",
        "-C", FABRIC_CHANNEL,
        "-n", FABRIC_CHAINCODE,
        "-c", args_json,
    ]

    try:
        result = _docker_exec_peer(peer_cmd)
        if result.returncode == 0 and result.stdout.strip():
            return json.loads(result.stdout.strip())
        return None
    except Exception as e:
        logger.error(f"Fabric query error: {e}")
        return None